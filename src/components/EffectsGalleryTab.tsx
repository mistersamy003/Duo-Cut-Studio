import React, { useEffect, useRef, useState } from "react";
import { Check, Play, RotateCcw } from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import { STUDIO_IMAGES, TRANSITION_OPTIONS } from "../data/presets";
import type { GlobalEffects, TransitionType } from "../types/editor";
import { getOrLoadImage } from "../engine/canvasRenderer";

const W = 192;
const H = 108;

function drawMiniCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  fallbackColor: string,
  tx = 0,
  scale = 1,
  alpha = 1
): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(W / 2 + tx, H / 2);
  ctx.scale(scale, scale);
  if (img && img.complete && img.naturalWidth > 0) {
    const srcR = img.naturalWidth / img.naturalHeight;
    const dstR = W / H;
    let dw = W;
    let dh = H;
    if (srcR > dstR) {
      dh = H;
      dw = H * srcR;
    } else {
      dw = W;
      dh = W / srcR;
    }
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  } else {
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(-W / 2, -H / 2, W, H);
  }
  ctx.restore();
}

const HoverTransitionCard: React.FC<{
  id: TransitionType;
  label: string;
  description: string;
  active: boolean;
  imgAUrl: string;
  imgBUrl: string;
  onApplySelected: () => void;
  onApplyAll: () => void;
}> = ({ id, label, description, active, imgAUrl, imgBUrl, onApplySelected, onApplyAll }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const imgA = getOrLoadImage(imgAUrl);
    const imgB = getOrLoadImage(imgBUrl);

    const drawFrame = (progress: number) => {
      ctx.fillStyle = "#08080A";
      ctx.fillRect(0, 0, W, H);
      const t =
        progress < 0.2
          ? 0
          : progress > 0.8
            ? 1
            : (progress - 0.2) / 0.6;
      const eased = 1 - Math.pow(1 - t, 3);

      if (id === "crossfade") {
        drawMiniCover(ctx, imgA, "#1E293B", 0, 1, 1 - eased);
        drawMiniCover(ctx, imgB, "#4C1D95", 0, 1, eased);
      } else if (id === "zoom-burst") {
        drawMiniCover(ctx, imgA, "#1E293B", 0, 1 + eased * 0.45, 1 - eased);
        drawMiniCover(ctx, imgB, "#4C1D95", 0, 1.35 - eased * 0.35, eased);
      } else if (id === "whip-pan") {
        drawMiniCover(ctx, imgA, "#1E293B", -eased * W, 1, 1 - eased * 0.35);
        drawMiniCover(ctx, imgB, "#4C1D95", (1 - eased) * W, 1, 1);
      } else if (id === "slide") {
        drawMiniCover(ctx, imgA, "#1E293B", -eased * W * 0.28, 1, 1 - eased * 0.4);
        drawMiniCover(ctx, imgB, "#4C1D95", (1 - eased) * W, 1, 1);
      } else if (id === "flash") {
        if (t < 0.5) drawMiniCover(ctx, imgA, "#1E293B");
        else drawMiniCover(ctx, imgB, "#4C1D95");
        const flashAlpha = t < 0.5 ? t * 2 : (1 - t) * 2;
        ctx.fillStyle = `rgba(255,255,255,${Math.min(0.95, flashAlpha)})`;
        ctx.fillRect(0, 0, W, H);
      } else {
        if (t < 0.5) drawMiniCover(ctx, imgA, "#1E293B");
        else drawMiniCover(ctx, imgB, "#4C1D95");
      }
    };

    if (!hovered) {
      drawFrame(0.5);
      return;
    }

    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const cycle = ((now - start) / 1150) % 1;
      drawFrame(cycle);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [hovered, id, imgAUrl, imgBUrl]);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`rounded-lg overflow-hidden border transition-colors bg-[#131317] ${
        active ? "border-[#7C5CFF] ring-1 ring-[#7C5CFF]/60" : "border-[#27272A] hover:border-[#52525E]"
      }`}
    >
      <button
        type="button"
        onClick={onApplySelected}
        className="w-full text-left block"
        title={`Cliquer pour appliquer « ${label} » à la scène sélectionnée`}
      >
        <div className="relative aspect-video w-full bg-black overflow-hidden">
          <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block object-cover" />
          <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
            {hovered ? (
              <span className="px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-medium text-[#C4B5FD] flex items-center gap-1">
                <Play className="w-2.5 h-2.5 fill-current" /> Aperçu
              </span>
            ) : active ? (
              <span className="p-0.5 rounded-full bg-[#7C5CFF] text-white">
                <Check className="w-2.5 h-2.5" />
              </span>
            ) : null}
          </div>
        </div>
        <div className="px-2 pt-1.5 pb-1">
          <p className="text-[11px] font-semibold text-white truncate">{label}</p>
          <p className="text-[10px] text-[#8E8E9E] truncate">{description}</p>
        </div>
      </button>
      <div className="px-2 pb-1.5 flex justify-end">
        <button
          type="button"
          onClick={onApplyAll}
          className="text-[10px] text-[#A78BFA] hover:text-white transition-colors whitespace-nowrap"
        >
          Tout appliquer
        </button>
      </div>
    </div>
  );
};

export const TransitionsGalleryTab: React.FC = () => {
  const { project, selected, activeScene, dispatch, showToast } = useEditor();

  const imgAUrl = activeScene?.mediaUrl || STUDIO_IMAGES.hero;
  const activeIdx = activeScene
    ? project.scenes.findIndex((s) => s.id === activeScene.id)
    : 0;
  const imgBUrl =
    project.scenes[(activeIdx + 1) % Math.max(1, project.scenes.length)]?.mediaUrl ||
    STUDIO_IMAGES.ruins;

  const targetSceneId =
    selected?.kind === "scene" ? selected.id : activeScene?.id ?? project.scenes[0]?.id;

  const currentTransition =
    project.scenes.find((s) => s.id === targetSceneId)?.transition ?? project.defaultTransition;

  return (
    <div className="space-y-3">
      <p className="text-xs text-[#9A9AA6] leading-relaxed">
        Survolez une transition pour voir son animation avant de l&apos;appliquer entre deux scènes.
      </p>

      <div className="grid grid-cols-2 gap-2">
        {TRANSITION_OPTIONS.map((t) => (
          <HoverTransitionCard
            key={t.id}
            id={t.id}
            label={t.label}
            description={t.description}
            active={currentTransition === t.id}
            imgAUrl={imgAUrl}
            imgBUrl={imgBUrl}
            onApplySelected={() => {
              if (targetSceneId) {
                dispatch({
                  type: "UPDATE_SCENE",
                  id: targetSceneId,
                  patch: { transition: t.id },
                });
                showToast(`Transition « ${t.label} » appliquée à la scène`);
              }
            }}
            onApplyAll={() => {
              dispatch({ type: "APPLY_TRANSITION_ALL", transition: t.id });
              showToast(`Transition « ${t.label} » appliquée partout`);
            }}
          />
        ))}
      </div>
    </div>
  );
};

type VisualEffectKey = keyof GlobalEffects;

const EFFECT_CARDS: Array<{
  key: VisualEffectKey;
  label: string;
  description: string;
}> = [
  { key: "filmGrain", label: "Grain de film 35mm", description: "Texture argentique cinéma" },
  { key: "particles", label: "Particules dorées", description: "Poussière atmosphérique flottante" },
  { key: "vignette", label: "Vignette cinéma", description: "Assombrit les bords" },
  { key: "chromatic", label: "Halo chromatique", description: "Lueur optique violet/bleu" },
  { key: "letterbox", label: "Bandes 2.39:1", description: "Format écran large cinéma" },
];

const HoverEffectCard: React.FC<{
  item: (typeof EFFECT_CARDS)[number];
  imgUrl: string;
  isOn: boolean;
  onToggle: () => void;
}> = ({ item, imgUrl, isOn, onToggle }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = getOrLoadImage(imgUrl);

    const draw = (time: number) => {
      ctx.fillStyle = "#08080A";
      ctx.fillRect(0, 0, W, H);
      drawMiniCover(ctx, img, "#1E293B", 0, hovered ? 1.04 + Math.sin(time) * 0.03 : 1.02, 1);

      if (item.key === "filmGrain") {
        ctx.fillStyle = "rgba(255,255,255,0.2)";
        const seed = Math.floor(time * 24) * 37.3;
        for (let i = 0; i < 160; i++) {
          const gx = ((Math.sin(seed + i * 12.9) * 4375.5) % 1 + 1) % 1;
          const gy = ((Math.sin(seed + i * 78.2) * 1934.1) % 1 + 1) % 1;
          ctx.fillRect(gx * W, gy * H, 1.5, 1.5);
        }
      } else if (item.key === "particles") {
        for (let i = 0; i < 22; i++) {
          const px = (i * 29 + time * (12 + (i % 4) * 5)) % W;
          const py = (i * 19 - time * (8 + (i % 3) * 4) + H * 10) % H;
          ctx.fillStyle = i % 2 === 0 ? "rgba(253,224,71,0.75)" : "rgba(196,181,253,0.7)";
          ctx.beginPath();
          ctx.arc(px, py, 1.2 + (i % 3) * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (item.key === "vignette") {
        const amt = hovered ? 0.85 : 0.72;
        const rad = ctx.createRadialGradient(W / 2, H / 2, 22, W / 2, H / 2, W * 0.65);
        rad.addColorStop(0, "rgba(0,0,0,0)");
        rad.addColorStop(1, `rgba(0,0,0,${amt})`);
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, W, H);
      } else if (item.key === "chromatic") {
        const gL = ctx.createLinearGradient(0, 0, W * 0.35, 0);
        gL.addColorStop(0, hovered ? "rgba(59,130,246,0.55)" : "rgba(59,130,246,0.38)");
        gL.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gL;
        ctx.fillRect(0, 0, W * 0.35, H);
        const gR = ctx.createLinearGradient(W * 0.65, 0, W, 0);
        gR.addColorStop(0, "rgba(0,0,0,0)");
        gR.addColorStop(1, hovered ? "rgba(124,92,255,0.55)" : "rgba(124,92,255,0.38)");
        ctx.fillStyle = gR;
        ctx.fillRect(W * 0.65, 0, W * 0.35, H);
      } else if (item.key === "letterbox") {
        const barH = hovered ? 16 : 12;
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, W, barH);
        ctx.fillRect(0, H - barH, W, barH);
      }
    };

    if (!hovered) {
      draw(0.4);
      return;
    }

    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      draw((now - start) / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [hovered, item.key, imgUrl]);

  return (
    <button
      type="button"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onToggle}
      className={`w-full rounded-lg overflow-hidden border text-left transition-colors bg-[#131317] ${
        isOn ? "border-[#7C5CFF] ring-1 ring-[#7C5CFF]/60" : "border-[#27272A] hover:border-[#52525E]"
      }`}
    >
      <div className="relative aspect-video w-full bg-black overflow-hidden">
        <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block object-cover" />
        <div className="absolute top-1.5 right-1.5">
          {hovered ? (
            <span className="px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-medium text-[#C4B5FD] flex items-center gap-1">
              <Play className="w-2.5 h-2.5 fill-current" /> Aperçu
            </span>
          ) : isOn ? (
            <span className="p-0.5 rounded-full bg-[#7C5CFF] text-white inline-flex">
              <Check className="w-2.5 h-2.5" />
            </span>
          ) : null}
        </div>
      </div>
      <div className="px-2 py-1.5">
        <p className="text-[11px] font-semibold text-white truncate">{item.label}</p>
        <p className="text-[10px] text-[#8E8E9E] truncate">{item.description}</p>
      </div>
    </button>
  );
};

export const EffectsGalleryTab: React.FC = () => {
  const { project, activeScene, dispatch, showToast } = useEditor();
  const imgAUrl = activeScene?.mediaUrl || STUDIO_IMAGES.hero;

  return (
    <div className="space-y-4">
      <p className="text-xs text-[#9A9AA6] leading-relaxed">
        Survolez un effet d&apos;ambiance pour l&apos;animer, puis cliquez pour l&apos;activer sur toute la vidéo.
      </p>

      <div className="grid grid-cols-2 gap-2">
        {EFFECT_CARDS.map((card) => {
          const val = project.globalEffects[card.key];
          const isOn = typeof val === "boolean" ? val : val > 0;
          return (
            <HoverEffectCard
              key={card.key}
              item={card}
              imgUrl={imgAUrl}
              isOn={isOn}
              onToggle={() => {
                if (card.key === "letterbox") {
                  dispatch({
                    type: "UPDATE_GLOBAL_EFFECTS",
                    patch: { letterbox: !project.globalEffects.letterbox },
                  });
                } else {
                  dispatch({
                    type: "UPDATE_GLOBAL_EFFECTS",
                    patch: {
                      [card.key]: isOn ? 0 : card.key === "vignette" ? 45 : 35,
                    } as Partial<GlobalEffects>,
                  });
                }
                showToast(`${card.label} ${isOn ? "désactivé" : "activé"}`);
              }}
            />
          );
        })}
      </div>

      {/* Fine-tuning intensity sliders */}
      <div className="space-y-3 pt-3 border-t border-[#27272A]">
        <h3 className="text-xs font-semibold text-[#E4E4E7]">Intensité des effets</h3>

        {(
          [
            { key: "filmGrain", label: "Grain de film" },
            { key: "particles", label: "Particules atmosphériques" },
            { key: "vignette", label: "Vignette sombre" },
            { key: "chromatic", label: "Halo chromatique" },
          ] as const
        ).map((sl) => (
          <div key={sl.key} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[#A1A1AA]">{sl.label}</span>
              <span className="font-mono-time text-white">{project.globalEffects[sl.key]}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={project.globalEffects[sl.key]}
              onChange={(e) =>
                dispatch({
                  type: "UPDATE_GLOBAL_EFFECTS",
                  patch: { [sl.key]: Number(e.target.value) } as Partial<GlobalEffects>,
                })
              }
              className="studio-slider w-full"
            />
          </div>
        ))}
      </div>
    </div>
  );
};

interface FilterPreset {
  id: string;
  label: string;
  description: string;
  brightness: number;
  contrast: number;
  saturation: number;
  sepia: number;
  grayscale: number;
  hueRotate: number;
}

const FILTER_PRESETS: FilterPreset[] = [
  {
    id: "original",
    label: "Original",
    description: "Couleurs naturelles brutes",
    brightness: 100,
    contrast: 100,
    saturation: 100,
    sepia: 0,
    grayscale: 0,
    hueRotate: 0,
  },
  {
    id: "cinema-teal",
    label: "Cinéma Teal",
    description: "Contraste filmique profond",
    brightness: 98,
    contrast: 122,
    saturation: 112,
    sepia: 8,
    grayscale: 0,
    hueRotate: -10,
  },
  {
    id: "vintage-35mm",
    label: "Vintage 35mm",
    description: "Tons chauds rétro archivés",
    brightness: 104,
    contrast: 96,
    saturation: 84,
    sepia: 46,
    grayscale: 0,
    hueRotate: -4,
  },
  {
    id: "noir-blanc",
    label: "Noir & Blanc",
    description: "Documentaire dramatique",
    brightness: 102,
    contrast: 132,
    saturation: 0,
    sepia: 0,
    grayscale: 100,
    hueRotate: 0,
  },
  {
    id: "nuit-mystere",
    label: "Nuit Mystère",
    description: "Ombres sombres et bleutées",
    brightness: 84,
    contrast: 128,
    saturation: 92,
    sepia: 0,
    grayscale: 12,
    hueRotate: 22,
  },
  {
    id: "or-solaire",
    label: "Or Solaire",
    description: "Chaleur dorée lumineuse",
    brightness: 110,
    contrast: 108,
    saturation: 128,
    sepia: 28,
    grayscale: 0,
    hueRotate: -6,
  },
  {
    id: "vibrant-yt",
    label: "Vibrant YT",
    description: "Punch éclatant anti-scroll",
    brightness: 106,
    contrast: 118,
    saturation: 148,
    sepia: 0,
    grayscale: 0,
    hueRotate: 0,
  },
  {
    id: "froid-nordique",
    label: "Froid Nordique",
    description: "Atmosphère glacée polaire",
    brightness: 104,
    contrast: 110,
    saturation: 74,
    sepia: 0,
    grayscale: 15,
    hueRotate: 34,
  },
];

function buildFilterCss(f: FilterPreset): string {
  return `brightness(${f.brightness}%) contrast(${f.contrast}%) saturate(${f.saturation}%) sepia(${f.sepia}%) grayscale(${f.grayscale}%) hue-rotate(${f.hueRotate}deg)`;
}

const HoverFilterCard: React.FC<{
  preset: FilterPreset;
  imgUrl: string;
  active: boolean;
  onApplySelected: () => void;
  onApplyAll: () => void;
}> = ({ preset, imgUrl, active, onApplySelected, onApplyAll }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = getOrLoadImage(imgUrl);

    const draw = (splitRatio: number) => {
      ctx.save();
      ctx.fillStyle = "#08080A";
      ctx.fillRect(0, 0, W, H);

      // Filtered full frame
      ctx.filter = buildFilterCss(preset);
      drawMiniCover(ctx, img, "#1E293B", 0, 1.02, 1);
      ctx.filter = "none";

      // Before/After live wipe during hover (only for non-original filters)
      if (splitRatio > 0 && preset.id !== "original") {
        const splitX = Math.round(W * splitRatio);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, splitX, H);
        ctx.clip();
        drawMiniCover(ctx, img, "#1E293B", 0, 1.02, 1);
        ctx.restore();

        ctx.strokeStyle = "rgba(255,255,255,0.85)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(splitX, 0);
        ctx.lineTo(splitX, H);
        ctx.stroke();
      }
      ctx.restore();
    };

    if (!hovered) {
      draw(0);
      return;
    }

    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const p = ((now - start) / 1400) % 1;
      const wipe = Math.sin(p * Math.PI);
      draw(wipe * 0.85);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [hovered, preset, imgUrl]);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`rounded-lg overflow-hidden border transition-colors bg-[#131317] ${
        active ? "border-[#7C5CFF] ring-1 ring-[#7C5CFF]/60" : "border-[#27272A] hover:border-[#52525E]"
      }`}
    >
      <button
        type="button"
        onClick={onApplySelected}
        className="w-full text-left block"
        title={`Cliquer pour appliquer « ${preset.label} » à la scène sélectionnée`}
      >
        <div className="relative aspect-video w-full bg-black overflow-hidden">
          <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block object-cover" />
          <div className="absolute top-1.5 right-1.5">
            {hovered && preset.id !== "original" ? (
              <span className="px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-medium text-[#C4B5FD]">
                Avant / Après
              </span>
            ) : active ? (
              <span className="p-0.5 rounded-full bg-[#7C5CFF] text-white inline-flex">
                <Check className="w-2.5 h-2.5" />
              </span>
            ) : null}
          </div>
        </div>
        <div className="px-2 pt-1.5 pb-1">
          <p className="text-[11px] font-semibold text-white truncate">{preset.label}</p>
          <p className="text-[10px] text-[#8E8E9E] truncate">{preset.description}</p>
        </div>
      </button>
      <div className="px-2 pb-1.5 flex justify-end">
        <button
          type="button"
          onClick={onApplyAll}
          className="text-[10px] text-[#A78BFA] hover:text-white transition-colors whitespace-nowrap"
        >
          Tout appliquer
        </button>
      </div>
    </div>
  );
};

export const FiltersGalleryTab: React.FC = () => {
  const { project, selected, activeScene, dispatch, showToast } = useEditor();

  const imgAUrl = activeScene?.mediaUrl || STUDIO_IMAGES.hero;
  const targetSceneId =
    selected?.kind === "scene" ? selected.id : activeScene?.id ?? project.scenes[0]?.id;
  const targetScene = project.scenes.find((s) => s.id === targetSceneId);
  const currentFilterId = targetScene?.filterId ?? "original";

  const makePatch = (preset: FilterPreset) => ({
    brightness: preset.brightness,
    contrast: preset.contrast,
    saturation: preset.saturation,
    sepia: preset.sepia,
    grayscale: preset.grayscale,
    hueRotate: preset.hueRotate,
    filterId: preset.id,
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-[#9A9AA6] leading-snug">
          Survolez pour comparer Avant / Après, puis appliquez.
        </p>
        <button
          type="button"
          onClick={() => {
            const orig = FILTER_PRESETS[0];
            dispatch({ type: "APPLY_FILTER_ALL", patch: makePatch(orig) });
            showToast("Filtres réinitialisés sur toutes les scènes");
          }}
          className="flex items-center gap-1 text-[10px] text-[#A1A1AA] hover:text-white whitespace-nowrap shrink-0"
          title="Réinitialiser tous les filtres"
        >
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {FILTER_PRESETS.map((preset) => (
          <HoverFilterCard
            key={preset.id}
            preset={preset}
            imgUrl={imgAUrl}
            active={currentFilterId === preset.id}
            onApplySelected={() => {
              if (targetSceneId) {
                dispatch({
                  type: "UPDATE_SCENE",
                  id: targetSceneId,
                  patch: makePatch(preset),
                });
                showToast(`Filtre « ${preset.label} » appliqué à la scène`);
              }
            }}
            onApplyAll={() => {
              dispatch({ type: "APPLY_FILTER_ALL", patch: makePatch(preset) });
              showToast(`Filtre « ${preset.label} » appliqué à toutes les scènes`);
            }}
          />
        ))}
      </div>
    </div>
  );
};
