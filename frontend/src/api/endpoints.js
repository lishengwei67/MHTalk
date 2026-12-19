import api, { asList } from "./client";

/**
 * Every backend call used by the UI lives here, grouped by feature, so
 * components never build URLs themselves. Paths match the Django URLConfs
 * under /api/accounts, /api/chat, /api/status and /api/social.
 */

const form = (fields) => {
  const data = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) value.forEach((item) => data.append(key, item));
    else data.append(key, value);
  });
  return data;
};

export const authApi = {
  login: (phone_number, password) =>
    api.post("accounts/login/", { phone_number, password }).then((r) => r.data),
  register: (payload) => api.post("accounts/register/", payload).then((r) => r.data),
  // Revokes the HttpOnly refresh cookie on the server and deletes it.
  logout: () => api.post("accounts/logout/", {}),
  me: () => api.get("accounts/me/").then((r) => r.data),
  updateProfile: (fields) =>
    api.patch("accounts/profile/update/", form(fields)).then((r) => r.data),
  privacy: () => api.get("accounts/privacy/").then((r) => r.data),
  updatePrivacy: (fields) => api.patch("accounts/privacy/", fields).then((r) => r.data),
  deleteAccount: (phone_number, password) =>
    api.post("accounts/delete/", { phone_number, password }).then((r) => r.data),
};

export const contactsApi = {
  list: () => api.get("accounts/contacts/").then((r) => asList(r.data)),

};

export const chatApi = {
  recentGifs: () => api.get("chat/gifs/recent/").then((r) => r.data.results || []),
  recentStickers: () => api.get("chat/stickers/recent/").then((r) => r.data.results || []),
  gifs: (q = "", offset = 0) => api.get("chat/gifs/", { params: { q, offset } }).then((r) => r.data),
  rooms: () => api.get("chat/rooms/", { params: { archived: "all" } }).then((r) => asList(r.data)),
  roomInfo: (roomId) => api.get(`chat/rooms/${roomId}/info/`).then((r) => r.data),
  openPrivate: (userId) => api.post("chat/rooms/private/", { user_id: userId }).then((r) => r.data),
  archive: (roomId, isArchived) => api.post("chat/rooms/archive/", { room: roomId, is_archived: isArchived }),
  archiveMany: (roomIds, isArchived) =>
    api.post("chat/rooms/archive/", { rooms: roomIds, is_archived: isArchived }),
  pin: (roomId, isPinned) => api.post("chat/rooms/pin/", { room: roomId, is_pinned: isPinned }),
  mute: (roomId, duration) => api.post("chat/rooms/mute/", { room: roomId, duration }).then((r) => r.data),
  markRead: (roomId) => api.post(`chat/rooms/${roomId}/read/`).then((r) => r.data),
  markAllRead: () => api.post("chat/rooms/read-all/").then((r) => r.data),
  clear: (roomId) => api.post(`chat/rooms/${roomId}/clear/`),
  deleteForMe: (roomId) => api.delete(`chat/rooms/${roomId}/delete/`),
  pinned: (roomId) => api.get(`chat/rooms/${roomId}/pinned/`).then((r) => asList(r.data)),
  allMedia: (kind) => api.get("chat/media/", { params: { kind } }).then((r) => r.data),
  sharedMedia: (roomId, kind) =>
    api.get(`chat/rooms/${roomId}/media/`, { params: { kind } }).then((r) => r.data),
  setDisappearing: (roomId, seconds) => api.post(`chat/rooms/${roomId}/disappearing/`, { seconds }).then((r) => r.data),
  linkPreview: (url, config) => api.get("chat/link-preview/", { params: { url }, ...config }).then((r) => r.data.preview),
  block: (userId) => api.post("chat/users/block/", { user: userId }),
  unblock: (userId) => api.post("chat/users/unblock/", { user: userId }),
  blocked: () => api.get("chat/users/blocked/").then((r) => asList(r.data)),
};

export const messageApi = {
  list: (roomId, { before, limit = 60 } = {}) =>
    api.get(`chat/rooms/${roomId}/messages/`, { params: { before, limit } }).then((r) => asList(r.data)),
  // Cursor pagination: { items, hasMore, cursor } (cursor = older page).
  page: (roomId, { cursor, before, limit = 60 } = {}) =>
    api.get(`chat/rooms/${roomId}/messages/`, { params: cursor ? { cursor, limit } : { before, limit } }).then((r) => ({
      items: asList(r.data),
      hasMore: r.headers["x-has-more"] ? r.headers["x-has-more"] === "true" : asList(r.data).length >= limit,
      cursor: r.headers["x-next-cursor"] || null,
    })),
  send: ({ room, content, reply_to, client_message_id, message_type = "TEXT", mentions, link_preview, status_id }) =>
    api
      .post("chat/messages/", { room, content, reply_to, client_message_id, message_type, mentions: mentions?.length ? mentions : undefined, link_preview, status_id })
      .then((r) => r.data.data),
  upload: ({ room, file, message_type, content, reply_to, client_message_id, view_once, mentions, status_id, trim_start, trim_end }, onUploadProgress) =>
    api
      .post(
        "chat/messages/upload/",
        form({
          room,
          file,
          message_type,
          content,
          reply_to,
          client_message_id,
          view_once: view_once ? "true" : undefined,
          mentions: mentions?.length ? mentions.join(",") : undefined,
          status_id,
          trim_start,
          trim_end,
        }),
        { onUploadProgress },
      )
      .then((r) => r.data.data),
  liveLocation: (id, body) => api.post(`chat/messages/${id}/live-location/`, body).then((r) => r.data),
  vote: (id, optionIds) => api.post(`chat/messages/${id}/poll/vote/`, { option_ids: optionIds }).then((r) => r.data),
  /** View once media is only served once, with the JWT: fetch it as a blob. */
  openViewOnce: (id) => api.get(`chat/messages/${id}/view-once/`, { responseType: "blob" }).then((r) => r.data),
  voice: ({ room, audio, duration, waveform, viewOnce, statusId, clientMessageId }, onUploadProgress) =>
    api
      .post("chat/messages/voice/", form({ room, audio, duration, waveform: JSON.stringify(waveform || []), ...(viewOnce ? { view_once: "true" } : {}), ...(statusId ? { status_id: statusId } : {}), ...(clientMessageId ? { client_message_id: clientMessageId } : {}) }), {
        onUploadProgress,
      })
      .then((r) => r.data),
  edit: (id, content) => api.patch(`chat/messages/${id}/`, { content }).then((r) => r.data.data),
  react: (id, emoji) => api.post("chat/messages/react/", { message: id, emoji }),
  star: (id, isStarred) => api.post("chat/messages/star/", { message: id, is_starred: isStarred }),
  starred: () => api.get("chat/messages/starred/").then((r) => asList(r.data)),
  pin: (id, isPinned) => api.post("chat/messages/pin/", { message: id, is_pinned: isPinned }),
  forward: (id, roomId) => api.post("chat/messages/forward/", { message: id, room: roomId }).then((r) => r.data.data),
  deleteForMe: (ids) => api.post("chat/messages/delete-many-for-me/", { messages: ids }),
  deleteForEveryone: (roomId, ids) =>
    api.post("chat/messages/delete-for-everyone/", { room: roomId, messages: ids }),
  info: (id) => api.get(`chat/messages/${id}/info/`).then((r) => r.data),
  search: (roomId, q) => api.get(`chat/rooms/${roomId}/messages/search/`, { params: { q } }).then((r) => asList(r.data)),
  searchAll: (q) => api.get("chat/messages/search/", { params: { q } }).then((r) => asList(r.data)),
};

export const statusApi = {
  feed: () => api.get("status/").then((r) => asList(r.data)),
  mine: () => api.get("status/me/").then((r) => asList(r.data)),
  contacts: () => api.get("status/contacts/").then((r) => asList(r.data)),
  upload: (fields, onUploadProgress) =>
    api.post("status/upload/", form(fields), { onUploadProgress }).then((r) => r.data.data),
  view: (id) => api.post(`status/${id}/view/`),
  viewers: (id) => api.get(`status/${id}/viewers/`).then((r) => asList(r.data)),
  react: (id, emoji) => api.post(`status/${id}/react/`, { emoji }).then((r) => r.data),
  reply: (id, text) => api.post(`status/${id}/react/`, { text }).then((r) => r.data),
  remove: (id) => api.delete(`status/${id}/delete/`),
};

export const socialApi = {
  posts: (feed = "home", offset = 0) => api.get("social/posts/", { params: { feed, offset } }).then((r) => r.data),
  publish: (fields, onUploadProgress) => api.post("social/posts/", form(fields), { onUploadProgress }).then((r) => r.data),
  remove: (id) => api.delete(`social/posts/${id}/`),
  post: (id) => api.get(`social/posts/${id}/`).then((r) => r.data),
  like: (id) => api.post(`social/posts/${id}/like/`).then((r) => r.data),
  comments: (id) => api.get(`social/posts/${id}/comments/`).then((r) => asList(r.data?.results)),
  comment: (id, content) => api.post(`social/posts/${id}/comments/`, { content }).then((r) => r.data),
  profile: (id) => api.get(`social/users/${id}/`).then((r) => r.data),
  profilePosts: (id, offset = 0) => api.get(`social/users/${id}/posts/`, { params: { offset } }).then((r) => r.data),
  follow: (id, following) => api.post(`social/users/${id}/follow/`, { following }).then((r) => r.data),
  connections: (id, kind, offset = 0) => api.get(`social/users/${id}/${kind}/`, { params: { offset } }).then((r) => r.data),
  people: (q = "", offset = 0) => api.get("social/users/", { params: { q, offset } }).then((r) => r.data),
  notifications: (offset = 0) => api.get("social/notifications/", { params: { offset } }).then((r) => r.data),
  readNotifications: (ids) => api.post("social/notifications/", { ids }).then((r) => r.data),
};

export const assistantApi = {
  status: () => api.get("chat/ai/").then((r) => r.data),
  send: (messages, image) => api.post("chat/ai/", image ? { messages, image } : { messages }, { timeout: 90000 }).then((r) => r.data),
};
