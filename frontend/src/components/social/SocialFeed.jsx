import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, Heart, ImagePlus, MessageCircle, Plus, Send, Smile, Trash2, X } from "lucide-react";
import { mediaUrl } from "../../api/client";
import { socialApi } from "../../api/endpoints";
import { useStore } from "../../store/store";
import { Avatar, Spinner } from "../common/ui";
import { confirmAction } from "../common/dialogs";
import { toast } from "../../services/toast";
import { useApp } from "../layout/AppContext";
import EmojiPicker from "../conversation/EmojiPicker";
import Lightbox from "../media/Lightbox";
import { displayName, relativeTime } from "./format";

export function SocialHeader({ title, onBack, children }) {
  return <header className="social-header">
    {onBack && <button className="social-back" type="button" onClick={onBack} aria-label="返回"><ArrowLeft size={22} /></button>}
    <h1>{title}</h1>
    <div className="social-header__actions">{children}</div>
  </header>;
}

export function PostCard({ post, onChange, onRemove, onOpenDetail, expanded = false }) {
  const app = useApp();
  const me = useStore((state) => state.me);
  const [comments, setComments] = useState(expanded ? [] : null);
  const [commentText, setCommentText] = useState("");
  const [likeBusy, setLikeBusy] = useState(false);
  const [commentBusy, setCommentBusy] = useState(false);
  const [viewer, setViewer] = useState(null);
  const images = post.images?.length ? post.images : post.image ? [{ id: "legacy", image: post.image }] : [];

  useEffect(() => {
    if (expanded) socialApi.comments(post.id).then(setComments).catch(() => toast.error("评论暂时无法加载。"));
  }, [expanded, post.id]);

  async function like() {
    if (likeBusy) return;
    setLikeBusy(true);
    try { onChange(await socialApi.like(post.id)); }
    catch { toast.error("点赞操作失败，请重试。"); }
    finally { setLikeBusy(false); }
  }

  async function toggleComments() {
    if (comments) return setComments(null);
    try { setComments(await socialApi.comments(post.id)); }
    catch { toast.error("评论暂时无法加载。"); }
  }

  async function comment(event) {
    event.preventDefault();
    if (!commentText.trim() || commentBusy) return;
    setCommentBusy(true);
    try {
      const result = await socialApi.comment(post.id, commentText.trim());
      setComments((current) => [...(current || []), result]);
      setCommentText("");
      onChange({ ...post, comment_count: post.comment_count + 1 });
    } catch { toast.error("评论发送失败，请重试。"); }
    finally { setCommentBusy(false); }
  }

  function remove() {
    confirmAction({ title: "删除动态？", message: "这条动态及其评论将被删除。", confirmLabel: "删除", danger: true, onConfirm: async () => {
      try { await socialApi.remove(post.id); onRemove(post.id); }
      catch { toast.error("删除失败，请重试。"); }
    } });
  }

  return <article className="social-post">
    <header className="social-post__header">
      <button className="social-author" type="button" onClick={() => app.openSocialProfile(post.author.id)}>
        <Avatar src={post.author.profile?.profile_picture} name={displayName(post.author)} size={42} />
        <span><strong>{displayName(post.author)}</strong><small>{relativeTime(post.created_at)}</small></span>
      </button>
      {post.author.id === me?.id && <button className="social-delete" type="button" onClick={remove} aria-label="删除动态"><Trash2 size={17} /></button>}
    </header>
    {post.content && <p className="social-post__content">{post.content}</p>}
    {!!images.length && <div className={`social-gallery ${images.length === 1 ? "social-gallery--single" : ""}`}>
      {images.map((item, index) => <button key={item.id} type="button" onClick={() => setViewer(index)} aria-label={`查看第 ${index + 1} 张原图`}>
        <img src={mediaUrl(item.thumbnail || item.image)} alt={`动态图片 ${index + 1}`} loading="lazy" />
      </button>)}
    </div>}
    <div className="social-post__actions">
      <button className={post.liked ? "is-liked" : ""} type="button" onClick={like} disabled={likeBusy} aria-pressed={post.liked}><Heart size={19} fill={post.liked ? "currentColor" : "none"} />{post.like_count || 0} <span>赞</span></button>
      <button type="button" onClick={toggleComments} aria-expanded={Boolean(comments)}><MessageCircle size={19} />{post.comment_count || 0} <span>评论</span></button>
      {onOpenDetail && <button type="button" className="social-details-link" onClick={onOpenDetail}>详情<ChevronRight size={16} /></button>}
    </div>
    {comments && <div className="social-comments">
      {comments.map((item) => <div className="social-comment" key={item.id}>
        <Avatar onClick={() => app.openSocialProfile(item.author.id)} src={item.author.profile?.profile_picture} name={displayName(item.author)} size={28} />
        <p><button type="button" className="social-comment__name" onClick={() => app.openSocialProfile(item.author.id)}>{displayName(item.author)}</button> {item.content}<time>{relativeTime(item.created_at)}</time></p>
      </div>)}
      <form onSubmit={comment}><input value={commentText} maxLength={1000} onChange={(event) => setCommentText(event.target.value)} placeholder="写条评论…" aria-label="写条评论" /><button type="submit" disabled={commentBusy || !commentText.trim()} aria-label="发送评论"><Send size={17} /></button></form>
    </div>}
    {viewer !== null && <Lightbox items={images.map((item) => ({ message: { id: post.id, sender: post.author, created_at: post.created_at, content: "" }, attachment: { id: item.id, file: item.image, thumbnail: item.thumbnail, mime_type: "image/jpeg" } }))} startIndex={viewer} nameOf={() => displayName(post.author)} onClose={() => setViewer(null)} />}
  </article>;
}

function ImagePreview({ file, onRemove }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const preview = URL.createObjectURL(file);
    const timer = window.setTimeout(() => setUrl(preview), 0);
    return () => { window.clearTimeout(timer); URL.revokeObjectURL(preview); };
  }, [file]);
  return <div className="social-composer__preview">{url && <img src={url} alt="待发布图片" />}<button type="button" onClick={onRemove} aria-label="移除图片"><X size={16} /></button></div>;
}

export function Composer({ onPublish }) {
  const me = useStore((state) => state.me);
  const [content, setContent] = useState("");
  const [files, setFiles] = useState([]);
  const [publishing, setPublishing] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const input = useRef(null);
  const emojiButton = useRef(null);

  function addFiles(incoming) {
    const accepted = incoming.filter((file) => file.type.startsWith("image/") && file.size <= 15 * 1024 * 1024);
    if (accepted.length !== incoming.length) toast.error("请选择不超过 15 MB 的图片。");
    if (files.length + accepted.length > 9) toast.error("最多添加 9 张图片。");
    setFiles((current) => [...current, ...accepted].slice(0, 9));
  }

  async function publish(event) {
    event.preventDefault();
    if (publishing || (!content.trim() && !files.length)) return;
    setPublishing(true);
    try {
      const created = await socialApi.publish({ content: content.trim(), images: files });
      onPublish(created);
      setContent(""); setFiles([]); setEmojiOpen(false);
      toast.success("动态已发布");
    } catch { toast.error("发布失败，请检查内容和图片后重试。"); }
    finally { setPublishing(false); }
  }

  return <form className="social-composer" onSubmit={publish}>
    <Avatar src={me?.profile?.profile_picture} name={displayName(me)} size={40} />
    <div className="social-composer__body">
      <textarea aria-label="动态内容" placeholder="分享新鲜事…" maxLength={2200} value={content} onChange={(event) => setContent(event.target.value)} />
      {!!files.length && <div className="social-preview-grid">{files.map((file, index) => <ImagePreview key={`${file.name}-${file.lastModified}-${index}`} file={file} onRemove={() => setFiles((current) => current.filter((_, i) => i !== index))} />)}</div>}
      <div className="social-composer__actions">
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(event) => { addFiles(Array.from(event.target.files || [])); event.target.value = ""; }} />
        <button type="button" className="social-image-btn" disabled={files.length >= 9} onClick={() => input.current?.click()}><ImagePlus size={18} />图片</button>
        <button ref={emojiButton} type="button" className="social-image-btn" onClick={() => setEmojiOpen((current) => !current)}><Smile size={18} />表情包</button>
        <span className="social-composer__count">{files.length ? `${files.length}/9` : ""}</span>
        <button className="social-submit" type="submit" disabled={publishing || (!content.trim() && !files.length)}>{publishing ? <Spinner size={16} /> : <><Plus size={16} />发布</>}</button>
      </div>
      {emojiOpen && <div className="social-emoji"><EmojiPicker ignoreRefs={[emojiButton]} onClose={() => setEmojiOpen(false)} onPick={(emoji) => setContent((current) => (current + emoji).slice(0, 2200))} onSticker={(file) => { addFiles([file]); setEmojiOpen(false); }} /></div>}
    </div>
  </form>;
}

export default function SocialFeed() {
  const app = useApp();
  const me = useStore((state) => state.me);
  const [feed, setFeed] = useState("discover");
  const [page, setPage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const load = useCallback(async (selected, offset = 0) => {
    setBusy(true); setError(false);
    try {
      const result = await socialApi.posts(selected, offset);
      setPage((old) => ({ ...result, results: offset ? [...(old?.results || []), ...result.results] : result.results, feed: selected }));
    } catch { setError(true); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => load(feed), 0);
    return () => window.clearTimeout(timer);
  }, [feed, load]);
  const posts = page?.feed === feed ? page.results : [];
  const patchPost = (updated) => setPage((old) => old && ({ ...old, results: old.results.map((post) => post.id === updated.id ? updated : post) }));
  const removePost = (id) => setPage((old) => old && ({ ...old, results: old.results.filter((post) => post.id !== id) }));
  return <section className="social-feed" aria-label="动态">
    <SocialHeader title="动态"><Avatar onClick={() => app.openSocialProfile(me.id)} src={me?.profile?.profile_picture} name={displayName(me)} size={34} /></SocialHeader>
    <div className="social-tabs" role="tablist" aria-label="动态列表">
      {[{ id: "discover", label: "发现" }, { id: "home", label: "关注" }].map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={feed === tab.id} className={feed === tab.id ? "is-active" : ""} onClick={() => setFeed(tab.id)}>{tab.label}</button>)}
    </div>
    <button className="social-compose-entry" type="button" onClick={() => app.setSection("create")}><Avatar src={me?.profile?.profile_picture} name={displayName(me)} size={40} /><span>分享新鲜事…</span><ImagePlus size={19} /></button>
    {error && <button className="social-load-more" onClick={() => load(feed)}>加载失败，点击重试</button>}
    {posts.map((post) => <PostCard key={post.id} post={post} onChange={patchPost} onRemove={removePost} onOpenDetail={() => app.openSocialPost(post.id)} />)}
    {busy && <div className="social-loading"><Spinner /></div>}
    {!busy && !posts.length && !error && <div className="social-empty"><div className="social-empty__icon"><MessageCircle size={25} /></div><h2>{feed === "home" ? "还没有关注动态" : "暂时没有新动态"}</h2><p>分享照片和此刻，和朋友保持联系。</p>{feed === "discover" && <button type="button" className="btn btn--outline" onClick={() => app.setSection("contacts")}>查找用户</button>}</div>}
    {!busy && page?.feed === feed && page.has_more && <button className="social-load-more" onClick={() => load(feed, page.next_offset)}>加载更多</button>}
  </section>;
}

export function SocialCreatePage({ onBack }) {
  const app = useApp();
  return <section className="social-feed social-create-page">
    <SocialHeader title="发布动态" onBack={onBack} />
    <Composer onPublish={() => {
      window.dispatchEvent(new Event("mhtalk:social-updated"));
      app.setSection("social");
    }} />
  </section>;
}

export function SocialPostDetailPage({ postId, onBack }) {
  const [post, setPost] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    socialApi.post(postId).then((result) => { if (active) setPost(result); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [postId]);
  return <section className="social-feed" aria-label="动态详情">
    <SocialHeader title="动态详情" onBack={onBack} />
    {!post && !failed && <div className="social-loading"><Spinner /></div>}
    {failed && <div className="social-empty"><h2>动态暂时无法查看</h2></div>}
    {post && <PostCard post={post} expanded onChange={setPost} onRemove={onBack} />}
  </section>;
}
