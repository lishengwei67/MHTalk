/** App sound for incoming messages. */
import messageUrl from "../assets/sounds/message.mp3";

const SOURCES = { message: messageUrl };
const VOLUME = { message: 0.6 };
const cache = new Map();

function element(name) {
  if (!cache.has(name)) {
    const audio = new Audio(SOURCES[name]);
    audio.preload = "auto";
    audio.volume = VOLUME[name];
    cache.set(name, audio);
  }
  return cache.get(name);
}

export function playSound(name) {
  if (!SOURCES[name]) return;
  try {
    const audio = element(name).cloneNode();
    audio.volume = VOLUME[name];
    audio.play()?.catch(() => {});
  } catch {
    /* Audio may be unavailable or blocked until a user gesture. */
  }
}

export function preloadSounds() {
  Object.keys(SOURCES).forEach((name) => {
    try { element(name).load(); } catch { /* ignore */ }
  });
}

export async function testSound() {
  try {
    const audio = new Audio(SOURCES.message);
    audio.volume = VOLUME.message;
    await audio.play();
    window.setTimeout(() => audio.pause(), 2500);
    return true;
  } catch {
    return false;
  }
}
