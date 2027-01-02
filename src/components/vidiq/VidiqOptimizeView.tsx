import React, { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  Loader2,
  Sparkles,
  Youtube,
} from "lucide-react";
import { useEditor } from "../../store/useEditorStore";
import { analyzeProjectForVidiq, computeChapterLines, type SeoPackTransfer } from "../../engine/vidiqAudit";
import { buildSrtContent } from "../../engine/audioSplitter";

interface TitleSuggestion {
  title: string;
  angle: string;
  why: string;
  ctrEstimate: string;
}

interface OptimizeResult {
  mainKeyword: string;
  titles: TitleSuggestion[];
  description: string;
  tags: string[];
  pinnedComment: string;
  hookCritique: {
    verdict: string;
    strengths: string[];
    improvements: string[];
    rewrittenHook: string;
  };
  seoNotes: string[];
}

interface VidiqOptimizeViewProps {
  niche: string;
  initialPack: SeoPackTransfer | null;
  onSavePack: (pack: Required<SeoPackTransfer>) => void;
  onRecordRecent: (label: string) => void;
  onApplyToYoutube: (pack: SeoPackTransfer) => void;
}

export const VidiqOptimizeView: React.FC<VidiqOptimizeViewProps> = ({
  niche,
  initialPack,
  onSavePack,
  onRecordRecent,
  onApplyToYoutube,
}) => {
  const { project, totalDuration, thumbnailPreviewUrl, dispatch, showToast } = useEditor();

  const chapters = useMemo(() => computeChapterLines(project.scenes), [project.scenes]);
  const [title, setTitle] = useState<string>(initialPack?.title || project.projectName);
  const [description, setDescription] = useState<string>(
    initialPack?.description ||
      `${project.projectName}\n\nChapitres :\n${chapters.map((c) => c.formatted).join("\n")}`
  );
  const [tagsInput, setTagsInput] = useState<string>((initialPack?.tags || []).join(", "));
  const [pinnedComment, setPinnedComment] = useState<string>(initialPack?.pinnedComment || "");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OptimizeResult | null>(null);

  const parsedTags = useMemo(
    () =>
      tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    [tagsInput]
  );

  const audit = useMemo(
    () =>
      analyzeProjectForVidiq(project, {
        hasThumbnail: Boolean(thumbnailPreviewUrl),
        seoTitle: title,
        seoDescription: description,
        seoTags: parsedTags,
      }),
    [project, thumbnailPreviewUrl, title, description, parsedTags]
  );

  const tagsChars = parsedTags.join(",").length;

  const handleAnalyze = async () => {
    setLoading(true);
    setError(null);
    try {
      const openingHook = project.scenes
        .slice(0, 3)
        .map((s) => s.narration)
        .join(" ");
      const excerpt = project.scenes
        .slice(0, 14)
        .map((s) => s.narration)
        .join(" ");
      const res = await fetch("/api/vidiq/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || project.projectName,
          niche,
          durationSec: totalDuration,
          chapters: chapters.map((c) => c.formatted),
          openingHook,
          excerpt,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "L'optimisation SEO IA a échoué.");
        return;
      }
      setResult(data as OptimizeResult);
      const nextTitle = data.titles?.[0]?.title || title;
      const nextDesc = typeof data.description === "string" ? data.description : description;
      const nextTags = Array.isArray(data.tags) ? data.tags.map(String) : parsedTags;
      const nextComment = typeof data.pinnedComment === "string" ? data.pinnedComment : pinnedComment;
      setTitle(nextTitle);
      setDescription(nextDesc);
      setTagsInput(nextTags.join(", "));
      setPinnedComment(nextComment);
      onSavePack({
        title: nextTitle,
        description: nextDesc,
        tags: nextTags,
        pinnedComment: nextComment,
      });
      onRecordRecent(`Optimize : ${project.projectName}`);
      showToast("Audit SEO & titres générés !");
    } catch {
      setError("Erreur réseau. Vérifiez que le serveur est actif.");
    } finally {
      setLoading(false);
    }
  };

  const handleApplyHookToScene1 = () => {
    const first = project.scenes[0];
    const nextHook = result?.hookCritique?.rewrittenHook?.trim();
    if (!first || !nextHook) return;
    dispatch({ type: "UPDATE_SCENE", id: first.id, patch: { narration: nextHook } });
    showToast("Nouvelle accroche appliquée à la scène 1 !");
  };

  const handleDownloadKit = () => {
    const slug = project.projectName.toLowerCase().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "video";
    const kit = [
      `=== TITRE YOUTUBE ===`,
      title,
      ``,
      `=== DESCRIPTION & CHAPITRES ===`,
      description,
      ``,
      `=== TAGS (${tagsChars}/500 car.) ===`,
      parsedTags.join(", "),
      ``,
      `=== COMMENTAIRE ÉPINGLÉ ===`,
      pinnedComment || "(À rédiger)",
    ].join("\n");
    const blob = new Blob([kit], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-kit-seo.txt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    const srt = buildSrtContent(project.subtitles);
    if (srt) {
      const srtBlob = new Blob([srt], { type: "text/plain;charset=utf-8" });
      const srtUrl = URL.createObjectURL(srtBlob);
      const a2 = document.createElement("a");
      a2.href = srtUrl;
      a2.download = `${slug}.srt`;
      window.setTimeout(() => {
        a2.click();
        window.setTimeout(() => URL.revokeObjectURL(srtUrl), 1000);
      }, 250);
    }
    showToast(srt ? "Kit SEO (.txt) et sous-titres (.srt) téléchargés" : "Kit SEO (.txt) téléchargé");
  };

  const copyText = (text: string, msg: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    showToast(msg);
  };

  return (
    <div className="h-full overflow-y-auto px-5 sm:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Optimize · Audit SEO & CTR</h2>
          <p className="text-xs sm:text-sm text-[#9A9AA6] mt-1">
            Score calculé en temps réel sur votre projet réel ({project.scenes.length} scènes, {Math.round(totalDuration)}s).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadKit}
            className="px-3 py-2 rounded-lg bg-[#1A1A22] hover:bg-[#24242F] border border-[#2C2C38] text-xs font-medium text-[#E4E4E7] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Kit SEO + .SRT
          </button>
          <button
            type="button"
            onClick={() =>
              onApplyToYoutube({ title, description, tags: parsedTags, pinnedComment })
            }
            className="px-3 py-2 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            <Youtube className="w-3.5 h-3.5" />
            Envoyer vers YouTube
          </button>
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 disabled:opacity-55 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Optimiser avec l&apos;IA
          </button>
        </div>
      </div>

      {error && (
        <p className="text-xs text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg px-3.5 py-2.5">
          {error}
        </p>
      )}

      {/* Checklist & Score Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-5">
        <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418] flex flex-col justify-between gap-4">
          <div>
            <p className="text-xs text-[#9A9AA6]">Préparation SEO</p>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-4xl font-bold text-white tabular-nums">{audit.seoScore}</span>
              <span className="text-sm text-[#71717A] tabular-nums">/ 100</span>
            </div>
            <div className="mt-3 h-2 rounded-full bg-[#24242E] overflow-hidden">
              <div
                className={`h-full transition-all ${
                  audit.seoScore >= 80
                    ? "bg-emerald-500"
                    : audit.seoScore >= 50
                    ? "bg-amber-500"
                    : "bg-rose-500"
                }`}
                style={{ width: `${audit.seoScore}%` }}
              />
            </div>
          </div>
          {result?.mainKeyword && (
            <div className="pt-3 border-t border-[#24242C]">
              <p className="text-[11px] text-[#8E8E9E]">Mot-clé cible</p>
              <p className="text-xs font-semibold text-[#C4B5FD] mt-0.5">{result.mainKeyword}</p>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#27272A] bg-[#141418] divide-y divide-[#22222B]">
          {audit.checklist.map((item) => (
            <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {item.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">{item.label}</p>
                  <p className="text-[11px] text-[#8E8E9E] truncate">{item.detail}</p>
                </div>
              </div>
              <span className="text-[11px] font-mono text-[#A1A1AA] tabular-nums shrink-0">
                {item.points}/{item.maxPoints}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Main metadata editor + AI suggestions */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-white">Titre YouTube</label>
              <span className={`font-mono tabular-nums ${title.length > 70 ? "text-amber-400" : "text-[#8E8E9E]"}`}>
                {title.length}/100
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={100}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  onSavePack({ title: e.target.value, description, tags: parsedTags, pinnedComment });
                }}
                className="flex-1 bg-[#141418] border border-[#2C2C38] rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6]"
              />
              <button
                type="button"
                onClick={() => copyText(title, "Titre copié")}
                title="Copier le titre"
                className="px-2.5 rounded-lg bg-[#1A1A22] hover:bg-[#24242F] border border-[#2C2C38] text-[#A1A1AA] hover:text-white"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-white">Description & Chapitres</label>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[#8E8E9E] tabular-nums">{description.length}/5000</span>
                <button
                  type="button"
                  onClick={() => copyText(description, "Description copiée")}
                  className="text-[11px] text-[#60A5FA] hover:underline"
                >
                  Copier
                </button>
              </div>
            </div>
            <textarea
              rows={8}
              maxLength={5000}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                onSavePack({ title, description: e.target.value, tags: parsedTags, pinnedComment });
              }}
              className="w-full bg-[#141418] border border-[#2C2C38] rounded-lg p-3 text-xs text-[#E4E4E7] leading-relaxed outline-none focus:border-[#3B82F6] resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-white">Tags SEO (virgules)</label>
              <span className={`font-mono tabular-nums ${tagsChars > 500 ? "text-rose-400" : "text-[#8E8E9E]"}`}>
                {tagsChars}/500
              </span>
            </div>
            <textarea
              rows={3}
              value={tagsInput}
              onChange={(e) => {
                setTagsInput(e.target.value);
                const nextTags = e.target.value.split(",").map((t) => t.trim()).filter(Boolean);
                onSavePack({ title, description, tags: nextTags, pinnedComment });
              }}
              placeholder="histoire biblique, science et foi, documentaire français..."
              className="w-full bg-[#141418] border border-[#2C2C38] rounded-lg p-2.5 text-xs text-white outline-none focus:border-[#3B82F6] resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-white">Commentaire épinglé</label>
              {pinnedComment && (
                <button
                  type="button"
                  onClick={() => copyText(pinnedComment, "Commentaire épinglé copié")}
                  className="text-[11px] text-[#60A5FA] hover:underline"
                >
                  Copier
                </button>
              )}
            </div>
            <textarea
              rows={2}
              value={pinnedComment}
              onChange={(e) => {
                setPinnedComment(e.target.value);
                onSavePack({ title, description, tags: parsedTags, pinnedComment: e.target.value });
              }}
              placeholder="Question de réflexion pour lancer la discussion…"
              className="w-full bg-[#141418] border border-[#2C2C38] rounded-lg p-2.5 text-xs text-white outline-none focus:border-[#3B82F6] resize-none"
            />
          </div>
        </div>

        {/* AI Title variants & Hook critique */}
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418] space-y-3">
            <h3 className="text-xs font-semibold text-white">Titres à fort taux de clic (A/B)</h3>
            {!result?.titles?.length ? (
              <p className="text-xs text-[#8E8E9E] leading-relaxed">
                Cliquez sur <strong className="text-white">Optimiser avec l&apos;IA</strong> pour générer 5 titres testés selon leur angle psychologique, une description complète, vos tags et la critique de votre accroche.
              </p>
            ) : (
              <div className="divide-y divide-[#22222B]">
                {result.titles.map((t, idx) => {
                  const active = t.title === title;
                  return (
                    <button
                      key={`${t.title}-${idx}`}
                      type="button"
                      onClick={() => {
                        setTitle(t.title);
                        onSavePack({ title: t.title, description, tags: parsedTags, pinnedComment });
                        showToast("Titre sélectionné");
                      }}
                      className={`w-full text-left py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3 group ${
                        active ? "text-white" : "text-[#D4D4D8] hover:text-white"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold leading-snug">{t.title}</p>
                        <p className="text-[11px] text-[#8E8E9E] mt-0.5">
                          {t.angle} · {t.ctrEstimate} — {t.why}
                        </p>
                      </div>
                      {active ? (
                        <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <span className="text-[11px] text-[#60A5FA] opacity-0 group-hover:opacity-100 shrink-0">
                          Choisir
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {result?.hookCritique && (
            <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-white">Analyse du Hook (0–30s)</h3>
                <button
                  type="button"
                  onClick={handleApplyHookToScene1}
                  className="text-[11px] font-medium text-[#A78BFA] hover:text-white whitespace-nowrap"
                >
                  Appliquer à la scène 1
                </button>
              </div>
              <p className="text-xs text-[#D4D4D8] leading-relaxed">{result.hookCritique.verdict}</p>
              <div className="p-3 rounded-lg bg-[#0E0E12] border border-[#262632] space-y-1">
                <p className="text-[11px] font-medium text-[#9A9AA6]">Proposition d&apos;accroche réécrite</p>
                <p className="text-xs text-white leading-relaxed">{result.hookCritique.rewrittenHook}</p>
              </div>
              {result.hookCritique.improvements?.length > 0 && (
                <ul className="space-y-1 text-[11px] text-[#A1A1AA] list-disc pl-4">
                  {result.hookCritique.improvements.map((imp, idx) => (
                    <li key={idx}>{imp}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {result?.seoNotes?.length ? (
            <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418] space-y-2">
              <h3 className="text-xs font-semibold text-white">Recommandations de classement</h3>
              <ul className="space-y-1.5 text-xs text-[#B4B4C2] list-disc pl-4">
                {result.seoNotes.map((n, idx) => (
                  <li key={idx}>{n}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
