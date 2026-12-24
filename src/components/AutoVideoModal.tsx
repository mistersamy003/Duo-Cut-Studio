import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import { VISUAL_STYLES } from "../data/presets";
import type { AspectRatio, GeneratedScriptResponse } from "../types/editor";
import { generateLocalDemoScript } from "../engine/demoGenerator";
import { formatRulerTime } from "../engine/canvasRenderer";

const TOPIC_IDEAS = [
  "David et Goliath : la foi face au géant",
  "Isaac Newton et sa foi en la Parole de Dieu",
  "Louis Pasteur : la science révèle-t-elle un Créateur ?",
  "L'arche de Noé : récit biblique et leçon pour aujourd'hui",
  "Johannes Kepler : lire les pensées de Dieu dans les étoiles",
  "Daniel dans la fosse aux lions : rester fidèle sous pression",
];

const TONE_OPTIONS = [
  "Inspirant et spirituel",
  "Captivant et mystérieux",
  "Éducatif et pédagogique",
  "Dramatique et cinématique",
  "Dynamique et rythmé",
];

const DURATION_CHOICES = [1, 3, 5, 6, 8, 10, 12];

export const AutoVideoModal: React.FC = () => {
  const {
    autoModalOpen,
    setAutoModalOpen,
    project,
    dispatch,
    setCurrentTime,
    setSelected,
    showToast,
  } = useEditor();

  const [topic, setTopic] = useState("Isaac Newton et sa foi en la Parole de Dieu");
  const [letAiDecideAll, setLetAiDecideAll] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState<number>(5);
  const [visualStyle, setVisualStyle] = useState<string>(VISUAL_STYLES[0].id);
  const [tone, setTone] = useState<string>("Inspirant et spirituel");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(project.aspectRatio);
  const [usePollinations, setUsePollinations] = useState(true);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<GeneratedScriptResponse | null>(null);

  if (!autoModalOpen) return null;

  const computedSceneCount = Math.min(70, Math.max(10, Math.round((durationMinutes * 60) / 5.4)));

  const handleGenerateWithGemini = async () => {
    if (topic.trim().length < 3) {
      setErrorMsg("Veuillez entrer un sujet d'au moins 3 caractères.");
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setPreviewResult(null);

    try {
      const res = await fetch("/api/generate-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          visualStyle: letAiDecideAll ? "auto" : visualStyle,
          tone: letAiDecideAll ? "auto" : tone,
          durationMinutes: letAiDecideAll ? "auto" : durationMinutes,
          sceneCount: letAiDecideAll ? undefined : computedSceneCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(
          typeof data?.message === "string"
            ? data.message
            : "Impossible de joindre le générateur Gemini."
        );
        return;
      }
      setPreviewResult(data as GeneratedScriptResponse);
    } catch {
      setErrorMsg("Erreur réseau lors de la génération. Vous pouvez utiliser le mode démonstration local.");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateLocalDemo = () => {
    setErrorMsg(null);
    const local = generateLocalDemoScript(
      topic,
      letAiDecideAll ? "auto" : visualStyle,
      letAiDecideAll ? 55 : computedSceneCount
    );
    setPreviewResult(local);
  };

  const handleInject = () => {
    if (!previewResult) return;
    dispatch({
      type: "INJECT_GENERATED_SCRIPT",
      payload: previewResult,
      usePollinations,
      aspectRatio,
    });
    setCurrentTime(0);
    setSelected(null);
    setAutoModalOpen(false);
    showToast(`${previewResult.scenes.length} scènes injectées + boutons Liker & S'abonner placés !`);
  };

  const totalPreviewWords = previewResult
    ? previewResult.scenes.reduce(
        (sum, s) => sum + s.narration.split(/\s+/).filter(Boolean).length,
        0
      )
    : 0;
  const totalPreviewDuration = previewResult
    ? previewResult.scenes.reduce((sum, s) => sum + s.duration, 0)
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auto-video-title"
    >
      <div className="w-full max-w-3xl max-h-[92dvh] bg-[#18181C] border border-[#2C2C36] rounded-xl flex flex-col overflow-hidden animate-modal-enter">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#27272A] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="auto-video-title" className="text-base font-bold text-white flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-[#7C5CFF]" />
              Création Automatique YouTube
            </h2>
            <p className="text-xs text-[#9A9AA6] mt-0.5">
              Histoires bibliques, grands scientifiques/inventeurs reliés à la Parole de Dieu (Louis Segond 1910) et question finale pour la suite.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAutoModalOpen(false)}
            aria-label="Fermer"
            className="p-1.5 rounded-md text-[#9A9AA6] hover:text-white hover:bg-[#24242D] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Topic input */}
          <div className="space-y-2">
            <label htmlFor="ai-topic" className="text-xs font-semibold text-[#E4E4E7] block">
              Sujet de votre vidéo (bibliques, scientifiques, inventeurs…)
            </label>
            <input
              id="ai-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ex : Isaac Newton et sa foi en la Parole de Dieu"
              className="w-full bg-[#111115] border border-[#2F2F39] focus:border-[#7C5CFF] rounded-lg px-3.5 py-2.5 text-sm text-white outline-none transition-colors"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {TOPIC_IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setTopic(idea)}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-[#22222A] hover:bg-[#2C2C37] text-[#C4C4CE] hover:text-white transition-colors"
                >
                  {idea}
                </button>
              ))}
            </div>
          </div>

          {/* Let AI decide everything toggle */}
          <label
            className={`flex items-center justify-between gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
              letAiDecideAll
                ? "bg-[#221F36] border-[#7C5CFF]"
                : "bg-[#121216] border-[#27272A] hover:border-[#3A3A48]"
            }`}
          >
            <div className="text-xs">
              <p className="font-semibold text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#A78BFA]" />
                Laisser l&apos;IA décider pour tout
              </p>
              <p className="text-[#9A9AA6] mt-0.5">
                Gemini choisit automatiquement la durée idéale, le style visuel et le ton adaptés à votre sujet.
              </p>
            </div>
            <input
              type="checkbox"
              checked={letAiDecideAll}
              onChange={(e) => setLetAiDecideAll(e.target.checked)}
              className="accent-[#7C5CFF] w-4 h-4 shrink-0"
            />
          </label>

          {/* Options Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className={`space-y-1.5 transition-opacity ${letAiDecideAll ? "opacity-50 pointer-events-none" : ""}`}>
              <label className="text-xs font-semibold text-[#E4E4E7] block">Style visuel souhaité</label>
              <select
                value={visualStyle}
                onChange={(e) => setVisualStyle(e.target.value)}
                data-agent="visual-style"
                className="w-full bg-[#111115] border border-[#2F2F39] rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#7C5CFF]"
              >
                <option value="auto">Laisser l&apos;IA choisir le meilleur style</option>
                {VISUAL_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={`space-y-1.5 transition-opacity ${letAiDecideAll ? "opacity-50 pointer-events-none" : ""}`}>
              <label className="text-xs font-semibold text-[#E4E4E7] block">Ton narratif</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                data-agent="tone"
                className="w-full bg-[#111115] border border-[#2F2F39] rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#7C5CFF]"
              >
                <option value="auto">Laisser l&apos;IA choisir le ton</option>
                {TONE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className={`space-y-1.5 transition-opacity ${letAiDecideAll ? "opacity-50 pointer-events-none" : ""}`}>
              <div className="flex justify-between text-xs">
                <label htmlFor="ai-duration" className="font-semibold text-[#E4E4E7]">
                  Durée souhaitée
                </label>
                <span className="font-mono-time text-[#A78BFA]">
                  {durationMinutes} min (~{computedSceneCount} scènes)
                </span>
              </div>
              <select
                id="ai-duration"
                data-agent="duration"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full bg-[#111115] border border-[#2F2F39] rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#7C5CFF]"
              >
                {DURATION_CHOICES.map((m) => (
                  <option key={m} value={m}>
                    {m} minute{m > 1 ? "s" : ""} (~{Math.min(70, Math.max(10, Math.round((m * 60) / 5.4)))} scènes)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#E4E4E7] block">Format cible</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-agent="r16:9"
                  onClick={() => setAspectRatio("16:9")}
                  className={`py-2 rounded-lg text-xs font-medium border transition-colors ${
                    aspectRatio === "16:9"
                      ? "bg-[#242136] border-[#7C5CFF] text-white"
                      : "bg-[#111115] border-[#2F2F39] text-[#9A9AA6]"
                  }`}
                >
                  YouTube 16:9
                </button>
                <button
                  type="button"
                  data-agent="r9:16"
                  onClick={() => setAspectRatio("9:16")}
                  className={`py-2 rounded-lg text-xs font-medium border transition-colors ${
                    aspectRatio === "9:16"
                      ? "bg-[#242136] border-[#7C5CFF] text-white"
                      : "bg-[#111115] border-[#2F2F39] text-[#9A9AA6]"
                  }`}
                >
                  Shorts 9:16
                </button>
              </div>
            </div>
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-lg bg-[#121216] border border-[#27272A] cursor-pointer">
            <input
              type="checkbox"
              checked={usePollinations}
              onChange={(e) => setUsePollinations(e.target.checked)}
              className="accent-[#7C5CFF] w-4 h-4 mt-0.5"
            />
            <div className="text-xs">
              <p className="font-semibold text-white">Générer de vraies images IA via Pollinations.ai</p>
              <p className="text-[#9A9AA6] mt-0.5">
                Utilise gratuitement le prompt de chaque scène sans clé API. Décochez pour utiliser instantanément les visuels locaux du studio.
              </p>
            </div>
          </label>

          <p className="text-[11px] text-[#A1A1AA] bg-[#14141A] border border-[#27272A] rounded-lg px-3.5 py-2.5 leading-relaxed">
            Chaque script intègre automatiquement un lien avec la <strong className="text-white">Parole de Dieu (Louis Segond 1910)</strong> et se termine par une <strong className="text-white">question de réflexion</strong> annonçant une suite si les spectateurs commentent, likent et s&apos;abonnent. Les animations <strong className="text-white">Liker &amp; S&apos;abonner</strong> sont ensuite placées aux moments clés.
          </p>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-agent="gen"
              onClick={handleGenerateWithGemini}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 disabled:opacity-60 transition-all whitespace-nowrap"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {loading ? "Rédaction IA en cours…" : "Générer avec Gemini"}
            </button>

            <button
              type="button"
              onClick={handleGenerateLocalDemo}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium text-[#E4E4E7] bg-[#24242D] hover:bg-[#2E2E3A] border border-[#343440] transition-colors whitespace-nowrap"
            >
              Modèle local instantané ({letAiDecideAll ? 55 : computedSceneCount} scènes)
            </button>
          </div>

          {/* Error banner */}
          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-rose-950/40 border border-rose-500/40 flex items-start gap-2.5 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p data-agent="error">{errorMsg}</p>
                <button
                  type="button"
                  onClick={handleGenerateLocalDemo}
                  className="underline font-semibold text-white hover:text-rose-100"
                >
                  Continuer avec le générateur local de démonstration
                </button>
              </div>
            </div>
          )}

          {/* Generated Script Preview */}
          {previewResult && (
            <div className="border border-[#2D2B3D] bg-[#121217] rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-[#27272A] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">{previewResult.title}</span>
                  </div>
                  <p className="text-[11px] text-[#9A9AA6] font-mono-time mt-0.5">
                    {previewResult.scenes.length} scènes · {totalPreviewWords} mots ·{" "}
                    {formatRulerTime(totalPreviewDuration)} ·{" "}
                    {previewResult.source === "gemini" ? "Gemini" : "Mode local"}
                  </p>
                </div>
              </div>

              <div className="max-h-52 overflow-y-auto divide-y divide-[#202028]">
                {previewResult.scenes.slice(0, 14).map((sc) => (
                  <div key={sc.index} className="px-4 py-2.5 flex items-start gap-3 text-xs">
                    <span className="font-mono-time text-[#7C5CFF] shrink-0 w-7">
                      {String(sc.index).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[#F4F4F6] leading-snug">{sc.narration}</p>
                      <p className="text-[10px] text-[#8E8E9E] truncate mt-1">
                        {sc.chapter} · {sc.motion} · {sc.transition}
                        {sc.sfx !== "none" ? ` · SFX: ${sc.sfx}` : ""}
                      </p>
                    </div>
                    <span className="font-mono-time text-[11px] text-[#9A9AA6] shrink-0">
                      {sc.duration.toFixed(1)}s
                    </span>
                  </div>
                ))}
                {previewResult.scenes.length > 14 && (
                  <div className="px-4 py-2 text-[11px] text-[#9A9AA6] text-center">
                    … et {previewResult.scenes.length - 14} autres scènes prêtes à être injectées.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#27272A] bg-[#141418] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setAutoModalOpen(false)}
            className="px-4 py-2 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-white hover:bg-[#22222A] transition-colors"
          >
            Annuler
          </button>
          <button
            type="button"
            data-agent="inject"
            onClick={handleInject}
            disabled={!previewResult}
            className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#F4F4F6] text-[#0F0F12] hover:bg-white disabled:opacity-35 transition-colors"
          >
            Injecter dans la Timeline
          </button>
        </div>
      </div>
    </div>
  );
};
