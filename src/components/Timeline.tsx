import React, { useMemo, useRef } from "react";
import {
  BellRing,
  Captions,
  Film,
  Magnet,
  Maximize2,
  Mic,
  MousePointer2,
  Music,
  Scissors,
  Trash2,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import { formatRulerTime } from "../engine/canvasRenderer";
import { SFX_CATALOG } from "../data/presets";
import type { SfxClip } from "../types/editor";

export const Timeline: React.FC = () => {
  const {
    project,
    totalDuration,
    currentTime,
    setCurrentTime,
    selected,
    setSelected,
    activeTool,
    setActiveTool,
    setLeftTab,
    timelineZoom,
    setTimelineZoom,
    snapEnabled,
    setSnapEnabled,
    dispatch,
    deleteSelected,
    showToast,
  } = useEditor();

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const trackWidthPx = Math.max(960, Math.ceil((totalDuration + 10) * timelineZoom));

  const tickStepSec = useMemo(() => {
    if (timelineZoom >= 45) return 2;
    if (timelineZoom >= 22) return 5;
    if (timelineZoom >= 12) return 10;
    if (timelineZoom >= 7) return 20;
    return 30;
  }, [timelineZoom]);

  const rulerTicks = useMemo(() => {
    const arr: number[] = [];
    const maxSec = Math.ceil(totalDuration + 10);
    for (let s = 0; s <= maxSec; s += tickStepSec) {
      arr.push(s);
    }
    return arr;
  }, [totalDuration, tickStepSec]);

  // Real RMS peaks when user imported an MP3, otherwise subtle deterministic placeholder waveform
  const voiceWaveformBars = useMemo(() => {
    if (project.voiceSettings.importedWaveform && project.voiceSettings.importedWaveform.length > 0) {
      return project.voiceSettings.importedWaveform;
    }
    const count = Math.min(360, Math.max(60, Math.floor(totalDuration * 1.1)));
    return Array.from({ length: count }, (_, i) => {
      const env = Math.abs(Math.sin(i * 0.44) * 0.55 + Math.cos(i * 0.19) * 0.35 + Math.sin(i * 1.1) * 0.16);
      return Math.max(10, Math.min(86, Math.round(env * 90)));
    });
  }, [project.voiceSettings.importedWaveform, totalDuration]);

  const musicBars = useMemo(() => {
    const count = Math.min(260, Math.max(50, Math.floor(totalDuration * 0.7)));
    return Array.from({ length: count }, (_, i) => {
      const env = 0.45 + 0.35 * Math.sin(i * 0.23) + 0.15 * Math.cos(i * 0.71);
      return Math.max(16, Math.min(72, Math.round(env * 75)));
    });
  }, [totalDuration]);

  const pointerToTime = (clientX: number): number => {
    const scroller = scrollRef.current;
    if (!scroller) return 0;
    const rect = scroller.getBoundingClientRect();
    const xInContent = clientX - rect.left + scroller.scrollLeft;
    const rawTime = Math.max(0, Math.min(totalDuration, xInContent / timelineZoom));
    if (snapEnabled) {
      for (const s of project.scenes) {
        if (Math.abs(rawTime - s.startTime) < 0.25) return s.startTime;
      }
    }
    return rawTime;
  };

  const handleScrubStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setCurrentTime(pointerToTime(e.clientX));
  };

  const handleScrubMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    setCurrentTime(pointerToTime(e.clientX));
  };

  const handleFitToView = () => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const available = Math.max(300, scroller.clientWidth - 28);
    const fitZoom = Math.max(4, Math.min(64, Math.floor(available / Math.max(5, totalDuration))));
    setTimelineZoom(fitZoom);
    scroller.scrollTo({ left: 0, behavior: "smooth" });
  };

  const handleResizeSceneStart = (
    e: React.PointerEvent<HTMLDivElement>,
    sceneId: string,
    origDuration: number
  ) => {
    e.stopPropagation();
    const startX = e.clientX;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const nextDur = origDuration + dx / timelineZoom;
      dispatch({ type: "RESIZE_SCENE", id: sceneId, duration: nextDur });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleDragSfxStart = (e: React.PointerEvent<HTMLDivElement>, clip: SfxClip) => {
    e.stopPropagation();
    setSelected({ kind: "sfx", id: clip.id });
    const startX = e.clientX;
    const origStart = clip.startTime;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const nextStart = Math.max(0, Math.min(totalDuration, origStart + dx / timelineZoom));
      dispatch({ type: "UPDATE_SFX", id: clip.id, patch: { startTime: Number(nextStart.toFixed(2)) } });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const voiceMuted = Boolean(project.voiceSettings.muted);
  const musicMuted = Boolean(project.musicSettings.muted);
  const sfxMuted = Boolean(project.sfxMuted);
  const hasRealVoice = Boolean(project.voiceSettings.importedAudioName);
  const musicActive =
    project.musicSettings.trackId !== "none" || Boolean(project.musicSettings.customAudioUrl);

  return (
    <section
      className="h-[248px] sm:h-[278px] lg:h-[304px] shrink-0 bg-[#141418] border-t border-[#27272A] pb-[env(safe-area-inset-bottom)] flex flex-col select-none"
      aria-label="Timeline multi-pistes"
    >
      {/* Timeline Toolbar */}
      <div className="h-10 shrink-0 px-2 sm:px-3 bg-[#18181C] border-b border-[#27272A] flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTool("select")}
            title="Outil Sélection"
            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              activeTool === "select" ? "bg-[#262632] text-white" : "text-[#9A9AA6] hover:text-white"
            }`}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sélection</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (activeTool === "razor") {
                dispatch({ type: "SPLIT_SCENE_AT", time: currentTime });
                showToast("Plan découpé à la tête de lecture");
              } else {
                setActiveTool("razor");
              }
            }}
            title="Outil Rasoir / Couper (S)"
            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              activeTool === "razor" ? "bg-[#7C5CFF] text-white" : "text-[#9A9AA6] hover:text-white"
            }`}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Couper</span>
          </button>

          <button
            type="button"
            onClick={deleteSelected}
            disabled={!selected}
            title="Supprimer le clip sélectionné (Suppr)"
            className="px-2 py-1 rounded text-xs font-medium flex items-center gap-1.5 text-[#9A9AA6] hover:text-rose-400 disabled:opacity-35 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Supprimer</span>
          </button>

          <span className="h-4 w-px bg-[#27272A] mx-0.5 sm:mx-1" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setSnapEnabled(!snapEnabled)}
            title="Magnétisme aux raccords"
            className={`p-1.5 rounded transition-colors ${
              snapEnabled ? "text-[#A78BFA] bg-[#232030]" : "text-[#71717A] hover:text-white"
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Zoom + Fit-to-View Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleFitToView}
            title="Ajuster toute la vidéo à la largeur de l'écran"
            className="px-2 py-1 rounded bg-[#22222B] hover:bg-[#2E2E3A] text-[11px] font-medium text-[#D4D4D8] hover:text-white flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            <Maximize2 className="w-3 h-3" />
            <span className="hidden sm:inline">Ajuster</span>
          </button>
          <button
            type="button"
            onClick={() => setTimelineZoom(Math.max(4, timelineZoom - 5))}
            title="Dézoomer"
            className="p-1 text-[#9A9AA6] hover:text-white transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            aria-label="Zoom de la timeline"
            min={4}
            max={64}
            value={timelineZoom}
            onChange={(e) => setTimelineZoom(Number(e.target.value))}
            className="studio-slider w-16 sm:w-28"
          />
          <button
            type="button"
            onClick={() => setTimelineZoom(Math.min(64, timelineZoom + 5))}
            title="Zoomer"
            className="p-1 text-[#9A9AA6] hover:text-white transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Track Headers + Horizontally Scrollable Lanes */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Fixed Left Track Headers */}
        <div className="w-[112px] sm:w-[154px] shrink-0 bg-[#151519] border-r border-[#27272A] flex flex-col">
          <div className="h-7 shrink-0 border-b border-[#27272A] px-3 flex items-center text-[10px] font-mono-time text-[#71717A]">
            PISTES (5)
          </div>

          <div className="h-9 shrink-0 border-b border-[#202026] px-3 flex items-center gap-2 text-[11px] text-[#D4D4D8]">
            <Captions className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
            <span className="truncate">Sous-titres</span>
          </div>

          <div className="h-16 shrink-0 border-b border-[#202026] px-3 flex items-center gap-2 text-[11px] text-[#D4D4D8]">
            <Film className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
            <span className="truncate">Visuel</span>
          </div>

          <div className="h-9 shrink-0 border-b border-[#202026] px-3 flex items-center justify-between gap-1 text-[11px] text-[#D4D4D8]">
            <div className="flex items-center gap-2 min-w-0">
              <Volume2 className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
              <span className="truncate">Effets SFX</span>
            </div>
            <button
              type="button"
              onClick={() => dispatch({ type: "TOGGLE_SFX_MUTE" })}
              title={sfxMuted ? "Activer les SFX" : "Couper les SFX"}
              className={`p-1 rounded transition-colors shrink-0 ${
                sfxMuted ? "text-rose-400 bg-rose-500/15" : "text-[#8E8E9E] hover:text-white"
              }`}
            >
              {sfxMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
            </button>
          </div>

          <div className="h-12 shrink-0 border-b border-[#202026] px-3 flex items-center justify-between gap-1 text-[11px] text-[#D4D4D8]">
            <div className="flex items-center gap-2 min-w-0">
              <Mic className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
              <span className="truncate">Voix Off</span>
            </div>
            <button
              type="button"
              onClick={() =>
                dispatch({ type: "UPDATE_VOICE_SETTINGS", patch: { muted: !voiceMuted } })
              }
              title={voiceMuted ? "Activer la voix off" : "Couper la voix off"}
              className={`p-1 rounded transition-colors shrink-0 ${
                voiceMuted ? "text-rose-400 bg-rose-500/15" : "text-[#8E8E9E] hover:text-white"
              }`}
            >
              {voiceMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
            </button>
          </div>

          <div className="flex-1 min-h-[36px] px-3 flex items-center justify-between gap-1 text-[11px] text-[#D4D4D8]">
            <div className="flex items-center gap-2 min-w-0">
              <Music className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
              <span className="truncate">Musique</span>
            </div>
            <button
              type="button"
              onClick={() =>
                dispatch({ type: "UPDATE_MUSIC_SETTINGS", patch: { muted: !musicMuted } })
              }
              title={musicMuted ? "Activer la musique" : "Couper la musique"}
              className={`p-1 rounded transition-colors shrink-0 ${
                musicMuted ? "text-rose-400 bg-rose-500/15" : "text-[#8E8E9E] hover:text-white"
              }`}
            >
              {musicMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
            </button>
          </div>
        </div>

        {/* Scrollable Tracks Canvas */}
        <div ref={scrollRef} className="flex-1 min-w-0 overflow-x-auto overflow-y-hidden touch-pan-x relative bg-[#101014]">
          <div style={{ width: trackWidthPx }} className="relative h-full flex flex-col">
            {/* Time Ruler */}
            <div
              onPointerDown={handleScrubStart}
              onPointerMove={handleScrubMove}
              className="h-7 shrink-0 border-b border-[#27272A] bg-[#16161B] relative cursor-ew-resize touch-none"
            >
              {rulerTicks.map((sec) => (
                <div
                  key={sec}
                  style={{ left: sec * timelineZoom }}
                  className="absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none"
                >
                  <span className="text-[10px] font-mono-time text-[#8A8A98] pl-1 pt-0.5 leading-none whitespace-nowrap">
                    {formatRulerTime(sec)}
                  </span>
                  <span className="w-px h-2 bg-[#34343F]" />
                </div>
              ))}
              {project.ctaSettings?.enabled &&
                project.ctaSettings.clips.map((clip) => {
                  const accent = project.ctaSettings?.accentColor || "#EF4444";
                  return (
                    <button
                      key={clip.id}
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setCurrentTime(clip.startTime);
                        setLeftTab("cta");
                        showToast(`Bouton « Liker & S'abonner » (${clip.label}) à ${clip.startTime.toFixed(1)}s`);
                      }}
                      style={{
                        left: clip.startTime * timelineZoom,
                        width: Math.max(18, clip.duration * timelineZoom),
                        backgroundColor: `${accent}33`,
                        borderColor: accent,
                      }}
                      title={`Liker & S'abonner · ${clip.label} (${formatRulerTime(clip.startTime)})`}
                      className="absolute bottom-0.5 h-3.5 rounded-sm border flex items-center gap-0.5 px-1 text-[8px] font-bold text-white whitespace-nowrap overflow-hidden hover:brightness-125 transition z-[4]"
                    >
                      <BellRing className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">{clip.label}</span>
                    </button>
                  );
                })}
            </div>

            {/* Track 1: Subtitles */}
            <div className="h-9 shrink-0 border-b border-[#1E1E24] relative bg-[#121216]">
              {project.subtitles.map((sub) => {
                const isSelected = selected?.kind === "subtitle" && selected.id === sub.id;
                const w = Math.max(16, sub.duration * timelineZoom - 2);
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setSelected({ kind: "subtitle", id: sub.id });
                      setCurrentTime(sub.startTime);
                    }}
                    style={{ left: sub.startTime * timelineZoom, width: w }}
                    className={`absolute top-1 bottom-1 rounded px-2 text-left text-[11px] font-medium truncate border transition-colors ${
                      isSelected
                        ? "bg-[#5B3FD9] border-[#C4B5FD] text-white"
                        : "bg-[#2C2350] border-[#43337A] text-[#E9D5FF] hover:bg-[#382C66]"
                    }`}
                  >
                    {sub.text || "Sous-titre vide"}
                  </button>
                );
              })}
            </div>

            {/* Track 2: Main Visual Scenes with Clickable Transition Diamonds */}
            <div className="h-16 shrink-0 border-b border-[#1E1E24] relative bg-[#101015]">
              {project.scenes.map((scene, idx) => {
                const isSelected = selected?.kind === "scene" && selected.id === scene.id;
                const w = Math.max(20, scene.duration * timelineZoom - 2);
                return (
                  <div
                    key={scene.id}
                    onClick={() => {
                      if (activeTool === "razor") {
                        const clickT = Math.max(
                          scene.startTime + 0.7,
                          Math.min(scene.startTime + scene.duration - 0.7, currentTime)
                        );
                        dispatch({ type: "SPLIT_SCENE_AT", time: clickT });
                        setActiveTool("select");
                        showToast("Scène découpée");
                        return;
                      }
                      setSelected({ kind: "scene", id: scene.id });
                      setCurrentTime(scene.startTime);
                    }}
                    style={{ left: scene.startTime * timelineZoom, width: w }}
                    className={`group absolute top-1.5 bottom-1.5 rounded-md overflow-visible border cursor-pointer transition-colors ${
                      isSelected
                        ? "border-[#7C5CFF] ring-1 ring-[#7C5CFF] z-[2]"
                        : "border-[#2D3548] hover:border-[#60A5FA]"
                    }`}
                  >
                    <div className="w-full h-full rounded-[5px] overflow-hidden relative">
                      <img
                        src={scene.mediaUrl}
                        alt={scene.title}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="w-full h-full object-cover pointer-events-none opacity-85"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent flex flex-col justify-end px-1.5 py-1 pointer-events-none">
                        <div className="flex items-center justify-between gap-1 text-[10px] leading-none">
                          <span className="font-semibold text-white truncate">{scene.title}</span>
                          {w > 54 && (
                            <span className="font-mono-time text-zinc-200 shrink-0">
                              {scene.duration.toFixed(1)}s
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Clickable transition diamond badge between clips */}
                    {idx > 0 && w >= 26 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected({ kind: "scene", id: scene.id });
                          setCurrentTime(Math.max(0, scene.startTime - 0.3));
                          setLeftTab("transitions");
                        }}
                        title={`Modifier la transition (${scene.transition})`}
                        className={`absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 z-10 w-4 h-4 rounded-sm border flex items-center justify-center transition-transform hover:scale-125 ${
                          scene.transition === "cut"
                            ? "bg-[#18181C] border-[#52525B]"
                            : "bg-[#18181C] border-[#60A5FA] hover:border-[#A78BFA]"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rotate-45 ${
                            scene.transition === "cut" ? "bg-[#71717A]" : "bg-[#60A5FA]"
                          }`}
                        />
                      </button>
                    )}

                    {/* Right-edge duration resize handle */}
                    <div
                      onPointerDown={(e) => handleResizeSceneStart(e, scene.id, scene.duration)}
                      title="Glisser pour ajuster la durée"
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize bg-[#7C5CFF]/0 hover:bg-[#7C5CFF]/80 transition-colors rounded-r"
                    />
                  </div>
                );
              })}
            </div>

            {/* Track 3: Sound Effects (SFX) */}
            <div
              className={`h-9 shrink-0 border-b border-[#1E1E24] relative bg-[#121216] transition-opacity ${
                sfxMuted ? "opacity-35" : "opacity-100"
              }`}
            >
              {project.sfxClips.map((clip) => {
                const isSelected = selected?.kind === "sfx" && selected.id === clip.id;
                const meta = SFX_CATALOG.find((s) => s.id === clip.sfxType);
                const w = Math.max(30, clip.duration * timelineZoom);
                return (
                  <div
                    key={clip.id}
                    onPointerDown={(e) => handleDragSfxStart(e, clip)}
                    style={{
                      left: clip.startTime * timelineZoom,
                      width: w,
                      borderColor: isSelected ? "#FFFFFF" : meta?.color || "#F59E0B",
                    }}
                    className={`absolute top-1 bottom-1 rounded px-1.5 flex items-center gap-1 border cursor-grab active:cursor-grabbing truncate ${
                      isSelected ? "bg-[#4A3615] text-white" : "bg-[#2A2213] text-[#FDE68A]"
                    }`}
                  >
                    <Volume2 className="w-3 h-3 shrink-0" />
                    <span className="text-[10px] font-medium truncate">{clip.name}</span>
                  </div>
                );
              })}
            </div>

            {/* Track 4: Voiceover (Real RMS Waveform + Scene Cut Markers) */}
            <div
              className={`h-12 shrink-0 border-b border-[#1E1E24] relative bg-[#0F1614] overflow-hidden transition-opacity ${
                voiceMuted ? "opacity-30" : "opacity-100"
              }`}
            >
              <div
                style={{
                  width: Math.max(
                    120,
                    (project.voiceSettings.importedAudioDuration ?? totalDuration) * timelineZoom
                  ),
                }}
                className={`absolute top-1 bottom-1 left-0 rounded border flex items-center px-1 gap-[1.5px] overflow-hidden ${
                  hasRealVoice
                    ? "bg-[#123328] border-[#2C7A5F]"
                    : "bg-[#142520] border-[#1F4238]"
                }`}
              >
                {voiceWaveformBars.map((h, i) => (
                  <div
                    key={i}
                    style={{ height: `${h}%` }}
                    className={`flex-1 min-w-[1px] rounded-full ${
                      hasRealVoice ? "bg-[#34D399]/80" : "bg-[#34D399]/40"
                    }`}
                  />
                ))}
                <span className="absolute left-2 top-0.5 text-[10px] font-medium text-[#A7F3D0] bg-[#0B1B16]/85 px-1.5 rounded pointer-events-none truncate max-w-[360px]">
                  {hasRealVoice
                    ? `MP3 Calé · ${project.voiceSettings.importedAudioName}`
                    : "Voix Off auto (FR) — importez votre MP3 pour synchroniser"}
                </span>
              </div>

              {/* Subtle vertical scene cut ticks aligned across the voiceover waveform */}
              {project.scenes.slice(1).map((scene) => (
                <div
                  key={`cut-${scene.id}`}
                  style={{ left: scene.startTime * timelineZoom }}
                  className="absolute top-1 bottom-1 w-px bg-white/25 pointer-events-none"
                />
              ))}
            </div>

            {/* Track 5: Background Music Bed */}
            <div
              className={`flex-1 min-h-[36px] relative bg-[#0E1319] overflow-hidden transition-opacity ${
                musicMuted ? "opacity-30" : "opacity-100"
              }`}
            >
              {musicActive ? (
                <div
                  style={{ width: Math.max(120, totalDuration * timelineZoom) }}
                  className="absolute top-1 bottom-1 left-0 rounded bg-[#112438] border border-[#1E4770] flex items-center px-1 gap-[2px] overflow-hidden"
                >
                  {musicBars.map((h, i) => (
                    <div
                      key={i}
                      style={{ height: `${Math.round(h * 0.68)}%` }}
                      className="flex-1 min-w-[1px] rounded-full bg-[#38BDF8]/45"
                    />
                  ))}
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-medium text-[#BAE6FD] bg-[#091624]/85 px-1.5 rounded pointer-events-none truncate max-w-[320px]">
                    {project.musicSettings.customAudioName ||
                      `Ambiance : ${project.musicSettings.trackId}`}{" "}
                    · {Math.round(project.musicSettings.volume * 100)}%
                  </span>
                </div>
              ) : (
                <div className="h-full px-3 flex items-center text-[10px] text-[#71717A]">
                  Aucune musique active (onglet Audio &amp; SFX)
                </div>
              )}
            </div>

            {/* Vertical Playhead Line */}
            <div
              style={{ left: currentTime * timelineZoom }}
              className="absolute top-0 bottom-0 w-px bg-[#F4F4F6] z-20 pointer-events-none"
            >
              <div className="w-3 h-3 -ml-[5.5px] bg-[#7C5CFF] border border-white rounded-b-sm" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
