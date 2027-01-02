import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import type {
  AspectRatio,
  CtaOverlaySettings,
  EditorTool,
  GeneratedScriptResponse,
  GlobalEffects,
  LeftPanelTab,
  MediaAsset,
  MusicSettings,
  ProjectState,
  SceneClip,
  SelectionRef,
  SfxClip,
  SfxType,
  SubtitleClip,
  SubtitlePresetId,
  TransitionType,
  VoiceSettings,
} from "../types/editor";
import {
  createInitialAtlantisProject,
  getSubtitlePreset,
  SFX_CATALOG,
} from "../data/presets";
import { audioEngine } from "../engine/audioEngine";
import { ttsEngine } from "../engine/ttsEngine";
import { buildPollinationsUrl, pickFallbackStudioImage } from "../engine/demoGenerator";
import { clearMediaCacheEntry } from "../engine/canvasRenderer";
import {
  computeStrategicCtaClips,
  CTA_BELL_PROGRESS,
  CTA_CLICK_PROGRESS,
  CTA_DURATION_SEC,
  DEFAULT_CTA_SETTINGS,
} from "../engine/ctaRenderer";

import { CURRENT_KEY, deleteProject, loadProject, newId, saveProject } from "../lib/projectStore";
import type { SeoPackTransfer } from "../engine/vidiqAudit";
import type { VidiqSection } from "../lib/vidiqStore";

const STORAGE_KEY = "duo-cut-studio-project-v1";

function withDefaultCta(project: ProjectState): ProjectState {
  if (project.ctaSettings) {
    return {
      ...project,
      ctaSettings: {
        ...DEFAULT_CTA_SETTINGS,
        ...project.ctaSettings,
        clips: Array.isArray(project.ctaSettings.clips)
          ? project.ctaSettings.clips
          : computeStrategicCtaClips(project.scenes),
      },
    };
  }
  return {
    ...project,
    ctaSettings: {
      ...DEFAULT_CTA_SETTINGS,
      clips: computeStrategicCtaClips(project.scenes),
    },
  };
}

function loadInitialProject(): ProjectState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return withDefaultCta(createInitialAtlantisProject());
    const parsed = JSON.parse(raw) as ProjectState;
    if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
      return withDefaultCta(createInitialAtlantisProject());
    }
    return withDefaultCta(parsed);
  } catch {
    return withDefaultCta(createInitialAtlantisProject());
  }
}

function recomputeSceneStartTimes(scenes: SceneClip[]): SceneClip[] {
  let cursor = 0;
  return scenes.map((s) => {
    const next = { ...s, startTime: Number(cursor.toFixed(2)) };
    cursor += s.duration;
    return next;
  });
}

function syncSubtitlesToScenes(scenes: SceneClip[], subtitles: SubtitleClip[]): SubtitleClip[] {
  const byScene = new Map<string, SceneClip>();
  scenes.forEach((s) => byScene.set(s.id, s));
  return subtitles.map((sub) => {
    if (sub.sceneId && byScene.has(sub.sceneId)) {
      const sc = byScene.get(sub.sceneId)!;
      return { ...sub, startTime: sc.startTime, duration: sc.duration };
    }
    return sub;
  });
}

interface HistoryState {
  past: ProjectState[];
  present: ProjectState;
  future: ProjectState[];
}

type Action =
  | { type: "UNDO" }
  | { type: "REDO" }
  | { type: "SET_PROJECT_NAME"; name: string }
  | { type: "SET_ASPECT_RATIO"; ratio: AspectRatio }
  | { type: "UPDATE_SCENE"; id: string; patch: Partial<SceneClip> }
  | { type: "RESIZE_SCENE"; id: string; duration: number }
  | { type: "SPLIT_SCENE_AT"; time: number }
  | { type: "DELETE_SCENE"; id: string }
  | { type: "DUPLICATE_SCENE"; id: string }
  | { type: "ADD_SCENE_FROM_ASSET"; asset: MediaAsset }
  | { type: "UPDATE_SUBTITLE"; id: string; patch: Partial<SubtitleClip> }
  | { type: "DELETE_SUBTITLE"; id: string }
  | { type: "APPLY_SUBTITLE_PRESET_ALL"; presetId: SubtitlePresetId }
  | { type: "ADD_SFX"; sfxType: SfxType; startTime: number }
  | { type: "UPDATE_SFX"; id: string; patch: Partial<SfxClip> }
  | { type: "DELETE_SFX"; id: string }
  | { type: "ADD_MEDIA_ASSET"; asset: MediaAsset }
  | { type: "UPDATE_GLOBAL_EFFECTS"; patch: Partial<GlobalEffects> }
  | { type: "APPLY_TRANSITION_ALL"; transition: TransitionType }
  | {
      type: "APPLY_FILTER_ALL";
      patch: Pick<
        SceneClip,
        "brightness" | "contrast" | "saturation" | "sepia" | "grayscale" | "hueRotate" | "filterId"
      >;
    }
  | { type: "UPDATE_VOICE_SETTINGS"; patch: Partial<VoiceSettings> }
  | { type: "UPDATE_MUSIC_SETTINGS"; patch: Partial<MusicSettings> }
  | { type: "UPDATE_CTA_SETTINGS"; patch: Partial<CtaOverlaySettings> }
  | { type: "REGENERATE_CTA_CLIPS" }
  | { type: "ADD_CTA_CLIP"; startTime: number }
  | { type: "DELETE_CTA_CLIP"; id: string }
  | {
      type: "ALIGN_TO_VOICEOVER";
      scenes: SceneClip[];
      subtitles: SubtitleClip[];
      audioUrl: string;
      audioName: string;
      duration: number;
      waveform: number[];
      silenceCount: number;
    }
  | { type: "CLEAR_IMPORTED_VOICE" }
  | { type: "TOGGLE_SFX_MUTE" }
  | { type: "INJECT_GENERATED_SCRIPT"; payload: GeneratedScriptResponse; usePollinations: boolean; aspectRatio: AspectRatio }
  | { type: "RESET_DEMO_PROJECT" }
  | { type: "LOAD_PROJECT"; project: ProjectState };

function pushHistory(state: HistoryState, next: ProjectState): HistoryState {
  const past = [...state.past.slice(-24), state.present];
  return { past, present: next, future: [] };
}

function editorReducer(state: HistoryState, action: Action): HistoryState {
  const p = state.present;

  switch (action.type) {
    case "LOAD_PROJECT":
      return { past: [], present: action.project, future: [] };

    case "UNDO": {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future.slice(0, 24)],
      };
    }

    case "REDO": {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        past: [...state.past.slice(-24), state.present],
        present: next,
        future: state.future.slice(1),
      };
    }

    case "SET_PROJECT_NAME":
      return { ...state, present: { ...p, projectName: action.name } };

    case "SET_ASPECT_RATIO":
      return pushHistory(state, { ...p, aspectRatio: action.ratio });

    case "UPDATE_SCENE": {
      const updated = p.scenes.map((s) => (s.id === action.id ? { ...s, ...action.patch } : s));
      const needsReflow = action.patch.duration !== undefined;
      const finalScenes = needsReflow ? recomputeSceneStartTimes(updated) : updated;
      let finalSubs = p.subtitles;
      if (action.patch.narration !== undefined) {
        finalSubs = finalSubs.map((sub) =>
          sub.sceneId === action.id ? { ...sub, text: action.patch.narration! } : sub
        );
      }
      if (needsReflow) {
        finalSubs = syncSubtitlesToScenes(finalScenes, finalSubs);
      }
      return pushHistory(state, { ...p, scenes: finalScenes, subtitles: finalSubs });
    }

    case "RESIZE_SCENE": {
      const clamped = Math.max(1.5, Math.min(30, Number(action.duration.toFixed(1))));
      const finalScenes = recomputeSceneStartTimes(
        p.scenes.map((s) => (s.id === action.id ? { ...s, duration: clamped } : s))
      );
      const finalSubs = syncSubtitlesToScenes(finalScenes, p.subtitles);
      return { ...state, present: { ...p, scenes: finalScenes, subtitles: finalSubs } };
    }

    case "SPLIT_SCENE_AT": {
      const idx = p.scenes.findIndex(
        (s) => action.time > s.startTime + 0.6 && action.time < s.startTime + s.duration - 0.6
      );
      if (idx === -1) return state;

      const target = p.scenes[idx];
      const leftDur = Number((action.time - target.startTime).toFixed(2));
      const rightDur = Number((target.duration - leftDur).toFixed(2));

      const words = target.narration.split(/\s+/).filter(Boolean);
      const splitWordIdx = Math.max(1, Math.round((leftDur / target.duration) * words.length));
      const leftText = words.slice(0, splitWordIdx).join(" ");
      const rightText = words.slice(splitWordIdx).join(" ") || leftText;

      const newId = `scene-${Date.now()}`;
      const leftScene: SceneClip = { ...target, duration: leftDur, narration: leftText };
      const rightScene: SceneClip = {
        ...target,
        id: newId,
        title: `${target.title} (B)`,
        startTime: action.time,
        duration: rightDur,
        narration: rightText,
      };

      const nextScenes = recomputeSceneStartTimes([
        ...p.scenes.slice(0, idx),
        leftScene,
        rightScene,
        ...p.scenes.slice(idx + 1),
      ]);

      const nextSubs: SubtitleClip[] = [];
      p.subtitles.forEach((sub) => {
        if (sub.sceneId === target.id) {
          nextSubs.push({ ...sub, text: leftText, duration: leftDur });
          nextSubs.push({
            ...sub,
            id: `sub-${Date.now()}`,
            sceneId: newId,
            text: rightText,
            startTime: Number((target.startTime + leftDur).toFixed(2)),
            duration: rightDur,
          });
        } else {
          nextSubs.push(sub);
        }
      });

      return pushHistory(state, {
        ...p,
        scenes: nextScenes,
        subtitles: syncSubtitlesToScenes(nextScenes, nextSubs),
      });
    }

    case "DELETE_SCENE": {
      if (p.scenes.length <= 1) return state;
      const nextScenes = recomputeSceneStartTimes(p.scenes.filter((s) => s.id !== action.id));
      const nextSubs = syncSubtitlesToScenes(
        nextScenes,
        p.subtitles.filter((sub) => sub.sceneId !== action.id)
      );
      return pushHistory(state, { ...p, scenes: nextScenes, subtitles: nextSubs });
    }

    case "DUPLICATE_SCENE": {
      const idx = p.scenes.findIndex((s) => s.id === action.id);
      if (idx === -1) return state;
      const orig = p.scenes[idx];
      const dupId = `scene-${Date.now()}`;
      const dup: SceneClip = { ...orig, id: dupId, title: `${orig.title} (copie)` };
      const nextScenes = recomputeSceneStartTimes([
        ...p.scenes.slice(0, idx + 1),
        dup,
        ...p.scenes.slice(idx + 1),
      ]);
      const matchingSub = p.subtitles.find((s) => s.sceneId === orig.id);
      const nextSubs = matchingSub
        ? [...p.subtitles, { ...matchingSub, id: `sub-${Date.now()}`, sceneId: dupId }]
        : p.subtitles;
      return pushHistory(state, {
        ...p,
        scenes: nextScenes,
        subtitles: syncSubtitlesToScenes(nextScenes, nextSubs),
      });
    }

    case "ADD_SCENE_FROM_ASSET": {
      const total = p.scenes.reduce((sum, s) => sum + s.duration, 0);
      const id = `scene-${Date.now()}`;
      const newScene: SceneClip = {
        id,
        title: action.asset.name.slice(0, 28),
        chapter: "Média importé",
        narration: action.asset.name,
        imagePrompt: action.asset.prompt || action.asset.name,
        mediaUrl: action.asset.url,
        mediaType: action.asset.type === "video" ? "video" : "image",
        startTime: Number(total.toFixed(2)),
        duration: action.asset.duration && action.asset.duration > 1 ? Math.min(20, action.asset.duration) : 5.0,
        motion: "zoom-in",
        transition: p.defaultTransition,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        opacity: 1,
        volume: 1,
        brightness: 100,
        contrast: 104,
        saturation: 105,
      };
      const preset = getSubtitlePreset(p.subtitlePreset);
      const newSub: SubtitleClip = {
        id: `sub-${Date.now()}`,
        sceneId: id,
        text: "",
        startTime: newScene.startTime,
        duration: newScene.duration,
        presetId: p.subtitlePreset,
        fontSize: preset.fontSize,
        yPercent: preset.yPercent,
        accentColor: preset.accentColor,
        textColor: preset.textColor,
        fontFamily: preset.fontFamily,
        uppercase: preset.uppercase,
        karaoke: preset.karaoke,
      };
      return pushHistory(state, {
        ...p,
        scenes: [...p.scenes, newScene],
        subtitles: [...p.subtitles, newSub],
      });
    }

    case "UPDATE_SUBTITLE":
      return pushHistory(state, {
        ...p,
        subtitles: p.subtitles.map((sub) => (sub.id === action.id ? { ...sub, ...action.patch } : sub)),
      });

    case "DELETE_SUBTITLE":
      return pushHistory(state, {
        ...p,
        subtitles: p.subtitles.filter((sub) => sub.id !== action.id),
      });

    case "APPLY_SUBTITLE_PRESET_ALL": {
      const preset = getSubtitlePreset(action.presetId);
      const nextSubs = p.subtitles.map((sub) => ({
        ...sub,
        presetId: preset.id,
        fontSize: preset.fontSize,
        yPercent: preset.yPercent,
        accentColor: preset.accentColor,
        textColor: preset.textColor,
        fontFamily: preset.fontFamily,
        uppercase: preset.uppercase,
        karaoke: preset.karaoke,
      }));
      return pushHistory(state, { ...p, subtitlePreset: action.presetId, subtitles: nextSubs });
    }

    case "ADD_SFX": {
      const meta = SFX_CATALOG.find((s) => s.id === action.sfxType) ?? SFX_CATALOG[0];
      const clip: SfxClip = {
        id: `sfx-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: meta.name,
        sfxType: action.sfxType,
        startTime: Math.max(0, Number(action.startTime.toFixed(2))),
        duration: meta.duration,
        volume: 0.72,
      };
      return pushHistory(state, { ...p, sfxClips: [...p.sfxClips, clip] });
    }

    case "UPDATE_SFX":
      return {
        ...state,
        present: {
          ...p,
          sfxClips: p.sfxClips.map((c) => (c.id === action.id ? { ...c, ...action.patch } : c)),
        },
      };

    case "DELETE_SFX":
      return pushHistory(state, {
        ...p,
        sfxClips: p.sfxClips.filter((c) => c.id !== action.id),
      });

    case "ADD_MEDIA_ASSET":
      return {
        ...state,
        present: {
          ...p,
          mediaLibrary: [action.asset, ...p.mediaLibrary],
        },
      };

    case "UPDATE_GLOBAL_EFFECTS":
      return {
        ...state,
        present: {
          ...p,
          globalEffects: { ...p.globalEffects, ...action.patch },
        },
      };

    case "APPLY_TRANSITION_ALL":
      return pushHistory(state, {
        ...p,
        defaultTransition: action.transition,
        scenes: p.scenes.map((s, idx) => (idx === 0 ? s : { ...s, transition: action.transition })),
      });

    case "APPLY_FILTER_ALL":
      return pushHistory(state, {
        ...p,
        scenes: p.scenes.map((s) => ({ ...s, ...action.patch })),
      });

    case "UPDATE_VOICE_SETTINGS":
      return {
        ...state,
        present: {
          ...p,
          voiceSettings: { ...p.voiceSettings, ...action.patch },
        },
      };

    case "UPDATE_MUSIC_SETTINGS":
      return {
        ...state,
        present: {
          ...p,
          musicSettings: { ...p.musicSettings, ...action.patch },
        },
      };

    case "UPDATE_CTA_SETTINGS": {
      const currentCta = p.ctaSettings ?? {
        ...DEFAULT_CTA_SETTINGS,
        clips: computeStrategicCtaClips(p.scenes),
      };
      return {
        ...state,
        present: {
          ...p,
          ctaSettings: { ...currentCta, ...action.patch },
        },
      };
    }

    case "REGENERATE_CTA_CLIPS": {
      const currentCta = p.ctaSettings ?? DEFAULT_CTA_SETTINGS;
      return pushHistory(state, {
        ...p,
        ctaSettings: {
          ...currentCta,
          clips: computeStrategicCtaClips(p.scenes),
        },
      });
    }

    case "ADD_CTA_CLIP": {
      const currentCta = p.ctaSettings ?? {
        ...DEFAULT_CTA_SETTINGS,
        clips: computeStrategicCtaClips(p.scenes),
      };
      const newClip = {
        id: `cta-manual-${Date.now()}`,
        startTime: Math.max(0, Number(action.startTime.toFixed(2))),
        duration: CTA_DURATION_SEC,
        label: "Manuel",
      };
      return pushHistory(state, {
        ...p,
        ctaSettings: {
          ...currentCta,
          enabled: true,
          clips: [...currentCta.clips, newClip].sort((a, b) => a.startTime - b.startTime),
        },
      });
    }

    case "DELETE_CTA_CLIP": {
      const currentCta = p.ctaSettings ?? DEFAULT_CTA_SETTINGS;
      return pushHistory(state, {
        ...p,
        ctaSettings: {
          ...currentCta,
          clips: currentCta.clips.filter((c) => c.id !== action.id),
        },
      });
    }

    case "ALIGN_TO_VOICEOVER": {
      const currentCta = p.ctaSettings ?? DEFAULT_CTA_SETTINGS;
      const nextCta =
        currentCta.autoPlace !== false
          ? { ...currentCta, clips: computeStrategicCtaClips(action.scenes) }
          : currentCta;
      return pushHistory(state, {
        ...p,
        scenes: action.scenes,
        subtitles: action.subtitles,
        ctaSettings: nextCta,
        voiceSettings: {
          ...p.voiceSettings,
          enabled: false, // Disable browser TTS so imported ElevenLabs/MiniMax MP3 plays cleanly alone
          importedAudioUrl: action.audioUrl,
          importedAudioName: action.audioName,
          importedAudioDuration: action.duration,
          importedWaveform: action.waveform,
          silenceCount: action.silenceCount,
        },
      });
    }

    case "CLEAR_IMPORTED_VOICE":
      return pushHistory(state, {
        ...p,
        voiceSettings: {
          ...p.voiceSettings,
          importedAudioUrl: undefined,
          importedAudioName: undefined,
          importedAudioDuration: undefined,
          importedWaveform: undefined,
          silenceCount: undefined,
        },
      });

    case "TOGGLE_SFX_MUTE":
      return {
        ...state,
        present: { ...p, sfxMuted: !p.sfxMuted },
      };

    case "INJECT_GENERATED_SCRIPT": {
      const { payload, usePollinations, aspectRatio } = action;
      const w = aspectRatio === "16:9" ? 1280 : 720;
      const h = aspectRatio === "16:9" ? 720 : 1280;
      const preset = getSubtitlePreset(p.subtitlePreset);

      const scenes: SceneClip[] = [];
      const subtitles: SubtitleClip[] = [];
      const sfxClips: SfxClip[] = [];
      let cursor = 0;

      payload.scenes.forEach((sc, idx) => {
        const id = `gen-scene-${Date.now()}-${idx}`;
        const mediaUrl = usePollinations
          ? buildPollinationsUrl(sc.imagePrompt, w, h, 100 + idx * 17)
          : pickFallbackStudioImage(idx);

        scenes.push({
          id,
          title: `Scène ${idx + 1}`,
          chapter: sc.chapter,
          narration: sc.narration,
          imagePrompt: sc.imagePrompt,
          mediaUrl,
          mediaType: "image",
          usePollinations,
          startTime: Number(cursor.toFixed(2)),
          duration: sc.duration,
          motion: sc.motion,
          transition: idx === 0 ? "crossfade" : sc.transition,
          scale: 1,
          offsetX: 0,
          offsetY: 0,
          opacity: 1,
          volume: 1,
          brightness: 100,
          contrast: 105,
          saturation: 108,
        });

        subtitles.push({
          id: `gen-sub-${Date.now()}-${idx}`,
          sceneId: id,
          text: sc.narration,
          startTime: Number(cursor.toFixed(2)),
          duration: sc.duration,
          presetId: preset.id,
          fontSize: preset.fontSize,
          yPercent: preset.yPercent,
          accentColor: preset.accentColor,
          textColor: preset.textColor,
          fontFamily: preset.fontFamily,
          uppercase: preset.uppercase,
          karaoke: preset.karaoke,
        });

        if (sc.sfx && sc.sfx !== "none") {
          const meta = SFX_CATALOG.find((item) => item.id === sc.sfx);
          if (meta) {
            sfxClips.push({
              id: `gen-sfx-${Date.now()}-${idx}`,
              name: meta.name,
              sfxType: meta.id,
              startTime: Number(cursor.toFixed(2)),
              duration: meta.duration,
              volume: 0.65,
            });
          }
        }

        cursor += sc.duration;
      });

      const currentCta = p.ctaSettings ?? DEFAULT_CTA_SETTINGS;
      const nextCta =
        currentCta.autoPlace !== false
          ? { ...currentCta, clips: computeStrategicCtaClips(scenes) }
          : currentCta;

      return pushHistory(state, {
        ...p,
        projectName: payload.title,
        aspectRatio,
        scenes,
        subtitles,
        sfxClips,
        ctaSettings: nextCta,
      });
    }

    case "RESET_DEMO_PROJECT":
      return pushHistory(state, withDefaultCta(createInitialAtlantisProject()));

    default:
      return state;
  }
}

interface EditorContextValue {
  project: ProjectState;
  totalDuration: number;
  currentTime: number;
  setCurrentTime: (t: number) => void;
  isPlaying: boolean;
  togglePlay: () => void;
  pause: () => void;
  playbackRate: number;
  setPlaybackRate: (r: number) => void;
  isMuted: boolean;
  toggleMute: () => void;
  selected: SelectionRef;
  setSelected: (sel: SelectionRef) => void;
  activeTool: EditorTool;
  setActiveTool: (tool: EditorTool) => void;
  leftTab: LeftPanelTab;
  setLeftTab: (tab: LeftPanelTab) => void;
  timelineZoom: number;
  setTimelineZoom: (z: number) => void;
  snapEnabled: boolean;
  setSnapEnabled: (v: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  autoModalOpen: boolean;
  setAutoModalOpen: (v: boolean) => void;
  exportModalOpen: boolean;
  setExportModalOpen: (v: boolean) => void;
  thumbnailModalOpen: boolean;
  setThumbnailModalOpen: (v: boolean) => void;
  youtubeModalOpen: boolean;
  setYoutubeModalOpen: (v: boolean) => void;
  vidiqModalOpen: boolean;
  vidiqInitialSection: VidiqSection;
  openVidiq: (section?: VidiqSection) => void;
  closeVidiq: () => void;
  pendingSeoPack: SeoPackTransfer | null;
  setPendingSeoPack: (pack: SeoPackTransfer | null) => void;
  thumbnailBlob: Blob | null;
  setThumbnailBlob: (b: Blob | null) => void;
  thumbnailPreviewUrl: string | null;
  setThumbnailPreviewUrl: (url: string | null) => void;
  exportedVideoBlob: Blob | null;
  setExportedVideoBlob: (b: Blob | null) => void;
  exportedVideoFilename: string | null;
  setExportedVideoFilename: (name: string | null) => void;
  toast: string | null;
  showToast: (msg: string) => void;
  voiceAudioBufferRef: React.MutableRefObject<AudioBuffer | null>;
  projectId: string;
  openProject: (id: string) => Promise<void>;
  createProject: (name: string, ratio: AspectRatio) => Promise<void>;
  removeProject: (id: string) => Promise<void>;
  dispatch: React.Dispatch<Action>;
  regenerateSceneImage: (sceneId: string) => void;
  activeScene: SceneClip | null;
  stepScene: (dir: -1 | 1) => void;
  deleteSelected: () => void;
}

const EditorContext = createContext<EditorContextValue | null>(null);

export const EditorProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [history, dispatch] = useReducer(editorReducer, undefined, () => ({
    past: [],
    present: loadInitialProject(),
    future: [],
  }));

  const project = history.present;
  const totalDuration = useMemo(
    () =>
      project.scenes.reduce((max, s) => Math.max(max, s.startTime + s.duration), 0) || 10,
    [project.scenes]
  );

  const [currentTime, setCurrentTimeState] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [selected, setSelected] = useState<SelectionRef>(() =>
    history.present.scenes[0] ? { kind: "scene", id: history.present.scenes[0].id } : null
  );
  const [activeTool, setActiveTool] = useState<EditorTool>("select");
  const [leftTab, setLeftTab] = useState<LeftPanelTab>("ai");
  const [timelineZoom, setTimelineZoom] = useState(26); // pixels per second
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [autoModalOpen, setAutoModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [thumbnailModalOpen, setThumbnailModalOpen] = useState(false);
  const [youtubeModalOpen, setYoutubeModalOpen] = useState(false);
  const [vidiqModalOpen, setVidiqModalOpen] = useState(false);
  const [vidiqInitialSection, setVidiqInitialSection] = useState<VidiqSection>("thumbnails");
  const [pendingSeoPack, setPendingSeoPack] = useState<SeoPackTransfer | null>(null);
  const openVidiq = useCallback((section: VidiqSection = "thumbnails") => {
    setVidiqInitialSection(section);
    setVidiqModalOpen(true);
  }, []);
  const closeVidiq = useCallback(() => setVidiqModalOpen(false), []);
  const [thumbnailBlob, setThumbnailBlob] = useState<Blob | null>(null);
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState<string | null>(null);
  const [exportedVideoBlob, setExportedVideoBlob] = useState<Blob | null>(null);
  const [exportedVideoFilename, setExportedVideoFilename] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const voiceAudioBufferRef = useRef<AudioBuffer | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Keep refs updated for the animation loop
  const timeRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const lastSpokenSceneRef = useRef<string | null>(null);
  const triggeredSfxRef = useRef<Set<string>>(new Set());
  const projectRef = useRef(project);
  projectRef.current = project;
  const durationRef = useRef(totalDuration);
  durationRef.current = totalDuration;
  const rateRef = useRef(playbackRate);
  rateRef.current = playbackRate;
  const mutedRef = useRef(isMuted);
  mutedRef.current = isMuted;

  const setCurrentTime = useCallback((t: number) => {
    const clamped = Math.max(0, Math.min(durationRef.current, t));
    timeRef.current = clamped;
    setCurrentTimeState(clamped);
    triggeredSfxRef.current.clear();
    if (projectRef.current.voiceSettings.importedAudioUrl) {
      audioEngine.syncVoiceoverTime(clamped, rateRef.current);
    }
  }, []);

  const pause = useCallback(() => {
    setIsPlaying(false);
    lastFrameRef.current = null;
    audioEngine.stopMusic();
    audioEngine.pauseVoiceoverTrack();
    ttsEngine.stop();
  }, []);

  const togglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) {
        if (timeRef.current >= durationRef.current - 0.1) {
          timeRef.current = 0;
          setCurrentTimeState(0);
        }
        triggeredSfxRef.current.clear();
        lastSpokenSceneRef.current = null;
        lastFrameRef.current = performance.now();
        audioEngine.ensureContext();
        audioEngine.setMuted(mutedRef.current);
        audioEngine.setTrackMutes({
          voice: Boolean(projectRef.current.voiceSettings.muted),
          music: Boolean(projectRef.current.musicSettings.muted),
          sfx: Boolean(projectRef.current.sfxMuted),
        });
        if (
          projectRef.current.musicSettings.trackId !== "none" ||
          projectRef.current.musicSettings.customAudioUrl
        ) {
          audioEngine.startMusic(
            projectRef.current.musicSettings.trackId,
            projectRef.current.musicSettings.volume,
            projectRef.current.musicSettings.customAudioUrl
          );
        }
        if (projectRef.current.voiceSettings.importedAudioUrl) {
          audioEngine.startVoiceoverTrack(
            projectRef.current.voiceSettings.importedAudioUrl,
            timeRef.current,
            projectRef.current.voiceSettings.volume,
            rateRef.current
          );
        }
      } else {
        lastFrameRef.current = null;
        audioEngine.stopMusic();
        audioEngine.pauseVoiceoverTrack();
        ttsEngine.stop();
      }
      return next;
    });
  }, []);

  // Projets : reprise du dernier, puis sauvegarde automatique
  const [projectId, setProjectId] = useState(() => localStorage.getItem(CURRENT_KEY) || newId());
  const [ready, setReady] = useState(false);

  const show = useCallback((id: string, next: ProjectState) => {
    pause();
    voiceAudioBufferRef.current = null;
    dispatch({ type: "LOAD_PROJECT", project: next });
    setProjectId(id);
    localStorage.setItem(CURRENT_KEY, id);
    timeRef.current = 0;
    setCurrentTimeState(0);
    setSelected(next.scenes[0] ? { kind: "scene", id: next.scenes[0].id } : null);
    setThumbnailBlob(null);
    setThumbnailPreviewUrl(null);
    setExportedVideoBlob(null);
    setExportedVideoFilename(null);
  }, [pause]);

  useEffect(() => {
    loadProject(projectId)
      .then((stored) => {
        if (stored) show(projectId, withDefaultCta(stored));
        else localStorage.setItem(CURRENT_KEY, projectId);
        setReady(true);
      })
      .catch(() => showToast("Sauvegarde indisponible : stockage bloqué"));
  }, []);

  useEffect(() => {
    if (!ready) return;
    const id = window.setTimeout(() => {
      saveProject(projectId, project).catch(() => showToast("Sauvegarde impossible : stockage plein ?"));
    }, 600);
    return () => window.clearTimeout(id);
  }, [project, projectId, ready]);

  const openProject = useCallback(async (id: string) => {
    if (id === projectId) return;
    await saveProject(projectId, projectRef.current);
    const next = await loadProject(id);
    if (!next) throw new Error("Projet introuvable");
    show(id, withDefaultCta(next));
  }, [projectId, show]);

  const createProject = useCallback(async (name: string, ratio: AspectRatio) => {
    await saveProject(projectId, projectRef.current);
    const base = createInitialAtlantisProject();
    const blank = withDefaultCta({
      ...base, projectName: name, aspectRatio: ratio,
      scenes: [], subtitles: [], sfxClips: [], mediaLibrary: [], ctaSettings: undefined,
      voiceSettings: { ...base.voiceSettings, importedAudioUrl: undefined, importedAudioName: undefined, importedAudioDuration: undefined, importedWaveform: undefined },
      musicSettings: { ...base.musicSettings, trackId: "none", customAudioUrl: undefined, customAudioName: undefined },
    });
    const id = newId();
    await saveProject(id, blank);
    show(id, blank);
  }, [projectId, show]);

  const removeProject = useCallback((id: string) => deleteProject(id), []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      audioEngine.setMuted(next);
      if (next) ttsEngine.stop();
      return next;
    });
  }, []);

  // Sync volumes & per-track mutes live
  useEffect(() => {
    audioEngine.setMusicVolume(project.musicSettings.volume);
  }, [project.musicSettings.volume]);

  useEffect(() => {
    audioEngine.setVoiceVolume(project.voiceSettings.volume);
  }, [project.voiceSettings.volume]);

  useEffect(() => {
    audioEngine.setTrackMutes({
      voice: Boolean(project.voiceSettings.muted),
      music: Boolean(project.musicSettings.muted),
      sfx: Boolean(project.sfxMuted),
    });
  }, [project.voiceSettings.muted, project.musicSettings.muted, project.sfxMuted]);

  // Restart music if user switches track during playback
  useEffect(() => {
    if (!isPlaying) return;
    audioEngine.startMusic(
      project.musicSettings.trackId,
      project.musicSettings.volume,
      project.musicSettings.customAudioUrl
    );
  }, [isPlaying, project.musicSettings.trackId, project.musicSettings.customAudioUrl]);

  // Main real-time playback loop
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;

    const loop = (now: number) => {
      if (lastFrameRef.current === null) lastFrameRef.current = now;
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000) * rateRef.current;
      lastFrameRef.current = now;

      const nextT = timeRef.current + dt;
      if (nextT >= durationRef.current) {
        timeRef.current = durationRef.current;
        setCurrentTimeState(durationRef.current);
        setIsPlaying(false);
        audioEngine.stopMusic();
        audioEngine.pauseVoiceoverTrack();
        ttsEngine.stop();
        return;
      }

      timeRef.current = nextT;
      setCurrentTimeState(nextT);

      const curProj = projectRef.current;

      // Sync imported MP3 voiceover track if loaded
      if (curProj.voiceSettings.importedAudioUrl) {
        audioEngine.syncVoiceoverTime(nextT, rateRef.current);
      }

      // Trigger SFX clips cleanly
      curProj.sfxClips.forEach((clip) => {
        if (!triggeredSfxRef.current.has(clip.id) && nextT >= clip.startTime && nextT < clip.startTime + 0.25) {
          triggeredSfxRef.current.add(clip.id);
          audioEngine.playSfx(clip.sfxType, clip.volume);
        }
      });

      // Trigger synchronized Subscribe cursor click & notification bell chime
      if (curProj.ctaSettings?.enabled && curProj.ctaSettings.soundEnabled !== false && !curProj.sfxMuted) {
        (curProj.ctaSettings.clips || []).forEach((clip) => {
          const clickT = clip.startTime + clip.duration * CTA_CLICK_PROGRESS;
          const bellT = clip.startTime + clip.duration * CTA_BELL_PROGRESS;
          const clickKey = `cta-click-${clip.id}`;
          const bellKey = `cta-bell-${clip.id}`;
          if (!triggeredSfxRef.current.has(clickKey) && nextT >= clickT && nextT < clickT + 0.25) {
            triggeredSfxRef.current.add(clickKey);
            audioEngine.playCursorClick(0.75);
          }
          if (
            curProj.ctaSettings?.showBell !== false &&
            !triggeredSfxRef.current.has(bellKey) &&
            nextT >= bellT &&
            nextT < bellT + 0.25
          ) {
            triggeredSfxRef.current.add(bellKey);
            audioEngine.playBellChime(0.68);
          }
        });
      }

      // Trigger free French voiceover (SpeechSynthesis) per scene only if no imported MP3 is active
      if (!mutedRef.current && curProj.voiceSettings.enabled && !curProj.voiceSettings.importedAudioUrl && !curProj.voiceSettings.muted) {
        const sc = curProj.scenes.find((s) => nextT >= s.startTime && nextT < s.startTime + s.duration);
        if (sc && sc.id !== lastSpokenSceneRef.current) {
          lastSpokenSceneRef.current = sc.id;
          ttsEngine.speak(sc.narration, {
            ...curProj.voiceSettings,
            rate: Math.min(1.9, curProj.voiceSettings.rate * rateRef.current),
          });
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const activeScene = useMemo(() => {
    return (
      project.scenes.find((s) => currentTime >= s.startTime && currentTime < s.startTime + s.duration) ??
      project.scenes[0] ??
      null
    );
  }, [project.scenes, currentTime]);

  const stepScene = useCallback(
    (dir: -1 | 1) => {
      if (project.scenes.length === 0) return;
      const curIdx = project.scenes.findIndex(
        (s) => currentTime >= s.startTime && currentTime < s.startTime + s.duration
      );
      const nextIdx = Math.max(0, Math.min(project.scenes.length - 1, (curIdx === -1 ? 0 : curIdx) + dir));
      const target = project.scenes[nextIdx];
      setCurrentTime(target.startTime);
      setSelected({ kind: "scene", id: target.id });
    },
    [project.scenes, currentTime, setCurrentTime]
  );

  const regenerateSceneImage = useCallback(
    (sceneId: string) => {
      const sc = project.scenes.find((s) => s.id === sceneId);
      if (!sc) return;
      const w = project.aspectRatio === "16:9" ? 1280 : 720;
      const h = project.aspectRatio === "16:9" ? 720 : 1280;
      const seed = Math.floor(Math.random() * 99999);
      const nextUrl = buildPollinationsUrl(sc.imagePrompt || sc.narration, w, h, seed);
      clearMediaCacheEntry(sc.mediaUrl);
      dispatch({ type: "UPDATE_SCENE", id: sceneId, patch: { mediaUrl: nextUrl, usePollinations: true } });
      showToast("Nouvelle image IA demandée via Pollinations.ai");
    },
    [project.scenes, project.aspectRatio, showToast]
  );

  const deleteSelected = useCallback(() => {
    if (!selected) return;
    if (selected.kind === "scene") {
      if (project.scenes.length <= 1) {
        showToast("Impossible de supprimer la dernière scène.");
        return;
      }
      dispatch({ type: "DELETE_SCENE", id: selected.id });
      setSelected(null);
      showToast("Scène supprimée");
    } else if (selected.kind === "subtitle") {
      dispatch({ type: "DELETE_SUBTITLE", id: selected.id });
      setSelected(null);
      showToast("Sous-titre supprimé");
    } else if (selected.kind === "sfx") {
      dispatch({ type: "DELETE_SFX", id: selected.id });
      setSelected(null);
      showToast("Effet sonore supprimé");
    }
  }, [selected, project.scenes.length, showToast]);

  const undo = useCallback(() => dispatch({ type: "UNDO" }), []);
  const redo = useCallback(() => dispatch({ type: "REDO" }), []);

  // Global keyboard shortcuts (Space, S razor, Delete, Ctrl+Z / Ctrl+Y)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (autoModalOpen || exportModalOpen || thumbnailModalOpen || youtubeModalOpen || vidiqModalOpen) return;

      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (e.key.toLowerCase() === "s" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        dispatch({ type: "SPLIT_SCENE_AT", time: timeRef.current });
        showToast("Plan découpé à la tête de lecture");
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelected();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setCurrentTime(timeRef.current - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setCurrentTime(timeRef.current + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [autoModalOpen, exportModalOpen, thumbnailModalOpen, youtubeModalOpen, vidiqModalOpen, togglePlay, undo, redo, deleteSelected, setCurrentTime, showToast]);

  const value: EditorContextValue = {
    project,
    totalDuration,
    currentTime,
    setCurrentTime,
    isPlaying,
    togglePlay,
    pause,
    playbackRate,
    setPlaybackRate,
    isMuted,
    toggleMute,
    selected,
    setSelected,
    activeTool,
    setActiveTool,
    leftTab,
    setLeftTab,
    timelineZoom,
    setTimelineZoom,
    snapEnabled,
    setSnapEnabled,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo,
    redo,
    autoModalOpen,
    setAutoModalOpen,
    exportModalOpen,
    setExportModalOpen,
    thumbnailModalOpen,
    setThumbnailModalOpen,
    youtubeModalOpen,
    setYoutubeModalOpen,
    vidiqModalOpen,
    vidiqInitialSection,
    openVidiq,
    closeVidiq,
    pendingSeoPack,
    setPendingSeoPack,
    thumbnailBlob,
    setThumbnailBlob,
    thumbnailPreviewUrl,
    setThumbnailPreviewUrl,
    exportedVideoBlob,
    setExportedVideoBlob,
    exportedVideoFilename,
    setExportedVideoFilename,
    toast,
    showToast,
    voiceAudioBufferRef,
    projectId,
    openProject,
    createProject,
    removeProject,
    dispatch,
    regenerateSceneImage,
    activeScene,
    stepScene,
    deleteSelected,
  };

  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
};

export function useEditor(): EditorContextValue {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error("useEditor must be used inside EditorProvider");
  return ctx;
}
