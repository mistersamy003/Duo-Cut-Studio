import React, { useEffect, useRef, useState } from "react";
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import {
  formatTimecode,
  getLogicalDimensions,
  renderEditorFrame,
  setOnMediaLoaded,
} from "../engine/canvasRenderer";

export const VideoPreview: React.FC = () => {
  const {
    project,
    totalDuration,
    currentTime,
    isPlaying,
    togglePlay,
    playbackRate,
    setPlaybackRate,
    isMuted,
    toggleMute,
    activeScene,
    stepScene,
    setSelected,
  } = useEditor();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mediaVersion, setMediaVersion] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Trigger redraw whenever an async image finishes loading
  useEffect(() => {
    setOnMediaLoaded(() => setMediaVersion((v) => v + 1));
  }, []);

  const dims = getLogicalDimensions(project.aspectRatio);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== dims.width || canvas.height !== dims.height) {
      canvas.width = dims.width;
      canvas.height = dims.height;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    renderEditorFrame({
      ctx,
      width: dims.width,
      height: dims.height,
      scenes: project.scenes,
      subtitles: project.subtitles,
      effects: project.globalEffects,
      ctaSettings: project.ctaSettings,
      currentTime,
    });
  }, [project, currentTime, dims.width, dims.height, mediaVersion]);

  const containerClasses = isFullscreen
    ? "fixed inset-0 z-50 bg-[#08080A] flex flex-col"
    : "flex-1 min-w-0 min-h-0 bg-[#0F0F12] flex flex-col";

  return (
    <section className={containerClasses} aria-label="Aperçu vidéo temps réel">
      {/* Canvas viewport area */}
      <div className="flex-1 min-h-0 p-2.5 sm:p-5 flex flex-col items-center justify-center relative overflow-hidden">
        {activeScene && (
          <div className="w-full max-w-[960px] mb-1.5 sm:mb-2 flex items-center justify-between text-[11px] sm:text-xs text-[#9A9AA6] px-1 gap-2">
            <span className="truncate">
              {activeScene.chapter}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {activeScene.title}
            </span>
            <span className="font-mono-time whitespace-nowrap shrink-0 hidden sm:inline">
              {project.aspectRatio === "16:9" ? "1920 × 1080" : "1080 × 1920"}
              <span className="mx-1.5" aria-hidden="true">·</span>
              30 ips
            </span>
          </div>
        )}

        <div
          onClick={() => {
            if (activeScene) setSelected({ kind: "scene", id: activeScene.id });
          }}
          className={`relative bg-[#070709] border border-[#27272A] rounded-lg overflow-hidden shadow-2xl cursor-pointer flex items-center justify-center ${
            project.aspectRatio === "16:9"
              ? "w-full max-w-[960px] aspect-video max-h-[calc(100%-22px)]"
              : "h-full max-h-[calc(100%-22px)] aspect-[9/16]"
          }`}
        >
          <canvas
            ref={canvasRef}
            width={dims.width}
            height={dims.height}
            className="w-full h-full object-contain block"
          />
        </div>
      </div>

      {/* Transport Controls Bar */}
      <div className="h-12 shrink-0 bg-[#141418] border-t border-[#27272A] px-2.5 sm:px-4 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Timecode */}
        <div className="flex items-center gap-1 sm:gap-2 min-w-0">
          <span className="font-mono-time text-[11px] sm:text-sm font-medium text-white whitespace-nowrap">
            {formatTimecode(currentTime)}
          </span>
          <span className="text-[#52525B] font-mono-time text-[11px] sm:text-xs">/</span>
          <span className="font-mono-time text-[11px] sm:text-sm text-[#9A9AA6] whitespace-nowrap">
            {formatTimecode(totalDuration)}
          </span>
        </div>

        {/* Center: Playback controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => stepScene(-1)}
            title="Scène précédente"
            aria-label="Scène précédente"
            className="p-1.5 rounded-md text-[#A1A1AA] hover:text-white hover:bg-[#22222A] transition-colors"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            title="Lecture / Pause (Espace)"
            aria-label={isPlaying ? "Pause" : "Lecture"}
            className="w-9 h-9 rounded-full bg-[#7C5CFF] hover:bg-[#8B6FFF] text-white flex items-center justify-center transition-colors"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => stepScene(1)}
            title="Scène suivante"
            aria-label="Scène suivante"
            className="p-1.5 rounded-md text-[#A1A1AA] hover:text-white hover:bg-[#22222A] transition-colors"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Speed, Mute, Fullscreen */}
        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Vitesse de lecture"
            value={playbackRate}
            onChange={(e) => setPlaybackRate(Number(e.target.value))}
            className="bg-[#1E1E24] border border-[#2C2C35] rounded px-2 py-1 text-xs font-mono-time text-[#E4E4E7] outline-none hover:border-[#3F3F4C]"
          >
            <option value={0.5}>0.5×</option>
            <option value={1}>1.0×</option>
            <option value={1.25}>1.25×</option>
            <option value={1.5}>1.5×</option>
            <option value={2}>2.0×</option>
          </select>

          <button
            type="button"
            onClick={toggleMute}
            title={isMuted ? "Activer le son" : "Couper le son"}
            aria-label={isMuted ? "Activer le son" : "Couper le son"}
            className="p-1.5 rounded-md text-[#A1A1AA] hover:text-white hover:bg-[#22222A] transition-colors"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            title={isFullscreen ? "Réduire l'aperçu" : "Agrandir l'aperçu"}
            aria-label={isFullscreen ? "Réduire l'aperçu" : "Agrandir l'aperçu"}
            className="p-1.5 rounded-md text-[#A1A1AA] hover:text-white hover:bg-[#22222A] transition-colors"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </section>
  );
};
