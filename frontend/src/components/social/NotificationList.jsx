import { useEffect, useState } from "react";
import { Bell, MessageCircle, UserRoundPlus } from "lucide-react";
import { socialApi } from "../../api/endpoints";
import { Avatar, EmptyState, Spinner } from "../common/ui";
import { useApp } from "../layout/AppContext";
import { displayName, relativeTime } from "./format";

export default function NotificationList({ onUnread }) {
  const app = useApp();
  const [page, setPage] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    async function refresh() {
      try {
        const result = await socialApi.notifications();
        if (!live) return;
        setPage((old) => ({ ...result, results: [...result.results, ...(old?.results || []).filter((item) => !result.results.some((next) => next.id === item.id) && item.id < (result.results.at(-1)?.id || 0))] }));
        setError(false);
        const ids = result.results.filter((item) => !item.is_read).map((item) => item.id);
        if (ids.length) {
          const read = await socialApi.readNotifications(ids);
          if (live) onUnread(read.unread);
        } else onUnread(result.unread);
      } catch { if (live) setError(true); }
    }
    refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("mhtalk:social-updated", refresh);
    return () => { live = false; window.clearInterval(timer); window.removeEventListener("mhtalk:social-updated", refresh); };
  }, [onUnread]);
  async function more() {
    if (busy) return;
    setBusy(true);
    try {
      const next = await socialApi.notifications(page.next_offset);
      setPage((old) => ({ ...next, results: [...old.results, ...next.results.filter((item) => !old.results.some((previous) => previous.id === item.id))] }));
      const ids = next.results.filter((item) => !item.is_read).map((item) => item.id);
      if (ids.length) onUnread((await socialApi.readNotifications(ids)).unread);
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <div className="social-notifications" aria-label="通知">
    {!page && !error && <div className="list-loading"><Spinner /></div>}
    {error && <EmptyState text="通知暂时无法加载" />}
    {page && !page.results.length && <EmptyState icon={Bell} title="暂无通知" text="新的关注与评论会显示在这里。" />}
    {page?.results.map((item) => <button type="button" className={`row social-notice ${!item.is_read ? "is-unread" : ""}`} key={item.id} onClick={() => app.openSocialProfile(item.actor.id)}>
      <Avatar src={item.actor.profile?.profile_picture} name={displayName(item.actor)} size={44} />
      <span className="row__body"><span className="row__title">{displayName(item.actor)} {item.kind === "follow" ? "关注了你" : "评论了你的动态"}</span><span className="row__subtitle">{item.kind === "comment" ? item.content : relativeTime(item.created_at)}</span>{item.kind === "comment" && <small className="row__subtitle">{relativeTime(item.created_at)}</small>}</span>
      {item.kind === "follow" ? <UserRoundPlus size={18} /> : <MessageCircle size={18} />}
      {!item.is_read && <span className="social-notice__dot" />}
    </button>)}
    {page?.has_more && <button className="social-load-more" disabled={busy} onClick={more}>加载更多</button>}
  </div>;
}
