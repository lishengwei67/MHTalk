import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, CircleDashed, Crop, Palette, Send, Smile, Type, X } from "lucide-react";
import { errorMessage } from "../../api/client";
import { statusApi } from "../../api/endpoints";
import { useObjectUrl } from "../../hooks";
import { loadStatus } from "../../store/actions";
import { useStore } from "../../store/store";
import { toast } from "../../services/toast";
import { IconButton, Modal, Spinner } from "../common/ui";
import EmojiPicker from "../conversation/EmojiPicker";
import ImageEditor from "../media/ImageEditor";
import { getStatusPrivacy, setStatusPrivacy, STATUS_COLORS } from "./statusPrefs";
import StatusPrivacyEditor from "./StatusPrivacyEditor";
import VideoTrimmer from "../media/VideoTrimmer";
import { useTrimLoop } from "../media/useTrimLoop";

const FONTS = ["inherit", "Georgia, serif", "'Courier New', monospace", "'Trebuchet MS', sans-serif"];
const LABELS = { CONTACTS: "关注好友", CONTACTS_EXCEPT: "部分关注好友", ONLY_SHARE_WITH: "指定关注好友", EVERYONE: "所有人", MUTUALS: "互关好友" };

/** Create a text, photo or video status (24h). */
export default function StatusComposer({ initialFile, mode = "text", onClose }) {
  const me = useStore((state) => state.me);
  const [file, setFile] = useState(initialFile || null);
  const [editing, setEditing] = useState(false);
  const [captionEmoji, setCaptionEmoji] = useState(false);
  const captionEmojiRef = useRef(null);
  const [text, setText] = useState("");
  const [caption, setCaption] = useState("");
  const [color, setColor] = useState(STATUS_COLORS[0]);
  const [font, setFont] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const emojiRef = useRef(null);
  const url = useObjectUrl(file);
  const [privacy, setPrivacy] = useState(() => getStatusPrivacy(me.id));
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const isText = mode === "text" && !file;
  const isVideo = file?.type.startsWith("video/");
  // Video: pick the part to post (WhatsApp keeps status videos to 60 s).
  const videoRef = useRef(null);
  const [duration, setDuration] = useState(0);
  const [trim, setTrim] = useState(null);
  const loopTrim = useMemo(() => (trim ? { start: trim.start, end: trim.end } : null), [trim]);
  useTrimLoop(videoRef, loopTrim);
  const trimmed = Boolean(trim && duration && (trim.start > 0.05 || trim.end < duration - 0.05));

  const audienceLabel =
    privacy.visibility === "ONLY_SHARE_WITH"
      ? `${privacy.users.length} included`
      : privacy.visibility === "CONTACTS_EXCEPT"
        ? `${privacy.users.length} excluded`
        : LABELS[privacy.visibility];

  async function publish() {
    if (isText && !text.trim()) {
      toast.error("请先填写状态内容。");
      return;
    }
    if (privacy.visibility === "ONLY_SHARE_WITH" && !privacy.users.length) {
      toast.error("请先选择状态可见对象。");
      return;
    }
    setBusy(true);
    try {
      await statusApi.upload(
        {
          status_type: isText ? "TEXT" : isVideo ? "VIDEO" : "IMAGE",
          content: isText ? text.trim() : caption.trim(),
          media: isText ? undefined : file,
          background_color: color,
          text_color: "#FFFFFF",
          visibility: privacy.visibility,
          trim_start: isVideo && trimmed ? trim.start.toFixed(2) : undefined,
          trim_end: isVideo && trimmed ? trim.end.toFixed(2) : undefined,
          users: ["CONTACTS_EXCEPT", "ONLY_SHARE_WITH"].includes(privacy.visibility) ? privacy.users : undefined,
        },
        (event) => event.total && setProgress(Math.round((event.loaded / event.total) * 100)),
      );
      await loadStatus();
      toast.success("状态已发布");
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, "状态发布失败。"));
      setBusy(false);
    }
  }

  if (editing && file && !isVideo) {
    return createPortal(
      <div className="status-composer status-composer--editing" role="dialog" aria-label="编辑图片">
        <ImageEditor
          file={file}
          url={url}
          onCancel={() => setEditing(false)}
          onApply={(edited) => {
            setFile(edited);
            setEditing(false);
          }}
        />
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div className={`status-composer ${isText ? "" : "status-composer--media"}`} style={isText ? { background: color } : undefined} role="dialog" aria-label="发布状态">
      <div className="status-composer__top">
        <IconButton icon={X} label="关闭" onClick={onClose} />
        {isText ? (
          <div className="status-composer__tools">
            <span ref={emojiRef}><IconButton icon={Smile} label="表情" onClick={() => setEmojiOpen((value) => !value)} /></span>
            <IconButton icon={Type} label="切换字体" onClick={() => setFont((value) => (value + 1) % FONTS.length)} />
            <IconButton icon={Palette} label="切换颜色" onClick={() => setColor(STATUS_COLORS[(STATUS_COLORS.indexOf(color) + 1) % STATUS_COLORS.length])} />
          </div>
        ) : file && !isVideo ? (
          <div className="status-composer__tools">
            <IconButton icon={Crop} label="裁剪、旋转和涂鸦" onClick={() => setEditing(true)} />
          </div>
        ) : null}
      </div>
      {isVideo && duration ? (
        <VideoTrimmer url={url} duration={duration} value={trim} onChange={setTrim} maxLength={60} sizeBytes={file.size} />
      ) : null}
      <div className="status-composer__stage">
        {isText ? (
          <textarea
            className="status-composer__text"
            style={{ fontFamily: FONTS[font] }}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="此刻的想法…"
            maxLength={700}
            autoFocus
          />
        ) : file ? (
          isVideo ? (
            <video
              ref={videoRef}
              src={url}
              controls
              playsInline
              autoPlay
              onLoadedMetadata={(event) => {
                const total = event.currentTarget.duration;
                if (!Number.isFinite(total)) return;
                setDuration(total);
                setTrim({ start: 0, end: Math.min(total, 60) });
              }}
            />
          ) : (
            <img src={url} alt="Status preview" />
          )
        ) : null}
        {emojiOpen ? <EmojiPicker className="emoji-picker--status" ignoreRefs={[emojiRef]} onClose={() => setEmojiOpen(false)} onPick={(emoji) => setText((value) => value + emoji)} /> : null}
      </div>
      <div className="status-composer__bottom">
        {!isText ? (
          <div className="status-composer__caption">
            <span ref={captionEmojiRef}>
              <IconButton icon={Smile} label="表情" onClick={() => setCaptionEmoji((value) => !value)} />
            </span>
            <input
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && !busy && publish()}
              placeholder="添加说明"
              maxLength={700}
              autoFocus
            />
            {captionEmoji ? (
              <EmojiPicker
                className="emoji-picker--caption"
                ignoreRefs={[captionEmojiRef]}
                onClose={() => setCaptionEmoji(false)}
                onPick={(emoji) => setCaption((value) => value + emoji)}
              />
            ) : null}
          </div>
        ) : (
          <span className="status-composer__count">{700 - text.length}</span>
        )}
        <div className="status-composer__send-row">
          <button type="button" className="status-composer__audience" onClick={() => setPrivacyOpen(true)} title="Choose who can see this status">
            <CircleDashed size={16} />
            <span>Status ({audienceLabel})</span>
            <ChevronRight size={15} />
          </button>
          <button type="button" className="fab status-composer__send" onClick={publish} disabled={busy} aria-label="发布状态">
            {busy ? <span className="fab__progress">{progress ? `${progress}%` : <Spinner size={18} className="spinner--dark" />}</span> : <Send size={22} />}
          </button>
        </div>
      </div>
      {privacyOpen ? (
        <Modal
          title="Choose audience"
          className="status-privacy-modal"
          onClose={() => setPrivacyOpen(false)}
          footer={<button type="button" className="btn btn--primary" onClick={() => setPrivacyOpen(false)}>完成</button>}
        >
          <StatusPrivacyEditor
            value={privacy}
            onChange={(next) => {
              // Like WhatsApp: the choice also becomes the default for next time.
              setPrivacy(next);
              setStatusPrivacy(me.id, next);
            }}
          />
        </Modal>
      ) : null}
    </div>,
    document.body,
  );
}
