import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Download,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import {
  clearThumbImageCache,
  renderYouTubeThumbnail,
  type ThumbnailState,
  type ThumbnailTemplateId,
} from "../engine/thumbnailRenderer";
import { buildPollinationsUrl } from "../engine/demoGenerator";
import { STUDIO_IMAGES } from "../data/presets";
import { formatRulerTime } from "../engine/canvasRenderer";

const TEMPLATE_META: Array<{ id: ThumbnailTemplateId; name: string; subtitle: string }> = [
  { id: "dramatic-hook", name: "Scène Choc + Bulle", subtitle: "Cartoon + sticker blanc" },
  { id: "dossier-secret", name: "Dossier Secret", subtitle: "Preuve + réaction jaune" },
  { id: "three-steps", name: "Progression 3 Étapes", subtitle: "Split-screen diagonal" },
];

export const ThumbnailModal: React.FC = () => {
  const {
    thumbnailModalOpen,
    setThumbnailModalOpen,
    project,
    totalDuration,
    setThumbnailBlob,
    thumbnailPreviewUrl,
    setThumbnailPreviewUrl,
    setYoutubeModalOpen,
    showToast,
  } = useEditor();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);
  const [uploadTarget, setUploadTarget] = useState<"main" | "char" | "s1" | "s2" | "s3">("main");
  const [renderTick, setRenderTick] = useState(0);
  const [generatingConcept, setGeneratingConcept] = useState(false);

  const [state, setState] = useState<ThumbnailState>(() => ({
    template: "dossier-secret",
    mainImageUrl: STUDIO_IMAGES.storm,
    mainPrompt:
      "Vibrant 2D cartoon comic illustration of two expressive characters confronting each other in dramatic hallway, bold black ink outlines, crisp colors, YouTube storytime style, no text",
    stickerText: "J'AI DIT...",
    stickerBg: "#FFFFFF",
    stickerTextColor: "#09090B",
    dossierTitle: "DOSSIER\nCONFIDENTIEL :",
    dossierSubtitle: "LE SECRET\nDE L'ATLANTIDE",
    headlineTop: "LE SECRET",
    headlineBottom: "CACHÉ !",
    headlineColor: "#FACC15",
    characterImageUrl: STUDIO_IMAGES.scroll,
    characterPrompt:
      "Shocked expressive 2D cartoon explorer character crying in disbelief, bold black ink outlines, bright flat comic shading, dark warm amber background, YouTube storytime art style, no text",
    step1Label: "Étape 1",
    step2Label: "Étape 2",
    step3Label: "Étape 3",
    step3HeadlineTop: "LA PREUVE",
    step3HeadlineBottom: "FINALE !",
    step1ImageUrl: STUDIO_IMAGES.scroll,
    step2ImageUrl: STUDIO_IMAGES.storm,
    step3ImageUrl: STUDIO_IMAGES.hero,
    step1Prompt: "2D cartoon comic illustration of young scholar reading mysterious ancient map, thick black outlines, vibrant storytime style, no text",
    step2Prompt: "2D cartoon comic illustration of shocked explorers discovering hidden ancient temple, bold black outlines, vibrant colors, no text",
    step3Prompt: "2D cartoon comic illustration of triumphant explorer revealing golden sunken city, thick black ink outlines, crisp bright style, no text",
    showDurationPreview: true,
    durationLabel: formatRulerTime(totalDuration),
  }));

  useEffect(() => {
    setState((prev) => ({ ...prev, durationLabel: formatRulerTime(totalDuration) }));
  }, [totalDuration]);

  useEffect(() => {
    if (!thumbnailModalOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    renderYouTubeThumbnail(ctx, state, () => setRenderTick((t) => t + 1));
  }, [thumbnailModalOpen, state, renderTick]);

  if (!thumbnailModalOpen) return null;

  const generateCartoonImage = (target: "main" | "char" | "s1" | "s2" | "s3", promptOverride?: string) => {
    const seed = Math.floor(Math.random() * 99999);
    const styleSuffix = "2D cartoon comic illustration, bold black ink outlines, expressive faces, crisp flat colors, YouTube storytime art style, no text, no watermark";

    if (target === "main") {
      const p = promptOverride || state.mainPrompt;
      clearThumbImageCache(state.mainImageUrl);
      setState((s) => ({ ...s, mainImageUrl: buildPollinationsUrl(`${p}, ${styleSuffix}`, 1280, 720, seed) }));
    } else if (target === "char") {
      const p = promptOverride || state.characterPrompt;
      clearThumbImageCache(state.characterImageUrl);
      setState((s) => ({ ...s, characterImageUrl: buildPollinationsUrl(`${p}, ${styleSuffix}`, 720, 720, seed) }));
    } else if (target === "s1") {
      const p = promptOverride || state.step1Prompt;
      clearThumbImageCache(state.step1ImageUrl);
      setState((s) => ({ ...s, step1ImageUrl: buildPollinationsUrl(`${p}, ${styleSuffix}`, 600, 900, seed) }));
    } else if (target === "s2") {
      const p = promptOverride || state.step2Prompt;
      clearThumbImageCache(state.step2ImageUrl);
      setState((s) => ({ ...s, step2ImageUrl: buildPollinationsUrl(`${p}, ${styleSuffix}`, 600, 900, seed) }));
    } else {
      const p = promptOverride || state.step3Prompt;
      clearThumbImageCache(state.step3ImageUrl);
      setState((s) => ({ ...s, step3ImageUrl: buildPollinationsUrl(`${p}, ${styleSuffix}`, 600, 900, seed) }));
    }
    showToast("Illustration cartoon IA en cours de génération (Pollinations.ai)");
  };

  const handleGenerateAllVisuals = () => {
    if (state.template === "dramatic-hook") {
      generateCartoonImage("main");
    } else if (state.template === "dossier-secret") {
      generateCartoonImage("char");
    } else {
      generateCartoonImage("s1");
      generateCartoonImage("s2");
      generateCartoonImage("s3");
    }
  };

  const handleAiConcept = async () => {
    setGeneratingConcept(true);
    try {
      const excerpt = project.scenes
        .slice(0, 6)
        .map((s) => s.narration)
        .join(" ");
      const res = await fetch("/api/generate-thumbnail-concept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: project.projectName, excerpt }),
      });
      if (!res.ok) {
        // Fallback smart local concept adapted to current project title
        const shortWord = project.projectName.split(/\s+/).slice(-2).join(" ").toUpperCase();
        setState((prev) => ({
          ...prev,
          stickerText: "LA VÉRITÉ...",
          dossierSubtitle: `${shortWord}\nRÉVÉLÉ`,
          headlineTop: "LE SECRET",
          headlineBottom: "CACHÉ !",
          step3HeadlineTop: "VÉRITÉ",
          step3HeadlineBottom: "FINALE !",
          mainPrompt: `Dramatic 2D cartoon comic scene about ${project.projectName}, shocked expressive characters`,
          characterPrompt: `Expressive shocked 2D cartoon character reacting to ${project.projectName}, warm dark background`,
        }));
        showToast("Concept local appliqué (Gemini indisponible)");
        return;
      }
      const data = await res.json();
      setState((prev) => ({
        ...prev,
        stickerText: data.stickerText || prev.stickerText,
        mainPrompt: data.mainPrompt || prev.mainPrompt,
        dossierTitle: data.dossierTitle || prev.dossierTitle,
        dossierSubtitle: data.dossierSubtitle || prev.dossierSubtitle,
        headlineTop: data.headlineTop || prev.headlineTop,
        headlineBottom: data.headlineBottom || prev.headlineBottom,
        characterPrompt: data.characterPrompt || prev.characterPrompt,
        step1Label: data.step1Label || prev.step1Label,
        step2Label: data.step2Label || prev.step2Label,
        step3Label: data.step3Label || prev.step3Label,
        step3HeadlineTop: data.step3HeadlineTop || prev.step3HeadlineTop,
        step3HeadlineBottom: data.step3HeadlineBottom || prev.step3HeadlineBottom,
        step1Prompt: data.step1Prompt || prev.step1Prompt,
        step2Prompt: data.step2Prompt || prev.step2Prompt,
        step3Prompt: data.step3Prompt || prev.step3Prompt,
      }));
      showToast("Concept miniature généré par Gemini !");
    } catch {
      showToast("Erreur réseau lors de la génération du concept.");
    } finally {
      setGeneratingConcept(false);
    }
  };

  const handleUploadLocal = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    if (uploadTarget === "main") setState((s) => ({ ...s, mainImageUrl: url }));
    else if (uploadTarget === "char") setState((s) => ({ ...s, characterImageUrl: url }));
    else if (uploadTarget === "s1") setState((s) => ({ ...s, step1ImageUrl: url }));
    else if (uploadTarget === "s2") setState((s) => ({ ...s, step2ImageUrl: url }));
    else setState((s) => ({ ...s, step3ImageUrl: url }));
    showToast("Image importée dans la miniature");
  };

  const exportCleanBlob = async (): Promise<Blob | null> => {
    const off = document.createElement("canvas");
    off.width = 1280;
    off.height = 720;
    const ctx = off.getContext("2d");
    if (!ctx) return null;
    // Always export without the fake YouTube duration badge overlay
    renderYouTubeThumbnail(ctx, { ...state, showDurationPreview: false });
    return new Promise((resolve) => off.toBlob((b) => resolve(b), "image/png", 0.95));
  };

  const handleDownloadPng = async () => {
    try {
      const blob = await exportCleanBlob();
      if (!blob) throw new Error();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `miniature-${project.projectName.toLowerCase().replace(/[^a-z0-9]+/gi, "-") || "youtube"}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("Miniature PNG 1280×720 téléchargée");
    } catch {
      showToast("Une image externe bloque l'export direct : utilisez une image locale ou régénérez-la.");
    }
  };

  const handleAttachToYouTube = async () => {
    try {
      const blob = await exportCleanBlob();
      if (!blob) throw new Error();
      if (thumbnailPreviewUrl) URL.revokeObjectURL(thumbnailPreviewUrl);
      const url = URL.createObjectURL(blob);
      setThumbnailBlob(blob);
      setThumbnailPreviewUrl(url);
      setThumbnailModalOpen(false);
      setYoutubeModalOpen(true);
      showToast("Miniature attachée pour la publication YouTube !");
    } catch {
      showToast("Impossible d'attacher cette image (CORS). Essayez d'importer une image locale.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="thumb-studio-title"
    >
      <div className="w-full max-w-6xl max-h-[92vh] bg-[#18181C] border border-[#2C2C36] rounded-xl flex flex-col overflow-hidden animate-modal-enter">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#27272A] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="thumb-studio-title" className="text-sm font-bold text-white flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-[#FACC15]" />
              Studio Miniature YouTube (1280 × 720)
            </h2>
            <p className="text-xs text-[#9A9AA6] mt-0.5">
              3 mises en page cartoon virales inspirées de votre capture d&apos;écran : Scène Choc, Dossier Secret et Progression 3 Étapes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setThumbnailModalOpen(false)}
            aria-label="Fermer"
            className="p-1.5 rounded-md text-[#9A9AA6] hover:text-white hover:bg-[#24242D]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main split workspace */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Left: Live 1280x720 Preview & Template selector */}
          <div className="flex-1 min-w-0 p-5 bg-[#0F0F12] flex flex-col items-center justify-center gap-4 overflow-y-auto">
            <div className="w-full max-w-[780px] aspect-video rounded-lg overflow-hidden border border-[#2E2E38] shadow-2xl bg-black">
              <canvas
                ref={canvasRef}
                width={1280}
                height={720}
                className="w-full h-full block object-contain"
              />
            </div>

            <div className="w-full max-w-[780px] grid grid-cols-3 gap-2.5">
              {TEMPLATE_META.map((t) => {
                const active = state.template === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setState((s) => ({ ...s, template: t.id }))}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      active
                        ? "bg-[#221F33] border-[#7C5CFF] text-white"
                        : "bg-[#16161B] border-[#27272A] text-[#C4C4CE] hover:border-[#3E3E4B]"
                    }`}
                  >
                    <p className="text-xs font-semibold">{t.name}</p>
                    <p className="text-[10px] text-[#9A9AA6] mt-0.5">{t.subtitle}</p>
                  </button>
                );
              })}
            </div>

            <div className="w-full max-w-[780px] flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-2 text-[#A1A1AA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.showDurationPreview}
                  onChange={(e) => setState((s) => ({ ...s, showDurationPreview: e.target.checked }))}
                  className="accent-[#7C5CFF]"
                />
                Aperçu badge durée YouTube ({state.durationLabel})
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAiConcept}
                  disabled={generatingConcept}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] text-white text-xs font-semibold hover:brightness-110 disabled:opacity-60"
                >
                  {generatingConcept ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Concept IA
                </button>
                <button
                  type="button"
                  onClick={handleGenerateAllVisuals}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#24242E] hover:bg-[#313140] text-white text-xs font-medium border border-[#343442]"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#FACC15]" />
                  Générer visuels cartoon
                </button>
              </div>
            </div>
          </div>

          {/* Right: Controls */}
          <div className="w-full lg:w-[340px] shrink-0 bg-[#18181C] border-t lg:border-t-0 lg:border-l border-[#27272A] p-4 overflow-y-auto space-y-4">
            <input
              ref={uploadRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleUploadLocal(e.target.files?.[0])}
            />

            {state.template === "dramatic-hook" && (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#E4E4E7] block">Texte de la bulle choc</label>
                  <input
                    type="text"
                    value={state.stickerText}
                    onChange={(e) => setState((s) => ({ ...s, stickerText: e.target.value }))}
                    className="w-full bg-[#111115] border border-[#2C2C35] rounded-md px-3 py-2 text-xs text-white outline-none focus:border-[#7C5CFF]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs text-[#A1A1AA] space-y-1">
                    <span className="block">Fond bulle</span>
                    <input
                      type="color"
                      value={state.stickerBg}
                      onChange={(e) => setState((s) => ({ ...s, stickerBg: e.target.value }))}
                      className="w-full h-8 rounded bg-[#111115] border border-[#2C2C35]"
                    />
                  </label>
                  <label className="text-xs text-[#A1A1AA] space-y-1">
                    <span className="block">Texte bulle</span>
                    <input
                      type="color"
                      value={state.stickerTextColor}
                      onChange={(e) => setState((s) => ({ ...s, stickerTextColor: e.target.value }))}
                      className="w-full h-8 rounded bg-[#111115] border border-[#2C2C35]"
                    />
                  </label>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#E4E4E7] block">Prompt illustration cartoon 2D</label>
                  <textarea
                    rows={4}
                    value={state.mainPrompt}
                    onChange={(e) => setState((s) => ({ ...s, mainPrompt: e.target.value }))}
                    className="w-full bg-[#111115] border border-[#2C2C35] rounded-md p-2 text-xs text-[#D4D4D8] outline-none focus:border-[#7C5CFF] resize-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => generateCartoonImage("main")}
                      className="py-1.5 rounded bg-[#24242E] hover:bg-[#313140] text-xs text-white font-medium"
                    >
                      Générer IA
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadTarget("main");
                        uploadRef.current?.click();
                      }}
                      className="py-1.5 rounded bg-[#1D1D24] hover:bg-[#2A2A34] text-xs text-[#D4D4D8] flex items-center justify-center gap-1"
                    >
                      <Upload className="w-3 h-3" /> Importer
                    </button>
                  </div>
                </div>
              </>
            )}

            {state.template === "dossier-secret" && (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#E4E4E7] block">Titre du dossier (noir)</label>
                  <textarea
                    rows={2}
                    value={state.dossierTitle}
                    onChange={(e) => setState((s) => ({ ...s, dossierTitle: e.target.value }))}
                    className="w-full bg-[#111115] border border-[#2C2C35] rounded-md p-2 text-xs text-white outline-none focus:border-[#7C5CFF] resize-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#E4E4E7] block">Tampon secret (rouge)</label>
                  <textarea
                    rows={2}
                    value={state.dossierSubtitle}
                    onChange={(e) => setState((s) => ({ ...s, dossierSubtitle: e.target.value }))}
                    className="w-full bg-[#111115] border border-[#2C2C35] rounded-md p-2 text-xs text-white outline-none focus:border-[#7C5CFF] resize-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-xs text-[#A1A1AA] block">Accroche haut</label>
                    <input
                      type="text"
                      value={state.headlineTop}
                      onChange={(e) => setState((s) => ({ ...s, headlineTop: e.target.value }))}
                      className="w-full bg-[#111115] border border-[#2C2C35] rounded-md px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#7C5CFF]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#A1A1AA] block">Mot choc (jaune)</label>
                    <input
                      type="text"
                      value={state.headlineBottom}
                      onChange={(e) => setState((s) => ({ ...s, headlineBottom: e.target.value }))}
                      className="w-full bg-[#111115] border border-[#2C2C35] rounded-md px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#7C5CFF]"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#E4E4E7] block">Personnage choqué (prompt)</label>
                  <textarea
                    rows={3}
                    value={state.characterPrompt}
                    onChange={(e) => setState((s) => ({ ...s, characterPrompt: e.target.value }))}
                    className="w-full bg-[#111115] border border-[#2C2C35] rounded-md p-2 text-xs text-[#D4D4D8] outline-none focus:border-[#7C5CFF] resize-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => generateCartoonImage("char")}
                      className="py-1.5 rounded bg-[#24242E] hover:bg-[#313140] text-xs text-white font-medium"
                    >
                      Générer IA
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadTarget("char");
                        uploadRef.current?.click();
                      }}
                      className="py-1.5 rounded bg-[#1D1D24] hover:bg-[#2A2A34] text-xs text-[#D4D4D8] flex items-center justify-center gap-1"
                    >
                      <Upload className="w-3 h-3" /> Importer
                    </button>
                  </div>
                </div>
              </>
            )}

            {state.template === "three-steps" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={state.step3HeadlineTop}
                    onChange={(e) => setState((s) => ({ ...s, step3HeadlineTop: e.target.value }))}
                    placeholder="Titre haut"
                    className="bg-[#111115] border border-[#2C2C35] rounded-md px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#7C5CFF]"
                  />
                  <input
                    type="text"
                    value={state.step3HeadlineBottom}
                    onChange={(e) => setState((s) => ({ ...s, step3HeadlineBottom: e.target.value }))}
                    placeholder="Titre jaune"
                    className="bg-[#111115] border border-[#2C2C35] rounded-md px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#7C5CFF]"
                  />
                </div>

                {(
                  [
                    { key: "s1", label: state.step1Label, setLabel: (v: string) => setState((s) => ({ ...s, step1Label: v })), prompt: state.step1Prompt, setPrompt: (v: string) => setState((s) => ({ ...s, step1Prompt: v })) },
                    { key: "s2", label: state.step2Label, setLabel: (v: string) => setState((s) => ({ ...s, step2Label: v })), prompt: state.step2Prompt, setPrompt: (v: string) => setState((s) => ({ ...s, step2Prompt: v })) },
                    { key: "s3", label: state.step3Label, setLabel: (v: string) => setState((s) => ({ ...s, step3Label: v })), prompt: state.step3Prompt, setPrompt: (v: string) => setState((s) => ({ ...s, step3Prompt: v })) },
                  ] as const
                ).map((panel, idx) => (
                  <div key={panel.key} className="p-2.5 rounded-lg bg-[#121216] border border-[#27272A] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={panel.label}
                        onChange={(e) => panel.setLabel(e.target.value)}
                        className="w-28 bg-[#18181D] border border-[#2F2F39] rounded px-2 py-1 text-[11px] font-semibold text-white outline-none"
                      />
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => generateCartoonImage(panel.key)}
                          className="px-2 py-1 rounded bg-[#24242E] hover:bg-[#313140] text-[10px] text-white"
                        >
                          IA #{idx + 1}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setUploadTarget(panel.key);
                            uploadRef.current?.click();
                          }}
                          className="px-2 py-1 rounded bg-[#1E1E26] hover:bg-[#2A2A35] text-[10px] text-[#D4D4D8]"
                        >
                          Fichier
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={panel.prompt}
                      onChange={(e) => panel.setPrompt(e.target.value)}
                      className="w-full bg-[#18181D] border border-[#2A2A33] rounded p-1.5 text-[11px] text-[#D4D4D8] outline-none resize-none"
                    />
                  </div>
                ))}
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#141418] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#24242E] hover:bg-[#30303E] text-white border border-[#32323F] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Télécharger PNG
          </button>
          <button
            type="button"
            onClick={handleAttachToYouTube}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#F4F4F6] text-[#0F0F12] hover:bg-white transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            Utiliser pour YouTube
          </button>
        </div>
      </div>
    </div>
  );
};
