import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  Monitor,
  Plus,
  RefreshCw,
  Send,
  Smartphone,
  Sparkles,
  Type,
  User,
  Wand2,
} from "lucide-react";
import { useEditor } from "../../store/useEditorStore";
import { buildPollinationsUrl } from "../../engine/demoGenerator";
import { formatRulerTime } from "../../engine/canvasRenderer";
import imgFaceTitle from "../../assets/images/thumb_face_title_1798920089127.jpg";
import imgBigReaction from "../../assets/images/thumb_big_reaction_1798920089690.jpg";
import imgTutorial from "../../assets/images/thumb_tutorial_1798920090162.jpg";
import imgVersus from "../../assets/images/thumb_versus_1798920090735.jpg";
import imgBeforeAfter from "../../assets/images/thumb_before_after_1798920094578.jpg";
import imgMystery from "../../assets/images/thumb_mystery_1798920094609.jpg";

interface ThumbStyleDef {
  id: string;
  name: string;
  subtitle: string;
  previewImage?: string;
  customKind?: "tier" | "opinion" | "unboxing";
  defaultHeadline: string;
  defaultBadge: string;
  accentColor: string;
  promptHint: string;
}

const THUMB_STYLES: ThumbStyleDef[] = [
  {
    id: "face-title",
    name: "Visage et titre",
    subtitle: "Votre visage, une ligne percutante",
    previewImage: imgFaceTitle,
    defaultHeadline: "LA VÉRITÉ",
    defaultBadge: "RÉVÉLÉ",
    accentColor: "#FACC15",
    promptHint: "High-contrast portrait on the right, clean dark gradient space on left for bold text",
  },
  {
    id: "big-reaction",
    name: "Grande réaction",
    subtitle: "Votre visage exprime ce que vous ressentez",
    previewImage: imgBigReaction,
    defaultHeadline: "INCROYABLE",
    defaultBadge: "CHOC",
    accentColor: "#38BDF8",
    promptHint: "Shocked expressive reaction beside a glowing mysterious object, vibrant teal and amber rim light",
  },
  {
    id: "tutorial",
    name: "Tutoriel",
    subtitle: "Commencez par le résultat",
    previewImage: imgTutorial,
    defaultHeadline: "EN 5 MIN",
    defaultBadge: "GUIDE",
    accentColor: "#22C55E",
    promptHint: "Bright inviting creator presenting the finished result or ancient manuscript on a warm desk",
  },
  {
    id: "tier-list",
    name: "Classement par niveaux",
    subtitle: "Classez-le en S, A ou F",
    customKind: "tier",
    defaultHeadline: "DU PIRE AU MEILLEUR",
    defaultBadge: "TOP S",
    accentColor: "#F59E0B",
    promptHint: "Clean dark studio portrait on left beside a structured S/A/F ranking layout aesthetic",
  },
  {
    id: "versus",
    name: "Face-à-face",
    subtitle: "Deux choses, un seul gagnant",
    previewImage: imgVersus,
    defaultHeadline: "QUI GAGNE ?",
    defaultBadge: "VS",
    accentColor: "#FACC15",
    promptHint: "Split-screen warm amber vs cool cyan confrontation divided by an electric lightning bolt",
  },
  {
    id: "strong-opinion",
    name: "Avis tranché",
    subtitle: "Dites-le franchement face caméra",
    customKind: "opinion",
    defaultHeadline: "ARRÊTEZ ÇA",
    defaultBadge: "AVIS",
    accentColor: "#EF4444",
    promptHint: "Bold direct editorial portrait with dramatic red-tinted dark studio backdrop",
  },
  {
    id: "before-after",
    name: "Avant et après",
    subtitle: "Transformations et métamorphoses",
    previewImage: imgBeforeAfter,
    defaultHeadline: "AVANT / APRÈS",
    defaultBadge: "PREUVE",
    accentColor: "#34D399",
    promptHint: "Crisp split transformation: dim desaturated left side vs luminous golden right side",
  },
  {
    id: "unboxing",
    name: "Déballage",
    subtitle: "Révéler ce qu'il y a dedans",
    customKind: "unboxing",
    defaultHeadline: "CE QUE J'AI TROUVÉ",
    defaultBadge: "EXCLUSIF",
    accentColor: "#A78BFA",
    promptHint: "Dramatic overhead or desk reveal of a glowing chest, manuscript, or package opened toward camera",
  },
  {
    id: "mystery",
    name: "Mystère",
    subtitle: "Donner envie de savoir ce que c'est",
    previewImage: imgMystery,
    defaultHeadline: "QUE CACHE-T-IL ?",
    defaultBadge: "ÉNIGME",
    accentColor: "#FACC15",
    promptHint: "Atmospheric dark library chiaroscuro lighting with a mysterious glowing doorway silhouette",
  },
];

interface ThumbnailPlanResult {
  headline: string;
  subBadge: string;
  accentColor: string;
  imagePrompt: string;
  compositionNotes: string;
  variants: Array<{ headline: string; subBadge: string; angle: string }>;
}

interface VidiqThumbnailsViewProps {
  onRecordRecent: (label: string) => void;
  onOpenLegacyThumbStudio: () => void;
}

const StyleCardGraphic: React.FC<{ style: ThumbStyleDef }> = ({ style }) => {
  if (style.previewImage) {
    return (
      <img
        src={style.previewImage}
        alt={style.name}
        className="w-full h-full object-cover"
      />
    );
  }
  if (style.customKind === "tier") {
    return (
      <div className="w-full h-full bg-[#121218] p-2 flex flex-col justify-center gap-1.5">
        {[
          { k: "S", c: "bg-[#EF4444]", w: "w-3/4" },
          { k: "A", c: "bg-[#F59E0B]", w: "w-2/3" },
          { k: "F", c: "bg-[#3B82F6]", w: "w-1/2" },
        ].map((row) => (
          <div key={row.k} className="flex items-center gap-1.5">
            <span className={`${row.c} text-[10px] font-black text-white w-5 h-5 rounded-sm flex items-center justify-center shrink-0`}>
              {row.k}
            </span>
            <div className="flex-1 h-5 rounded-sm bg-[#1F1F29] flex items-center px-1.5">
              <div className={`h-2 rounded-sm bg-white/25 ${row.w}`} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (style.customKind === "opinion") {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#450A0A] via-[#1C1216] to-[#0D0D12] flex flex-col items-center justify-center p-2 text-center">
        <span className="text-[11px] font-black tracking-tight text-[#F87171] uppercase leading-tight">
          STOP
        </span>
        <span className="text-[13px] font-black tracking-tight text-white uppercase leading-tight">
          LA VÉRITÉ
        </span>
      </div>
    );
  }
  return (
    <div className="w-full h-full bg-gradient-to-br from-[#2E1065] via-[#181825] to-[#0F172A] flex flex-col items-center justify-center p-2 text-center">
      <div className="w-10 h-7 rounded border-2 border-[#A78BFA]/70 bg-[#A78BFA]/15 flex items-center justify-center mb-1">
        <Sparkles className="w-3.5 h-3.5 text-[#DDD6FE]" />
      </div>
      <span className="text-[10px] font-bold text-[#E9D5FF] uppercase tracking-wider">
        Révélation
      </span>
    </div>
  );
};

export const VidiqThumbnailsView: React.FC<VidiqThumbnailsViewProps> = ({
  onRecordRecent,
  onOpenLegacyThumbStudio,
}) => {
  const {
    project,
    totalDuration,
    setThumbnailBlob,
    thumbnailPreviewUrl,
    setThumbnailPreviewUrl,
    setYoutubeModalOpen,
    closeVidiq,
    showToast,
  } = useEditor();

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [selectedStyleId, setSelectedStyleId] = useState<string>(THUMB_STYLES[0].id);
  const [prompt, setPrompt] = useState("");
  const [myFace, setMyFace] = useState(true);
  const [includeText, setIncludeText] = useState(true);
  const [attachedFileUrl, setAttachedFileUrl] = useState<string | null>(null);
  const [attachedName, setAttachedName] = useState<string | null>(null);
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);

  const [loadingPlan, setLoadingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [plan, setPlan] = useState<ThumbnailPlanResult | null>(null);
  const [bgImageUrl, setBgImageUrl] = useState<string>(THUMB_STYLES[0].previewImage || "");
  const [headline, setHeadline] = useState<string>(THUMB_STYLES[0].defaultHeadline);
  const [subBadge, setSubBadge] = useState<string>(THUMB_STYLES[0].defaultBadge);
  const [accentColor, setAccentColor] = useState<string>(THUMB_STYLES[0].accentColor);
  const [previewMode, setPreviewMode] = useState<"studio" | "desktop" | "mobile">("studio");
  const [hasGeneratedOnce, setHasGeneratedOnce] = useState(false);
  const [renderTick, setRenderTick] = useState(0);

  const activeStyle = useMemo(
    () => THUMB_STYLES.find((s) => s.id === selectedStyleId) || THUMB_STYLES[0],
    [selectedStyleId]
  );

  // Draw crisp 1280×720 thumbnail preview on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const drawOverlay = () => {
      // Vignette gradient on left when text is enabled for strong mobile legibility
      if (includeText && (headline.trim() || subBadge.trim())) {
        const grad = ctx.createLinearGradient(0, 0, 860, 0);
        grad.addColorStop(0, "rgba(8, 8, 12, 0.86)");
        grad.addColorStop(0.55, "rgba(8, 8, 12, 0.45)");
        grad.addColorStop(1, "rgba(8, 8, 12, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1280, 720);

        if (subBadge.trim()) {
          ctx.save();
          ctx.font = "800 30px 'Plus Jakarta Sans', sans-serif";
          const txt = subBadge.trim().toUpperCase();
          const metrics = ctx.measureText(txt);
          const padX = 24;
          const bw = metrics.width + padX * 2;
          const bh = 52;
          const bx = 68;
          const by = 188;
          ctx.fillStyle = accentColor;
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, 8);
          ctx.fill();
          ctx.fillStyle = "#0A0A0D";
          ctx.textBaseline = "middle";
          ctx.fillText(txt, bx + padX, by + bh / 2 + 1);
          ctx.restore();
        }

        if (headline.trim()) {
          const words = headline.trim().toUpperCase().split(/\s+/);
          const lines: string[] = [];
          let cur = "";
          for (const w of words) {
            const next = cur ? `${cur} ${w}` : w;
            if (next.length > 12 && cur) {
              lines.push(cur);
              cur = w;
            } else {
              cur = next;
            }
          }
          if (cur) lines.push(cur);
          const capped = lines.slice(0, 3);
          ctx.save();
          ctx.font = "900 108px 'Plus Jakarta Sans', sans-serif";
          ctx.textBaseline = "top";
          ctx.lineJoin = "round";
          const startY = subBadge.trim() ? 268 : 220;
          capped.forEach((line, idx) => {
            const y = startY + idx * 112;
            ctx.lineWidth = 14;
            ctx.strokeStyle = "rgba(0, 0, 0, 0.92)";
            ctx.strokeText(line, 68, y);
            ctx.fillStyle = idx === capped.length - 1 ? accentColor : "#FFFFFF";
            ctx.fillText(line, 68, y);
          });
          ctx.restore();
        }
      }

      // Subtle border finish
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 1278, 718);
    };

    ctx.fillStyle = "#0D0D12";
    ctx.fillRect(0, 0, 1280, 720);

    const src = attachedFileUrl || bgImageUrl;
    if (!src) {
      const grad = ctx.createLinearGradient(0, 0, 1280, 720);
      grad.addColorStop(0, "#1E1B4B");
      grad.addColorStop(1, "#09090B");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1280, 720);
      drawOverlay();
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const scale = Math.max(1280 / img.width, 720 / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      const dx = (1280 - dw) / 2;
      const dy = (720 - dh) / 2;
      ctx.drawImage(img, dx, dy, dw, dh);
      drawOverlay();
    };
    img.onerror = () => {
      const grad = ctx.createLinearGradient(0, 0, 1280, 720);
      grad.addColorStop(0, "#18181B");
      grad.addColorStop(1, "#2E1065");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1280, 720);
      drawOverlay();
    };
    img.src = src;
  }, [attachedFileUrl, bgImageUrl, headline, subBadge, accentColor, includeText, renderTick, hasGeneratedOnce]);

  const handleSelectStyle = (style: ThumbStyleDef) => {
    setSelectedStyleId(style.id);
    setHeadline(style.defaultHeadline);
    setSubBadge(style.defaultBadge);
    setAccentColor(style.accentColor);
    if (style.previewImage && !attachedFileUrl) {
      setBgImageUrl(style.previewImage);
    }
    setStyleMenuOpen(false);
  };

  const scrollStyles = (dir: -1 | 1) => {
    scrollerRef.current?.scrollBy({ left: dir * 340, behavior: "smooth" });
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoadingPlan(true);
    setPlanError(null);
    try {
      const res = await fetch("/api/vidiq/thumbnail-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim() || project.projectName,
          styleName: activeStyle.name,
          styleDesc: activeStyle.promptHint,
          projectTitle: project.projectName,
          myFace,
          includeText,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPlanError(data?.message || "Impossible de générer le concept de miniature.");
        return;
      }
      const nextPlan: ThumbnailPlanResult = {
        headline: String(data.headline || ""),
        subBadge: String(data.subBadge || ""),
        accentColor: typeof data.accentColor === "string" && data.accentColor.startsWith("#") ? data.accentColor : activeStyle.accentColor,
        imagePrompt: String(data.imagePrompt || ""),
        compositionNotes: String(data.compositionNotes || ""),
        variants: Array.isArray(data.variants) ? data.variants : [],
      };
      setPlan(nextPlan);
      setHasGeneratedOnce(true);
      if (includeText) {
        setHeadline(nextPlan.headline);
        setSubBadge(nextPlan.subBadge);
      }
      setAccentColor(nextPlan.accentColor);
      if (!attachedFileUrl && nextPlan.imagePrompt) {
        setBgImageUrl(
          buildPollinationsUrl(nextPlan.imagePrompt, 1280, 720, Math.floor(Math.random() * 99999))
        );
      }
      setRenderTick((t) => t + 1);
      onRecordRecent(`Miniature : ${prompt.trim() || activeStyle.name}`);
      showToast("Concept miniature généré par l'IA !");
    } catch {
      setPlanError("Erreur réseau. Vérifiez la connexion au serveur.");
    } finally {
      setLoadingPlan(false);
    }
  };

  const handleRegenerateBg = () => {
    const p = plan?.imagePrompt || `${activeStyle.promptHint}, topic: ${prompt.trim() || project.projectName}, cinematic lighting, no text`;
    setAttachedFileUrl(null);
    setAttachedName(null);
    setHasGeneratedOnce(true);
    setBgImageUrl(buildPollinationsUrl(p, 1280, 720, Math.floor(Math.random() * 99999)));
    showToast("Nouvelle variante visuelle en cours…");
  };

  const handleCopyPromptForFlow = () => {
    const text = plan?.imagePrompt || `${activeStyle.promptHint}, ${prompt.trim() || project.projectName}, crisp 16:9 YouTube thumbnail, no text`;
    navigator.clipboard.writeText(text).catch(() => {});
    showToast("Prompt copié — collez-le dans Google Flow !");
  };

  const exportBlob = async (): Promise<Blob | null> => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png", 0.95));
  };

  const handleDownload = async () => {
    try {
      const blob = await exportBlob();
      if (!blob) throw new Error();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `miniature-${project.projectName.toLowerCase().replace(/[^a-z0-9]+/gi, "-") || "youtube"}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("Miniature PNG 1280×720 téléchargée");
    } catch {
      showToast("Export bloqué par une image externe. Importez une image locale ou utilisez Studio Cartoon.");
    }
  };

  const handleAttachToYouTube = async () => {
    try {
      const blob = await exportBlob();
      if (!blob) throw new Error();
      if (thumbnailPreviewUrl) URL.revokeObjectURL(thumbnailPreviewUrl);
      const url = URL.createObjectURL(blob);
      setThumbnailBlob(blob);
      setThumbnailPreviewUrl(url);
      closeVidiq();
      setYoutubeModalOpen(true);
      showToast("Miniature attachée à la publication YouTube !");
    } catch {
      showToast("Impossible d'attacher cette image (CORS). Importez un fichier local ou cliquez Télécharger.");
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Scrollable main canvas */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8 pt-6 pb-8 space-y-7">
        {/* Header row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Commencer avec un style
            </h2>
            <p className="text-xs sm:text-sm text-[#9A9AA6] mt-1">
              Format · Comment la miniature est disposée.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenLegacyThumbStudio}
              className="px-3 py-1.5 rounded-lg bg-[#1A1A22] hover:bg-[#24242F] border border-[#2C2C38] text-xs font-medium text-[#D4D4D8] whitespace-nowrap shrink-0"
            >
              Éditeur Cartoon 3 formats
            </button>
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollStyles(-1)}
                aria-label="Défiler à gauche"
                className="p-1.5 rounded-lg bg-[#18181D] hover:bg-[#24242E] border border-[#27272A] text-[#A1A1AA] hover:text-white"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollStyles(1)}
                aria-label="Défiler à droite"
                className="p-1.5 rounded-lg bg-[#18181D] hover:bg-[#24242E] border border-[#27272A] text-[#A1A1AA] hover:text-white"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Horizontal style cards matching VidIQ screenshot */}
        <div
          ref={scrollerRef}
          className="flex gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory scrollbar-thin"
        >
          {THUMB_STYLES.map((style) => {
            const active = style.id === selectedStyleId;
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => handleSelectStyle(style)}
                className="w-[172px] sm:w-[184px] shrink-0 snap-start text-left group focus:outline-none"
              >
                <div
                  className={`aspect-video w-full rounded-xl overflow-hidden border transition-all relative ${
                    active
                      ? "border-[#3B82F6] ring-2 ring-[#3B82F6]/35"
                      : "border-[#27272A] group-hover:border-[#4A4A5A]"
                  }`}
                >
                  <StyleCardGraphic style={style} />
                  {active && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#3B82F6] text-white flex items-center justify-center">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <p className={`text-xs font-semibold mt-2 truncate ${active ? "text-white" : "text-[#E4E4E7]"}`}>
                  {style.name}
                </p>
                <p className="text-[11px] text-[#8E8E9E] mt-0.5 line-clamp-2 leading-snug">
                  {style.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {/* Live studio canvas & A/B YouTube Feed tester */}
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-6 pt-2">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs text-[#A1A1AA]">
                <span className="font-semibold text-white">Aperçu 1280 × 720</span>
                <span aria-hidden="true">·</span>
                <span>{activeStyle.name}</span>
              </div>
              <div className="flex items-center gap-1 bg-[#141418] border border-[#27272A] rounded-lg p-0.5">
                {(
                  [
                    { id: "studio", label: "Studio", icon: ImageIcon },
                    { id: "desktop", label: "Accueil YT", icon: Monitor },
                    { id: "mobile", label: "Mobile", icon: Smartphone },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPreviewMode(m.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 whitespace-nowrap ${
                        previewMode === m.id
                          ? "bg-[#24242F] text-white"
                          : "text-[#9A9AA6] hover:text-white"
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[#27272A] bg-[#0B0B0F] p-4 flex flex-col items-center justify-center">
              <div
                className={`relative rounded-lg overflow-hidden border border-[#2B2B36] bg-black transition-all ${
                  previewMode === "mobile"
                    ? "w-full max-w-[300px]"
                    : previewMode === "desktop"
                    ? "w-full max-w-[400px]"
                    : "w-full max-w-[680px]"
                }`}
              >
                <canvas
                  ref={canvasRef}
                  width={1280}
                  height={720}
                  className="w-full aspect-video block"
                />
                {previewMode !== "studio" && (
                  <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/85 text-[10px] font-mono text-white tabular-nums">
                    {formatRulerTime(totalDuration)}
                  </span>
                )}
              </div>
              {previewMode !== "studio" && (
                <div className={`mt-2.5 ${previewMode === "mobile" ? "w-full max-w-[300px]" : "w-full max-w-[400px]"}`}>
                  <p className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                    {project.projectName}
                  </p>
                  <p className="text-[11px] text-[#8E8E9E] mt-0.5">
                    {project.ctaSettings?.channelName || "Votre chaîne"} · Aperçu de lisibilité
                  </p>
                </div>
              )}
            </div>

            {planError && (
              <p className="text-xs text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg px-3 py-2">
                {planError}
              </p>
            )}

            {plan?.compositionNotes && (
              <p className="text-xs text-[#B4B4C2] leading-relaxed">
                <span className="text-white font-medium">Direction artistique :</span>{" "}
                {plan.compositionNotes}
              </p>
            )}
          </div>

          {/* Right column: fine-tune overlay & export actions */}
          <div className="space-y-4">
            <div className="space-y-3 p-4 rounded-xl border border-[#27272A] bg-[#141418]">
              <h3 className="text-xs font-semibold text-white">Texte & contraste</h3>
              <div className="space-y-1.5">
                <label className="text-[11px] text-[#9A9AA6] block">Accroche principale</label>
                <input
                  type="text"
                  value={headline}
                  disabled={!includeText}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="2 à 4 mots max"
                  className="w-full bg-[#0E0E12] border border-[#2C2C38] rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6] disabled:opacity-45"
                />
              </div>
              <div className="grid grid-cols-[1fr_56px] gap-2">
                <div className="space-y-1.5">
                  <label className="text-[11px] text-[#9A9AA6] block">Badge court</label>
                  <input
                    type="text"
                    value={subBadge}
                    disabled={!includeText}
                    onChange={(e) => setSubBadge(e.target.value)}
                    placeholder="EX: PREUVE"
                    className="w-full bg-[#0E0E12] border border-[#2C2C38] rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6] disabled:opacity-45"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] text-[#9A9AA6] block">Accent</label>
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-full h-[34px] rounded-lg bg-[#0E0E12] border border-[#2C2C38] cursor-pointer"
                  />
                </div>
              </div>

              {plan?.variants && plan.variants.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-[#24242C]">
                  <p className="text-[11px] font-medium text-[#9A9AA6]">Variantes A/B suggérées</p>
                  {plan.variants.map((v, idx) => (
                    <button
                      key={`${v.headline}-${idx}`}
                      type="button"
                      onClick={() => {
                        setIncludeText(true);
                        setHeadline(v.headline);
                        setSubBadge(v.subBadge);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#1A1A22] hover:bg-[#23232F] border border-[#27272A] transition-colors"
                    >
                      <p className="text-xs font-semibold text-white truncate">{v.headline}</p>
                      <p className="text-[10px] text-[#8E8E9E] truncate">{v.angle}</p>
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleRegenerateBg}
                  className="px-2.5 py-2 rounded-lg bg-[#1E1E28] hover:bg-[#292936] border border-[#2E2E3B] text-[11px] font-medium text-white flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className="w-3 h-3" />
                  Nouveau fond
                </button>
                <button
                  type="button"
                  onClick={handleCopyPromptForFlow}
                  className="px-2.5 py-2 rounded-lg bg-[#1E1E28] hover:bg-[#292936] border border-[#2E2E3B] text-[11px] font-medium text-white flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Copy className="w-3 h-3" />
                  Prompt Flow
                </button>
              </div>

              <div className="space-y-2 pt-2 border-t border-[#24242C]">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="w-full py-2 rounded-lg bg-[#22222C] hover:bg-[#2C2C38] border border-[#323242] text-xs font-medium text-white flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Télécharger PNG (1280×720)
                </button>
                <button
                  type="button"
                  onClick={handleAttachToYouTube}
                  className="w-full py-2 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#0F0F12] text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  Utiliser pour YouTube
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom floating prompt composer (matching VidIQ screenshot) */}
      <div className="shrink-0 px-4 sm:px-8 pb-5 pt-3 border-t border-[#202028] bg-[#111115]">
        <form
          onSubmit={handleGenerate}
          className="max-w-4xl mx-auto rounded-2xl bg-[#1A1A22] border border-[#2D2D39] px-4 py-3 space-y-3"
        >
          <input
            ref={uploadRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (attachedFileUrl) URL.revokeObjectURL(attachedFileUrl);
              setAttachedFileUrl(URL.createObjectURL(f));
              setAttachedName(f.name);
              showToast(`Image jointe : ${f.name}`);
            }}
          />

          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleGenerate();
              }
            }}
            placeholder={`Décrivez votre idée de miniature… (projet actuel : ${project.projectName})`}
            className="w-full bg-transparent text-sm text-white placeholder:text-[#7F7F8E] outline-none resize-none leading-snug"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 relative">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => uploadRef.current?.click()}
                className="px-3 py-1.5 rounded-lg bg-[#24242F] hover:bg-[#2F2F3D] border border-[#343444] text-xs font-medium text-[#E4E4E7] flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {attachedName ? attachedName.slice(0, 14) : "Joindre"}
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setStyleMenuOpen((v) => !v)}
                  className="px-3 py-1.5 rounded-lg bg-[#24242F] hover:bg-[#2F2F3D] border border-[#343444] text-xs font-medium text-[#E4E4E7] flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Wand2 className="w-3.5 h-3.5 text-[#60A5FA]" />
                  {activeStyle.name}
                </button>
                {styleMenuOpen && (
                  <div className="absolute bottom-full left-0 mb-2 w-56 rounded-xl bg-[#18181F] border border-[#2F2F3C] shadow-2xl p-1.5 z-20 max-h-64 overflow-y-auto">
                    {THUMB_STYLES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleSelectStyle(st)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                          st.id === selectedStyleId
                            ? "bg-[#252538] text-white font-semibold"
                            : "text-[#C4C4D0] hover:bg-[#22222C]"
                        }`}
                      >
                        {st.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={myFace}
                onClick={() => setMyFace((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-[#24242F] border border-[#343444] text-xs font-medium text-[#E4E4E7] flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5 text-[#A1A1AA]" />
                <span>Mon visage</span>
                <span className={`w-7 h-4 rounded-full p-0.5 transition-colors flex ${myFace ? "bg-[#3B82F6] justify-end" : "bg-[#3A3A48] justify-start"}`}>
                  <span className="w-3 h-3 rounded-full bg-white" />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={includeText}
                onClick={() => setIncludeText((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-[#24242F] border border-[#343444] text-xs font-medium text-[#E4E4E7] flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Type className="w-3.5 h-3.5 text-[#A1A1AA]" />
                <span>Texte</span>
                <span className={`w-7 h-4 rounded-full p-0.5 transition-colors flex ${includeText ? "bg-[#3B82F6] justify-end" : "bg-[#3A3A48] justify-start"}`}>
                  <span className="w-3 h-3 rounded-full bg-white" />
                </span>
              </button>
            </div>

            <button
              type="submit"
              disabled={loadingPlan}
              className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 disabled:opacity-55 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {loadingPlan ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Générer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
