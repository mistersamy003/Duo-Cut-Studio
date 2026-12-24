import type { CtaClip, CtaOverlaySettings, SceneClip } from "../types/editor";

export const CTA_DURATION_SEC = 5.4;

export const DEFAULT_CTA_SETTINGS: CtaOverlaySettings = {
  enabled: true,
  channelName: "Ma Chaîne",
  channelHandle: "Rejoignez la communauté",
  accentColor: "#DC2626",
  buttonText: "S'abonner",
  subscribedText: "Abonné",
  likeText: "Liker",
  commentPrompt: "Votre avis en commentaire ?",
  animationStyle: "slide-up",
  position: "bottom-center",
  scale: 1,
  autoPlace: true,
  showLike: true,
  showBell: true,
  clips: [],
};

/**
 * Computes strategic non-overlapping moments for the Like & Subscribe motion overlay:
 * - After the hook (~22%)
 * - Mid-video reveal (~58%, when duration >= 45s)
 * - Finale / reflection question (~90% or last scene start)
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
  if (cleaned.length !== 6) return { r: 220, g: 38, b: 38 };
  const n = parseInt(cleaned, 16);
  if (!Number.isFinite(n)) return { r: 220, g: 38, b: 38 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "YT";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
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

  // Classic crisp thumbs-up path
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
  ringStrength: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.translate(-12, -12);

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(18, 9);
  ctx.quadraticCurveTo(18, 3, 12, 3);
  ctx.quadraticCurveTo(6, 3, 6, 9);
  ctx.quadraticCurveTo(6, 14, 3.5, 16.5);
  ctx.lineTo(20.5, 16.5);
  ctx.quadraticCurveTo(18, 14, 18, 9);
  ctx.closePath();
  if (ringStrength > 0.05) ctx.fill();
  ctx.stroke();

  // Clapper
  ctx.beginPath();
  ctx.arc(12, 19.5, 2, 0, Math.PI * 2);
  ctx.fill();

  // Sound wave arcs while ringing
  if (ringStrength > 0.05) {
    ctx.globalAlpha = ringStrength;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(12, 9, 9.5, -Math.PI * 0.25, Math.PI * 0.12);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(12, 9, 9.5, Math.PI * 0.88, Math.PI * 1.25);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPointerCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pressed: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  const s = pressed ? 0.82 : 1;
  ctx.scale(s, s);
  ctx.shadowColor = "rgba(0,0,0,0.48)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#0F0F12";
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 22);
  ctx.lineTo(6, 17);
  ctx.lineTo(10, 25);
  ctx.lineTo(13.5, 23.2);
  ctx.lineTo(9.5, 15.2);
  ctx.lineTo(16.5, 14.5);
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

/**
 * Renders the customizable motion-animated Like & Subscribe card onto the video canvas
 * (works identically in live preview AND final Video Export!).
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
  if (!opts?.previewProgress && !settings.enabled) return;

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

  // Timeline animation phases (0..1)
  const enterT = clamp01(p / 0.14);
  const exitT = clamp01((1 - p) / 0.13);
  const vis = Math.min(1, exitT);

  let alpha = 1;
  let slideY = 0;
  let animScale = 1;
  if (settings.animationStyle === "pop-bounce") {
    const eIn = p < 0.16 ? easeOutBack(clamp01(p / 0.16)) : 1;
    animScale = eIn * (p > 0.87 ? 0.88 + 0.12 * easeOutCubic(exitT) : 1);
    alpha = Math.min(clamp01(p / 0.08), easeOutCubic(vis));
  } else if (settings.animationStyle === "glass-pill" || settings.animationStyle === "minimal-bar") {
    const eIn = easeOutCubic(enterT);
    const eOut = easeOutCubic(vis);
    slideY = (1 - eIn) * 28 + (1 - eOut) * 18;
    alpha = Math.min(eIn, eOut);
  } else {
    // slide-up
    const eIn = easeOutBack(enterT);
    const eOut = easeOutCubic(vis);
    slideY = (1 - eIn) * 46 + (1 - eOut) * 28;
    alpha = Math.min(clamp01(p / 0.09), eOut);
  }

  if (alpha <= 0.01) return;

  // Interactive click choreography inside the card
  const isLiked = settings.showLike && p >= 0.25;
  const likePop = settings.showLike && p >= 0.23 && p <= 0.37 ? 1 + 0.28 * Math.sin(((p - 0.23) / 0.14) * Math.PI) : 1;

  const isSubscribed = p >= 0.48;
  const subPress = p >= 0.44 && p <= 0.51 ? 0.92 : p > 0.51 && p <= 0.58 ? 1 + 0.06 * Math.sin(((p - 0.51) / 0.07) * Math.PI) : 1;

  const bellPhase = p >= 0.54 && p <= 0.78 ? (p - 0.54) / 0.24 : 0;
  const bellAngle = bellPhase > 0 ? Math.sin(bellPhase * Math.PI * 6) * 0.26 * (1 - bellPhase) : 0;
  const bellRing = bellPhase > 0 ? Math.sin(bellPhase * Math.PI) : 0;

  // Responsive card sizing relative to canvas resolution
  const isVertical = width < height;
  const baseFactor = (isVertical ? width / 760 : width / 1280) * Math.max(0.65, Math.min(1.35, settings.scale || 1));
  const accent = settings.accentColor || "#DC2626";
  const accentRgb = hexToRgb(accent);

  const channelName = (settings.channelName || "Ma Chaîne").trim().slice(0, 26);
  const subLabel = (settings.channelHandle || "").trim().slice(0, 34);
  const btnLabel = isSubscribed
    ? (settings.subscribedText || "Abonné").trim()
    : (settings.buttonText || "S'abonner").trim();
  const likeLabel = (settings.likeText || "Liker").trim();

  ctx.save();
  ctx.font = `700 ${Math.round(17 * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
  const nameW = ctx.measureText(channelName).width;
  ctx.font = `500 ${Math.round(12 * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
  const handleW = subLabel ? ctx.measureText(subLabel).width : 0;
  ctx.font = `700 ${Math.round(14 * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
  const subBtnTextW = Math.max(
    ctx.measureText(settings.buttonText || "S'abonner").width,
    ctx.measureText((settings.subscribedText || "Abonné") + " ✓").width
  );
  const likeBtnTextW = settings.showLike ? ctx.measureText(likeLabel).width : 0;
  ctx.restore();

  const padX = Math.round(18 * baseFactor);
  const avatarR = Math.round(25 * baseFactor);
  const gap = Math.round(14 * baseFactor);
  const textColW = Math.max(nameW, handleW, Math.round(92 * baseFactor));
  const likeBtnW = settings.showLike ? Math.round(likeBtnTextW + 46 * baseFactor) : 0;
  const subBtnW = Math.round(subBtnTextW + 36 * baseFactor);
  const bellW = settings.showBell ? Math.round(38 * baseFactor) : 0;

  const cardH = Math.round(74 * baseFactor);
  const cardW = Math.round(
    padX * 2 +
      avatarR * 2 +
      gap +
      textColW +
      gap +
      (settings.showLike ? likeBtnW + Math.round(10 * baseFactor) : 0) +
      subBtnW +
      (settings.showBell ? bellW + Math.round(10 * baseFactor) : 0)
  );
  const clampedCardW = Math.min(width - 24, cardW);
  const finalScale = clampedCardW < cardW ? clampedCardW / cardW : 1;

  // Position calculation (avoid covering bottom subtitles when bottom-center is active)
  let cx = width / 2;
  let cy = height - Math.round(cardH * 1.45) - Math.round(height * 0.14);
  if (opts?.centerInCanvas) {
    cx = width / 2;
    cy = height / 2;
  } else {
    const marginX = Math.round(width * 0.04);
    const marginTop = Math.round(height * 0.075);
    const marginBottom = isVertical ? Math.round(height * 0.24) : Math.round(height * 0.18);
    if (settings.position === "bottom-left") {
      cx = marginX + (cardW * finalScale) / 2;
      cy = height - marginBottom - (cardH * finalScale) / 2;
    } else if (settings.position === "bottom-right") {
      cx = width - marginX - (cardW * finalScale) / 2;
      cy = height - marginBottom - (cardH * finalScale) / 2;
    } else if (settings.position === "top-right") {
      cx = width - marginX - (cardW * finalScale) / 2;
      cy = marginTop + (cardH * finalScale) / 2;
    } else {
      cx = width / 2;
      cy = height - marginBottom - (cardH * finalScale) / 2;
    }
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy + slideY * baseFactor);
  ctx.scale(animScale * finalScale, animScale * finalScale);

  const left = -cardW / 2;
  const top = -cardH / 2;
  const isPill = settings.animationStyle === "glass-pill";
  const isMinimal = settings.animationStyle === "minimal-bar";
  const radius = isPill ? cardH / 2 : isMinimal ? Math.round(14 * baseFactor) : Math.round(18 * baseFactor);

  // Drop shadow & card surface
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 24 * baseFactor;
  ctx.shadowOffsetY = 10 * baseFactor;

  if (isPill) {
    ctx.fillStyle = "rgba(22, 22, 29, 0.78)";
  } else if (isMinimal) {
    ctx.fillStyle = "rgba(12, 12, 16, 0.92)";
  } else {
    ctx.fillStyle = "rgba(18, 18, 24, 0.95)";
  }
  ctx.beginPath();
  ctx.roundRect(left, top, cardW, cardH, radius);
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.lineWidth = Math.max(1.5, 1.8 * baseFactor);
  ctx.strokeStyle = isSubscribed
    ? `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, 0.85)`
    : "rgba(255, 255, 255, 0.18)";
  ctx.stroke();

  // Accent top shimmer line for minimal-bar
  if (isMinimal) {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(left + 12 * baseFactor, top, cardW - 24 * baseFactor, Math.max(2.5, 3 * baseFactor), 2);
    ctx.fill();
  }

  // 1. Channel Avatar
  const avX = left + padX + avatarR;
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
    ag.addColorStop(1, "#18181C");
    ctx.fillStyle = ag;
    ctx.fillRect(avX - avatarR, avY - avatarR, avatarR * 2, avatarR * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 ${Math.round(17 * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(getInitials(channelName), avX, avY + 1);
  }
  ctx.restore();

  // Avatar ring
  ctx.strokeStyle = isSubscribed ? accent : "rgba(255,255,255,0.28)";
  ctx.lineWidth = Math.max(1.5, 2 * baseFactor);
  ctx.beginPath();
  ctx.arc(avX, avY, avatarR, 0, Math.PI * 2);
  ctx.stroke();

  // 2. Channel name & handle / comment prompt
  const textX = avX + avatarR + gap;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 ${Math.round(17 * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(channelName, textX, subLabel ? -Math.round(9 * baseFactor) : 0);

  if (subLabel) {
    ctx.fillStyle = "#A1A1AA";
    ctx.font = `500 ${Math.round(12 * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(subLabel, textX, Math.round(11 * baseFactor));
  }

  let cursorX = textX + textColW + gap;
  const btnH = Math.round(42 * baseFactor);
  const btnR = isPill ? btnH / 2 : Math.round(10 * baseFactor);

  // 3. Like Button with pop & ripple
  if (settings.showLike) {
    const lCx = cursorX + likeBtnW / 2;
    ctx.save();
    ctx.translate(lCx, 0);
    ctx.scale(likePop, likePop);

    if (p >= 0.24 && p <= 0.42) {
      const rp = (p - 0.24) / 0.18;
      ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - rp) * 0.85})`;
      ctx.lineWidth = 2.5 * baseFactor;
      ctx.beginPath();
      ctx.roundRect(-likeBtnW / 2 - rp * 10, -btnH / 2 - rp * 8, likeBtnW + rp * 20, btnH + rp * 16, btnR + rp * 6);
      ctx.stroke();
    }

    ctx.fillStyle = isLiked ? "rgba(56, 189, 248, 0.22)" : "rgba(255, 255, 255, 0.09)";
    ctx.strokeStyle = isLiked ? "#38BDF8" : "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-likeBtnW / 2, -btnH / 2, likeBtnW, btnH, btnR);
    ctx.fill();
    ctx.stroke();

    drawThumbIcon(
      ctx,
      -likeBtnW / 2 + Math.round(20 * baseFactor),
      0,
      Math.round(19 * baseFactor),
      isLiked ? "#38BDF8" : "#E4E4E7",
      isLiked
    );

    ctx.fillStyle = isLiked ? "#E0F2FE" : "#F4F4F6";
    ctx.font = `700 ${Math.round(13.5 * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(likeLabel, -likeBtnW / 2 + Math.round(35 * baseFactor), 1);
    ctx.restore();

    cursorX += likeBtnW + Math.round(10 * baseFactor);
  }

  // 4. Subscribe Button with animated press, color flip & sparkle burst
  const sCx = cursorX + subBtnW / 2;
  ctx.save();
  ctx.translate(sCx, 0);
  ctx.scale(subPress, subPress);

  // Subtle radial sparkle burst right when subscribed
  if (p >= 0.48 && p <= 0.68) {
    const bp = (p - 0.48) / 0.2;
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8 + 0.2;
      const dist = (18 + bp * 38) * baseFactor;
      const px = Math.cos(ang) * dist;
      const py = Math.sin(ang) * dist;
      ctx.fillStyle = i % 2 === 0 ? accent : "#FACC15";
      ctx.globalAlpha = (1 - bp) * alpha;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.5, 3.2 * (1 - bp) * baseFactor), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = alpha;
  }

  ctx.fillStyle = isSubscribed ? "#27272F" : accent;
  ctx.beginPath();
  ctx.roundRect(-subBtnW / 2, -btnH / 2, subBtnW, btnH, btnR);
  ctx.fill();

  if (isSubscribed) {
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 ${Math.round(14 * baseFactor)}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(isSubscribed ? `${btnLabel} ✓` : btnLabel, 0, 1);
  ctx.restore();

  cursorX += subBtnW + Math.round(10 * baseFactor);

  // 5. Notification Bell with ring motion
  if (settings.showBell) {
    const bCx = cursorX + bellW / 2;
    ctx.save();
    ctx.fillStyle = isSubscribed ? `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, 0.2)` : "rgba(255,255,255,0.08)";
    ctx.beginPath();
    ctx.arc(bCx, 0, bellW / 2, 0, Math.PI * 2);
    ctx.fill();
    drawBellIcon(
      ctx,
      bCx,
      0,
      Math.round(20 * baseFactor),
      isSubscribed ? "#FACC15" : "#E4E4E7",
      bellAngle,
      bellRing
    );
    ctx.restore();
  }

  // 6. Animated cursor gliding onto Subscribe button & clicking
  if (p >= 0.34 && p <= 0.64) {
    const cp = (p - 0.34) / 0.3;
    const targetX = sCx + 6 * baseFactor;
    const targetY = 6 * baseFactor;
    const curX =
      cp < 0.35
        ? targetX + (1 - easeOutCubic(cp / 0.35)) * 70 * baseFactor
        : cp > 0.72
          ? targetX + easeOutCubic((cp - 0.72) / 0.28) * 58 * baseFactor
          : targetX;
    const curY =
      cp < 0.35
        ? targetY + (1 - easeOutCubic(cp / 0.35)) * 64 * baseFactor
        : cp > 0.72
          ? targetY + easeOutCubic((cp - 0.72) / 0.28) * 50 * baseFactor
          : targetY;
    const cursorAlpha = cp < 0.15 ? cp / 0.15 : cp > 0.8 ? (1 - cp) / 0.2 : 1;
    ctx.save();
    ctx.globalAlpha = alpha * clamp01(cursorAlpha);
    drawPointerCursor(ctx, curX, curY, cp >= 0.42 && cp <= 0.56);
    ctx.restore();
  }

  ctx.restore();
}
