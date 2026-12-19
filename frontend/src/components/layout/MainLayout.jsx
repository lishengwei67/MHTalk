import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { useMediaQuery } from "../../hooks";
import { realtime } from "../../services/realtime";
import { setTitleBadge } from "../../services/notify";
import { consumeLaunchRoom } from "../../services/pwa";
import { loadMessages, loadStatus, markRoomRead, setActiveRoom } from "../../store/actions";
import { getState, useStore } from "../../store/store";
import NavRail from "../navigation/NavRail";
import ChatListPanel from "../chat-list/ChatListPanel";
import ArchivedPanel from "../chat-list/ArchivedPanel";
import StarredPanel from "../chat-list/StarredPanel";
import Conversation from "../conversation/Conversation";
import SearchMessages from "../info/SearchMessages";
import { AppContext } from "./AppContext";
import IntroPane from "./IntroPane";
import ProfileOverlays from "../status/ProfileOverlays";
import UpdatePrompt from "../common/UpdatePrompt";
import ShareReceiver from "../common/ShareReceiver";
import { Spinner } from "../common/ui";

// Less-used screens load on demand to keep the first download small.
const StatusPanel = lazy(() => import("../status/StatusPanel"));
const StatusMain = lazy(() => import("../status/StatusMain"));
const AssistantPanel = lazy(() => import("../assistant/AssistantPanel"));
const AssistantChat = lazy(() => import("../assistant/AssistantChat"));
const AllMediaDialog = lazy(() => import("../media/AllMediaDialog"));
const ContactsPanel = lazy(() => import("../contacts/ContactsPanel"));
const SettingsPanel = lazy(() => import("../profile/SettingsPanel"));
const MessageInfo = lazy(() => import("../info/MessageInfo"));
const SharedMedia = lazy(() => import("../info/SharedMedia"));
const SocialFeed = lazy(() => import("../social/SocialFeed"));
const SocialCreatePage = lazy(() => import("../social/SocialFeed").then((module) => ({ default: module.SocialCreatePage })));
const SocialPostDetail = lazy(() => import("../social/SocialFeed").then((module) => ({ default: module.SocialPostDetailPage })));
const SocialProfile = lazy(() => import("../social/SocialProfile"));
const EditSocialProfile = lazy(() => import("../social/SocialProfile").then((module) => ({ default: module.EditSocialProfile })));
const ConnectionsPage = lazy(() => import("../social/SocialProfile").then((module) => ({ default: module.ConnectionsPage })));

const fallback = <div className="panel panel--loading"><Spinner /></div>;

const PANELS = {
  archived: ArchivedPanel,
  newChat: ContactsPanel,
  starred: StarredPanel,
};

const SECTION_PANELS = {
  chats: ChatListPanel,
  status: StatusPanel,
  contacts: ContactsPanel,
  ai: AssistantPanel,
  aiChat: ChatListPanel, // MHTalk AI opened from the chat list
};

const DRAWERS = {
  messageInfo: MessageInfo,
  search: SearchMessages,
  media: SharedMedia,
};

export default function MainLayout({ onLogout }) {
  const [section, setSectionState] = useState("chats");
  const [stack, setStack] = useState([]);
  const [socialStack, setSocialStack] = useState([]);
  const me = useStore((state) => state.me);
  const pushSocialPage = useCallback((page) => setSocialStack((current) => {
    const last = current.at(-1);
    return last?.type === page.type && last?.userId === page.userId && last?.kind === page.kind ? current : [...current, page];
  }), []);
  const popSocialPage = useCallback(() => setSocialStack((current) => current.slice(0, -1)), []);
  const openSocialProfile = useCallback((userId) => userId && pushSocialPage({ type: "profile", userId }), [pushSocialPage]);
  const openSocialPost = useCallback((postId) => postId && pushSocialPage({ type: "post", postId }), [pushSocialPage]);
  const [drawer, setDrawer] = useState(null);
  const [mediaOpen, setMediaOpen] = useState(false);
  const activeRoomId = useStore((state) => state.activeRoomId);
  const activeExists = useStore((state) => Boolean(state.activeRoomId && state.rooms[state.activeRoomId] && !state.rooms[state.activeRoomId].isGroup));
  const totalUnread = useStore((state) => Object.values(state.rooms).filter((room) => !room.isArchived && !room.isGroup && room.unread > 0).length);
  const compact = useMediaQuery("(max-width: 900px)");

  useEffect(() => setTitleBadge(totalUnread), [totalUnread]);

  // Opening the panel that is already on top replaces it (no stacked copies
  // when a button is clicked several times).
  const pushPanel = useCallback(
    (name, props = {}) =>
      setStack((current) => {
        const top = current[current.length - 1];
        return top?.name === name ? [...current.slice(0, -1), { name, props }] : [...current, { name, props }];
      }),
    [],
  );
  const popPanel = useCallback(() => setStack((current) => current.slice(0, -1)), []);
  const resetPanels = useCallback(() => setStack([]), []);
  const openDrawer = useCallback((type, payload = {}) => {
    if (type === "contact") {
      setDrawer(null);
      openSocialProfile(getState().rooms[payload.roomId]?.otherUser?.id);
      return;
    }
    setDrawer({ type, payload });
  }, [openSocialProfile]);
  const closeDrawer = useCallback(() => setDrawer(null), []);

  const setSection = useCallback((next) => {
    setSectionState(next);
    setStack([]);
    setSocialStack([]);
    setDrawer(null);
    if (next === "status") loadStatus();
  }, []);

  // MHTalk AI from the chat list: the list stays, the AI chat opens beside it.
  const openAssistant = useCallback(() => {
    setActiveRoom(null);
    realtime.openRoom(null);
    setDrawer(null);
    setStack([]);
    setSectionState("aiChat");
    setSocialStack([]);
  }, []);

  const openRoom = useCallback(
    (roomId) => {
      if (!roomId || getState().rooms[roomId]?.isGroup) return;
      setSocialStack([]);
      const state = getState();
      setActiveRoom(roomId);
      realtime.openRoom(roomId);
      if (!state.messages[roomId]?.loaded) loadMessages(roomId);
      markRoomRead(roomId, { immediate: true });
      setDrawer((current) => (current && current.payload?.roomId === roomId ? current : null));
      if (!["chats"].includes(section)) setSectionState("chats");
      setStack((current) => current.filter((panel) => panel.name === "archived"));
    },
    [section],
  );

  const closeRoom = useCallback(() => {
    setActiveRoom(null);
    realtime.openRoom(null);
    setDrawer(null);
  }, []);

  // "What's new" on the update toast → Settings → App update.
  useEffect(() => {
    const handler = () => setSection("settings");
    window.addEventListener("mhtalk:open-update", handler);
    return () => window.removeEventListener("mhtalk:open-update", handler);
  }, [setSection]);

  // Desktop notifications deep-link into a chat.
  useEffect(() => {
    const handler = (event) => openRoom(Number(event.detail));
    window.addEventListener("mhtalk:open-room", handler);
    return () => window.removeEventListener("mhtalk:open-room", handler);
  }, [openRoom]);

  // Opened from a push notification (/?room=12): jump straight into that chat.
  useEffect(() => {
    const roomId = consumeLaunchRoom();
    // Deferred so the listener above is attached (and survives StrictMode re-runs).
    if (roomId) window.setTimeout(() => window.dispatchEvent(new CustomEvent("mhtalk:open-room", { detail: roomId })), 0);
  }, []);

  // Mark the open chat read again when the tab becomes visible.
  useEffect(() => {
    const onVisible = () => {
      const roomId = getState().activeRoomId;
      if (document.visibilityState === "visible" && roomId && getState().rooms[roomId]?.unread) markRoomRead(roomId);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  // Ctrl+Alt+N new chat, Escape closes the drawer / chat.
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && socialStack.length) popSocialPage();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [socialStack.length, popSocialPage]);

  const openMedia = useCallback(() => setMediaOpen(true), []);

  const app = useMemo(
    () => ({ openRoom, closeRoom, openAssistant, setSection, pushPanel, popPanel, resetPanels, openDrawer, closeDrawer, openMedia, onLogout, section, compact, openSocialProfile, openSocialPost, pushSocialPage, popSocialPage }),
    [openRoom, closeRoom, openAssistant, setSection, pushPanel, popPanel, resetPanels, openDrawer, closeDrawer, openMedia, onLogout, section, compact, openSocialProfile, openSocialPost, pushSocialPage, popSocialPage],
  );

  const SectionPanel = SECTION_PANELS[section] || ChatListPanel;
  const top = stack[stack.length - 1];
  const OverlayPanel = top ? PANELS[top.name] : null;
  const Drawer = drawer ? DRAWERS[drawer.type] : null;

  const showChat = section === "chats" && activeRoomId && activeExists;
  let main;
  const socialPage = socialStack.at(-1);
  const socialMode = Boolean(socialPage || ["social", "create", "profile", "settings"].includes(section));
  if (socialPage?.type === "profile") main = <SocialProfile key={`profile-${socialPage.userId}`} userId={socialPage.userId} onBack={popSocialPage} />;
  else if (socialPage?.type === "connections") main = <ConnectionsPage key={`${socialPage.userId}-${socialPage.kind}`} {...socialPage} onBack={popSocialPage} />;
  else if (socialPage?.type === "post") main = <SocialPostDetail key={`post-${socialPage.postId}`} postId={socialPage.postId} onBack={popSocialPage} />;
  else if (socialPage?.type === "edit") main = <EditSocialProfile onBack={popSocialPage} />;
  else if (socialPage?.type === "settings" || section === "settings") main = <div className="social-settings"><SettingsPanel onBack={socialPage ? popSocialPage : () => setSection("profile")} /></div>;
  else if (section === "profile") main = <SocialProfile key={`self-${me.id}`} userId={me.id} />;
  else if (section === "social") main = <SocialFeed />;
  else if (section === "create") main = <SocialCreatePage onBack={() => setSection("social")} />;
  else if (section === "status") main = <StatusMain />;
  else if (section === "ai" || section === "aiChat") main = <AssistantChat />;
  else if (showChat) main = <Conversation key={activeRoomId} roomId={activeRoomId} />;
  else
    main = (
      <IntroPane
        onNewChat={() => { setSectionState("chats"); setStack([{ name: "newChat", props: {} }]); }}
        onNewContact={() => setSection("contacts")}
      />
    );

  // Phones show one pane: a panel opened from inside a chat (e.g. "Add to
  // contacts") brings the side pane forward; closing it returns to the chat.
  const panelOnTop = Boolean(top && top.name !== "archived");
  const mobileShowsMain = compact && !socialMode && (showChat || section === "ai" || section === "aiChat") && !panelOnTop;

  return (
    <AppContext.Provider value={app}>
        <div className={`app ${drawer ? "has-drawer" : ""} ${mobileShowsMain ? "is-mobile-main" : ""} ${socialMode ? "section-social" : ""}`}>
          <NavRail section={section === "aiChat" ? "chats" : section} onChange={setSection} />
          <aside className="sidebar">
            <div className="sidebar__stack">
              <Suspense fallback={fallback}><SectionPanel key={section === "aiChat" ? "chats" : section} /></Suspense>
              {OverlayPanel ? (
                <div className="sidebar__overlay" key={`${top.name}-${stack.length}`}>
                  <Suspense fallback={fallback}><OverlayPanel {...top.props} /></Suspense>
                </div>
              ) : null}
            </div>
          </aside>
          <main className="main"><Suspense fallback={fallback}>{main}</Suspense></main>
          {Drawer && showChat && !socialMode ? (
            <aside className="drawer" key={drawer.type}>
              <Suspense fallback={fallback}><Drawer {...drawer.payload} /></Suspense>
            </aside>
          ) : null}
        </div>
        {mediaOpen ? (
          <Suspense fallback={null}>
            <AllMediaDialog onClose={() => setMediaOpen(false)} onOpenRoom={openRoom} />
          </Suspense>
        ) : null}
        <ProfileOverlays />
        <UpdatePrompt />
        <ShareReceiver />
    </AppContext.Provider>
  );
}
