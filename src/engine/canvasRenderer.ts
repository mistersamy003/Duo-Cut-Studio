import type {
  AspectRatio,
  CtaOverlaySettings,
  GlobalEffects,
  SceneClip,
  SubtitleClip,
} from "../types/editor";
import { getSubtitlePreset } from "../data/presets";
import { drawCtaOverlay } from "./ctaRenderer";

const imageCache = new Map<string, HTMLImageElement | "loading" | "error">();
const videoCache = new Map<string, HTMLVideoElement>();
let onMediaLoadedCallback: (() => void) | null = null;

export function setOnMediaLoaded(cb: () => void): void {
  onMediaLoadedCallback = cb;
}

export function getOrLoadImage(url: string): HTMLImageElement | null {
  if (!url) return null;
  const cached = imageCache.get(url);
  if (cached instanceof HTMLImageElement) return cached;
  if (cached === "loading" || cached === "error") return null;

  imageCache.set(url, "loading");
  const img = new Image();
  // Enable CORS for external AI images (e.g. Pollinations) so Canvas export remains untainted when possible
  if (url.startsWith("http://") || url.startsWith("https://")) {
    img.crossOrigin = "anonymous";
  }
  img.referrerPolicy = "no-referrer";
  img.onload = () => {
    imageCache.set(url, img);
    onMediaLoadedCallback?.();
  };
  img.onerror = () => {
    imageCache.set(url, "error");
    onMediaLoadedCallback?.();
  };
  img.src = url;
  return null;
}

export function getMediaStatus(url: string): "ready" | "loading" | "error" | "idle" {
  const cached = imageCache.get(url);
  if (cached instanceof HTMLImageElement) return "ready";
  if (cached === "loading") return "loading";
  if (cached === "error") return "error";
  return "idle";
}

export function getOrLoadVideo(url: string): HTMLVideoElement | null {
  if (!url) return null;
  let vid = videoCache.get(url);
  if (!vid) {
    vid = document.createElement("video");
    vid.src = url;
    vid.muted = true;
    vid.loop = true;
    vid.playsInline = true;
    vid.crossOrigin = "anonymous";
    vid.preload = "auto";
    videoCache.set(url, vid);
  }
  return vid;
}

export function clearMediaCacheEntry(url: string): void {
  imageCache.delete(url);
}

export function getLogicalDimensions(aspectRatio: AspectRatio): { width: number; height: number } {
  return aspectRatio === "16:9"
    ? { width: 1280, height: 720 }
    : { width: 720, height: 1280 };
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  srcW: number,
  srcH: number,
  canvasW: number,
  canvasH: number,
  extraScale: number,
  tx: number,
  ty: number
): void {
  if (!srcW || !srcH) return;
  const srcRatio = srcW / srcH;
  const dstRatio = canvasW / canvasH;
  let drawW = canvasW;
  let drawH = canvasH;

  if (srcRatio > dstRatio) {
    drawH = canvasH;
    drawW = canvasH * srcRatio;
  } else {
    drawW = canvasW;
    drawH = canvasW / srcRatio;
  }

  drawW *= extraScale;
  drawH *= extraScale;

  const dx = (canvasW - drawW) / 2 + tx;
  const dy = (canvasH - drawH) / 2 + ty;
  ctx.drawImage(source, dx, dy, drawW, drawH);
}

function drawArtisticFallback(
  ctx: CanvasRenderingContext2D,
  scene: SceneClip,
  width: number,
  height: number,
  time: number
): void {
  const hueBase = (scene.title.length * 37 + Math.round(scene.startTime * 11)) % 360;
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, `hsl(${hueBase}, 35%, 14%)`);
  grad.addColorStop(0.5, `hsl(${(hueBase + 42) % 360}, 42%, 18%)`);
  grad.addColorStop(1, "#0F0F12");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle animated light orb
  const orbX = width * (0.35 + 0.3 * Math.sin(time * 0.4 + scene.startTime));
  const orbY = height * (0.35 + 0.18 * Math.cos(time * 0.3));
  const rad = ctx.createRadialGradient(orbX, orbY, 10, orbX, orbY, Math.max(width, height) * 0.45);
  rad.addColorStop(0, "rgba(124, 92, 255, 0.28)");
  rad.addColorStop(1, "rgba(15, 15, 18, 0)");
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, width, height);

  // Subtle editorial frame text when image is loading/offline
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  const step = 64;
  for (let x = 0; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  ctx.restore();

  const status = getMediaStatus(scene.mediaUrl);
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(244,244,246,0.75)";
  ctx.font = `600 ${Math.round(height * 0.032)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(scene.chapter || scene.title, width / 2, height * 0.44);
  ctx.fillStyle = "rgba(154,154,166,0.85)";
  ctx.font = `400 ${Math.round(height * 0.02)}px "Plus Jakarta Sans", sans-serif`;
  const msg = status === "loading" ? "Chargement du visuel IA…" : "Visuel de scène";
  ctx.fillText(msg, width / 2, height * 0.49);
  ctx.restore();
}

function computeKenBurns(
  scene: SceneClip,
  localProgress: number,
  width: number,
  height: number
): { scale: number; tx: number; ty: number } {
  const p = Math.max(0, Math.min(1, localProgress));
  let kbScale = 1.04;
  let kbX = 0;
  let kbY = 0;

  switch (scene.motion) {
    case "zoom-in":
      kbScale = 1.0 + p * 0.14;
      break;
    case "zoom-out":
      kbScale = 1.15 - p * 0.14;
      break;
    case "pan-left":
      kbScale = 1.12;
      kbX = width * (0.045 - p * 0.09);
      break;
    case "pan-right":
      kbScale = 1.12;
      kbX = width * (-0.045 + p * 0.09);
      break;
    case "static":
    default:
      kbScale = 1.0;
      break;
  }

  return {
    scale: kbScale * Math.max(0.5, scene.scale),
    tx: kbX + (scene.offsetX / 100) * width,
    ty: kbY + (scene.offsetY / 100) * height,
  };
}

function drawSceneLayer(
  ctx: CanvasRenderingContext2D,
  scene: SceneClip,
  localProgress: number,
  width: number,
  height: number,
  globalTime: number,
  extraTransform?: { alpha?: number; tx?: number; scaleMult?: number }
): void {
  const alpha = (extraTransform?.alpha ?? 1) * Math.max(0, Math.min(1, scene.opacity));
  if (alpha <= 0.005) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  const sepia = scene.sepia ?? 0;
  const grayscale = scene.grayscale ?? 0;
  const hue = scene.hueRotate ?? 0;
  ctx.filter = `brightness(${scene.brightness}%) contrast(${scene.contrast}%) saturate(${scene.saturation}%) sepia(${sepia}%) grayscale(${grayscale}%) hue-rotate(${hue}deg)`;

  const kb = computeKenBurns(scene, localProgress, width, height);
  const scale = kb.scale * (extraTransform?.scaleMult ?? 1);
  const tx = kb.tx + (extraTransform?.tx ?? 0);
  const ty = kb.ty;

  if (scene.mediaType === "video") {
    const vid = getOrLoadVideo(scene.mediaUrl);
    if (vid && vid.readyState >= 2) {
      drawCoverImage(ctx, vid, vid.videoWidth, vid.videoHeight, width, height, scale, tx, ty);
    } else {
      drawArtisticFallback(ctx, scene, width, height, globalTime);
    }
  } else {
    const img = getOrLoadImage(scene.mediaUrl);
    if (img && img.complete && img.naturalWidth > 0) {
      drawCoverImage(ctx, img, img.naturalWidth, img.naturalHeight, width, height, scale, tx, ty);
    } else {
      drawArtisticFallback(ctx, scene, width, height, globalTime);
    }
  }

  ctx.restore();
}

function drawGlobalOverlays(
  ctx: CanvasRenderingContext2D,
  effects: GlobalEffects,
  width: number,
  height: number,
  time: number
): void {
  // Subtle bottom contrast scrim so subtitles always remain legible
  const scrim = ctx.createLinearGradient(0, height * 0.62, 0, height);
  scrim.addColorStop(0, "rgba(0,0,0,0)");
  scrim.addColorStop(1, "rgba(0,0,0,0.52)");
  ctx.fillStyle = scrim;
  ctx.fillRect(0, height * 0.62, width, height * 0.38);

  // Floating atmospheric dust particles
  if (effects.particles > 0) {
    const count = Math.round((effects.particles / 100) * 42);
    ctx.save();
    for (let i = 0; i < count; i++) {
      const seed = i * 97.31;
      const x = ((Math.sin(seed) * 0.5 + 0.5) * width + time * (10 + (i % 7) * 4)) % width;
      const y = ((Math.cos(seed * 1.7) * 0.5 + 0.5) * height - time * (6 + (i % 5) * 3) + height * 10) % height;
      const r = 1.1 + (i % 4) * 0.9;
      const alpha = 0.14 + 0.22 * (0.5 + 0.5 * Math.sin(time * 1.8 + seed));
      ctx.fillStyle = i % 3 === 0 ? `rgba(167, 139, 250, ${alpha})` : `rgba(255, 244, 214, ${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Chromatic accent edge glow (subtle lens aberration)
  if (effects.chromatic > 0) {
    const amt = (effects.chromatic / 100) * 0.22;
    ctx.save();
    const gL = ctx.createLinearGradient(0, 0, width * 0.14, 0);
    gL.addColorStop(0, `rgba(59,130,246,${amt})`);
    gL.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gL;
    ctx.fillRect(0, 0, width * 0.14, height);

    const gR = ctx.createLinearGradient(width * 0.86, 0, width, 0);
    gR.addColorStop(0, "rgba(0,0,0,0)");
    gR.addColorStop(1, `rgba(124,92,255,${amt})`);
    ctx.fillStyle = gR;
    ctx.fillRect(width * 0.86, 0, width * 0.14, height);
    ctx.restore();
  }

  // Vignette
  if (effects.vignette > 0) {
    const strength = (effects.vignette / 100) * 0.72;
    const rad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.3,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    rad.addColorStop(0, "rgba(0,0,0,0)");
    rad.addColorStop(1, `rgba(5,5,8,${strength})`);
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, width, height);
  }

  // Procedural film grain speckles (lightweight & fast at 60fps)
  if (effects.filmGrain > 0) {
    const grainCount = Math.round((effects.filmGrain / 100) * 420);
    const frameSeed = Math.floor(time * 24) * 131.7;
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.065)";
    for (let i = 0; i < grainCount; i++) {
      const gx = ((Math.sin(frameSeed + i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const gy = ((Math.sin(frameSeed + i * 78.233) * 19341.123) % 1 + 1) % 1;
      ctx.fillRect(gx * width, gy * height, 2, 2);
    }
    ctx.restore();
  }

  // Optional cinematic 2.39:1 letterbox bars
  if (effects.letterbox) {
    const barH = Math.round(height * 0.085);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }
}

function drawAnimatedSubtitle(
  ctx: CanvasRenderingContext2D,
  sub: SubtitleClip,
  currentTime: number,
  width: number,
  height: number
): void {
  const rawText = sub.text.trim();
  if (!rawText) return;

  const preset = getSubtitlePreset(sub.presetId);
  const words = rawText.split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const localT = Math.max(0, currentTime - sub.startTime);
  const progress = sub.duration > 0 ? Math.min(0.999, localT / sub.duration) : 0;
  const activeWordIdx = Math.floor(progress * words.length);

  // Show dynamic chunks of 4 words (Hormozi/CapCut pacing) or full wrapped sentence for cinema style
  const chunkSize = sub.presetId === "cinema" ? 9 : sub.karaoke ? 4 : 7;
  const chunkStart = Math.floor(activeWordIdx / chunkSize) * chunkSize;
  const visibleWords = words.slice(chunkStart, chunkStart + chunkSize);
  const activeInChunk = activeWordIdx - chunkStart;

  const scaleFactor = width < height ? 0.84 : 1;
  const fontSize = Math.round(sub.fontSize * scaleFactor * (width / 1280));
  const clampedFontSize = Math.max(22, fontSize);

  ctx.save();
  ctx.font = `800 ${clampedFontSize}px ${sub.fontFamily || preset.fontFamily}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  const displayWords = visibleWords.map((w) => (sub.uppercase ? w.toUpperCase() : w));
  const maxWidth = width * 0.84;
  const spaceW = ctx.measureText(" ").width * 1.15;

  // Wrap visible words into lines
  const lines: Array<Array<{ word: string; idx: number; w: number }>> = [];
  let currentLine: Array<{ word: string; idx: number; w: number }> = [];
  let lineWidth = 0;

  displayWords.forEach((word, i) => {
    const w = ctx.measureText(word).width;
    if (currentLine.length > 0 && lineWidth + spaceW + w > maxWidth) {
      lines.push(currentLine);
      currentLine = [{ word, idx: i, w }];
      lineWidth = w;
    } else {
      lineWidth += (currentLine.length > 0 ? spaceW : 0) + w;
      currentLine.push({ word, idx: i, w });
    }
  });
  if (currentLine.length > 0) lines.push(currentLine);

  const lineHeight = clampedFontSize * 1.26;
  const totalHeight = lines.length * lineHeight;
  const centerX = ((sub.xPercent ?? 50) / 100) * width;
  const centerY = (sub.yPercent / 100) * height;
  const startY = centerY - totalHeight / 2 + lineHeight / 2;

  // Background plate if preset uses one
  if (preset.bgColor && preset.bgColor !== "transparent") {
    let maxLineW = 0;
    lines.forEach((line) => {
      const lw = line.reduce((sum, item, idx) => sum + item.w + (idx > 0 ? spaceW : 0), 0);
      if (lw > maxLineW) maxLineW = lw;
    });
    const padX = Math.round(clampedFontSize * 0.55);
    const padY = Math.round(clampedFontSize * 0.3);
    const boxX = centerX - maxLineW / 2 - padX;
    const boxY = centerY - totalHeight / 2 - padY;
    const boxW = maxLineW + padX * 2;
    const boxH = totalHeight + padY * 2;
    const radius = Math.min(18, boxH * 0.25);

    ctx.fillStyle = preset.bgColor;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, radius);
    ctx.fill();
  }

  lines.forEach((line, lineIdx) => {
    const lw = line.reduce((sum, item, idx) => sum + item.w + (idx > 0 ? spaceW : 0), 0);
    let cursorX = centerX - lw / 2;
    const y = startY + lineIdx * lineHeight;

    line.forEach((item) => {
      const isCurrent = sub.karaoke && item.idx === activeInChunk;
      const wordPop = isCurrent ? 1.09 : 1.0;

      ctx.save();
      ctx.translate(cursorX + item.w / 2, y);
      ctx.scale(wordPop, wordPop);

      // Highlight pill behind active word for Karaoké Électrique preset
      if (isCurrent && sub.presetId === "karaoke") {
        const px = 10;
        const py = 6;
        ctx.fillStyle = sub.accentColor || preset.accentColor;
        ctx.beginPath();
        ctx.roundRect(-item.w / 2 - px, -clampedFontSize / 2 - py / 2, item.w + px * 2, clampedFontSize + py, 10);
        ctx.fill();
      }

      if (preset.strokeWidth > 0) {
        ctx.lineJoin = "round";
        ctx.miterLimit = 2;
        ctx.strokeStyle = preset.strokeColor;
        ctx.lineWidth = preset.strokeWidth * (width / 1280);
        ctx.strokeText(item.word, -item.w / 2, 0);
      }

      if (isCurrent && sub.presetId !== "karaoke") {
        ctx.fillStyle = sub.accentColor || preset.accentColor;
      } else {
        ctx.fillStyle = sub.textColor || preset.textColor;
      }

      ctx.fillText(item.word, -item.w / 2, 0);
      ctx.restore();

      cursorX += item.w + spaceW;
    });
  });

  ctx.restore();
}

export interface RenderFrameOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  scenes: SceneClip[];
  subtitles: SubtitleClip[];
  effects: GlobalEffects;
  ctaSettings?: CtaOverlaySettings;
  currentTime: number;
}

export function renderEditorFrame({
  ctx,
  width,
  height,
  scenes,
  subtitles,
  effects,
  ctaSettings,
  currentTime,
}: RenderFrameOptions): void {
  ctx.fillStyle = "#08080A";
  ctx.fillRect(0, 0, width, height);

  if (scenes.length === 0) {
    ctx.fillStyle = "#18181C";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#9A9AA6";
    ctx.font = `600 ${Math.round(height * 0.03)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("Aucune scène sur la timeline", width / 2, height / 2 - 10);
    ctx.font = `400 ${Math.round(height * 0.02)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText("Cliquez sur « Générer avec l'IA » pour créer une vidéo complète.", width / 2, height / 2 + 24);
    return;
  }

  // Find active scene index
  let activeIdx = scenes.findIndex(
    (s) => currentTime >= s.startTime && currentTime < s.startTime + s.duration
  );
  if (activeIdx === -1) {
    activeIdx = currentTime < scenes[0].startTime ? 0 : scenes.length - 1;
  }

  const activeScene = scenes[activeIdx];
  const prevScene = activeIdx > 0 ? scenes[activeIdx - 1] : null;
  const localTime = Math.max(0, currentTime - activeScene.startTime);
  const localProgress = activeScene.duration > 0 ? Math.min(1, localTime / activeScene.duration) : 0;

  const transitionDuration = 0.55;
  const inTransition = prevScene !== null && activeScene.transition !== "cut" && localTime < transitionDuration;

  if (inTransition && prevScene) {
    const t = easeOutCubic(Math.max(0, Math.min(1, localTime / transitionDuration)));
    switch (activeScene.transition) {
      case "crossfade":
        drawSceneLayer(ctx, prevScene, 1, width, height, currentTime, { alpha: 1 - t });
        drawSceneLayer(ctx, activeScene, localProgress, width, height, currentTime, { alpha: t });
        break;
      case "zoom-burst":
        drawSceneLayer(ctx, prevScene, 1, width, height, currentTime, {
          alpha: 1 - t,
          scaleMult: 1 + t * 0.35,
        });
        drawSceneLayer(ctx, activeScene, localProgress, width, height, currentTime, {
          alpha: t,
          scaleMult: 1.25 - t * 0.25,
        });
        break;
      case "whip-pan":
        drawSceneLayer(ctx, prevScene, 1, width, height, currentTime, {
          tx: -t * width * 0.9,
          alpha: 1 - t * 0.4,
        });
        drawSceneLayer(ctx, activeScene, localProgress, width, height, currentTime, {
          tx: (1 - t) * width * 0.9,
          alpha: 1,
        });
        break;
      case "slide":
        drawSceneLayer(ctx, prevScene, 1, width, height, currentTime, {
          tx: -t * width * 0.3,
          alpha: 1 - t * 0.5,
        });
        drawSceneLayer(ctx, activeScene, localProgress, width, height, currentTime, {
          tx: (1 - t) * width,
          alpha: 1,
        });
        break;
      case "flash": {
        const half = Math.max(0, Math.min(1, localTime / transitionDuration));
        if (half < 0.45) {
          drawSceneLayer(ctx, prevScene, 1, width, height, currentTime);
        } else {
          drawSceneLayer(ctx, activeScene, localProgress, width, height, currentTime);
        }
        const flashAlpha = half < 0.45 ? half / 0.45 : (1 - half) / 0.55;
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.92, flashAlpha)})`;
        ctx.fillRect(0, 0, width, height);
        break;
      }
      default:
        drawSceneLayer(ctx, activeScene, localProgress, width, height, currentTime);
        break;
    }
  } else {
    drawSceneLayer(ctx, activeScene, localProgress, width, height, currentTime);
  }

  // Global cinematic overlays
  drawGlobalOverlays(ctx, effects, width, height, currentTime);

  // Active subtitle overlay
  const activeSub = subtitles.find(
    (sub) => currentTime >= sub.startTime && currentTime < sub.startTime + sub.duration
  );
  if (activeSub) {
    drawAnimatedSubtitle(ctx, activeSub, currentTime, width, height);
  }

  // Strategic motion-animated Like & Subscribe overlay
  if (ctaSettings) {
    drawCtaOverlay(ctx, ctaSettings, currentTime, width, height);
  }
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe - Math.floor(safe)) * 30);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}:${String(frames).padStart(2, "0")}`;
}

export function formatRulerTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
