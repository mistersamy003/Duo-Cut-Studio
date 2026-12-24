import type { CtaClip, CtaOverlaySettings, SceneClip } from "../types/editor";

export const CTA_DURATION_SEC = 5.0;

/** Exact normalized progress (0..1) when the cursor clicks the Subscribe button */
export const CTA_CLICK_PROGRESS = 0.44;
/** Exact normalized progress (0..1) when the notification bell rings and chimes */
export const CTA_BELL_PROGRESS = 0.49;

export const DEFAULT_CTA_SETTINGS: CtaOverlaySettings = {
  enabled: true,
  channelName: "Mister S",
  channelHandle: "Business en ligne et IA",
  accentColor: "#FF4F4F",
  buttonText: "S'ABONNER",
  subscribedText: "ABONNÉ",
  likeText: "Liker",
  commentPrompt: "Votre avis en commentaire ?",
  animationStyle: "clean-white",
  position: "bottom-center",
  scale: 1,
  autoPlace: true,
  showLike: false,
  showBell: true,
  soundEnabled: true,
  clips: [],
};

/**
 * Computes strategic non-overlapping moments for the Like & Subscribe motion overlay:
 * - After the hook (~22%)
 * - Mid-video reveal (~58%, when duration >= 75s)
 * - Finale / reflection question (~90% or before the last scene ends)
 */
export function computeStrategicCtaClips(scenes: SceneClip[]): CtaClip[] {
  const total = scenes.reduce((max, s) => Math.max(max, s.startTime + s.duration), 0);
  if (total < 6) {
    return [
      {
        id: "cta-auto-end",
        startTime: 0,
        duration: Math.max(3, Math.min(CTA_DURATION_SEC, total || CTA_DURATION_SEC)),
        label: "Fin & question",
      },
    ];
  }

  const snapToScene = (target: number): number => {
    if (!scenes.length) return Number(target.toFixed(1));
    let best = scenes[0];
    let bestDist = Math.abs(best.startTime - target);
    for (const s of scenes) {
      const dist = Math.abs(s.startTime - target);
      if (dist < bestDist) {
        best = s;
        bestDist = dist;
      }
    }
    return Number(Math.max(0, Math.min(Math.max(0, total - CTA_DURATION_SEC), best.startTime)).toFixed(1));
  };

  const clips: CtaClip[] = [];
  const pushUnique = (id: string, start: number, label: string) => {
    const safeStart = Number(Math.max(0, Math.min(Math.max(0, total - CTA_DURATION_SEC), start)).toFixed(1));
    if (clips.some((c) => Math.abs(c.startTime - safeStart) < CTA_DURATION_SEC + 4)) return;
    clips.push({
      id,
      startTime: safeStart,
      duration: CTA_DURATION_SEC,
      label,
    });
  };

  if (total >= 24) {
    pushUnique("cta-auto-intro", snapToScene(total * 0.22), "Après l'accroche");
  }
  if (total >= 75) {
    pushUnique("cta-auto-mid", snapToScene(total * 0.58), "Moment clé");
  }

  const endTarget =
    scenes.length >= 2
      ? Math.max(0, total - Math.max(CTA_DURATION_SEC + 2, scenes[scenes.length - 1].duration + 2))
      : Math.max(0, total - CTA_DURATION_SEC - 1);
  pushUnique("cta-auto-end", endTarget, "Fin & question");

  return clips.sort((a, b) => a.startTime - b.startTime);
}

const avatarCache = new Map<string, HTMLImageElement | "loading" | "error">();

function getAvatarImage(url?: string): HTMLImageElement | null {
  if (!url) return null;
  const cached = avatarCache.get(url);
  if (cached instanceof HTMLImageElement) return cached;
  if (cached === "loading" || cached === "error") return null;
  avatarCache.set(url, "loading");
  const img = new Image();
  if (url.startsWith("http://") || url.startsWith("https://")) {
    img.crossOrigin = "anonymous";
  }
  img.onload = () => avatarCache.set(url, img);
  img.onerror = () => avatarCache.set(url, "error");
  img.src = url;
  return null;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length !== 6) return { r: 255, g: 79, b: 79 };
  const n = parseInt(cleaned, 16);
  if (!Number.isFinite(n)) return { r: 255, g: 79, b: 79 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "YT";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function truncateTextToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (!text) return "";
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}...`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trimEnd()}...`;
}

function drawThumbIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  filled: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.translate(-12, -12);
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  ctx.beginPath();
  ctx.moveTo(7, 10);
  ctx.lineTo(7, 21);
  ctx.lineTo(3, 21);
  ctx.lineTo(3, 10);
  ctx.closePath();
  if (filled) ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(7, 10);
  ctx.lineTo(11, 3);
  ctx.quadraticCurveTo(13, 2.5, 13.5, 5);
  ctx.lineTo(13, 9.5);
  ctx.lineTo(19, 9.5);
  ctx.quadraticCurveTo(21.5, 9.5, 21, 12.5);
  ctx.lineTo(19.5, 19);
  ctx.quadraticCurveTo(19, 21, 16.5, 21);
  ctx.lineTo(7, 21);
  ctx.closePath();
  if (filled) ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawBellIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  angleRad: number,
  ringStrength: number,
  solid = false
): void {
  ctx.save();
  ctx.translate(x, y);
  // Pivot slightly near top of bell so it swings naturally like a real bell
  const pivotOffset = size * 0.36;
  ctx.translate(0, -pivotOffset);
  ctx.rotate(angleRad);
  ctx.translate(0, pivotOffset);

  const s = size / 24;
  ctx.scale(s, s);
  ctx.translate(-12, -12);

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Top hanger dot
  ctx.beginPath();
  ctx.arc(12, 2.8, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Bell dome body
  ctx.beginPath();
  ctx.moveTo(18.2, 10.2);
  ctx.bezierCurveTo(18.2, 6, 15.6, 3.6, 12, 3.6);
  ctx.bezierCurveTo(8.4, 3.6, 5.8, 6, 5.8, 10.2);
  ctx.bezierCurveTo(5.8, 14.3, 4.1, 15.8, 3.2, 17);
  ctx.lineTo(20.8, 17);
  ctx.bezierCurveTo(19.9, 15.8, 18.2, 14.3, 18.2, 10.2);
  ctx.closePath();
  if (solid || ringStrength > 0.05) ctx.fill();
  ctx.stroke();

  // Bottom clapper
  ctx.beginPath();
  ctx.arc(12, 20.1, 2.15, 0, Math.PI * 2);
  ctx.fill();

  // Animated sound wave arcs while ringing
  if (ringStrength > 0.05) {
    ctx.globalAlpha *= clamp01(ringStrength);
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(12, 10, 9.2, -Math.PI * 0.28, Math.PI * 0.08);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(12, 10, 9.2, Math.PI * 0.92, Math.PI * 1.28);
    ctx.stroke();
    if (ringStrength > 0.35) {
      ctx.globalAlpha *= 0.65;
      ctx.beginPath();
      ctx.arc(12, 10, 12.2, -Math.PI * 0.24, Math.PI * 0.06);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 10, 12.2, Math.PI * 0.94, Math.PI * 1.24);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Crisp classic white arrow cursor with thick dark outline (matches screenshot) */
function drawPointerCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scaleFactor: number,
  pressed: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  const s = scaleFactor * (pressed ? 0.84 : 1);
  ctx.scale(s, s);
  ctx.shadowColor = "rgba(0, 0, 0, 0.38)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#0F172A";
  ctx.lineWidth = 2.4;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 29);
  ctx.lineTo(7.4, 22.3);
  ctx.lineTo(12.8, 33.4);
  ctx.lineTo(17.4, 31.1);
  ctx.lineTo(12.1, 20.1);
  ctx.lineTo(21.4, 19.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export interface DrawCtaOptions {
  /** Normalized progress (0..1) for preview canvas inside the settings tab */
  previewProgress?: number;
  /** Render centered in the canvas (used for tab preview) */
  centerInCanvas?: boolean;
}

export interface CtaOverlayBounds {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

function resolveCtaLayout(
  ctx: CanvasRenderingContext2D,
  settings: CtaOverlaySettings,
  width: number,
  height: number,
  opts?: { centerInCanvas?: boolean }
) {
  const style = settings.animationStyle || "clean-white";
  const isCleanWhite = style === "clean-white";
  const isVertical = width < height;
  const baseFactor =
    (isVertical ? width / 700 : width / 1200) *
    Math.max(0.65, Math.min(1.35, settings.scale || 1));

  const channelName = (settings.channelName || "Mister S").trim().slice(0, 26);
  const rawHandle = (settings.channelHandle || "").trim();
  const unsubLabel = (settings.buttonText || "S'ABONNER").trim().toUpperCase();
  const subDoneLabel = (settings.subscribedText || "ABONNÉ").trim().toUpperCase();

  const cardH = Math.round((isCleanWhite ? 104 : 74) * baseFactor);
  const padLeft = Math.round(18 * baseFactor);
  const padRight = Math.round((isCleanWhite ? 20 : 18) * baseFactor);
  const avatarR = Math.round((isCleanWhite ? 36 : 25) * baseFactor);
  const gap = Math.round((isCleanWhite ? 18 : 14) * baseFactor);
  const btnH = Math.round((isCleanWhite ? 58 : 42) * baseFactor);

  ctx.save();
  ctx.font = `800 ${Math.round((isCleanWhite ? 23 : 17) * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
  const nameW = ctx.measureText(channelName).width;
  ctx.font = `500 ${Math.round((isCleanWhite ? 15.5 : 12) * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
  const maxHandleW = Math.round((isCleanWhite ? 180 : 210) * baseFactor);
  const subLabel = truncateTextToWidth(ctx, rawHandle, maxHandleW);
  const handleW = subLabel ? ctx.measureText(subLabel).width : 0;
  ctx.font = `800 ${Math.round((isCleanWhite ? 17.5 : 14) * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
  const bellInlineW = isCleanWhite && settings.showBell ? Math.round(28 * baseFactor) : 0;
  const unsubTextW = ctx.measureText(unsubLabel).width;
  const subDoneTextW = ctx.measureText(subDoneLabel).width;
  const subBtnW = Math.round(
    Math.max(unsubTextW, subDoneTextW + bellInlineW) + (isCleanWhite ? 58 : 36) * baseFactor
  );
  ctx.restore();

  const textColW = Math.max(nameW, handleW, Math.round((isCleanWhite ? 140 : 92) * baseFactor));
  // Icon-only circular / square-pill thumbs-up button (no "Liker" text)
  const likeBtnW = settings.showLike ? btnH : 0;
  const separateBellW = !isCleanWhite && settings.showBell ? Math.round(38 * baseFactor) : 0;

  const cardW = Math.round(
    padLeft +
      avatarR * 2 +
      gap +
      textColW +
      gap * 1.15 +
      (settings.showLike ? likeBtnW + Math.round(10 * baseFactor) : 0) +
      subBtnW +
      (separateBellW ? separateBellW + Math.round(10 * baseFactor) : 0) +
      padRight
  );

  const clampedCardW = Math.min(width - 28, cardW);
  const finalScale = clampedCardW < cardW ? clampedCardW / cardW : 1;
  const scaledW = cardW * finalScale;
  const scaledH = cardH * finalScale;

  let cx = width / 2;
  let cy = height - Math.round(scaledH * 1.1) - Math.round(height * 0.14);

  if (opts?.centerInCanvas) {
    cx = width / 2;
    cy = height / 2;
  } else if (
    typeof settings.customX === "number" &&
    typeof settings.customY === "number" &&
    Number.isFinite(settings.customX) &&
    Number.isFinite(settings.customY)
  ) {
    cx = settings.customX * width;
    cy = settings.customY * height;
    const minCx = scaledW / 2 + 8;
    const maxCx = width - scaledW / 2 - 8;
    const minCy = scaledH / 2 + 8;
    const maxCy = height - scaledH / 2 - 8;
    cx = maxCx >= minCx ? Math.max(minCx, Math.min(maxCx, cx)) : width / 2;
    cy = maxCy >= minCy ? Math.max(minCy, Math.min(maxCy, cy)) : height / 2;
  } else {
    const marginX = Math.round(width * 0.04);
    const marginTop = Math.round(height * 0.07);
    const marginBottom = isVertical ? Math.round(height * 0.24) : Math.round(height * 0.17);
    if (settings.position === "bottom-left") {
      cx = marginX + scaledW / 2;
      cy = height - marginBottom - scaledH / 2;
    } else if (settings.position === "bottom-right") {
      cx = width - marginX - scaledW / 2;
      cy = height - marginBottom - scaledH / 2;
    } else if (settings.position === "top-right") {
      cx = width - marginX - scaledW / 2;
      cy = marginTop + scaledH / 2;
    } else {
      cx = width / 2;
      cy = height - marginBottom - scaledH / 2;
    }
  }

  return {
    style,
    isCleanWhite,
    baseFactor,
    channelName,
    subLabel,
    unsubLabel,
    subDoneLabel,
    cardW,
    cardH,
    padLeft,
    avatarR,
    gap,
    btnH,
    textColW,
    likeBtnW,
    subBtnW,
    separateBellW,
    finalScale,
    scaledW,
    scaledH,
    cx,
    cy,
  };
}

/** Returns exact screen bounding box of the active CTA overlay (for pointer hit-testing & drag guides) */
export function getActiveCtaBounds(
  ctx: CanvasRenderingContext2D,
  settings: CtaOverlaySettings | undefined,
  currentTime: number,
  width: number,
  height: number
): CtaOverlayBounds | null {
  if (!settings || !settings.enabled) return null;
  const active = (settings.clips || []).find(
    (c) => currentTime >= c.startTime && currentTime < c.startTime + c.duration
  );
  if (!active || active.duration <= 0) return null;
  const layout = resolveCtaLayout(ctx, settings, width, height);
  return { cx: layout.cx, cy: layout.cy, w: layout.scaledW, h: layout.scaledH };
}

/**
 * Renders the customizable motion-animated Subscribe pill onto the video canvas
 * (works identically in live preview, tab preview AND final exported Video!).
 */
export function drawCtaOverlay(
  ctx: CanvasRenderingContext2D,
  settings: CtaOverlaySettings | undefined,
  currentTime: number,
  width: number,
  height: number,
  opts?: DrawCtaOptions
): void {
  if (!settings) return;
  if (typeof opts?.previewProgress !== "number" && !settings.enabled) return;

  let p = 0;
  if (typeof opts?.previewProgress === "number") {
    p = clamp01(opts.previewProgress);
  } else {
    const active = (settings.clips || []).find(
      (c) => currentTime >= c.startTime && currentTime < c.startTime + c.duration
    );
    if (!active || active.duration <= 0) return;
    p = clamp01((currentTime - active.startTime) / active.duration);
  }

  // Smooth spring entrance & graceful exit
  const enterT = clamp01(p / 0.14);
  const exitT = clamp01((1 - p) / 0.13);
  const vis = Math.min(1, exitT);

  const style = settings.animationStyle || "clean-white";
  const isCleanWhite = style === "clean-white";

  let alpha = 1;
  let slideY = 0;
  let animScale = 1;

  if (style === "pop-bounce") {
    const eIn = p < 0.16 ? easeOutBack(clamp01(p / 0.16)) : 1;
    animScale = eIn * (p > 0.87 ? 0.88 + 0.12 * easeOutCubic(exitT) : 1);
    alpha = Math.min(clamp01(p / 0.08), easeOutCubic(vis));
  } else if (isCleanWhite) {
    // Crisp YouTube motion graphic: spring slide-up + subtle scale pop on arrival, smooth drop out
    const eIn = easeOutBack(enterT);
    const eOut = easeOutCubic(vis);
    slideY = (1 - eIn) * 44 + (1 - eOut) * 32;
    animScale = (p < 0.14 ? 0.88 + 0.12 * eIn : 1) * (p > 0.87 ? 0.92 + 0.08 * eOut : 1);
    alpha = Math.min(clamp01(p / 0.07), eOut);
  } else if (style === "glass-pill" || style === "minimal-bar") {
    const eIn = easeOutCubic(enterT);
    const eOut = easeOutCubic(vis);
    slideY = (1 - eIn) * 28 + (1 - eOut) * 18;
    alpha = Math.min(eIn, eOut);
  } else {
    const eIn = easeOutBack(enterT);
    const eOut = easeOutCubic(vis);
    slideY = (1 - eIn) * 46 + (1 - eOut) * 28;
    alpha = Math.min(clamp01(p / 0.09), eOut);
  }

  if (alpha <= 0.01) return;

  // Choreography synchronized with cursor click & bell chime audio cues
  const isLiked = settings.showLike && p >= 0.24;
  const likePop =
    settings.showLike && p >= 0.22 && p <= 0.35
      ? 1 + 0.26 * Math.sin(((p - 0.22) / 0.13) * Math.PI)
      : 1;

  const isSubscribed = p >= CTA_CLICK_PROGRESS;
  const subPress =
    p >= CTA_CLICK_PROGRESS - 0.04 && p < CTA_CLICK_PROGRESS + 0.03
      ? 0.92
      : p >= CTA_CLICK_PROGRESS + 0.03 && p <= CTA_CLICK_PROGRESS + 0.11
        ? 1 + 0.055 * Math.sin(((p - (CTA_CLICK_PROGRESS + 0.03)) / 0.08) * Math.PI)
        : 1;

  const bellPhase =
    p >= CTA_BELL_PROGRESS && p <= CTA_BELL_PROGRESS + 0.28
      ? (p - CTA_BELL_PROGRESS) / 0.28
      : 0;
  const bellAngle =
    bellPhase > 0 ? Math.sin(bellPhase * Math.PI * 7) * 0.32 * (1 - bellPhase) : 0;
  const bellRing = bellPhase > 0 ? Math.sin(Math.min(1, bellPhase) * Math.PI) : 0;

  // Responsive card sizing & position (honors dragged customX / customY)
  const layout = resolveCtaLayout(ctx, settings, width, height, {
    centerInCanvas: opts?.centerInCanvas,
  });
  const {
    baseFactor,
    channelName,
    subLabel,
    unsubLabel,
    subDoneLabel,
    cardW,
    cardH,
    padLeft,
    avatarR,
    gap,
    btnH,
    textColW,
    likeBtnW,
    subBtnW,
    separateBellW,
    finalScale,
    cx,
    cy,
  } = layout;

  const accent = settings.accentColor || "#FF4F4F";
  const accentRgb = hexToRgb(accent);
  const btnLabel = isSubscribed ? subDoneLabel : unsubLabel;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy + slideY * baseFactor);
  ctx.scale(animScale * finalScale, animScale * finalScale);

  const left = -cardW / 2;
  const top = -cardH / 2;
  const isPill = isCleanWhite || style === "glass-pill";
  const isMinimal = style === "minimal-bar";
  const radius = isPill
    ? cardH / 2
    : isMinimal
      ? Math.round(14 * baseFactor)
      : Math.round(18 * baseFactor);

  // Drop shadow & card surface
  if (isCleanWhite) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
    ctx.shadowBlur = 30 * baseFactor;
    ctx.shadowOffsetY = 12 * baseFactor;
    ctx.fillStyle = "#FFFFFF";
  } else if (style === "glass-pill") {
    ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
    ctx.shadowBlur = 24 * baseFactor;
    ctx.shadowOffsetY = 10 * baseFactor;
    ctx.fillStyle = "rgba(22, 22, 29, 0.8)";
  } else if (isMinimal) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 22 * baseFactor;
    ctx.shadowOffsetY = 9 * baseFactor;
    ctx.fillStyle = "rgba(12, 12, 16, 0.92)";
  } else {
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 24 * baseFactor;
    ctx.shadowOffsetY = 10 * baseFactor;
    ctx.fillStyle = "rgba(18, 18, 24, 0.95)";
  }
  ctx.beginPath();
  ctx.roundRect(left, top, cardW, cardH, radius);
  ctx.fill();

  ctx.shadowColor = "transparent";

  if (!isCleanWhite) {
    ctx.lineWidth = Math.max(1.5, 1.8 * baseFactor);
    ctx.strokeStyle = isSubscribed
      ? `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, 0.85)`
      : "rgba(255, 255, 255, 0.18)";
    ctx.stroke();

    if (isMinimal) {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(
        left + 12 * baseFactor,
        top,
        cardW - 24 * baseFactor,
        Math.max(2.5, 3 * baseFactor),
        2
      );
      ctx.fill();
    }
  }

  // 1. Channel Avatar
  const avX = left + padLeft + avatarR;
  const avY = 0;
  const avImg = getAvatarImage(settings.avatarUrl);
  ctx.save();
  ctx.beginPath();
  ctx.arc(avX, avY, avatarR, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (avImg && avImg.complete && avImg.naturalWidth > 0) {
    const r = avImg.naturalWidth / avImg.naturalHeight;
    let dw = avatarR * 2;
    let dh = avatarR * 2;
    if (r > 1) dw = dh * r;
    else dh = dw / r;
    ctx.drawImage(avImg, avX - dw / 2, avY - dh / 2, dw, dh);
  } else {
    const ag = ctx.createLinearGradient(avX - avatarR, avY - avatarR, avX + avatarR, avY + avatarR);
    ag.addColorStop(0, accent);
    ag.addColorStop(1, isCleanWhite ? "#1E293B" : "#18181C");
    ctx.fillStyle = ag;
    ctx.fillRect(avX - avatarR, avY - avatarR, avatarR * 2, avatarR * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 ${Math.round((isCleanWhite ? 24 : 17) * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(getInitials(channelName), avX, avY + 1);
  }
  ctx.restore();

  if (!isCleanWhite) {
    ctx.strokeStyle = isSubscribed ? accent : "rgba(255,255,255,0.28)";
    ctx.lineWidth = Math.max(1.5, 2 * baseFactor);
    ctx.beginPath();
    ctx.arc(avX, avY, avatarR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 2. Channel name & subtitle
  const textX = avX + avatarR + gap;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = isCleanWhite ? "#09090B" : "#FFFFFF";
  ctx.font = `800 ${Math.round((isCleanWhite ? 23 : 17) * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(channelName, textX, subLabel ? -Math.round((isCleanWhite ? 12 : 9) * baseFactor) : 0);

  if (subLabel) {
    ctx.fillStyle = isCleanWhite ? "#71717A" : "#A1A1AA";
    ctx.font = `500 ${Math.round((isCleanWhite ? 15.5 : 12) * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(subLabel, textX, Math.round((isCleanWhite ? 13 : 11) * baseFactor));
  }

  let cursorX = textX + textColW + gap * 1.15;
  const btnR = isPill ? btnH / 2 : Math.round(10 * baseFactor);

  // 3. Optional Icon-Only Like Button (thumbs-up only, no "Liker" text)
  if (settings.showLike) {
    const lCx = cursorX + likeBtnW / 2;
    ctx.save();
    ctx.translate(lCx, 0);
    ctx.scale(likePop, likePop);

    if (p >= 0.23 && p <= 0.4) {
      const rp = (p - 0.23) / 0.17;
      ctx.strokeStyle = isCleanWhite
        ? `rgba(37, 99, 235, ${(1 - rp) * 0.65})`
        : `rgba(56, 189, 248, ${(1 - rp) * 0.85})`;
      ctx.lineWidth = 2.5 * baseFactor;
      ctx.beginPath();
      ctx.roundRect(
        -likeBtnW / 2 - rp * 10,
        -btnH / 2 - rp * 10,
        likeBtnW + rp * 20,
        btnH + rp * 20,
        btnR + rp * 10
      );
      ctx.stroke();
    }

    if (isCleanWhite) {
      ctx.fillStyle = isLiked ? "#DBEAFE" : "#F1F1F3";
      ctx.strokeStyle = isLiked ? "#2563EB" : "rgba(0,0,0,0.06)";
    } else {
      ctx.fillStyle = isLiked ? "rgba(56, 189, 248, 0.22)" : "rgba(255, 255, 255, 0.09)";
      ctx.strokeStyle = isLiked ? "#38BDF8" : "rgba(255, 255, 255, 0.18)";
    }
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-likeBtnW / 2, -btnH / 2, likeBtnW, btnH, btnR);
    ctx.fill();
    ctx.stroke();

    drawThumbIcon(
      ctx,
      0,
      -0.5 * baseFactor,
      Math.round((isCleanWhite ? 25 : 20) * baseFactor),
      isLiked ? (isCleanWhite ? "#2563EB" : "#38BDF8") : isCleanWhite ? "#18181B" : "#E4E4E7",
      isLiked
    );
    ctx.restore();

    cursorX += likeBtnW + Math.round(10 * baseFactor);
  }

  // 4. Subscribe Button — exact screenshot morph (Red "S'ABONNER" → Light Gray "[🔔 ABONNÉ]")
  const sCx = cursorX + subBtnW / 2;
  ctx.save();
  ctx.translate(sCx, 0);
  ctx.scale(subPress, subPress);

  // Expanding click ripple ring around the pill when clicked
  if (p >= CTA_CLICK_PROGRESS && p <= CTA_CLICK_PROGRESS + 0.18) {
    const rp = (p - CTA_CLICK_PROGRESS) / 0.18;
    ctx.strokeStyle = `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, ${(1 - rp) * 0.7})`;
    ctx.lineWidth = Math.max(2, 3.2 * (1 - rp) * baseFactor);
    ctx.beginPath();
    ctx.roundRect(
      -subBtnW / 2 - rp * 16 * baseFactor,
      -btnH / 2 - rp * 12 * baseFactor,
      subBtnW + rp * 32 * baseFactor,
      btnH + rp * 24 * baseFactor,
      btnR + rp * 12 * baseFactor
    );
    ctx.stroke();
  }

  // Subtle celebratory sparkle burst
  if (p >= CTA_CLICK_PROGRESS && p <= CTA_CLICK_PROGRESS + 0.2) {
    const bp = (p - CTA_CLICK_PROGRESS) / 0.2;
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8 + 0.2;
      const dist = (22 + bp * 42) * baseFactor;
      ctx.fillStyle = i % 2 === 0 ? accent : isCleanWhite ? "#111827" : "#FACC15";
      ctx.globalAlpha = (1 - bp) * alpha * (isCleanWhite ? 0.65 : 1);
      ctx.beginPath();
      ctx.arc(
        Math.cos(ang) * dist,
        Math.sin(ang) * dist,
        Math.max(1.5, 3.2 * (1 - bp) * baseFactor),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.globalAlpha = alpha;
  }

  // Button fill
  if (isCleanWhite) {
    ctx.fillStyle = isSubscribed ? "#ECECEE" : accent;
  } else {
    ctx.fillStyle = isSubscribed ? "#27272F" : accent;
  }
  ctx.beginPath();
  ctx.roundRect(-subBtnW / 2, -btnH / 2, subBtnW, btnH, btnR);
  ctx.fill();

  if (!isCleanWhite && isSubscribed) {
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.font = `800 ${Math.round((isCleanWhite ? 17.5 : 14) * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
  ctx.textBaseline = "middle";

  if (isCleanWhite && isSubscribed && settings.showBell) {
    // Draw solid black ringing bell + bold black "ABONNÉ" centered together inside the gray pill
    const iconSz = Math.round(23 * baseFactor);
    const labelTextW = ctx.measureText(btnLabel).width;
    const innerGap = Math.round(10 * baseFactor);
    const totalContentW = iconSz + innerGap + labelTextW;
    const startX = -totalContentW / 2;

    drawBellIcon(
      ctx,
      startX + iconSz / 2,
      0,
      iconSz,
      "#09090B",
      bellAngle,
      bellRing,
      true
    );

    ctx.fillStyle = "#09090B";
    ctx.textAlign = "left";
    ctx.fillText(btnLabel, startX + iconSz + innerGap, 1);
  } else {
    ctx.fillStyle = isCleanWhite && isSubscribed ? "#09090B" : "#FFFFFF";
    ctx.textAlign = "center";
    ctx.fillText(!isCleanWhite && isSubscribed ? `${btnLabel} ✓` : btnLabel, 0, 1);
  }
  ctx.restore();

  cursorX += subBtnW + Math.round(10 * baseFactor);

  // 5. Separate Bell Circle (only for dark non-clean-white styles)
  if (separateBellW > 0) {
    const bCx = cursorX + separateBellW / 2;
    ctx.save();
    ctx.fillStyle = isSubscribed
      ? `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, 0.2)`
      : "rgba(255,255,255,0.08)";
    ctx.beginPath();
    ctx.arc(bCx, 0, separateBellW / 2, 0, Math.PI * 2);
    ctx.fill();
    drawBellIcon(
      ctx,
      bCx,
      0,
      Math.round(20 * baseFactor),
      isSubscribed ? "#FACC15" : "#E4E4E7",
      bellAngle,
      bellRing,
      false
    );
    ctx.restore();
  }

  // 6. Animated Mouse Cursor gliding smoothly from bottom-right onto the Subscribe button & clicking
  const curStart = 0.24;
  const curEnd = 0.72;
  if (p >= curStart && p <= curEnd) {
    const cp = (p - curStart) / (curEnd - curStart);
    // Aim at lower-center-right of the button just like the screenshot
    const targetX = sCx + (isCleanWhite ? 14 : 6) * baseFactor;
    const targetY = (isCleanWhite ? 16 : 6) * baseFactor;
    const startOffX = (isCleanWhite ? 98 : 70) * baseFactor;
    const startOffY = (isCleanWhite ? 92 : 64) * baseFactor;
    const exitOffX = (isCleanWhite ? 82 : 58) * baseFactor;
    const exitOffY = (isCleanWhite ? 76 : 50) * baseFactor;

    let curX = targetX;
    let curY = targetY;
    if (cp < 0.38) {
      const t = easeInOutCubic(cp / 0.38);
      curX = targetX + (1 - t) * startOffX;
      curY = targetY + (1 - t) * startOffY;
    } else if (cp > 0.68) {
      const t = easeInOutCubic((cp - 0.68) / 0.32);
      curX = targetX + t * exitOffX;
      curY = targetY + t * exitOffY;
    }

    const isPressed = p >= CTA_CLICK_PROGRESS - 0.045 && p <= CTA_CLICK_PROGRESS + 0.045;
    const cursorAlpha = cp < 0.14 ? cp / 0.14 : cp > 0.82 ? (1 - cp) / 0.18 : 1;

    ctx.save();
    ctx.globalAlpha = alpha * clamp01(cursorAlpha);
    drawPointerCursor(ctx, curX, curY, Math.max(0.85, baseFactor * 1.12), isPressed);
    ctx.restore();
  }

  ctx.restore();
}
