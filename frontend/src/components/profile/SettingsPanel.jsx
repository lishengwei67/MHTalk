import { useEffect, useMemo, useState } from "react";
import { Volume2, Bell, ChevronRight, CircleHelp, KeyRound, Lock, LogOut, Palette, Search, UserX, RefreshCw } from "lucide-react";
import { useStore } from "../../store/store";
import { loadBlocked, setBlocked } from "../../store/actions";
import { getNotificationPrefs, requestDesktopPermission, setNotificationPrefs } from "../../services/notify";
import { toast } from "../../services/toast";
import { testSound } from "../../services/sounds";
import { disableBackgroundPush, enableBackgroundPush, pushSupported, syncBackgroundPush } from "../../services/push";
import { THEME_OPTIONS, getThemePref, setThemePref } from "../../services/theme";
import { contactsByUser, displayUserName } from "../../utils/messages";
import { formatPhone } from "../../utils/phone";
import { Avatar, EmptyState, Modal, PanelHeader, SearchInput, Toggle } from "../common/ui";
import { confirmAction } from "../common/dialogs";
import { useApp } from "../layout/AppContext";
import { AccountView, PrivacyView } from "./PrivacySettings";
import AppUpdateView from "./AppUpdateView";
import { APP_VERSION, takeOpenUpdate, useAppUpdate } from "../../services/appUpdate";

function SettingRow({ icon: Icon, title, subtitle, onClick, danger, dot }) {
  return (
    <button type="button" className={`settings-row ${danger ? "is-danger" : ""}`} onClick={onClick}>
      <span className="settings-row__icon">
        <Icon size={22} />
        {dot ? <span className="settings-row__dot" aria-label="New" /> : null}
      </span>
      <span className="settings-row__body">
        <span className="settings-row__title">{title}</span>
        {subtitle ? <span className="settings-row__subtitle">{subtitle}</span> : null}
      </span>
      {!danger ? <ChevronRight size={18} className="settings-row__chevron" /> : null}
    </button>
  );
}

function ToggleRow({ title, subtitle, checked, onChange, disabled }) {
  return (
    <div className={`settings-toggle ${disabled ? "is-disabled" : ""}`}>
      <span className="settings-row__body">
        <span className="settings-row__title">{title}</span>
        {subtitle ? <span className="settings-row__subtitle">{subtitle}</span> : null}
      </span>
      <Toggle checked={checked} onChange={disabled ? () => {} : onChange} label={title} />
    </div>
  );
}

function ThemeDialog({ onClose }) {
  const [value, setValue] = useState(getThemePref);
  return (
    <Modal
      title="Theme"
      onClose={onClose}
      width={400}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              setThemePref(value);
              onClose();
            }}
          >
            OK
          </button>
        </>
      }
    >
      <div className="radio-list" role="radiogroup" aria-label="Theme">
        {THEME_OPTIONS.map((option) => (
          <label key={option.value} className={`radio ${value === option.value ? "is-checked" : ""}`}>
            <input type="radio" name="theme" checked={value === option.value} onChange={() => setValue(option.value)} />
            <span className="radio__dot" />
            <span className="radio__text">
              <span>{option.label}</span>
            </span>
          </label>
        ))}
      </div>
    </Modal>
  );
}

const THEME_LABELS = Object.fromEntries(THEME_OPTIONS.map((option) => [option.value, option.label]));

function BlockedView({ onBack }) {
  const blocked = useStore((state) => state.blocked);
  const rooms = useStore((state) => state.rooms);
  const contacts = useStore((state) => state.contacts);
  const contactMap = useMemo(() => contactsByUser(contacts), [contacts]);
  useEffect(() => {
    loadBlocked();
  }, []);
  const users = blocked.map((id) => Object.values(rooms).find((room) => Number(room.otherUser?.id) === id)?.otherUser || contactMap.get(id)?.contact_user || { id, phone_number: `User #${id}` });
  return (
    <section className="panel">
      <PanelHeader title="Blocked contacts" onBack={onBack} variant="sub" />
      <div className="panel__scroll">
        <p className="info-muted info-pad">已屏蔽的用户无法再向你发送私聊消息。</p>
        {!users.length ? <EmptyState icon={UserX} text="No blocked contacts" /> : null}
        <div className="list-pad">
          {users.map((user) => (
            <div key={user.id} className="row row--static">
              <Avatar src={user.profile?.profile_picture} name={displayUserName(user, contactMap)} size={44} />
              <span className="row__body">
                <span className="row__title">{displayUserName(user, contactMap)}</span>
                <span className="row__subtitle">{formatPhone(user.phone_number)}</span>
              </span>
              <button type="button" className="btn btn--ghost" onClick={() => setBlocked(user.id, false)}>Unblock</button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Settings (WhatsApp Web style list). */
export default function SettingsPanel({ onBack }) {
  const app = useApp();
  const blockedCount = useStore((state) => state.blocked.length);
  // Opened from the "new version" toast → straight to App update.
  const [view, setView] = useState(() => (takeOpenUpdate() ? "update" : "main"));
  const appUpdate = useAppUpdate();
  useEffect(() => {
    const open = () => {
      takeOpenUpdate();
      setView("update");
    };
    window.addEventListener("mhtalk:open-update", open);
    return () => window.removeEventListener("mhtalk:open-update", open);
  }, []);
  const [prefs, setPrefs] = useState(getNotificationPrefs);
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState(null);
  const [themePref, setThemePrefState] = useState(getThemePref);
  const [pushBusy, setPushBusy] = useState(false);


  const update = (patch) => setPrefs(setNotificationPrefs(patch));

  const onBackgroundPush = async (value) => {
    setPushBusy(true);
    try {
      if (value) {
        await enableBackgroundPush();
        toast.success("Background notifications are on.");
      } else {
        await disableBackgroundPush();
      }
      setPrefs(getNotificationPrefs());
    } catch (error) {
      toast.error(error.message);
      setPrefs(setNotificationPrefs({ backgroundPush: false }));
    } finally {
      setPushBusy(false);
    }
  };

  if (view === "blocked") return <BlockedView onBack={() => setView("privacy")} />;

  if (view === "privacy") {
    return (
      <PrivacyView
        onBack={() => setView("main")}
        blockedCount={blockedCount}
        onOpenBlocked={() => setView("blocked")}
        onOpenStatus={() => app.setSection("status")}
      />
    );
  }

  if (view === "account") return <AccountView onBack={() => setView("main")} />;

  if (view === "notifications") {
    return (
      <section className="panel">
        <PanelHeader title="Notifications" onBack={() => setView("main")} variant="sub" />
        <div className="panel__scroll">
          <ToggleRow title="Sounds" subtitle="Play a sound for incoming messages" checked={prefs.sound} onChange={(value) => update({ sound: value })} />
          <div className="settings-test-sound">
            <button
              type="button"
              className="btn btn--outline"
              onClick={async () => {
                const ok = await testSound();
                if (!ok) toast.error("This browser blocked the sound. Check that the tab / site isn't muted.");
              }}
            >
              <Volume2 size={18} /> Test sound
            </button>
            <span>No sound? Right-click the MHTalk tab → <b>Unmute site</b>, and in the address bar → site settings → <b>Sound: Allow</b>.</span>
          </div>
          <ToggleRow
            title="Desktop notifications"
            subtitle="Show notifications when MHTalk is in the background"
            checked={prefs.desktop}
            onChange={async (value) => {
              if (value) {
                const permission = await requestDesktopPermission();
                if (permission !== "granted") {
                  toast.error("Notifications are blocked by your browser for this site.");
                  return;
                }
              }
              update({ desktop: value });
            }}
          />
          <ToggleRow
            title="Background notifications"
            subtitle={pushSupported() ? "关闭应用后仍可收到消息和社交通知" : "Not supported by this browser"}
            checked={Boolean(prefs.backgroundPush)}
            disabled={pushBusy || !pushSupported()}
            onChange={onBackgroundPush}
          />
          <ToggleRow
            title="Show previews"
            subtitle="Display message text in notifications"
            checked={prefs.preview}
            onChange={(value) => {
              update({ preview: value });
              syncBackgroundPush();
            }}
          />
        </div>
      </section>
    );
  }

  if (view === "update") {
    return <AppUpdateView onBack={() => setView("main")} />;
  }

  const rows = [
    { key: "account", icon: KeyRound, title: "Account", subtitle: "Phone number, delete account", onClick: () => setView("account") },
    { key: "privacy", icon: Lock, title: "Privacy", subtitle: "Last seen, profile photo, read receipts, blocked contacts", onClick: () => setView("privacy") },
    { key: "theme", icon: Palette, title: "Theme", subtitle: THEME_LABELS[themePref], onClick: () => setModal("theme") },
    { key: "notifications", icon: Bell, title: "Notifications", subtitle: "Message sounds, desktop alerts", onClick: () => setView("notifications") },
    {
      key: "update",
      icon: RefreshCw,
      title: "App update",
      subtitle: appUpdate.available ? "New version available — see what's new" : `Version ${APP_VERSION} · up to date`,
      dot: appUpdate.available,
      onClick: () => setView("update"),
    },
    { key: "help", icon: CircleHelp, title: "Help", subtitle: "About MHTalk", onClick: () => setModal("help") },
  ].filter((row) => row && (!query || `${row.title} ${row.subtitle}`.toLowerCase().includes(query.toLowerCase())));

  return (
    <section className="panel settings-panel">
      <PanelHeader title="Settings" onBack={onBack} variant="sub" />
      <SearchInput value={query} onChange={setQuery} placeholder="Search settings" />
      <div className="panel__scroll">
        {rows.map((row) => (
          <SettingRow key={row.key} icon={row.icon} title={row.title} subtitle={row.subtitle} dot={row.dot} onClick={row.onClick} />
        ))}
        {!rows.length ? <EmptyState icon={Search} text="No settings found" /> : null}
        <SettingRow
          icon={LogOut}
          title="Log out"
          danger
          onClick={() => confirmAction({ title: "Log out?", message: "You can log back in with your phone number and password.", confirmLabel: "Log out", danger: true, onConfirm: app.onLogout })}
        />
      </div>

      {modal === "theme" ? <ThemeDialog onClose={() => { setModal(null); setThemePrefState(getThemePref()); }} /> : null}
      {modal === "help" ? (
        <Modal title="MHTalk" onClose={() => setModal(null)} width={420}>
          <p className="modal__text">
            MHTalk is a real-time messaging app built with Django Channels and React. Messages, receipts, typing, presence,
            状态和社交通知会在打开应用时同步。
          </p>
        </Modal>
      ) : null}
    </section>
  );
}
