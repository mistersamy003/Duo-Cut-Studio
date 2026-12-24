export type AspectRatio = "16:9" | "9:16";

export type KenBurnsMotion = "zoom-in" | "zoom-out" | "pan-left" | "pan-right" | "static";

export type TransitionType = "crossfade" | "zoom-burst" | "whip-pan" | "slide" | "flash" | "cut";

export type SfxType =
  | "whoosh"
  | "pop"
  | "riser"
  | "bass-drop"
  | "click"
  | "glitch"
  | "cinematic-hit"
  | "shutter";

export type BgMusicId = "none" | "mystery" | "epic" | "documentary" | "lofi";

export type SubtitlePresetId = "hormozi" | "karaoke" | "cinema" | "neon" | "minimal";

export type EditorTool = "select" | "razor";

export type LeftPanelTab =
  | "settings"
  | "flow"
  | "ai"
  | "media"
  | "subtitles"
  | "transitions"
  | "effects"
  | "filters"
  | "cta"
  | "audio";

export type SelectionRef =
  | { kind: "scene"; id: string }
  | { kind: "subtitle"; id: string }
  | { kind: "sfx"; id: string }
  | null;

export interface SceneClip {
  id: string;
  title: string;
  chapter: string;
  narration: string;
  imagePrompt: string;
  mediaUrl: string;
  mediaType: "image" | "video";
  usePollinations?: boolean;
  startTime: number;
  duration: number;
  motion: KenBurnsMotion;
  transition: TransitionType;
  scale: number;
  offsetX: number;
  offsetY: number;
  opacity: number;
  volume: number;
  brightness: number;
  contrast: number;
  saturation: number;
  sepia?: number;
  grayscale?: number;
  hueRotate?: number;
  filterId?: string;
}

export interface SubtitleClip {
  id: string;
  sceneId?: string;
  text: string;
  startTime: number;
  duration: number;
  presetId: SubtitlePresetId;
  fontSize: number;
  xPercent?: number;
  yPercent: number;
  accentColor: string;
  textColor: string;
  fontFamily: string;
  uppercase: boolean;
  karaoke: boolean;
}

export interface SfxClip {
  id: string;
  name: string;
  sfxType: SfxType;
  startTime: number;
  duration: number;
  volume: number;
}

export interface MediaAsset {
  id: string;
  name: string;
  url: string;
  type: "image" | "video" | "audio";
  source: "local" | "studio" | "pollinations";
  prompt?: string;
  duration?: number;
}

export interface GlobalEffects {
  filmGrain: number; // 0..100
  particles: number; // 0..100
  vignette: number; // 0..100
  chromatic: number; // 0..100
  letterbox: boolean;
}

export interface VoiceSettings {
  enabled: boolean;
  voiceURI: string;
  rate: number;
  pitch: number;
  volume: number;
  muted?: boolean;
  importedAudioUrl?: string;
  importedAudioName?: string;
  importedAudioDuration?: number;
  importedWaveform?: number[];
  silenceCount?: number;
}

export interface MusicSettings {
  trackId: BgMusicId;
  volume: number;
  muted?: boolean;
  customAudioUrl?: string;
  customAudioName?: string;
}

export type CtaAnimationStyle = "clean-white" | "slide-up" | "pop-bounce" | "glass-pill" | "minimal-bar";

export type CtaPosition = "bottom-center" | "bottom-left" | "bottom-right" | "top-right";

export interface CtaClip {
  id: string;
  startTime: number;
  duration: number;
  label: string;
}

export interface CtaOverlaySettings {
  enabled: boolean;
  channelName: string;
  channelHandle: string;
  avatarUrl?: string;
  accentColor: string;
  buttonText: string;
  subscribedText: string;
  likeText: string;
  commentPrompt: string;
  animationStyle: CtaAnimationStyle;
  position: CtaPosition;
  customX?: number;
  customY?: number;
  scale: number;
  autoPlace: boolean;
  showLike: boolean;
  showBell: boolean;
  soundEnabled?: boolean;
  clips: CtaClip[];
}

export interface ProjectState {
  projectName: string;
  aspectRatio: AspectRatio;
  scenes: SceneClip[];
  subtitles: SubtitleClip[];
  sfxClips: SfxClip[];
  mediaLibrary: MediaAsset[];
  subtitlePreset: SubtitlePresetId;
  globalEffects: GlobalEffects;
  voiceSettings: VoiceSettings;
  musicSettings: MusicSettings;
  defaultTransition: TransitionType;
  sfxMuted?: boolean;
  ctaSettings?: CtaOverlaySettings;
}

export interface SubtitlePresetConfig {
  id: SubtitlePresetId;
  name: string;
  description: string;
  fontFamily: string;
  fontSize: number;
  textColor: string;
  accentColor: string;
  strokeColor: string;
  strokeWidth: number;
  bgColor: string;
  uppercase: boolean;
  karaoke: boolean;
  yPercent: number;
  sampleWords: string[];
}

export interface GeneratedScenePayload {
  index: number;
  chapter: string;
  narration: string;
  imagePrompt: string;
  duration: number;
  motion: KenBurnsMotion;
  transition: TransitionType;
  sfx: SfxType | "none";
}

export interface GeneratedScriptResponse {
  source: "gemini" | "local-demo";
  title: string;
  summary: string;
  scenes: GeneratedScenePayload[];
}
