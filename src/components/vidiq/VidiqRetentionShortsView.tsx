import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Loader2,
  Play,
  Scissors,
  Sparkles,
  Wrench,
} from "lucide-react";
import { useEditor } from "../../store/useEditorStore";
import { analyzeProjectForVidiq, computeChapterLines, type TimelineAuditIssue } from "../../engine/vidiqAudit";
import { computeStrategicCtaClips, DEFAULT_CTA_SETTINGS } from "../../engine/ctaRenderer";
import { formatRulerTime } from "../../engine/canvasRenderer";
import type { KenBurnsMotion } from "../../types/editor";

interface VidiqRetentionViewProps {
  onCloseModalAndJump: (timeSec: number, sceneId?: string) => void;
}

export const VidiqRetentionView: React.FC<VidiqRetentionViewProps> = ({
  onCloseModalAndJump,
}) => {
  const { project, thumbnailPreviewUrl, dispatch, showToast } = useEditor();

  const audit = useMemo(
    () => analyzeProjectForVidiq(project, { hasThumbnail: Boolean(thumbnailPreviewUrl) }),
    [project, thumbnailPreviewUrl]
  );

  const applyFix = (action?: TimelineAuditIssue["fixAction"]) => {
    if (!action) return;
    if (action === "trim-long-scenes") {
      let count = 0;
      project.scenes.forEach((sc) => {
        if (sc.duration > 7.5) {
          dispatch({ type: "RESIZE_SCENE", id: sc.id, duration: 6.5 });
          count++;
        }
      });
      showToast(`${count} scène(s) resserrée(s) à 6,5s pour dynamiser la rétention.`);
      return;
    }
    if (action === "vary-motion") {
      const cycle: KenBurnsMotion[] = ["zoom-in", "pan-right", "zoom-out", "pan-left"];
      project.scenes.forEach((sc, idx) => {
        dispatch({ type: "UPDATE_SCENE", id: sc.id, patch: { motion: cycle[idx % cycle.length] } });
      });
      showToast("Mouvements Ken Burns variés sur toute la timeline.");
      return;
    }
    if (action === "add-chapter-sfx") {
      const chapters = computeChapterLines(project.scenes);
      chapters.slice(1).forEach((ch, idx) => {
        dispatch({
          type: "ADD_SFX",
          sfxType: idx % 2 === 0 ? "whoosh" : "riser",
          startTime: Math.max(0, ch.timeSec - 0.35),
        });
      });
      showToast(`${Math.max(0, chapters.length - 1)} transition(s) sonore(s) placée(s) sur les chapitres.`);
      return;
    }
    if (action === "add-cta-clips") {
      const clips = computeStrategicCtaClips(project.scenes);
      dispatch({
        type: "UPDATE_CTA_SETTINGS",
        patch: {
          ...DEFAULT_CTA_SETTINGS,
          ...(project.ctaSettings || {}),
          enabled: true,
          clips,
        },
      });
      showToast(`${clips.length} rappel(s) Liker & S'abonner placé(s) automatiquement.`);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-5 sm:px-8 py-6 space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white tracking-tight">Montage & Rétention</h2>
        <p className="text-xs sm:text-sm text-[#9A9AA6] mt-1">
          Diagnostic réel de votre timeline (rythme, mouvements, son, hook, appels à l&apos;action) avec corrections en 1 clic.
        </p>
      </div>

      {/* Key metrics row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418]">
          <p className="text-[11px] text-[#8E8E9E]">Score Montage</p>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">
            {audit.editingScore}<span className="text-xs font-normal text-[#71717A]">/100</span>
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418]">
          <p className="text-[11px] text-[#8E8E9E]">Durée moy. / scène</p>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">
            {audit.avgSceneDuration.toFixed(1)}<span className="text-xs font-normal text-[#71717A]">s</span>
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418]">
          <p className="text-[11px] text-[#8E8E9E]">Débit narration</p>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">
            {audit.wordsPerMinute}<span className="text-xs font-normal text-[#71717A]"> mots/min</span>
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418]">
          <p className="text-[11px] text-[#8E8E9E]">Couverture sous-titres</p>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">
            {Math.round(audit.subtitleCoverageRatio * 100)}<span className="text-xs font-normal text-[#71717A]">%</span>
          </p>
        </div>
      </div>

      {/* Visual pacing bar of every scene */}
      {project.scenes.length > 0 && (
        <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418] space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white">Carte visuelle du rythme ({project.scenes.length} scènes)</span>
            <span className="text-[#8E8E9E]">Vert ≤ 6,5s · Ambre 6,5–7,5s · Rouge &gt; 7,5s</span>
          </div>
          <div className="flex items-end gap-1 h-16 overflow-x-auto pb-1">
            {project.scenes.map((sc, idx) => {
              const pct = Math.max(18, Math.min(100, (sc.duration / Math.max(8, audit.maxSceneDuration)) * 100));
              const color =
                sc.duration > 7.5
                  ? "bg-rose-500/80 hover:bg-rose-400"
                  : sc.duration > 6.5
                  ? "bg-amber-500/80 hover:bg-amber-400"
                  : "bg-emerald-500/75 hover:bg-emerald-400";
              return (
                <button
                  key={sc.id}
                  type="button"
                  title={`Scène ${idx + 1} · ${sc.duration.toFixed(1)}s — ${sc.chapter || "Sans chapitre"}`}
                  onClick={() => onCloseModalAndJump(sc.startTime, sc.id)}
                  style={{ height: `${pct}%` }}
                  className={`flex-1 min-w-[10px] rounded-t transition-colors ${color}`}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* Actionable audit list */}
      <div className="rounded-xl border border-[#27272A] bg-[#141418] divide-y divide-[#22222B]">
        {audit.issues.map((issue) => (
          <div key={issue.id} className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              {issue.severity === "ok" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    issue.severity === "critical" ? "text-rose-400" : "text-amber-400"
                  }`}
                />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">
                  {issue.title}{" "}
                  <span className="text-[#8E8E9E] font-normal">· {issue.category}</span>
                </p>
                <p className="text-xs text-[#9A9AA6] mt-0.5 leading-relaxed">{issue.detail}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {issue.timeSec !== undefined && (
                <button
                  type="button"
                  onClick={() => onCloseModalAndJump(issue.timeSec!, issue.sceneId)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#1F1F29] hover:bg-[#2B2B38] text-[11px] font-medium text-[#D4D4D8] flex items-center gap-1"
                >
                  <Play className="w-3 h-3" />
                  Aller à {formatRulerTime(issue.timeSec)}
                </button>
              )}
              {issue.fixAction && (
                <button
                  type="button"
                  onClick={() => applyFix(issue.fixAction)}
                  className="px-3 py-1.5 rounded-lg bg-[#2A2344] hover:bg-[#3A2F60] text-[11px] font-semibold text-[#DDD6FE] flex items-center gap-1 whitespace-nowrap"
                >
                  <Wrench className="w-3 h-3" />
                  {issue.fixLabel || "Corriger"}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface ShortClip {
  shortTitle: string;
  hookLine: string;
  startSceneIndex: number;
  endSceneIndex: number;
  whyViral: string;
  hashtags: string[];
}

interface VidiqShortsViewProps {
  onRecordRecent: (label: string) => void;
  onCloseModalAndJump: (timeSec: number, sceneId?: string) => void;
}

export const VidiqShortsView: React.FC<VidiqShortsViewProps> = ({
  onRecordRecent,
  onCloseModalAndJump,
}) => {
  const { project, dispatch, showToast } = useEditor();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clips, setClips] = useState<ShortClip[]>([]);

  const handleExtract = async () => {
    if (project.scenes.length === 0) {
      setError("Ajoutez des scènes à votre projet avant d'extraire des Shorts.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/vidiq/shorts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: project.projectName,
          scenes: project.scenes.map((s) => ({
            chapter: s.chapter,
            startTime: s.startTime,
            duration: s.duration,
            narration: s.narration,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "Impossible d'extraire les Shorts.");
        return;
      }
      setClips(Array.isArray(data.clips) ? data.clips : []);
      onRecordRecent(`Shorts : ${project.projectName}`);
      showToast("3 extraits Shorts identifiés !");
    } catch {
      setError("Erreur réseau. Vérifiez la connexion au serveur.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-5 sm:px-8 py-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Extracteur de Shorts (9:16)</h2>
          <p className="text-xs sm:text-sm text-[#9A9AA6] mt-1">
            Repère automatiquement les 3 meilleurs moments de 25 à 60s dans votre montage long pour créer des Shorts, Reels ou TikTok.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExtract}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 disabled:opacity-55 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Scissors className="w-3.5 h-3.5" />}
          Repérer les meilleurs extraits
        </button>
      </div>

      {error && (
        <p className="text-xs text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg px-3.5 py-2.5">
          {error}
        </p>
      )}

      {clips.length === 0 && !loading && (
        <div className="p-8 rounded-xl border border-dashed border-[#2C2C38] bg-[#131318] max-w-3xl space-y-2">
          <p className="text-sm font-semibold text-white">Multipliez vos vues sans refaire un montage</p>
          <p className="text-xs text-[#9A9AA6] leading-relaxed">
            L&apos;IA lit la narration de chacune de vos {project.scenes.length} scènes pour isoler 3 passages autonomes à fort impact émotionnel avec texte d&apos;accroche et hashtags.
          </p>
        </div>
      )}

      {clips.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {clips.map((clip, idx) => {
            const startIdx = Math.max(0, Math.min(project.scenes.length - 1, (clip.startSceneIndex || 1) - 1));
            const endIdx = Math.max(startIdx, Math.min(project.scenes.length - 1, (clip.endSceneIndex || startIdx + 1) - 1));
            const startSc = project.scenes[startIdx];
            const endSc = project.scenes[endIdx];
            const startSec = startSc?.startTime || 0;
            const durSec = endSc ? Math.round(endSc.startTime + endSc.duration - startSec) : 0;
            return (
              <article
                key={`${clip.shortTitle}-${idx}`}
                className="p-4 rounded-xl border border-[#27272A] bg-[#141418] flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] text-[#8E8E9E] tabular-nums">
                    <span>Scènes {startIdx + 1}–{endIdx + 1}</span>
                    <span>{formatRulerTime(startSec)} · {durSec}s</span>
                  </div>
                  <h3 className="text-sm font-semibold text-white leading-snug">{clip.shortTitle}</h3>
                  <div className="p-2.5 rounded-lg bg-[#0E0E12] border border-[#24242F]">
                    <p className="text-[10px] text-[#8E8E9E]">Accroche écran (0–2s)</p>
                    <p className="text-xs font-bold text-[#FACC15] mt-0.5">{clip.hookLine}</p>
                  </div>
                  <p className="text-xs text-[#B4B4C2] leading-relaxed">{clip.whyViral}</p>
                  <p className="text-[11px] text-[#9A9AA6]">
                    {(clip.hashtags || []).map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#22222B]">
                  <button
                    type="button"
                    onClick={() => {
                      const caption = `${clip.shortTitle}\n\n${clip.hookLine}\n\n${(clip.hashtags || [])
                        .map((h) => (h.startsWith("#") ? h : `#${h}`))
                        .join(" ")}`;
                      navigator.clipboard.writeText(caption).catch(() => {});
                      showToast("Légende & hashtags copiés");
                    }}
                    className="py-1.5 rounded-lg bg-[#1F1F29] hover:bg-[#2A2A38] text-[11px] font-medium text-[#E4E4E7] flex items-center justify-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    Copier
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      dispatch({ type: "SET_ASPECT_RATIO", ratio: "9:16" });
                      onCloseModalAndJump(startSec, startSc?.id);
                      showToast("Format 9:16 activé sur le début de l'extrait");
                    }}
                    className="py-1.5 rounded-lg bg-[#2A2344] hover:bg-[#3A2F60] text-[11px] font-semibold text-[#DDD6FE] flex items-center justify-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    Voir en 9:16
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
