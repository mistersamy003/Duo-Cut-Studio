import React, { useMemo, useRef, useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { useEditor } from "../../store/useEditorStore";
import { analyzeProjectForVidiq } from "../../engine/vidiqAudit";
import type { VidiqSavedIdea } from "../../lib/vidiqStore";

interface DailyIdea {
  title: string;
  hook: string;
  format: string;
  pillar: string;
  whyNow: string;
  potential: string;
  suggestedDurationMin: number;
}

interface TrendItem {
  topic: string;
  angle: string;
  urgency: string;
}

interface IdeasResult {
  ideas: DailyIdea[];
  trends: TrendItem[];
  contentGaps: string[];
}

interface VidiqFeedViewProps {
  niche: string;
  savedIdeas: VidiqSavedIdea[];
  onToggleSaveIdea: (idea: DailyIdea) => void;
  onDeleteSavedIdea: (id: string) => void;
  onRecordRecent: (label: string) => void;
  onSendToAutoVideo: (topic: string) => void;
}

export const VidiqFeedView: React.FC<VidiqFeedViewProps> = ({
  niche,
  savedIdeas,
  onToggleSaveIdea,
  onDeleteSavedIdea,
  onRecordRecent,
  onSendToAutoVideo,
}) => {
  const { project } = useEditor();
  const [focus, setFocus] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<IdeasResult | null>(null);

  const handleFetch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/vidiq/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          niche,
          channelName: project.ctaSettings?.channelName || "",
          currentTitle: project.projectName,
          focus: focus.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.message || "Impossible de générer les idées du jour.");
        return;
      }
      setData(json as IdeasResult);
      onRecordRecent(`Idées du jour : ${focus.trim() || niche}`);
    } catch {
      setError("Erreur réseau. Vérifiez la connexion au serveur.");
    } finally {
      setLoading(false);
    }
  };

  const isSaved = (title: string) => savedIdeas.some((s) => s.title === title);

  return (
    <div className="h-full overflow-y-auto px-5 sm:px-8 py-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Fil d&apos;actu · Idées du jour</h2>
          <p className="text-xs sm:text-sm text-[#9A9AA6] mt-1">
            Sujets personnalisés pour <span className="text-[#D4D4D8]">{niche}</span>, tendances et angles sous-exploités.
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleFetch()}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 disabled:opacity-55 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          {data ? "Actualiser les idées" : "Générer 6 idées"}
        </button>
      </div>

      <form onSubmit={handleFetch} className="flex gap-2 max-w-2xl">
        <input
          type="text"
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
          placeholder="Orientation optionnelle (ex : scientifiques chrétiens, énigmes antiques, Shorts…)"
          className="flex-1 bg-[#141418] border border-[#2C2C38] rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-[#71717A] outline-none focus:border-[#3B82F6]"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-[#1E1E28] hover:bg-[#2A2A38] border border-[#2F2F3C] text-xs font-medium text-white whitespace-nowrap shrink-0"
        >
          Cibler
        </button>
      </form>

      {error && (
        <p className="text-xs text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg px-3.5 py-2.5 max-w-2xl">
          {error}
        </p>
      )}

      {!data && !loading && (
        <div className="p-8 rounded-xl border border-dashed border-[#2C2C38] bg-[#131318] max-w-3xl space-y-2">
          <p className="text-sm font-semibold text-white">Votre veille éditoriale est prête</p>
          <p className="text-xs text-[#9A9AA6] leading-relaxed">
            Cliquez sur <strong className="text-white">Générer 6 idées</strong> pour recevoir des concepts prêts à tourner avec leur accroche d&apos;ouverture, format recommandé et potentiel éditorial.
          </p>
        </div>
      )}

      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {data.ideas.map((idea, idx) => {
              const saved = isSaved(idea.title);
              return (
                <article
                  key={`${idea.title}-${idx}`}
                  className="p-4 rounded-xl border border-[#27272A] bg-[#141418] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#8E8E9E]">
                      <span>{idea.format} · {idea.pillar}</span>
                      <span className="tabular-nums">{idea.suggestedDurationMin} min</span>
                    </div>
                    <h3 className="text-sm font-semibold text-white leading-snug">{idea.title}</h3>
                    <p className="text-xs text-[#B4B4C2] leading-relaxed">
                      « {idea.hook} »
                    </p>
                    <p className="text-[11px] text-[#8E8E9E]">{idea.whyNow}</p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#22222B]">
                    <span className={`text-[11px] font-semibold ${idea.potential === "Très fort" ? "text-emerald-400" : "text-sky-400"}`}>
                      Potentiel {idea.potential.toLowerCase()}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleSaveIdea(idea)}
                        title={saved ? "Retirer des favoris" : "Sauvegarder l'idée"}
                        className="p-1.5 rounded-lg bg-[#1F1F29] hover:bg-[#2A2A38] text-[#C4C4D0]"
                      >
                        {saved ? <BookmarkCheck className="w-3.5 h-3.5 text-[#60A5FA]" /> : <Bookmark className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSendToAutoVideo(idea.title)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#2A2344] hover:bg-[#3A2F60] text-[11px] font-medium text-[#DDD6FE] inline-flex items-center gap-1"
                      >
                        <Wand2 className="w-3 h-3" />
                        Lancer
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418] space-y-2.5">
              <h3 className="text-xs font-semibold text-white">Tendances à surveiller</h3>
              <div className="divide-y divide-[#22222B]">
                {data.trends.map((t, idx) => (
                  <div key={idx} className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-white">{t.topic}</p>
                      <p className="text-[11px] text-[#8E8E9E]">{t.angle}</p>
                    </div>
                    <span className="text-[11px] font-medium text-[#FBBF24] shrink-0">{t.urgency}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418] space-y-2.5">
              <h3 className="text-xs font-semibold text-white">Opportunités sous-exploitées</h3>
              <ul className="space-y-2 text-xs text-[#C4C4D0] list-disc pl-4">
                {data.contentGaps.map((g, idx) => (
                  <li key={idx}>{g}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Saved ideas bank */}
      {savedIdeas.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-[#22222B]">
          <h3 className="text-xs font-semibold text-white">Idées sauvegardées ({savedIdeas.length})</h3>
          <div className="rounded-xl border border-[#27272A] bg-[#141418] divide-y divide-[#22222B]">
            {savedIdeas.map((s) => (
              <div key={s.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{s.title}</p>
                  <p className="text-[11px] text-[#8E8E9E] truncate">{s.format} · {s.pillar}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSendToAutoVideo(s.title)}
                    className="px-2.5 py-1 rounded-md bg-[#2A2344] hover:bg-[#3A2F60] text-[11px] font-medium text-[#DDD6FE]"
                  >
                    Créer
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedIdea(s.id)}
                    aria-label="Supprimer l'idée"
                    className="p-1.5 rounded-md text-[#8E8E9E] hover:text-rose-400 hover:bg-[#22222C]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface ChatMsg {
  role: "user" | "assistant";
  text: string;
  actionItems?: string[];
  followUps?: string[];
}

interface VidiqCoachViewProps {
  niche: string;
  onRecordRecent: (label: string) => void;
}

const STARTER_PROMPTS = [
  "Critique mon accroche des 30 premières secondes",
  "Comment améliorer la rétention sur ce montage ?",
  "Propose 3 angles viraux pour ma miniature",
  "Quel titre fonctionne le mieux pour ce sujet ?",
];

export const VidiqCoachView: React.FC<VidiqCoachViewProps> = ({ niche, onRecordRecent }) => {
  const { project, totalDuration, thumbnailPreviewUrl } = useEditor();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const audit = useMemo(
    () => analyzeProjectForVidiq(project, { hasThumbnail: Boolean(thumbnailPreviewUrl) }),
    [project, thumbnailPreviewUrl]
  );

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || loading) return;
    setInput("");
    setError(null);
    const nextMessages: ChatMsg[] = [...messages, { role: "user", text: content }];
    setMessages(nextMessages);
    setLoading(true);
    try {
      const context = [
        `Titre projet : ${project.projectName}`,
        `Niche : ${niche}`,
        `Format : ${project.aspectRatio} | Durée : ${Math.round(totalDuration)}s | Scènes : ${project.scenes.length}`,
        `Score Montage/Rétention : ${audit.editingScore}/100 | Durée moy. scène : ${audit.avgSceneDuration.toFixed(1)}s`,
        `Scènes longues (>7,5s) : ${audit.longScenes.length} | SFX : ${audit.sfxCount} | CTA : ${audit.ctaCount}`,
        `Miniature attachée : ${thumbnailPreviewUrl ? "Oui" : "Non"}`,
        `Accroche (3 premières scènes) : ${project.scenes.slice(0, 3).map((s) => s.narration).join(" ").slice(0, 600)}`,
      ].join("\n");

      const res = await fetch("/api/vidiq/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          context,
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.message || "Le coach n'a pas répondu.");
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: String(json.reply || ""),
          actionItems: Array.isArray(json.actionItems) ? json.actionItems : [],
          followUps: Array.isArray(json.followUps) ? json.followUps : [],
        },
      ]);
      onRecordRecent(`Coach : ${content.slice(0, 40)}`);
      window.setTimeout(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
      }, 60);
    } catch {
      setError("Erreur réseau. Vérifiez la connexion au serveur.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8 py-6 space-y-5">
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto pt-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Coach YouTube & Montage
              </h2>
              <p className="text-xs sm:text-sm text-[#9A9AA6]">
                Je connais votre projet actif (« {project.projectName} » · {project.scenes.length} scènes · {Math.round(totalDuration)}s). Posez-moi une question stratégique.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {STARTER_PROMPTS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => sendMessage(sp)}
                  className="text-left p-3.5 rounded-xl bg-[#141418] hover:bg-[#1D1D26] border border-[#27272A] hover:border-[#3A3A4A] text-xs font-medium text-[#E4E4E7] transition-colors"
                >
                  {sp}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-4">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed space-y-2.5 ${
                    m.role === "user"
                      ? "bg-[#26233E] text-white border border-[#3E376E]"
                      : "bg-[#141418] text-[#E4E4E7] border border-[#27272A]"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.text}</p>
                  {m.actionItems && m.actionItems.length > 0 && (
                    <div className="pt-2 border-t border-[#262632] space-y-1">
                      <p className="text-[11px] font-semibold text-[#A78BFA]">Actions immédiates</p>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#D4D4D8]">
                        {m.actionItems.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {m.followUps && m.followUps.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {m.followUps.map((f, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => sendMessage(f)}
                          className="px-2.5 py-1 rounded-lg bg-[#1F1F29] hover:bg-[#2A2A38] border border-[#2F2F3C] text-[11px] text-[#C4C4D0]"
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-xs text-[#9A9AA6]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7C5CFF]" />
                Analyse de votre projet…
              </div>
            )}
          </div>
        )}
        {error && (
          <p className="max-w-3xl mx-auto text-xs text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg px-3.5 py-2">
            {error}
          </p>
        )}
      </div>

      <div className="shrink-0 px-4 sm:px-8 pb-5 pt-3 border-t border-[#202028] bg-[#111115]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="max-w-3xl mx-auto flex items-center gap-2 rounded-2xl bg-[#1A1A22] border border-[#2D2D39] px-3.5 py-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Demandez un conseil sur le titre, le rythme, le hook ou la miniature…"
            className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-[#7F7F8E] outline-none py-1"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 disabled:opacity-45 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            Envoyer
          </button>
        </form>
      </div>
    </div>
  );
};
