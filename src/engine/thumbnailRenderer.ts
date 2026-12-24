export type ThumbnailTemplateId = "dramatic-hook" | "dossier-secret" | "three-steps";

export interface ThumbnailState {
  template: ThumbnailTemplateId;
  // Style 1: Dramatic Hook + Speech sticker
  mainImageUrl: string;
  mainPrompt: string;
  stickerText: string;
  stickerBg: string;
  stickerTextColor: string;
  // Style 2: Dossier Secret + Reaction character
  dossierTitle: string;
  dossierSubtitle: string;
  headlineTop: string;
  headlineBottom: string;
  headlineColor: string;
  characterImageUrl: string;
  characterPrompt: string;
  // Style 3: 3 Steps diagonal split comic
  step1Label: string;
  step2Label: string;
  step3Label: string;
  step3HeadlineTop: string;
  step3HeadlineBottom: string;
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

  // Subtle halftone comic dots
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

/**
 * Renders a crisp 1280×720 YouTube thumbnail matching the 3 exact cartoon storytime styles
 * provided by the user's reference screenshot.
 */
export function renderYouTubeThumbnail(
  ctx: CanvasRenderingContext2D,
  state: ThumbnailState,
  onAsyncLoad?: () => void
): void {
  const W = 1280;
  const H = 720;
  ctx.clearRect(0, 0, W, H);

  if (state.template === "dramatic-hook") {
    const img = loadThumbImage(state.mainImageUrl, onAsyncLoad);
    if (img && img.naturalWidth > 0) {
      drawCover(ctx, img, 0, 0, W, H);
    } else {
      drawFallbackComicPanel(ctx, 0, 0, W, H, "#3B1D1D", "#1E293B", "Illustration Scène Choc");
    }

    // Crisp comic border frame
    ctx.strokeStyle = "#0F0F12";
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);

    // Subtle bottom contrast gradient
    const g = ctx.createLinearGradient(0, H * 0.65, 0, H);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.42)");
    ctx.fillStyle = g;
    ctx.fillRect(0, H * 0.65, W, H * 0.35);

    // Iconic rounded white sticker hook ("J'AI DIT...") matching screenshot style 1
    const text = (state.stickerText || "J'AI DIT...").toUpperCase();
    ctx.save();
    ctx.font = '900 84px "Montserrat", "Anton", sans-serif';
    const tw = ctx.measureText(text).width;
    const padX = 38;
    const padY = 20;
    const boxW = Math.min(W - 80, tw + padX * 2);
    const boxH = 112 + padY * 0.4;
    const bx = W * 0.52 - boxW / 2;
    const by = H - 172;

    ctx.translate(bx + boxW / 2, by + boxH / 2);
    ctx.rotate(-0.025);
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = state.stickerBg || "#FFFFFF";
    ctx.beginPath();
    ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 26);
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#09090B";
    ctx.stroke();

    ctx.fillStyle = state.stickerTextColor || "#09090B";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 0, 4, boxW - 36);
    ctx.restore();
  } else if (state.template === "dossier-secret") {
    // Rich warm amber/gold atmospheric background matching screenshot style 2
    const bg = ctx.createRadialGradient(W * 0.42, H * 0.45, 60, W * 0.5, H * 0.5, W * 0.72);
    bg.addColorStop(0, "#EAB308");
    bg.addColorStop(0.55, "#854D0E");
    bg.addColorStop(1, "#1C1917");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle dark rays radiating from behind character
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

    // Right side reaction cartoon illustration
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

      // Soft warm blend mask on the seam
      const seam = ctx.createLinearGradient(W * 0.5, 0, W * 0.65, 0);
      seam.addColorStop(0, "rgba(133, 77, 14, 0.92)");
      seam.addColorStop(1, "rgba(133, 77, 14, 0)");
      ctx.fillStyle = seam;
      ctx.fillRect(W * 0.5, 0, W * 0.16, H);
    } else {
      drawFallbackComicPanel(ctx, W * 0.62, 0, W * 0.38, H, "#713F12", "#1C1917", "Personnage");
    }

    // Stacked polaroid photos behind the tilted manila dossier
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

    // Tilted Manila Confidential Dossier Folder
    ctx.save();
    ctx.translate(290, 385);
    ctx.rotate(-0.075);
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetX = 8;
    ctx.shadowOffsetY = 12;

    // Folder tab
    ctx.fillStyle = "#D6B77A";
    ctx.strokeStyle = "#1C1917";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(-215, -265, 190, 48, [14, 14, 0, 0]);
    ctx.fill();
    ctx.stroke();

    // Main folder body
    const fg = ctx.createLinearGradient(-220, -230, 220, 260);
    fg.addColorStop(0, "#E7CFA0");
    fg.addColorStop(1, "#C5A163");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.roundRect(-220, -235, 440, 490, 16);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.stroke();

    // Subtle paper grain lines
    ctx.strokeStyle = "rgba(28,25,23,0.08)";
    ctx.lineWidth = 2;
    for (let i = -180; i <= 210; i += 32) {
      ctx.beginPath();
      ctx.moveTo(-190, i);
      ctx.lineTo(190, i);
      ctx.stroke();
    }

    // Dossier text (black header + red secret stamp)
    ctx.fillStyle = "#18181B";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const dTitleLines = (state.dossierTitle || "DOSSIER\nCONFIDENTIEL :").toUpperCase().split("\n");
    dTitleLines.forEach((line, idx) => {
      ctx.font = idx === 0 ? '900 58px "Anton", sans-serif' : '800 44px "Anton", sans-serif';
      ctx.fillText(line, 0, -110 + idx * 58, 390);
    });

    const dSubLines = (state.dossierSubtitle || "LE SECRET\nCACHÉ").toUpperCase().split("\n");
    ctx.fillStyle = "#B91C1C";
    dSubLines.forEach((line, idx) => {
      ctx.font = '900 62px "Anton", sans-serif';
      ctx.fillText(line, 0, 52 + idx * 66, 390);
    });
    ctx.restore();

    // Giant yellow + black outlined hook headline in center-right
    drawOutlinedText(
      ctx,
      (state.headlineTop || "LE SECRET").toUpperCase(),
      W * 0.56,
      H * 0.41,
      '900 76px "Anton", sans-serif',
      "#FFFFFF",
      "#09090B",
      14
    );
    drawOutlinedText(
      ctx,
      (state.headlineBottom || "CACHÉ !").toUpperCase(),
      W * 0.56,
      H * 0.55,
      '900 108px "Anton", sans-serif',
      state.headlineColor || "#FACC15",
      "#09090B",
      16
    );
  } else {
    // Style 3: Progression 3 Étapes diagonal split-screen comic strip
    const img1 = loadThumbImage(state.step1ImageUrl, onAsyncLoad);
    const img2 = loadThumbImage(state.step2ImageUrl, onAsyncLoad);
    const img3 = loadThumbImage(state.step3ImageUrl, onAsyncLoad);

    const panels = [
      {
        poly: [[0, 0], [455, 0], [365, H], [0, H]],
        bounds: [0, 0, 460, H],
        img: img1,
        fallback: ["#1E3A5F", "#0F172A"] as const,
        label: state.step1Label || "Étape 1",
        badgeX: 165,
      },
      {
        poly: [[455, 0], [900, 0], [810, H], [365, H]],
        bounds: [365, 0, 540, H],
        img: img2,
        fallback: ["#4C1D95", "#1E1B4B"] as const,
        label: state.step2Label || "Étape 2",
        badgeX: 645,
      },
      {
        poly: [[900, 0], [W, 0], [W, H], [810, H]],
        bounds: [810, 0, W - 810, H],
        img: img3,
        fallback: ["#0284C7", "#1E293B"] as const,
        label: state.step3Label || "Étape 3",
        badgeX: 1080,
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

      // Top black rounded label badge ("Étape 1", "Étape 2", "Étape 3")
      ctx.save();
      const labelText = p.label;
      ctx.font = '800 32px "Montserrat", sans-serif';
      const lw = ctx.measureText(labelText).width;
      const bw = lw + 36;
      const bh = 48;
      ctx.fillStyle = "rgba(12, 12, 16, 0.9)";
      ctx.beginPath();
      ctx.roundRect(p.badgeX - bw / 2, 22, bw, bh, 10);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(labelText, p.badgeX, 46);
      ctx.restore();
    });

    // Crisp diagonal white comic dividers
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

    // Big bold white + black outlined payoff title above panel 3
    drawOutlinedText(
      ctx,
      (state.step3HeadlineTop || "SA PROPRE").toUpperCase(),
      1068,
      128,
      '900 72px "Anton", sans-serif',
      "#FFFFFF",
      "#09090B",
      14
    );
    drawOutlinedText(
      ctx,
      (state.step3HeadlineBottom || "VICTOIRE !").toUpperCase(),
      1068,
      206,
      '900 74px "Anton", sans-serif',
      "#FACC15",
      "#09090B",
      14
    );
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
