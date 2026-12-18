/** Date/time and number formatting matching WhatsApp Web conventions. */

const DAY = 24 * 60 * 60 * 1000;

function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfDay(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function clockTime(value) {
  const date = toDate(value);
  if (!date) return "";
  return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/** Chat list timestamp: time today, "Yesterday", weekday this week, else date. */
export function listTime(value) {
  const date = toDate(value);
  if (!date) return "";
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / DAY);
  if (days <= 0) return clockTime(date);
  if (days === 1) return "昨天";
  if (days < 7) return date.toLocaleDateString("zh-CN", { weekday: "long" });
  return date.toLocaleDateString("zh-CN");
}

/** Separator label between days in a conversation. */
export function dayLabel(value) {
  const date = toDate(value);
  if (!date) return "";
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / DAY);
  if (days <= 0) return "今天";
  if (days === 1) return "昨天";
  if (days < 7) return date.toLocaleDateString("zh-CN", { weekday: "long" });
  return date.toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" });
}

export function sameDay(a, b) {
  const x = toDate(a);
  const y = toDate(b);
  return Boolean(x && y && x.toDateString() === y.toDateString());
}

/** "last seen today at 4:05 PM" */
export function lastSeenLabel(value) {
  const date = toDate(value);
  if (!date) return "";
  if (Date.now() - date.getTime() < 60 * 1000) return "刚刚上线";
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / DAY);
  const time = clockTime(date);
  if (days <= 0) return `今天 ${time} 上线`;
  if (days === 1) return `昨天 ${time} 上线`;
  return `${date.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" })} ${time} 上线`;
}

/** "Today at 4:05 PM" for detail panels. */
export function detailTime(value) {
  const date = toDate(value);
  if (!date) return "";
  const age = Date.now() - date.getTime();
  if (age < 60 * 1000) return "刚刚";
  if (age < 60 * 60 * 1000) return `${Math.floor(age / 60000)} 分钟前`;
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / DAY);
  const time = clockTime(date);
  if (days <= 0) return `今天 ${time}`;
  if (days === 1) return `昨天 ${time}`;
  return `${date.toLocaleDateString("zh-CN", { year: "numeric", month: "short", day: "numeric" })} ${time}`;
}

export function duration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function fileSize(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} kB`;
  if (value < 1024 * 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`;
  return `${(value / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

export function initials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  const first = parts[0][0] || "";
  const second = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + second).toUpperCase();
}
