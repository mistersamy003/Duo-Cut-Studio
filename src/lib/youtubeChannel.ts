export interface SavedYouTubeChannel {
  raw: string;
  kind: "handle" | "id" | "name";
  value: string;
  display: string;
  channelUrl: string;
  studioUrl: string;
  updatedAt: number;
}

const STORAGE_KEY = "duocut-youtube-channel-fallback-v1";
const UPDATE_EVENT = "duocut:youtube-channel-updated";

export function parseYouTubeChannelInput(raw: string): SavedYouTubeChannel | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  // 1. Channel ID inside URL or direct (UC + 22 chars typically)
  const idUrlMatch = cleaned.match(/\/channel\/(UC[\w-]{10,})/i);
  const directIdMatch = cleaned.match(/^(UC[\w-]{10,})$/i);
  if (idUrlMatch || directIdMatch) {
    const id = (idUrlMatch?.[1] || directIdMatch?.[1] || "").trim();
    return {
      raw: cleaned,
      kind: "id",
      value: id,
      display: id,
      channelUrl: `https://www.youtube.com/channel/${id}`,
      studioUrl: `https://studio.youtube.com/channel/${id}/videos/upload`,
      updatedAt: Date.now(),
    };
  }

  // 2. @handle inside URL or direct
  const handleUrlMatch = cleaned.match(/youtube\.com\/(@[\w.\-]+)/i);
  const directHandleMatch = cleaned.match(/^(@[\w.\-]+)$/);
  if (handleUrlMatch || directHandleMatch) {
    const handle = (handleUrlMatch?.[1] || directHandleMatch?.[1] || "").trim();
    return {
      raw: cleaned,
      kind: "handle",
      value: handle,
      display: handle,
      channelUrl: `https://www.youtube.com/${handle}`,
      studioUrl: "https://studio.youtube.com/",
      updatedAt: Date.now(),
    };
  }

  // 3. Plain channel name without @
  const normalized = cleaned.replace(/\s+/g, "");
  const isHandleLike = /^[\w.\-]{3,40}$/.test(normalized);
  if (isHandleLike) {
    const handle = `@${normalized}`;
    return {
      raw: cleaned,
      kind: "handle",
      value: handle,
      display: handle,
      channelUrl: `https://www.youtube.com/${handle}`,
      studioUrl: "https://studio.youtube.com/",
      updatedAt: Date.now(),
    };
  }

  return {
    raw: cleaned,
    kind: "name",
    value: cleaned,
    display: cleaned,
    channelUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(cleaned)}`,
    studioUrl: "https://studio.youtube.com/",
    updatedAt: Date.now(),
  };
}

export function loadSavedYouTubeChannel(): SavedYouTubeChannel | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedYouTubeChannel;
    if (!parsed || !parsed.value) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveYouTubeChannelFallback(input: string): SavedYouTubeChannel | null {
  const parsed = parseYouTubeChannelInput(input);
  try {
    if (parsed) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: parsed }));
  } catch {
    // ignore storage errors
  }
  return parsed;
}

export function clearSavedYouTubeChannel(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: null }));
  } catch {
    // ignore
  }
}

export function subscribeSavedYouTubeChannel(cb: (ch: SavedYouTubeChannel | null) => void): () => void {
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<SavedYouTubeChannel | null>;
    cb(custom.detail ?? loadSavedYouTubeChannel());
  };
  window.addEventListener(UPDATE_EVENT, handler);
  return () => window.removeEventListener(UPDATE_EVENT, handler);
}
