import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, MapPin, MessageSquare, Settings, UserRoundPlus } from "lucide-react";
import { authApi, socialApi } from "../../api/endpoints";
import { errorMessage } from "../../api/client";
import { openChatWith, scheduleRoomsReload } from "../../store/actions";
import { dispatch, useStore } from "../../store/store";
import { toast } from "../../services/toast";
import { useApp } from "../layout/AppContext";
import { Avatar, EmptyState, IconButton, Modal, Spinner, Toggle } from "../common/ui";
import { PostCard, SocialHeader } from "./SocialFeed";
import { displayName } from "./format";

const GENDER_SYMBOLS = { male: "♂", female: "♀" };

function DateWheelColumn({ values, value, label, format, onSelect }) {
  const ref = useRef(null);
  const itemHeight = 54;
  useEffect(() => {
    const currentIndex = values.indexOf(value);
    if (ref.current && currentIndex >= 0) ref.current.scrollTop = currentIndex * itemHeight;
  }, [values, value]);
  return <div ref={ref} className="birthday-wheel" aria-label={label} role="listbox" onScroll={(event) => {
    const index = Math.max(0, Math.min(values.length - 1, Math.round(event.currentTarget.scrollTop / itemHeight)));
    if (values[index] !== value) onSelect(values[index]);
  }}>
    <div className="birthday-wheel__spacer" />
    {values.map((item) => <button type="button" role="option" aria-selected={item === value} key={item} className={`birthday-wheel__item ${item === value ? "is-active" : ""}`} onClick={() => { onSelect(item); ref.current?.scrollTo({ top: values.indexOf(item) * itemHeight, behavior: "smooth" }); }}>{format(item)}</button>)}
    <div className="birthday-wheel__spacer" />
    <div className="birthday-wheel__selection" />
  </div>;
}

function WheelDate({ value, showDate, onChange, onVisibilityChange }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(() => {
    const initial = value ? new Date(`${value}T00:00:00`) : new Date(1994, 4, 19);
    return { year: initial.getFullYear(), month: initial.getMonth() + 1, day: initial.getDate() };
  });
  const today = useMemo(() => new Date(), []);
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;
  const currentDay = today.getDate();
  const years = useMemo(() => Array.from({ length: currentYear - 1899 }, (_, index) => index + 1900), [currentYear]);
  const months = useMemo(() => Array.from({ length: picked.year === currentYear ? currentMonth : 12 }, (_, index) => index + 1), [picked.year, currentYear, currentMonth]);
  const maxDay = new Date(picked.year, picked.month, 0).getDate();
  const days = useMemo(() => Array.from({ length: picked.year === currentYear && picked.month === currentMonth ? currentDay : maxDay }, (_, index) => index + 1), [picked.year, picked.month, maxDay, currentYear, currentMonth, currentDay]);
  function update(part, nextValue) {
    setPicked((current) => {
      const next = { ...current, [part]: nextValue };
      next.day = Math.min(next.day, new Date(next.year, next.month, 0).getDate());
      if (next.year === currentYear) {
        next.month = Math.min(next.month, currentMonth);
        if (next.month === currentMonth) next.day = Math.min(next.day, currentDay);
      }
      return next;
    });
  }
  return <>
    <div className="birthday-control">
      <button className="birthday-control__value" type="button" onClick={() => setOpen(true)}>{value ? `${picked.year}年${picked.month}月${picked.day}日` : "选择生日"}</button>
      <Toggle checked={!showDate} onChange={(hidden) => onVisibilityChange(!hidden)} label="不展示生日" />
      <span>不展示</span>
    </div>
    {open && <Modal title="选择出生年月日" onClose={() => setOpen(false)} width={430} footer={<><button className="btn btn--ghost" type="button" onClick={() => setOpen(false)}>取消</button><button className="btn btn--primary" type="button" onClick={() => { onChange(`${picked.year}-${String(picked.month).padStart(2, "0")}-${String(picked.day).padStart(2, "0")}`); setOpen(false); }}>确定</button></>}>
      <div className="birthday-wheel__columns">
        <DateWheelColumn values={years} value={picked.year} label="年份" format={(item) => `${item} 年`} onSelect={(item) => update("year", item)} />
        <DateWheelColumn values={months} value={picked.month} label="月份" format={(item) => `${item} 月`} onSelect={(item) => update("month", item)} />
        <DateWheelColumn values={days} value={picked.day} label="日期" format={(item) => `${item} 日`} onSelect={(item) => update("day", item)} />
      </div>
      <div className="birthday-hide-toggle"><Toggle checked={!showDate} onChange={(hidden) => onVisibilityChange(!hidden)} label="不展示生日" /><span>不展示生日</span></div>
    </Modal>}
  </>;
}

export default function SocialProfile({ userId, onBack }) {
  const app = useApp();
  const me = useStore((state) => state.me);
  const self = Number(userId) === Number(me?.id);
  const [profile, setProfile] = useState(null);
  const [page, setPage] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([socialApi.profile(userId), socialApi.profilePosts(userId)]).then(([person, posts]) => {
      if (active) { setProfile(person); setPage(posts); }
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [userId]);

  async function follow() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await socialApi.follow(userId, !profile.user.is_following);
      setProfile((old) => ({ ...old, user: { ...old.user, is_following: result.is_following }, follower_count: old.follower_count + Number(result.is_following) - Number(old.user.is_following) }));
    } catch { toast.error("关注失败，请重试。"); }
    finally { setBusy(false); }
  }

  async function chat() {
    try { app.openRoom(await openChatWith(profile.user)); }
    catch (err) { toast.error(errorMessage(err)); }
  }

  async function more() {
    if (busy) return;
    setBusy(true);
    try {
      const next = await socialApi.profilePosts(userId, page.next_offset);
      setPage((old) => ({ ...next, results: [...old.results, ...next.results] }));
    } catch { toast.error("加载失败，请重试。"); }
    finally { setBusy(false); }
  }

  const user = self ? me : profile?.user;
  if (!profile || !page) return <section className="social-feed"><SocialHeader title={self ? "你" : "个人主页"} onBack={onBack} />{error ? <EmptyState text="个人主页暂时无法打开。" /> : <div className="social-loading"><Spinner /></div>}</section>;
  return <section className="social-feed" aria-label="个人主页">
    <SocialHeader title={self ? "你" : "个人主页"} onBack={onBack}>
      {self && <IconButton icon={Settings} label="设置" onClick={() => app.pushSocialPage({ type: "settings" })} />}
    </SocialHeader>
    <div className="social-profile">
      <div className="social-profile__identity">
        <Avatar src={user.profile?.profile_picture} name={displayName(user)} size={78} />
        <div><h2>{displayName(user)}</h2>
          {(user.profile?.gender || user.profile?.city) && <div className="social-profile__meta">{user.profile?.gender && <span aria-label={user.profile.gender === "male" ? "男" : "女"}>{GENDER_SYMBOLS[user.profile.gender]}</span>}{user.profile?.city && <><MapPin size={13} />{user.profile.city}</>}</div>}
          <p>{user.profile?.about || ""}</p>
          {self && user.profile?.show_birth_date && user.profile?.birth_date && <small className="social-profile__birthday">{user.profile.birth_date}</small>}
        </div>
      </div>
      <div className="social-stats">
        <div><strong>{profile.post_count}</strong><span>动态</span></div>
        <button type="button" onClick={() => app.pushSocialPage({ type: "connections", userId, kind: "followers" })}><strong>{profile.follower_count}</strong><span>粉丝</span></button>
        <button type="button" onClick={() => app.pushSocialPage({ type: "connections", userId, kind: "following" })}><strong>{profile.following_count}</strong><span>关注</span></button>
      </div>
      <div className="social-profile__buttons">
        {self ? <button type="button" className="btn btn--outline" onClick={() => app.pushSocialPage({ type: "edit" })}>编辑个人信息</button> : <>
          <button type="button" className={`social-follow ${profile.user.is_following ? "is-following" : ""}`} disabled={busy} onClick={follow}><UserRoundPlus size={17} />{profile.user.is_following ? "已关注" : "关注"}</button>
          <button type="button" className="btn btn--outline" onClick={chat} disabled={!profile.user.is_following}><MessageSquare size={17} />{profile.user.is_following ? "发消息" : "关注后发消息"}</button>
        </>}
      </div>
      <h3 className="social-profile__posts">动态</h3>
    </div>
    {page.results.map((post) => <PostCard key={post.id} post={post} onOpenDetail={() => app.openSocialPost(post.id)} onChange={(updated) => setPage((old) => ({ ...old, results: old.results.map((item) => item.id === updated.id ? updated : item) }))} onRemove={(id) => {
      setPage((old) => ({ ...old, results: old.results.filter((item) => item.id !== id) }));
      setProfile((old) => ({ ...old, post_count: Math.max(0, old.post_count - 1) }));
    }} />)}
    {!page.results.length && <EmptyState text="还没有发布动态" />}
    {page.has_more && <button className="social-load-more" disabled={busy} onClick={more}>加载更多动态</button>}
  </section>;
}

export function EditSocialProfile({ onBack }) {
  const me = useStore((state) => state.me);
  const [draft, setDraft] = useState(() => ({ display_name: me.profile?.display_name || "", gender: me.profile?.gender || "", birth_date: me.profile?.birth_date || "", show_birth_date: me.profile?.show_birth_date || false, city: me.profile?.city || "", about: me.profile?.about || "" }));
  const [picture, setPicture] = useState(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const set = (key, value) => setDraft((old) => ({ ...old, [key]: value }));
  useEffect(() => {
    if (!picture) return undefined;
    const url = URL.createObjectURL(picture);
    const timer = window.setTimeout(() => setPreview(url), 0);
    return () => { window.clearTimeout(timer); URL.revokeObjectURL(url); };
  }, [picture]);

  async function save(event) {
    event.preventDefault();
    if (busy || !draft.display_name.trim()) return;
    setBusy(true);
    try {
      const data = await authApi.updateProfile({ ...draft, display_name: draft.display_name.trim(), profile_picture: picture || undefined });
      dispatch({ type: "me", me: data.user });
      scheduleRoomsReload();
      toast.success("资料已保存");
      onBack();
    } catch (error) { toast.error(errorMessage(error, "保存失败，请检查资料。")); }
    finally { setBusy(false); }
  }
  return <section className="social-feed">
    <SocialHeader title="编辑个人信息" onBack={onBack} />
    <form className="social-edit" onSubmit={save}>
      <button type="button" className="social-edit__avatar" onClick={() => input.current?.click()} aria-label="更换头像">
        <Avatar src={preview || me.profile?.profile_picture} name={displayName(me)} size={94} /><span><Camera size={18} /></span>
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={(event) => {
        const file = event.target.files?.[0];
        if (file && file.size <= 5 * 1024 * 1024 && file.type.startsWith("image/")) setPicture(file);
        else if (file) toast.error("请选择不超过 5 MB 的图片。");
        event.target.value = "";
      }} />
      <label>昵称<input required maxLength={100} value={draft.display_name} onChange={(event) => set("display_name", event.target.value)} /></label>
      <label>性别<select value={draft.gender} onChange={(event) => set("gender", event.target.value)}><option value="">未设置</option><option value="male">男</option><option value="female">女</option></select></label>
      <label>出生年月日<WheelDate value={draft.birth_date} showDate={draft.show_birth_date} onChange={(value) => set("birth_date", value)} onVisibilityChange={(value) => set("show_birth_date", value)} /></label>
      <label>城市<input maxLength={100} value={draft.city} onChange={(event) => set("city", event.target.value)} placeholder="所在城市" /></label>
      <label>个性签名<textarea maxLength={139} value={draft.about} onChange={(event) => set("about", event.target.value)} placeholder="介绍一下自己" /></label>
      <button className="btn btn--primary" type="submit" disabled={busy || !draft.display_name.trim()}>{busy ? <Spinner size={18} /> : "保存"}</button>
    </form>
  </section>;
}

export function ConnectionsPage({ userId, kind, onBack }) {
  const app = useApp();
  const [page, setPage] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    socialApi.connections(userId, kind).then((result) => active && setPage(result)).catch(() => active && setFailed(true));
    return () => { active = false; };
  }, [userId, kind]);
  async function more() {
    if (busy) return;
    setBusy(true);
    try {
      const next = await socialApi.connections(userId, kind, page.next_offset);
      setPage((old) => ({ ...next, results: [...old.results, ...next.results] }));
    } catch { toast.error("加载失败，请重试。"); }
    finally { setBusy(false); }
  }
  return <section className="social-feed"><SocialHeader title={kind === "followers" ? "粉丝" : "关注"} onBack={onBack} />
    {failed && <EmptyState text="列表暂时无法加载。" />}
    {!page && !failed && <div className="social-loading"><Spinner /></div>}
    {page && !page.results.length && <EmptyState text="这里还没有人" />}
    {page?.results.map((person) => <button className="row social-person-row" key={person.id} type="button" onClick={() => app.openSocialProfile(person.id)}><Avatar src={person.profile?.profile_picture} name={displayName(person)} size={44} /><span className="row__body"><span className="row__title">{displayName(person)}</span><span className="row__subtitle">{person.profile?.about}</span></span></button>)}
    {page?.has_more && <button className="social-load-more" disabled={busy} onClick={more}>加载更多</button>}
  </section>;
}
