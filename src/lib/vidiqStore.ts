export type VidiqSection =
  | "thumbnails"
  | "optimize"
  | "keywords"
  | "feed"
  | "coach"
  | "retention"
  | "shorts";

export interface VidiqRecentEntry {
  id: string;
  section: VidiqSection;
  label: string;
  timestamp: number;
}

export interface VidiqSavedIdea {
  id: string;
  title: string;
  hook: string;
  format: string;
  pillar: string;
  suggestedDurationMin: number;
  savedAt: number;
}

export interface VidiqWorkspaceState {
  niche: string;
  recents: VidiqRecentEntry[];
  savedIdeas: VidiqSavedIdea[];
  lastSeoPack: {
    title: string;
    description: string;
    tags: string[];
    pinnedComment: string;
    updatedAt: number;
  } | null;
}

const KEY = "duocut-vidiq-workspace-v1";

const DEFAULT_STATE: VidiqWorkspaceState = {
  niche: "Histoire biblique, science & découvertes",
  recents: [],
  savedIdeas: [],
  lastSeoPack: null,
};

export function loadVidiqWorkspace(): VidiqWorkspaceState {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<VidiqWorkspaceState>;
    return {
      niche: typeof parsed.niche === "string" && parsed.niche.trim() ? parsed.niche : DEFAULT_STATE.niche,
      recents: Array.isArray(parsed.recents) ? parsed.recents.slice(0, 12) : [],
      savedIdeas: Array.isArray(parsed.savedIdeas) ? parsed.savedIdeas.slice(0, 30) : [],
      lastSeoPack: parsed.lastSeoPack ?? null,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveVidiqWorkspace(state: VidiqWorkspaceState): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function pushVidiqRecent(
  prev: VidiqWorkspaceState,
  section: VidiqSection,
  label: string
): VidiqWorkspaceState {
  const cleanLabel = label.trim().slice(0, 64);
  if (!cleanLabel) return prev;
  const filtered = prev.recents.filter((r) => !(r.section === section && r.label === cleanLabel));
  const next: VidiqWorkspaceState = {
    ...prev,
    recents: [{ id: `r-${Date.now()}`, section, label: cleanLabel, timestamp: Date.now() }, ...filtered].slice(0, 10),
  };
  saveVidiqWorkspace(next);
  return next;
}
