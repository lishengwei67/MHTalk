import { useEffect, useState } from "react";
import { MessageSquare } from "lucide-react";
import { socialApi } from "../../api/endpoints";
import { useStore } from "../../store/store";
import { useDebouncedValue } from "../../hooks";
import { Avatar, EmptyState, IconButton, PanelHeader, SearchInput, Spinner } from "../common/ui";
import { useApp } from "../layout/AppContext";
import { displayName } from "../social/format";
import { openChatWith } from "../../store/actions";
import { toast } from "../../services/toast";

export default function ContactsPanel({ newChat = false }) {
  const app = useApp();
  const me = useStore((state) => state.me);
  const [mode, setMode] = useState("following");
  const [query, setQuery] = useState("");
  const term = useDebouncedValue(query.trim(), 250);
  const [page, setPage] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const discover = mode === "discover" || Boolean(term);

  useEffect(() => {
    let active = true;
    const request = discover ? socialApi.people(term) : socialApi.connections(me.id, "following");
    request.then((result) => { if (active) { setPage(result); setFailed(false); } }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [discover, term, me.id]);

  async function more() {
    if (busy) return;
    setBusy(true);
    try {
      const next = discover ? await socialApi.people(term, page.next_offset) : await socialApi.connections(me.id, "following", page.next_offset);
      setPage((old) => ({ ...next, results: [...old.results, ...next.results] }));
    } catch { toast.error("加载失败，请重试。"); }
    finally { setBusy(false); }
  }
  return <section className="panel">
    <PanelHeader title={newChat ? "新聊天" : "联系人"} onBack={newChat ? app.popPanel : undefined} variant={newChat ? "sub" : undefined} />
    <SearchInput value={query} onChange={setQuery} placeholder="搜索用户昵称" />
    <div className="chips" role="tablist" aria-label="联系人"><button type="button" className={`chip ${!discover ? "is-active" : ""}`} onClick={() => { setQuery(""); setMode("following"); }}>关注</button><button type="button" className={`chip ${discover ? "is-active" : ""}`} onClick={() => setMode("discover")}>发现用户</button></div>
    <div className="panel__scroll">
      {!page && !failed && <div className="list-loading"><Spinner /></div>}
      {failed && <EmptyState text="用户列表暂时无法加载" />}
      {page?.results.map((user) => <div key={user.id} className="row">
        <button type="button" className="social-author" onClick={() => app.openSocialProfile(user.id)}><Avatar src={user.profile?.profile_picture} name={displayName(user)} size={44} /><span><strong>{displayName(user)}</strong><small>{user.profile?.about}</small></span></button>
        {user.is_following && <IconButton className="social-contact-chat" icon={MessageSquare} label="发消息" onClick={async () => { try { app.openRoom(await openChatWith(user)); } catch { toast.error("暂时无法发起聊天"); } }} />}
      </div>)}
      {page && !page.results.length && <EmptyState text={discover ? "没有找到用户" : "还没有关注任何用户"}>{!discover && <button className="btn btn--primary" onClick={() => setMode("discover")}>发现用户</button>}</EmptyState>}
      {page?.has_more && <button className="social-load-more" onClick={more} disabled={busy}>加载更多</button>}
    </div>
  </section>;
}
