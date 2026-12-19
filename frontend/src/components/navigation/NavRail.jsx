import { memo } from "react";
import { Plus, UsersRound } from "lucide-react";
import { useMediaQuery } from "../../hooks";
import { useStore } from "../../store/store";
import { Avatar } from "../common/ui";
import { ChatsIcon, StatusIcon } from "../common/Icons";

/**
 * Social, status, publish, chats, and profile navigation.
 */
function NavRail({ section, onChange }) {
  const me = useStore((state) => state.me);
  const unseenStatus = useStore((state) => state.statusFeed.some((group) => Number(group.unseen_count) > 0));
  const compact = useMediaQuery("(max-width: 900px)");
  const items = [
    { id: "social", label: "动态", icon: () => <UsersRound size={21} strokeWidth={1.8} /> },
    { id: "status", label: "状态", icon: (active) => <StatusIcon filled={active} />, dot: unseenStatus },
    { id: "create", label: "", icon: () => <Plus size={24} strokeWidth={2.5} /> },
    { id: "chats", label: "聊天", icon: (active) => <ChatsIcon filled={active} /> },
    { id: "profile", label: "你", icon: () => <Avatar src={me?.profile?.profile_picture} name={me?.profile?.display_name} size={27} /> },
  ];

  return (
    <nav className={compact ? "tabbar" : "rail"} aria-label="主导航">
      <div className={compact ? "tabbar__group" : "rail__group"}>
        {items.map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`${compact ? "tabbar__btn" : "rail__btn"} ${item.id === "create" ? "nav-create" : ""} ${active ? "is-active" : ""}`}
              onClick={() => onChange(item.id)}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              data-tooltip={compact ? undefined : item.label}
            >
              <span className={compact ? "tabbar__pill" : "rail__icon"}>{item.icon(active)}{item.dot ? <span className={compact ? "tabbar__dot" : "rail__dot"} /> : null}</span>
              <span className={compact ? "tabbar__label" : "rail__label"}>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export default memo(NavRail);
