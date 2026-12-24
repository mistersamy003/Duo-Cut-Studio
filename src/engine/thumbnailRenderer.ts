export type ThumbnailTemplateId = "dramatic-hook" | "dossier-secret" | "three-steps";

export type ThumbnailDividerStyle =
  | "diagonal"
  | "torn-paper"
  | "lightning"
  | "film-strip"
  | "none";

export type ThumbnailDragTarget =
  | "sticker"
  | "dossier-folder"
  | "dossier-headline"
  | "step3-headline"
  | "step1-badge"
  | "step2-badge"
  | "step3-badge";

export interface HitRect {
  id: ThumbnailDragTarget;
  cx: number;
  cy: number;
  boxW: number;
  boxH: number;
  rotation: number;
}

export interface ThumbnailState {
  template: ThumbnailTemplateId;
  // Style 1: Dramatic Hook + Speech sticker
  mainImageUrl: string;
  mainPrompt: string;
  stickerText: string;
  stickerBg: string;
  stickerTextColor: string;
  stickerX: number; // Normalized center X (0..1)
  stickerY: number; // Normalized center Y (0..1)
  stickerScale: number; // Relative scale (0.6..1.4)
  // Style 2: Dossier Secret + Reaction character
  dossierTitle: string;
  dossierSubtitle: string;
  dossierX: number;
  dossierY: number;
  dossierScale: number;
  headlineTop: string;
  headlineBottom: string;
  headlineColor: string;
  headlineX: number;
  headlineY: number;
  headlineScale: number;
  characterImageUrl: string;
  characterPrompt: string;
  // Style 3: 3 Steps split comic
  stepDividerStyle: ThumbnailDividerStyle;
  step1Label: string;
  step2Label: string;
  step3Label: string;
  step1BadgeX: number;
  step1BadgeY: number;
  step2BadgeX: number;
  step2BadgeY: number;
  step3BadgeX: number;
  step3BadgeY: number;
  step3HeadlineTop: string;
  step3HeadlineBottom: string;
  step3HeadlineX: number;
  step3HeadlineY: number;
  step3HeadlineScale: number;
  step1ImageUrl: string;
  step2ImageUrl: string;
  step3ImageUrl: string;
  step1Prompt: string;
  step2Prompt: string;
  step3Prompt: string;
  // Display helpers
  showDurationPreview: boolean;
  durationLabel: string;
}

const W = 1280;
const H = 720;
const REAL_DOSSIER_URL = `${import.meta.env.BASE_URL}src/assets/images/real_manila_dossier_1798076916491.jpg`;

const thumbImageCache = new Map<string, HTMLImageElement | "loading" | "error">();

export function loadThumbImage(url: string, onLoad?: () => void): HTMLImageElement | null {
  if (!url) return null;
  const cached = thumbImageCache.get(url);
  if (cached instanceof HTMLImageElement) return cached;
  if (cached === "loading" || cached === "error") return null;

  thumbImageCache.set(url, "loading");
  const img = new Image();
  if (url.startsWith("http://") || url.startsWith("https://")) {
    img.crossOrigin = "anonymous";
  }
  img.referrerPolicy = "no-referrer";
  img.onload = () => {
    thumbImageCache.set(url, img);
    onLoad?.();
  };
  img.onerror = () => {
    thumbImageCache.set(url, "error");
    onLoad?.();
  };
  img.src = url;
  return null;
}

export function clearThumbImageCache(url: string): void {
  thumbImageCache.delete(url);
}

/**
 * One-time cached transparent cutout of the real studio manila dossier photo.
 * Flood-fills from all 4 outer edges removing the uniform dark charcoal studio background
 * (including soft outer cast shadow) while keeping 100% of the warm beige paper & silver paperclip.
 */
let cachedDossierCanvas: HTMLCanvasElement | null = null;
let dossierCutoutAttempted = false;

function getTransparentDossierCanvas(onLoad?: () => void): HTMLCanvasElement | null {
  if (cachedDossierCanvas) return cachedDossierCanvas;
  const img = loadThumbImage(REAL_DOSSIER_URL, onLoad);
  if (!img || !img.naturalWidth || dossierCutoutAttempted) return null;
  dossierCutoutAttempted = true;

  try {
    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    const work = document.createElement("canvas");
    work.width = srcW;
    work.height = srcH;
    const wctx = work.getContext("2d");
    if (!wctx) return null;

    wctx.drawImage(img, 0, 0);
    const imgData = wctx.getImageData(0, 0, srcW, srcH);
    const d = imgData.data;

    // Sample average dark charcoal background color from corners
    const sampleIdx = (x: number, y: number) => (y * srcW + x) * 4;
    const corners = [
      sampleIdx(4, 4),
      sampleIdx(srcW - 5, 4),
      sampleIdx(4, srcH - 5),
      sampleIdx(srcW - 5, srcH - 5),
    ];
    let bgR = 0;
    let bgG = 0;
    let bgB = 0;
    corners.forEach((i) => {
      bgR += d[i];
      bgG += d[i + 1];
      bgB += d[i + 2];
    });
    bgR /= corners.length;
    bgG /= corners.length;
    bgB /= corners.length;

    const isBackgroundPixel = (idx: number): boolean => {
      const r = d[idx];
      const g = d[idx + 1];
      const b = d[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      // Warm beige folder pixels have higher luminance & red-over-blue warmth
      if (r - b > 22 && lum > 68) return false;
      // Silver paperclip edge highlights are bright
      if (lum > 110) return false;
      return sat < 26 && (dist < 42 || lum < 62);
    };

    const total = srcW * srcH;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;

    const tryPush = (x: number, y: number) => {
      if (x < 0 || x >= srcW || y < 0 || y >= srcH) return;
      const pos = y * srcW + x;
      if (visited[pos]) return;
      if (!isBackgroundPixel(pos * 4)) return;
      visited[pos] = 1;
      queue[qTail++] = pos;
    };

    for (let x = 0; x < srcW; x++) {
      tryPush(x, 0);
      tryPush(x, srcH - 1);
    }
    for (let y = 0; y < srcH; y++) {
      tryPush(0, y);
      tryPush(srcW - 1, y);
    }

    while (qHead < qTail) {
      const pos = queue[qHead++];
      const x = pos % srcW;
      const y = (pos - x) / srcW;
      d[pos * 4 + 3] = 0;
      if (x > 0) tryPush(x - 1, y);
      if (x < srcW - 1) tryPush(x + 1, y);
      if (y > 0) tryPush(x, y - 1);
      if (y < srcH - 1) tryPush(x, y + 1);
    }

    // Soften 1px anti-aliased dark fringe touching transparent area & track tight crop bounds
    let minX = srcW;
    let minY = srcH;
    let maxX = 0;
    let maxY = 0;

    for (let y = 1; y < srcH - 1; y++) {
      for (let x = 1; x < srcW - 1; x++) {
        const pos = y * srcW + x;
        const aIdx = pos * 4 + 3;
        if (d[aIdx] === 0) continue;

        const touchesBg =
          visited[pos - 1] || visited[pos + 1] || visited[pos - srcW] || visited[pos + srcW];
        if (touchesBg) {
          const r = d[pos * 4];
          const g = d[pos * 4 + 1];
          const b = d[pos * 4 + 2];
          const lum = r * 0.299 + g * 0.587 + b * 0.114;
          if (lum < 85 && r - b < 25) {
            d[aIdx] = Math.round(d[aIdx] * 0.35);
          }
        }

        if (d[aIdx] > 40) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    wctx.putImageData(imgData, 0, 0);

    // Crop tightly around the folder for crisp scaling
    const pad = 4;
    const cx = Math.max(0, minX - pad);
    const cy = Math.max(0, minY - pad);
    const cw = Math.max(10, Math.min(srcW - cx, maxX - minX + pad * 2));
    const ch = Math.max(10, Math.min(srcH - cy, maxY - minY + pad * 2));

    const cropped = document.createElement("canvas");
    cropped.width = cw;
    cropped.height = ch;
    const cctx = cropped.getContext("2d");
    if (!cctx) return null;
    cctx.drawImage(work, cx, cy, cw, ch, 0, 0, cw, ch);

    cachedDossierCanvas = cropped;
    return cachedDossierCanvas;
  } catch {
    return null;
  }
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const srcRatio = img.naturalWidth / img.naturalHeight;
  const dstRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (srcRatio > dstRatio) {
    sw = img.naturalHeight * dstRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / dstRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawOutlinedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  fill: string,
  stroke = "#000000",
  strokeWidth = 10,
  align: CanvasTextAlign = "center"
): void {
  if (!text) return;
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.shadowColor = "rgba(0,0,0,0.48)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 5;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = strokeWidth;
  ctx.strokeText(text, x, y);
  ctx.shadowColor = "transparent";
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawSelectionOutline(
  ctx: CanvasRenderingContext2D,
  rect: HitRect,
  radius = 16
): void {
  ctx.save();
  ctx.translate(rect.cx, rect.cy);
  ctx.rotate(rect.rotation);
  ctx.setLineDash([12, 8]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#A78BFA";
  ctx.beginPath();
  ctx.roundRect(
    -rect.boxW / 2 - 10,
    -rect.boxH / 2 - 10,
    rect.boxW + 20,
    rect.boxH + 20,
    radius + 6
  );
  ctx.stroke();
  ctx.restore();
}

function drawFallbackComicPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  hueA: string,
  hueB: string,
  label: string
): void {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, hueA);
  g.addColorStop(1, hueB);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  for (let gx = x + 16; gx < x + w; gx += 28) {
    for (let gy = y + 16; gy < y + h; gy += 28) {
      ctx.beginPath();
      ctx.arc(gx, gy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(label, x + w / 2, y + h / 2);
  ctx.restore();
}

function clampCenter(
  norm: number | undefined,
  fallback: number,
  halfSize: number,
  maxDim: number
): number {
  const raw = (norm ?? fallback) * maxDim;
  return Math.max(halfSize + 10, Math.min(maxDim - halfSize - 10, raw));
}

function measureBadgeWidth(ctx: CanvasRenderingContext2D, label: string): number {
  ctx.save();
  ctx.font = '800 32px "Montserrat", sans-serif';
  const lw = ctx.measureText(label).width;
  ctx.restore();
  return lw + 36;
}

/** Deterministic pseudo-random helper for consistent torn-paper & lightning seams */
function seededNoise(seed: number, i: number): number {
  const x = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1; // -1..1
}

type Pt = [number, number];

function buildDividerPoints(
  topX: number,
  botX: number,
  style: ThumbnailDividerStyle,
  seed: number
): Pt[] {
  if (style === "torn-paper") {
    const steps = 64;
    const pts: Pt[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = -12 + t * (H + 24);
      const baseX = topX + (botX - topX) * t;
      // Layered organic paper-tear jitter (wider waves + crisp micro-jags)
      const macro = seededNoise(seed, Math.floor(i / 4)) * 9;
      const mid = seededNoise(seed + 13, Math.floor(i / 2)) * 5.5;
      const micro = seededNoise(seed + 41, i) * 4.5;
      pts.push([baseX + macro + mid + micro, y]);
    }
    return pts;
  }

  if (style === "lightning") {
    const steps = 16;
    const pts: Pt[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = -12 + t * (H + 24);
      const baseX = topX + (botX - topX) * t;
      const zig =
        i === 0 || i === steps
          ? 0
          : (i % 2 === 0 ? -1 : 1) * (16 + Math.abs(seededNoise(seed, i)) * 18);
      pts.push([baseX + zig, y]);
    }
    return pts;
  }

  // Diagonal, film-strip, or none share the crisp diagonal line
  return [
    [topX, -12],
    [botX, H + 12],
  ];
}

function drawTornPaperSeam(ctx: CanvasRenderingContext2D, pts: Pt[], seed: number): void {
  const buildStripPolygon = (leftOffsets: number[], rightOffsets: number[]) => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      const ox = px + leftOffsets[i];
      if (i === 0) ctx.moveTo(ox, py);
      else ctx.lineTo(ox, py);
    });
    for (let i = pts.length - 1; i >= 0; i--) {
      const [px, py] = pts[i];
      ctx.lineTo(px + rightOffsets[i], py);
    }
    ctx.closePath();
  };

  const leftEdge = pts.map((_, i) => -11 - Math.abs(seededNoise(seed + 7, i)) * 7.5);
  const rightEdge = pts.map((_, i) => 11 + Math.abs(seededNoise(seed + 23, i)) * 7.5);
  const innerRight = pts.map((_, i) => 4 + Math.abs(seededNoise(seed + 37, i)) * 3.5);
  const innerLeft = pts.map((_, i) => -4 - Math.abs(seededNoise(seed + 53, i)) * 3.5);

  ctx.save();
  // Soft physical drop shadow underneath the ripped paper strip
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = "#F5F2EB";
  buildStripPolygon(leftEdge, rightEdge);
  ctx.fill();

  // Slightly darker fibrous inner tear ridge so it reads like real ripped cardstock
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#DDD6C7";
  buildStripPolygon(innerLeft, innerRight);
  ctx.fill();

  // Crisp bright paper tear edge highlight along the center seam
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 3.5;
  ctx.lineJoin = "bevel";
  ctx.beginPath();
  pts.forEach(([px, py], i) => {
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Subtle dashed grain along the edge fibers
  ctx.strokeStyle = "rgba(180, 168, 145, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  pts.forEach(([px, py], i) => {
    const jitter = seededNoise(seed + 91, i) * 3;
    if (i === 0) ctx.moveTo(px + leftEdge[i] + 3 + jitter, py);
    else ctx.lineTo(px + leftEdge[i] + 3 + jitter, py);
  });
  ctx.stroke();
  ctx.restore();
}

function drawLightningSeam(ctx: CanvasRenderingContext2D, pts: Pt[]): void {
  const trace = () => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
  };

  ctx.save();
  ctx.lineJoin = "miter";
  ctx.lineCap = "round";

  // Dark ink backing for contrast
  ctx.strokeStyle = "#09090B";
  ctx.lineWidth = 18;
  trace();
  ctx.stroke();

  // Electric yellow-amber outer glow
  ctx.shadowColor = "#FACC15";
  ctx.shadowBlur = 18;
  ctx.strokeStyle = "#FACC15";
  ctx.lineWidth = 10;
  trace();
  ctx.stroke();

  // White hot core
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 4.5;
  trace();
  ctx.stroke();
  ctx.restore();
}

function drawFilmStripSeam(ctx: CanvasRenderingContext2D, topX: number, botX: number): void {
  const dx = botX - topX;
  const dy = H + 24;
  const len = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(topX, -12);
  ctx.rotate(angle - Math.PI / 2);

  // Dark film strip band
  ctx.fillStyle = "#0D0D10";
  ctx.fillRect(-16, 0, 32, len);
  ctx.strokeStyle = "#2E2E36";
  ctx.lineWidth = 2;
  ctx.strokeRect(-16, 0, 32, len);

  // Sprocket holes
  ctx.fillStyle = "#F4F4F5";
  for (let y = 18; y < len - 18; y += 34) {
    ctx.beginPath();
    ctx.roundRect(-9, y, 18, 14, 3);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Computes exact hit-boxes for every draggable text/element in the active thumbnail template,
 * ordered top-most first so pointer hit-testing always picks the front-most layer.
 * Empty/cleared text fields are excluded so they never produce phantom hit-boxes.
 */
export function getDraggableRects(
  ctx: CanvasRenderingContext2D,
  state: ThumbnailState
): HitRect[] {
  if (state.template === "dramatic-hook") {
    const text = state.stickerText.trim().toUpperCase();
    if (!text) return [];
    const scale = Math.max(0.6, Math.min(1.4, state.stickerScale || 1));
    const fontSize = Math.round(84 * scale);
    ctx.save();
    ctx.font = `900 ${fontSize}px "Montserrat", "Anton", sans-serif`;
    const tw = ctx.measureText(text).width;
    ctx.restore();
    const boxW = Math.min(W - 60, tw + 76 * scale);
    const boxH = 112 * scale + 8 * scale;
    const cx = clampCenter(state.stickerX, 0.52, boxW / 2, W);
    const cy = clampCenter(state.stickerY, 0.84, boxH / 2, H);
    return [{ id: "sticker", cx, cy, boxW, boxH, rotation: -0.025 }];
  }

  if (state.template === "dossier-secret") {
    const rects: HitRect[] = [];

    // 1. Headline (only if at least one line is non-empty)
    const topTxt = state.headlineTop.trim().toUpperCase();
    const botTxt = state.headlineBottom.trim().toUpperCase();
    if (topTxt || botTxt) {
      const hs = Math.max(0.6, Math.min(1.4, state.headlineScale || 1));
      ctx.save();
      ctx.font = `900 ${Math.round(76 * hs)}px "Anton", sans-serif`;
      const wTop = topTxt ? ctx.measureText(topTxt).width : 0;
      ctx.font = `900 ${Math.round(108 * hs)}px "Anton", sans-serif`;
      const wBot = botTxt ? ctx.measureText(botTxt).width : 0;
      ctx.restore();
      const hBoxW = Math.min(W - 40, Math.max(wTop, wBot, 120) + 32);
      const hBoxH = Math.round((topTxt && botTxt ? 196 : 112) * hs);
      const hCx = clampCenter(state.headlineX, 0.56, hBoxW / 2, W);
      const hCy = clampCenter(state.headlineY, 0.48, hBoxH / 2, H);
      rects.push({ id: "dossier-headline", cx: hCx, cy: hCy, boxW: hBoxW, boxH: hBoxH, rotation: 0 });
    }

    // 2. Real manila dossier folder (matches ~3:4 portrait aspect ratio)
    const ds = Math.max(0.65, Math.min(1.3, state.dossierScale || 1));
    const fBoxW = 420 * ds;
    const fBoxH = 540 * ds;
    const fCx = clampCenter(state.dossierX, 0.226, fBoxW / 2, W);
    const fCy = clampCenter(state.dossierY, 0.53, fBoxH / 2, H);
    rects.push({ id: "dossier-folder", cx: fCx, cy: fCy, boxW: fBoxW, boxH: fBoxH, rotation: -0.065 });

    return rects;
  }

  // three-steps
  const rects: HitRect[] = [];
  const s3Top = state.step3HeadlineTop.trim().toUpperCase();
  const s3Bot = state.step3HeadlineBottom.trim().toUpperCase();
  if (s3Top || s3Bot) {
    const hs = Math.max(0.6, Math.min(1.4, state.step3HeadlineScale || 1));
    ctx.save();
    ctx.font = `900 ${Math.round(72 * hs)}px "Anton", sans-serif`;
    const w1 = s3Top ? ctx.measureText(s3Top).width : 0;
    ctx.font = `900 ${Math.round(74 * hs)}px "Anton", sans-serif`;
    const w2 = s3Bot ? ctx.measureText(s3Bot).width : 0;
    ctx.restore();
    const tW = Math.min(W - 40, Math.max(w1, w2, 100) + 28);
    const tH = Math.round((s3Top && s3Bot ? 158 : 88) * hs);
    const tCx = clampCenter(state.step3HeadlineX, 0.834, tW / 2, W);
    const tCy = clampCenter(state.step3HeadlineY, 0.232, tH / 2, H);
    rects.push({ id: "step3-headline", cx: tCx, cy: tCy, boxW: tW, boxH: tH, rotation: 0 });
  }

  const bH = 48;
  const s3Label = state.step3Label.trim();
  if (s3Label) {
    const b3W = measureBadgeWidth(ctx, s3Label);
    rects.push({
      id: "step3-badge",
      cx: clampCenter(state.step3BadgeX, 0.844, b3W / 2, W),
      cy: clampCenter(state.step3BadgeY, 0.064, bH / 2, H),
      boxW: b3W,
      boxH: bH,
      rotation: 0,
    });
  }

  const s2Label = state.step2Label.trim();
  if (s2Label) {
    const b2W = measureBadgeWidth(ctx, s2Label);
    rects.push({
      id: "step2-badge",
      cx: clampCenter(state.step2BadgeX, 0.504, b2W / 2, W),
      cy: clampCenter(state.step2BadgeY, 0.064, bH / 2, H),
      boxW: b2W,
      boxH: bH,
      rotation: 0,
    });
  }

  const s1Label = state.step1Label.trim();
  if (s1Label) {
    const b1W = measureBadgeWidth(ctx, s1Label);
    rects.push({
      id: "step1-badge",
      cx: clampCenter(state.step1BadgeX, 0.129, b1W / 2, W),
      cy: clampCenter(state.step1BadgeY, 0.064, bH / 2, H),
      boxW: b1W,
      boxH: bH,
      rotation: 0,
    });
  }

  return rects;
}

/**
 * Renders a crisp 1280×720 YouTube thumbnail matching the 3 cartoon storytime styles
 * with draggable text/folder positions, a real studio manila dossier cutout,
 * and configurable torn-paper/diagonal/lightning/film-strip panel dividers.
 */
export function renderYouTubeThumbnail(
  ctx: CanvasRenderingContext2D,
  state: ThumbnailState,
  onAsyncLoad?: () => void,
  opts?: { activeTarget?: ThumbnailDragTarget | null }
): void {
  ctx.clearRect(0, 0, W, H);
  const rects = getDraggableRects(ctx, state);
  const byId = new Map<ThumbnailDragTarget, HitRect>();
  rects.forEach((r) => byId.set(r.id, r));
  const activeId = opts?.activeTarget ?? null;

  if (state.template === "dramatic-hook") {
    const img = loadThumbImage(state.mainImageUrl, onAsyncLoad);
    if (img && img.naturalWidth > 0) {
      drawCover(ctx, img, 0, 0, W, H);
    } else {
      drawFallbackComicPanel(ctx, 0, 0, W, H, "#3B1D1D", "#1E293B", "Illustration Scène Choc");
    }

    ctx.strokeStyle = "#0F0F12";
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);

    const g = ctx.createLinearGradient(0, H * 0.65, 0, H);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.42)");
    ctx.fillStyle = g;
    ctx.fillRect(0, H * 0.65, W, H * 0.35);

    const sr = byId.get("sticker");
    const text = state.stickerText.trim().toUpperCase();
    if (sr && text) {
      const scale = Math.max(0.6, Math.min(1.4, state.stickerScale || 1));
      const fontSize = Math.round(84 * scale);
      const radius = Math.round(26 * scale);

      ctx.save();
      ctx.font = `900 ${fontSize}px "Montserrat", "Anton", sans-serif`;
      ctx.translate(sr.cx, sr.cy);
      ctx.rotate(sr.rotation);
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = state.stickerBg || "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(-sr.boxW / 2, -sr.boxH / 2, sr.boxW, sr.boxH, radius);
      ctx.fill();

      ctx.shadowColor = "transparent";
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#09090B";
      ctx.stroke();

      ctx.fillStyle = state.stickerTextColor || "#09090B";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 0, 4, sr.boxW - 36);
      ctx.restore();

      if (activeId === "sticker") {
        drawSelectionOutline(ctx, sr, radius + 4);
      }
    }
  } else if (state.template === "dossier-secret") {
    const bg = ctx.createRadialGradient(W * 0.42, H * 0.45, 60, W * 0.5, H * 0.5, W * 0.72);
    bg.addColorStop(0, "#EAB308");
    bg.addColorStop(0.55, "#854D0E");
    bg.addColorStop(1, "#1C1917");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W * 0.8, H * 0.45);
    for (let i = 0; i < 16; i++) {
      ctx.rotate((Math.PI * 2) / 16);
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.06)";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-45, -900);
      ctx.lineTo(45, -900);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    const charImg = loadThumbImage(state.characterImageUrl, onAsyncLoad);
    if (charImg && charImg.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(W * 0.58, 0);
      ctx.lineTo(W, 0);
      ctx.lineTo(W, H);
      ctx.lineTo(W * 0.52, H);
      ctx.closePath();
      ctx.clip();
      drawCover(ctx, charImg, W * 0.5, 0, W * 0.5, H);
      ctx.restore();

      const seam = ctx.createLinearGradient(W * 0.5, 0, W * 0.65, 0);
      seam.addColorStop(0, "rgba(133, 77, 14, 0.92)");
      seam.addColorStop(1, "rgba(133, 77, 14, 0)");
      ctx.fillStyle = seam;
      ctx.fillRect(W * 0.5, 0, W * 0.16, H);
    } else {
      drawFallbackComicPanel(ctx, W * 0.62, 0, W * 0.38, H, "#713F12", "#1C1917", "Personnage");
    }

    const polaroids = [
      { x: 110, y: 120, rot: -0.22 },
      { x: 260, y: 100, rot: 0.14 },
      { x: 300, y: 470, rot: -0.1 },
    ];
    polaroids.forEach((p) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#F5F5F4";
      ctx.fillRect(-72, -84, 144, 168);
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "#292524";
      ctx.fillRect(-60, -72, 120, 114);
      ctx.restore();
    });

    // Draggable REAL Manila Confidential Dossier photo cutout
    const fr = byId.get("dossier-folder")!;
    const ds = Math.max(0.65, Math.min(1.3, state.dossierScale || 1));
    const dossierCutout = getTransparentDossierCanvas(onAsyncLoad);

    ctx.save();
    ctx.translate(fr.cx, fr.cy);
    ctx.rotate(fr.rotation);
    ctx.scale(ds, ds);

    if (dossierCutout) {
      const targetH = 545;
      const ratio = dossierCutout.width / dossierCutout.height;
      const drawW = targetH * ratio;
      ctx.shadowColor = "rgba(0,0,0,0.68)";
      ctx.shadowBlur = 32;
      ctx.shadowOffsetX = 10;
      ctx.shadowOffsetY = 16;
      ctx.drawImage(dossierCutout, -drawW / 2, -targetH / 2, drawW, targetH);
      ctx.shadowColor = "transparent";
    } else {
      // Lightweight fallback only while photo finishes loading
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = 28;
      ctx.shadowOffsetX = 8;
      ctx.shadowOffsetY = 12;
      const fg = ctx.createLinearGradient(-210, -250, 210, 250);
      fg.addColorStop(0, "#E7CFA0");
      fg.addColorStop(1, "#C5A163");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.roundRect(-210, -245, 420, 490, 10);
      ctx.fill();
      ctx.shadowColor = "transparent";
    }

    // Blend printed dark ink & red stamp naturally onto the real paper fibers
    const rawTitle = state.dossierTitle.trim();
    const rawSub = state.dossierSubtitle.trim();
    if (rawTitle || rawSub) {
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      // Slight right offset clears the authentic left-side folder tab cleanly
      const textX = 12;

      if (rawTitle) {
        const dTitleLines = rawTitle.toUpperCase().split("\n");
        ctx.fillStyle = "rgba(24, 24, 27, 0.92)";
        dTitleLines.forEach((line, idx) => {
          ctx.font = idx === 0 ? '900 54px "Anton", sans-serif' : '800 42px "Anton", sans-serif';
          ctx.fillText(line, textX, -82 + idx * 54, 340);
        });
      }

      if (rawSub) {
        const dSubLines = rawSub.toUpperCase().split("\n");
        ctx.fillStyle = "rgba(175, 22, 22, 0.92)";
        dSubLines.forEach((line, idx) => {
          ctx.font = '900 56px "Anton", sans-serif';
          ctx.fillText(line, textX, 66 + idx * 62, 340);
        });
      }
      ctx.restore();
    }

    ctx.restore();

    if (activeId === "dossier-folder") {
      drawSelectionOutline(ctx, fr, 12);
    }

    // Draggable giant yellow + black outlined hook headline
    const hr = byId.get("dossier-headline");
    const topTxt = state.headlineTop.trim().toUpperCase();
    const botTxt = state.headlineBottom.trim().toUpperCase();
    if (hr && (topTxt || botTxt)) {
      const hs = Math.max(0.6, Math.min(1.4, state.headlineScale || 1));
      const topY = botTxt ? hr.cy - 48 * hs : hr.cy;
      const botY = topTxt ? hr.cy + 50 * hs : hr.cy;

      if (topTxt) {
        drawOutlinedText(
          ctx,
          topTxt,
          hr.cx,
          topY,
          `900 ${Math.round(76 * hs)}px "Anton", sans-serif`,
          "#FFFFFF",
          "#09090B",
          Math.round(14 * hs)
        );
      }
      if (botTxt) {
        drawOutlinedText(
          ctx,
          botTxt,
          hr.cx,
          botY,
          `900 ${Math.round(108 * hs)}px "Anton", sans-serif`,
          state.headlineColor || "#FACC15",
          "#09090B",
          Math.round(16 * hs)
        );
      }

      if (activeId === "dossier-headline") {
        drawSelectionOutline(ctx, hr, 14);
      }
    }
  } else {
    // Style 3: Progression 3 Étapes split-screen comic strip with customizable dividers
    const img1 = loadThumbImage(state.step1ImageUrl, onAsyncLoad);
    const img2 = loadThumbImage(state.step2ImageUrl, onAsyncLoad);
    const img3 = loadThumbImage(state.step3ImageUrl, onAsyncLoad);

    const dividerStyle: ThumbnailDividerStyle = state.stepDividerStyle || "diagonal";
    const seam1 = buildDividerPoints(455, 365, dividerStyle, 11);
    const seam2 = buildDividerPoints(900, 810, dividerStyle, 29);

    const panelPolys: Pt[][] = [
      [[0, -12], ...seam1, [0, H + 12]],
      [...seam1, ...[...seam2].reverse()],
      [...seam2, [W, H + 12], [W, -12]],
    ];

    const panels = [
      {
        poly: panelPolys[0],
        bounds: [0, 0, 480, H],
        img: img1,
        fallback: ["#1E3A5F", "#0F172A"] as const,
        label: state.step1Label.trim(),
        badgeId: "step1-badge" as ThumbnailDragTarget,
      },
      {
        poly: panelPolys[1],
        bounds: [340, 0, 580, H],
        img: img2,
        fallback: ["#4C1D95", "#1E1B4B"] as const,
        label: state.step2Label.trim(),
        badgeId: "step2-badge" as ThumbnailDragTarget,
      },
      {
        poly: panelPolys[2],
        bounds: [785, 0, W - 785, H],
        img: img3,
        fallback: ["#0284C7", "#1E293B"] as const,
        label: state.step3Label.trim(),
        badgeId: "step3-badge" as ThumbnailDragTarget,
      },
    ];

    panels.forEach((p, idx) => {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p.poly[0][0], p.poly[0][1]);
      for (let i = 1; i < p.poly.length; i++) {
        ctx.lineTo(p.poly[i][0], p.poly[i][1]);
      }
      ctx.closePath();
      ctx.clip();

      if (p.img && p.img.naturalWidth > 0) {
        drawCover(ctx, p.img, p.bounds[0], p.bounds[1], p.bounds[2], p.bounds[3]);
      } else {
        drawFallbackComicPanel(
          ctx,
          p.bounds[0],
          p.bounds[1],
          p.bounds[2],
          p.bounds[3],
          p.fallback[0],
          p.fallback[1],
          `Visuel ${idx + 1}`
        );
      }
      ctx.restore();
    });

    // Draw selected divider style
    if (dividerStyle === "diagonal") {
      ctx.save();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(455, -10);
      ctx.lineTo(365, H + 10);
      ctx.moveTo(900, -10);
      ctx.lineTo(810, H + 10);
      ctx.stroke();
      ctx.restore();
    } else if (dividerStyle === "torn-paper") {
      drawTornPaperSeam(ctx, seam1, 11);
      drawTornPaperSeam(ctx, seam2, 29);
    } else if (dividerStyle === "lightning") {
      drawLightningSeam(ctx, seam1);
      drawLightningSeam(ctx, seam2);
    } else if (dividerStyle === "film-strip") {
      drawFilmStripSeam(ctx, 455, 365);
      drawFilmStripSeam(ctx, 900, 810);
    }

    // Draw draggable step badges ONLY when label is non-empty
    panels.forEach((p) => {
      if (!p.label) return;
      const br = byId.get(p.badgeId);
      if (!br) return;
      ctx.save();
      ctx.fillStyle = "rgba(12, 12, 16, 0.9)";
      ctx.beginPath();
      ctx.roundRect(br.cx - br.boxW / 2, br.cy - br.boxH / 2, br.boxW, br.boxH, 10);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = '800 32px "Montserrat", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.label, br.cx, br.cy);
      ctx.restore();

      if (activeId === p.badgeId) {
        drawSelectionOutline(ctx, br, 10);
      }
    });

    // Draggable payoff headline ONLY when at least one line is non-empty
    const tr = byId.get("step3-headline");
    const s3Top = state.step3HeadlineTop.trim().toUpperCase();
    const s3Bot = state.step3HeadlineBottom.trim().toUpperCase();
    if (tr && (s3Top || s3Bot)) {
      const hs = Math.max(0.6, Math.min(1.4, state.step3HeadlineScale || 1));
      const topY = s3Bot ? tr.cy - 39 * hs : tr.cy;
      const botY = s3Top ? tr.cy + 39 * hs : tr.cy;

      if (s3Top) {
        drawOutlinedText(
          ctx,
          s3Top,
          tr.cx,
          topY,
          `900 ${Math.round(72 * hs)}px "Anton", sans-serif`,
          "#FFFFFF",
          "#09090B",
          Math.round(14 * hs)
        );
      }
      if (s3Bot) {
        drawOutlinedText(
          ctx,
          s3Bot,
          tr.cx,
          botY,
          `900 ${Math.round(74 * hs)}px "Anton", sans-serif`,
          "#FACC15",
          "#09090B",
          Math.round(14 * hs)
        );
      }

      if (activeId === "step3-headline") {
        drawSelectionOutline(ctx, tr, 14);
      }
    }
  }

  // Optional YouTube feed duration preview badge (bottom-right)
  if (state.showDurationPreview) {
    ctx.save();
    const txt = state.durationLabel || "05:24";
    ctx.font = '700 28px "JetBrains Mono", monospace';
    const w = ctx.measureText(txt).width + 24;
    ctx.fillStyle = "rgba(0,0,0,0.85)";
    ctx.beginPath();
    ctx.roundRect(W - w - 22, H - 62, w, 42, 8);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(txt, W - w / 2 - 22, H - 41);
    ctx.restore();
  }
}
