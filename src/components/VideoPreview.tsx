import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { getActiveCtaBounds } from "../engine/ctaRenderer";

type DragTarget =
  | { kind: "cta"; startX: number; startY: number; origX: number; origY: number }
  | { kind: "subtitle"; id: string; startX: number; startY: number; origXPct: number; origYPct: number }
  | { kind: "scene"; id: string; startX: number; startY: number; origOffX: number; origOffY: number };

interface OverlayRect {
  kind: "cta" | "subtitle";
  label: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
}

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
    setLeftTab,
    dispatch,
    showToast,
  } = useEditor();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [safeZones, setSafeZones] = useState(false);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragTarget | null>(null);

  const [mediaVersion, setMediaVersion] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hoveredKind, setHoveredKind] = useState<"cta" | "subtitle" | "scene" | null>(null);
  const [draggingKind, setDraggingKind] = useState<"cta" | "subtitle" | "scene" | null>(null);
  const [snapCenterX, setSnapCenterX] = useState(false);

  // Trigger redraw whenever an async image finishes loading
  useEffect(() => {
    setOnMediaLoaded(() => setMediaVersion((v) => v + 1));
  }, []);

  const dims = getLogicalDimensions(project.aspectRatio);

  const activeSubtitle = useMemo(
    () =>
      project.subtitles.find(
        (s) => s.text.trim().length > 0 && currentTime >= s.startTime && currentTime < s.startTime + s.duration
      ) ?? null,
    [project.subtitles, currentTime]
  );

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

  const computeHitRects = useCallback((): {
    cta: OverlayRect | null;
    subtitle: OverlayRect | null;
  } => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d") ?? null;

    let cta: OverlayRect | null = null;
    if (ctx && project.ctaSettings?.enabled) {
      const b = getActiveCtaBounds(ctx, project.ctaSettings, currentTime, dims.width, dims.height);
      if (b) {
        cta = {
          kind: "cta",
          label: "Bouton S'abonner",
          leftPct: ((b.cx - b.w / 2) / dims.width) * 100,
          topPct: ((b.cy - b.h / 2) / dims.height) * 100,
          widthPct: (b.w / dims.width) * 100,
          heightPct: (b.h / dims.height) * 100,
        };
      }
    }

    let subtitle: OverlayRect | null = null;
    if (activeSubtitle) {
      const isVertical = dims.width < dims.height;
      const boxWPct = isVertical ? 82 : 68;
      const boxHPct = isVertical ? 14 : 18;
      const cxPct = activeSubtitle.xPercent ?? 50;
      const cyPct = activeSubtitle.yPercent;
      subtitle = {
        kind: "subtitle",
        label: "Sous-titre",
        leftPct: cxPct - boxWPct / 2,
        topPct: cyPct - boxHPct / 2,
        widthPct: boxWPct,
        heightPct: boxHPct,
      };
    }

    return { cta, subtitle };
  }, [project.ctaSettings, activeSubtitle, currentTime, dims.width, dims.height]);

  const getLocalPct = (clientX: number, clientY: number): { xPct: number; yPct: number } | null => {
    const el = frameRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return {
      xPct: ((clientX - r.left) / r.width) * 100,
      yPct: ((clientY - r.top) / r.height) * 100,
    };
  };

  const hitTestPoint = (xPct: number, yPct: number): "cta" | "subtitle" | "scene" => {
    const { cta, subtitle } = computeHitRects();
    if (
      cta &&
      xPct >= cta.leftPct - 1 &&
      xPct <= cta.leftPct + cta.widthPct + 1 &&
      yPct >= cta.topPct - 1.5 &&
      yPct <= cta.topPct + cta.heightPct + 1.5
    ) {
      return "cta";
    }
    if (
      subtitle &&
      xPct >= subtitle.leftPct &&
      xPct <= subtitle.leftPct + subtitle.widthPct &&
      yPct >= subtitle.topPct &&
      yPct <= subtitle.topPct + subtitle.heightPct
    ) {
      return "subtitle";
    }
    return "scene";
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getLocalPct(e.clientX, e.clientY);
    if (!pt) return;

    const hit = hitTestPoint(pt.xPct, pt.yPct);
    const { cta } = computeHitRects();

    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingKind(hit);
    setHoveredKind(hit);

    if (hit === "cta" && project.ctaSettings) {
      setLeftTab("cta");
      const origX = cta ? (cta.leftPct + cta.widthPct / 2) / 100 : 0.5;
      const origY = cta ? (cta.topPct + cta.heightPct / 2) / 100 : 0.78;
      dragRef.current = {
        kind: "cta",
        startX: e.clientX,
        startY: e.clientY,
        origX,
        origY,
      };
    } else if (hit === "subtitle" && activeSubtitle) {
      setSelected({ kind: "subtitle", id: activeSubtitle.id });
      dragRef.current = {
        kind: "subtitle",
        id: activeSubtitle.id,
        startX: e.clientX,
        startY: e.clientY,
        origXPct: activeSubtitle.xPercent ?? 50,
        origYPct: activeSubtitle.yPercent,
      };
    } else if (activeScene) {
      setSelected({ kind: "scene", id: activeScene.id });
      dragRef.current = {
        kind: "scene",
        id: activeScene.id,
        startX: e.clientX,
        startY: e.clientY,
        origOffX: activeScene.offsetX,
        origOffY: activeScene.offsetY,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = frameRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;

    const drag = dragRef.current;
    if (!drag) {
      const pt = getLocalPct(e.clientX, e.clientY);
      if (pt) setHoveredKind(hitTestPoint(pt.xPct, pt.yPct));
      return;
    }

    const dxNorm = (e.clientX - drag.startX) / r.width;
    const dyNorm = (e.clientY - drag.startY) / r.height;

    if (drag.kind === "cta") {
      let nextX = Math.max(0.06, Math.min(0.94, drag.origX + dxNorm));
      const nextY = Math.max(0.08, Math.min(0.92, drag.origY + dyNorm));
      if (Math.abs(nextX - 0.5) < 0.025) {
        nextX = 0.5;
        setSnapCenterX(true);
      } else {
        setSnapCenterX(false);
      }
      dispatch({
        type: "UPDATE_CTA_SETTINGS",
        patch: {
          customX: Number(nextX.toFixed(4)),
          customY: Number(nextY.toFixed(4)),
        },
      });
    } else if (drag.kind === "subtitle") {
      let nextXPct = Math.max(12, Math.min(88, drag.origXPct + dxNorm * 100));
      const nextYPct = Math.max(10, Math.min(92, drag.origYPct + dyNorm * 100));
      if (Math.abs(nextXPct - 50) < 2.5) {
        nextXPct = 50;
        setSnapCenterX(true);
      } else {
        setSnapCenterX(false);
      }
      dispatch({
        type: "UPDATE_SUBTITLE",
        id: drag.id,
        patch: {
          xPercent: Number(nextXPct.toFixed(1)),
          yPercent: Number(nextYPct.toFixed(1)),
        },
      });
    } else if (drag.kind === "scene") {
      let nextOffX = Math.max(-55, Math.min(55, drag.origOffX + dxNorm * 100));
      const nextOffY = Math.max(-55, Math.min(55, drag.origOffY + dyNorm * 100));
      if (Math.abs(nextOffX) < 1.5) {
        nextOffX = 0;
        setSnapCenterX(true);
      } else {
        setSnapCenterX(false);
      }
      dispatch({
        type: "UPDATE_SCENE",
        id: drag.id,
        patch: {
          offsetX: Number(nextOffX.toFixed(1)),
          offsetY: Number(nextOffY.toFixed(1)),
        },
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setDraggingKind(null);
    setSnapCenterX(false);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const pt = getLocalPct(e.clientX, e.clientY);
    if (!pt) return;
    const hit = hitTestPoint(pt.xPct, pt.yPct);
    if (hit === "cta") {
      dispatch({ type: "UPDATE_CTA_SETTINGS", patch: { customX: 0.5 } });
      showToast("Bouton S'abonner recentré");
    } else if (hit === "subtitle" && activeSubtitle) {
      dispatch({ type: "UPDATE_SUBTITLE", id: activeSubtitle.id, patch: { xPercent: 50 } });
      showToast("Sous-titre recentré");
    } else if (activeScene) {
      dispatch({ type: "UPDATE_SCENE", id: activeScene.id, patch: { offsetX: 0, offsetY: 0 } });
      showToast("Cadrage de scène réinitialisé");
    }
  };

  const activeHighlight = useMemo(() => {
    const targetKind = draggingKind ?? hoveredKind;
    if (targetKind !== "cta" && targetKind !== "subtitle") return null;
    const rects = computeHitRects();
    return targetKind === "cta" ? rects.cta : rects.subtitle;
  }, [draggingKind, hoveredKind, computeHitRects]);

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
              Glisser pour déplacer · Double-clic pour centrer
            </span>
          </div>
        )}

        <div
          ref={frameRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            if (!dragRef.current) setHoveredKind(null);
          }}
          onDoubleClick={handleDoubleClick}
          className={`relative bg-[#070709] border border-[#27272A] rounded-lg overflow-hidden shadow-2xl touch-none select-none flex items-center justify-center ${
            draggingKind ? "cursor-grabbing" : hoveredKind ? "cursor-grab" : "cursor-default"
          } ${
            project.aspectRatio === "16:9"
              ? "w-full max-w-[960px] aspect-video max-h-[calc(100%-22px)]"
              : "h-full max-h-[calc(100%-22px)] aspect-[9/16]"
          }`}
        >
          <canvas
            ref={canvasRef}
            width={dims.width}
            height={dims.height}
            className="w-full h-full object-contain block pointer-events-none"
          />
          {project.aspectRatio === "9:16" && (
            <>
              {safeZones && (
                <div aria-hidden="true" className="absolute top-[12%] bottom-[22%] left-[5%] right-[15%] border border-dashed border-[#FACC15]/80 pointer-events-none" />
              )}
              <button type="button" onClick={() => setSafeZones((v) => !v)} aria-pressed={safeZones}
                title="Zones masquées par TikTok et Instagram (repères approximatifs)"
                className="absolute top-2 left-2 z-10 px-2 py-1 rounded bg-black/60 text-[10px] text-white">
                Zones sûres
              </button>
            </>
          )}

          {/* Subtle center snap guideline during dragging */}
          {draggingKind && snapCenterX && (
            <div
              aria-hidden="true"
              className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-[#7C5CFF]/85 shadow-[0_0_6px_rgba(124,92,255,0.8)] pointer-events-none"
            />
          )}

          {/* Subtle hover / drag outline (live preview only — never baked into export) */}
          {activeHighlight && (
            <div
              aria-hidden="true"
              style={{
                left: `${activeHighlight.leftPct}%`,
                top: `${activeHighlight.topPct}%`,
                width: `${activeHighlight.widthPct}%`,
                height: `${activeHighlight.heightPct}%`,
              }}
              className={`absolute rounded-lg border border-dashed pointer-events-none transition-colors ${
                draggingKind
                  ? "border-[#7C5CFF] bg-[#7C5CFF]/10"
                  : "border-white/55 bg-white/[0.03]"
              }`}
            >
              <span className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-[#0F0F14]/90 border border-[#7C5CFF]/60 text-[9px] font-semibold text-white whitespace-nowrap">
                {activeHighlight.label}
              </span>
            </div>
          )}

          {/* Scene drag indicator badge */}
          {draggingKind === "scene" && (
            <span
              aria-hidden="true"
              className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#0F0F14]/90 border border-[#7C5CFF]/60 text-[10px] font-semibold text-white pointer-events-none"
            >
              Cadrage scène
            </span>
          )}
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
