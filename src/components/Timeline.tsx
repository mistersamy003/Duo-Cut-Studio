import React, { useMemo, useRef } from "react";
import {
  Captions,
  Film,
  Magnet,
  MousePointer2,
  Scissors,
  Trash2,
  Volume2,
  Waves,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import { formatRulerTime } from "../engine/canvasRenderer";
import { SFX_CATALOG } from "../data/presets";
import type { SfxClip } from "../types/editor";

const TRACK_HEADER_WIDTH = 148;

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

  // Ruler tick spacing adapts automatically to zoom
  const tickStepSec = useMemo(() => {
    if (timelineZoom >= 45) return 2;
    if (timelineZoom >= 22) return 5;
    if (timelineZoom >= 12) return 10;
    return 20;
  }, [timelineZoom]);

  const rulerTicks = useMemo(() => {
    const arr: number[] = [];
    const maxSec = Math.ceil(totalDuration + 10);
    for (let s = 0; s <= maxSec; s += tickStepSec) {
      arr.push(s);
    }
    return arr;
  }, [totalDuration, tickStepSec]);

  // Deterministic pseudo-waveform bars for voiceover & music visualization
  const waveformBars = useMemo(() => {
    const count = Math.min(480, Math.max(80, Math.floor(totalDuration * 1.4)));
    return Array.from({ length: count }, (_, i) => {
      const env = Math.abs(Math.sin(i * 0.42) * 0.55 + Math.cos(i * 0.17) * 0.35 + Math.sin(i * 1.15) * 0.18);
      return Math.max(12, Math.min(92, Math.round(env * 100)));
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
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setCurrentTime(pointerToTime(e.clientX));
  };

  const handleScrubMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    setCurrentTime(pointerToTime(e.clientX));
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

  return (
    <section
      className="h-[272px] shrink-0 bg-[#141418] border-t border-[#27272A] flex flex-col select-none"
      aria-label="Timeline multi-pistes"
    >
      {/* Timeline Toolbar */}
      <div className="h-10 shrink-0 px-3 bg-[#18181C] border-b border-[#27272A] flex items-center justify-between gap-4">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTool("select")}
            title="Outil Sélection"
            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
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
            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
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
            className="px-2 py-1 rounded text-xs font-medium flex items-center gap-1.5 text-[#9A9AA6] hover:text-rose-400 disabled:opacity-35 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Supprimer</span>
          </button>

          <span className="h-4 w-px bg-[#27272A] mx-1" aria-hidden="true" />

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

        {/* Zoom Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTimelineZoom(Math.max(8, timelineZoom - 6))}
            title="Dézoomer"
            className="p-1 text-[#9A9AA6] hover:text-white transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            aria-label="Zoom de la timeline"
            min={8}
            max={64}
            value={timelineZoom}
            onChange={(e) => setTimelineZoom(Number(e.target.value))}
            className="studio-slider w-24 sm:w-32"
          />
          <button
            type="button"
            onClick={() => setTimelineZoom(Math.min(64, timelineZoom + 6))}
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
        <div
          style={{ width: TRACK_HEADER_WIDTH }}
          className="shrink-0 bg-[#151519] border-r border-[#27272A] flex flex-col"
        >
          {/* Spacer matching ruler height */}
          <div className="h-7 shrink-0 border-b border-[#27272A] px-3 flex items-center text-[10px] font-mono-time text-[#71717A]">
            PISTES
          </div>
          <div className="h-10 shrink-0 border-b border-[#202026] px-3 flex items-center gap-2 text-xs text-[#D4D4D8]">
            <Captions className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
            <span className="truncate">Sous-titres</span>
          </div>
          <div className="h-16 shrink-0 border-b border-[#202026] px-3 flex items-center gap-2 text-xs text-[#D4D4D8]">
            <Film className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
            <span className="truncate">Visuel</span>
          </div>
          <div className="h-10 shrink-0 border-b border-[#202026] px-3 flex items-center gap-2 text-xs text-[#D4D4D8]">
            <Volume2 className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
            <span className="truncate">Effets SFX</span>
          </div>
          <div className="flex-1 min-h-[42px] px-3 flex items-center gap-2 text-xs text-[#D4D4D8]">
            <Waves className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
            <span className="truncate">Voix & Musique</span>
          </div>
        </div>

        {/* Scrollable Tracks Canvas */}
        <div ref={scrollRef} className="flex-1 min-w-0 overflow-x-auto overflow-y-hidden relative bg-[#101014]">
          <div style={{ width: trackWidthPx }} className="relative h-full flex flex-col">
            {/* Time Ruler */}
            <div
              onPointerDown={handleScrubStart}
              onPointerMove={handleScrubMove}
              className="h-7 shrink-0 border-b border-[#27272A] bg-[#16161B] relative cursor-ew-resize"
            >
              {rulerTicks.map((sec) => (
                <div
                  key={sec}
                  style={{ left: sec * timelineZoom }}
                  className="absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none"
                >
                  <span className="text-[10px] font-mono-time text-[#8A8A98] pl-1 pt-0.5 leading-none">
                    {formatRulerTime(sec)}
                  </span>
                  <span className="w-px h-2 bg-[#34343F]" />
                </div>
              ))}
            </div>

            {/* Track 1: Subtitles */}
            <div className="h-10 shrink-0 border-b border-[#1E1E24] relative bg-[#121216]">
              {project.subtitles.map((sub) => {
                const isSelected = selected?.kind === "subtitle" && selected.id === sub.id;
                const w = Math.max(24, sub.duration * timelineZoom - 2);
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setSelected({ kind: "subtitle", id: sub.id });
                      setCurrentTime(sub.startTime);
                    }}
                    style={{ left: sub.startTime * timelineZoom, width: w }}
                    className={`absolute top-1.5 bottom-1.5 rounded px-2 text-left text-[11px] font-medium truncate border transition-colors ${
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

            {/* Track 2: Main Visual Scenes with Transition Icons & Right Resize Handle */}
            <div className="h-16 shrink-0 border-b border-[#1E1E24] relative bg-[#101015]">
              {project.scenes.map((scene, idx) => {
                const isSelected = selected?.kind === "scene" && selected.id === scene.id;
                const w = Math.max(36, scene.duration * timelineZoom - 2);
                return (
                  <div
                    key={scene.id}
                    onClick={() => {
                      if (activeTool === "razor") {
                        const clickT = Math.max(scene.startTime + 0.7, Math.min(scene.startTime + scene.duration - 0.7, currentTime));
                        dispatch({ type: "SPLIT_SCENE_AT", time: clickT });
                        setActiveTool("select");
                        showToast("Scène découpée");
                        return;
                      }
                      setSelected({ kind: "scene", id: scene.id });
                      setCurrentTime(scene.startTime);
                    }}
                    style={{ left: scene.startTime * timelineZoom, width: w }}
                    className={`group absolute top-1.5 bottom-1.5 rounded-md overflow-hidden border cursor-pointer transition-colors ${
                      isSelected
                        ? "border-[#7C5CFF] ring-1 ring-[#7C5CFF]"
                        : "border-[#2D3548] hover:border-[#60A5FA]"
                    }`}
                  >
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
                        <span className="font-mono-time text-zinc-200 shrink-0">{scene.duration.toFixed(1)}s</span>
                      </div>
                    </div>

                    {/* Transition badge between clips */}
                    {idx > 0 && scene.transition !== "cut" && (
                      <div
                        title={`Transition : ${scene.transition}`}
                        className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 z-10 w-4 h-4 rounded-sm bg-[#18181C] border border-[#60A5FA] flex items-center justify-center pointer-events-none"
                      >
                        <span className="w-1.5 h-1.5 rotate-45 bg-[#60A5FA]" />
                      </div>
                    )}

                    {/* Right-edge duration resize handle */}
                    <div
                      onPointerDown={(e) => handleResizeSceneStart(e, scene.id, scene.duration)}
                      title="Glisser pour ajuster la durée"
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize bg-[#7C5CFF]/0 hover:bg-[#7C5CFF]/80 transition-colors"
                    />
                  </div>
                );
              })}
            </div>

            {/* Track 3: Sound Effects (SFX) */}
            <div className="h-10 shrink-0 border-b border-[#1E1E24] relative bg-[#121216]">
              {project.sfxClips.map((clip) => {
                const isSelected = selected?.kind === "sfx" && selected.id === clip.id;
                const meta = SFX_CATALOG.find((s) => s.id === clip.sfxType);
                const w = Math.max(46, clip.duration * timelineZoom);
                return (
                  <div
                    key={clip.id}
                    onPointerDown={(e) => handleDragSfxStart(e, clip)}
                    style={{
                      left: clip.startTime * timelineZoom,
                      width: w,
                      borderColor: isSelected ? "#FFFFFF" : meta?.color || "#F59E0B",
                    }}
                    className={`absolute top-1.5 bottom-1.5 rounded px-2 flex items-center gap-1 border cursor-grab active:cursor-grabbing truncate ${
                      isSelected ? "bg-[#4A3615] text-white" : "bg-[#2A2213] text-[#FDE68A]"
                    }`}
                  >
                    <Volume2 className="w-3 h-3 shrink-0" />
                    <span className="text-[10px] font-medium truncate">{clip.name}</span>
                  </div>
                );
              })}
            </div>

            {/* Track 4: Voiceover & Background Music Waveform */}
            <div className="flex-1 min-h-[42px] relative bg-[#0F1614] overflow-hidden">
              <div
                style={{ width: Math.max(120, totalDuration * timelineZoom) }}
                className="absolute top-1.5 bottom-1.5 left-0 rounded bg-[#142B24] border border-[#1F4A3D] flex items-center px-1 gap-[2px] overflow-hidden"
              >
                {waveformBars.map((h, i) => (
                  <div
                    key={i}
                    style={{ height: `${h}%` }}
                    className="flex-1 min-w-[2px] rounded-full bg-[#34D399]/60"
                  />
                ))}
                <span className="absolute left-2 top-1 text-[10px] font-medium text-[#A7F3D0] bg-[#0B1B16]/80 px-1.5 rounded pointer-events-none">
                  Voix Off (FR) · {project.musicSettings.customAudioName || `Musique: ${project.musicSettings.trackId}`}
                </span>
              </div>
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
