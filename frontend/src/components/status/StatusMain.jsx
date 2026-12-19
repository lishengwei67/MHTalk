import { Camera, Pencil } from "lucide-react";
import { StatusIcon } from "../common/Icons";

/** Right-hand pane of the Status section. */
export default function StatusMain() {
  const start = (mode) => window.dispatchEvent(new CustomEvent("mhtalk:new-status", { detail: mode }));
  return (
    <section className="intro intro--status">
      <div className="intro__card">
        <span className="status-art"><StatusIcon size={72} /></span>
        <h2>分享状态</h2>
        <p>分享会在 24 小时后消失的照片、视频和文字。</p>
      </div>
      <div className="intro__actions">
        <button type="button" onClick={() => start("text")}>
          <span><Pencil size={22} /></span>
          文字状态
        </button>
        <button type="button" onClick={() => start("media")}>
          <span><Camera size={22} /></span>
          照片和视频
        </button>
      </div>
    </section>
  );
}
