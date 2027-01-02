import React, { useState } from "react";
import { Copy, Loader2, Search, Sparkles, Wand2 } from "lucide-react";
import { useEditor } from "../../store/useEditorStore";

interface KeywordEntry {
  term: string;
  intent: string;
  demandLevel: "Forte" | "Moyenne" | "Niche";
  competitionLevel: "Faible" | "Modérée" | "Élevée";
  opportunity: "Excellente" | "Bonne" | "Saturée";
  sampleTitle: string;
}

interface KeywordResult {
  query: string;
  summary: string;
  keywords: KeywordEntry[];
  angles: string[];
  questionsAsked: string[];
}

interface VidiqKeywordsViewProps {
  niche: string;
  onRecordRecent: (label: string) => void;
  onSendToAutoVideo: (topic: string) => void;
}

export const VidiqKeywordsView: React.FC<VidiqKeywordsViewProps> = ({
  niche,
  onRecordRecent,
  onSendToAutoVideo,
}) => {
  const { project, showToast } = useEditor();
  const [query, setQuery] = useState(project.projectName);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<KeywordResult | null>(null);
  const [filterOpportunity, setFilterOpportunity] = useState<"all" | "Excellente" | "Bonne">("all");

  const handleSearch = async (e?: React.FormEvent, customQuery?: string) => {
    e?.preventDefault();
    const target = (customQuery ?? query).trim();
    if (!target) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/vidiq/keywords", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: target, niche }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "Impossible d'analyser ce mot-clé.");
        return;
      }
      setResult(data as KeywordResult);
      onRecordRecent(`Recherche : ${target}`);
    } catch {
      setError("Erreur réseau. Vérifiez la connexion au serveur.");
    } finally {
      setLoading(false);
    }
  };

  const visibleKeywords = (result?.keywords || []).filter(
    (k) => filterOpportunity === "all" || k.opportunity === filterOpportunity
  );

  const toneForOpp = (opp: string) => {
    if (opp === "Excellente") return "text-emerald-400";
    if (opp === "Bonne") return "text-sky-400";
    return "text-amber-400";
  };

  return (
    <div className="h-full overflow-y-auto px-5 sm:px-8 py-6 space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-white tracking-tight">Recherche de mots-clés</h2>
        <p className="text-xs sm:text-sm text-[#9A9AA6]">
          Explorez la longue traîne, l&apos;intention de recherche et les questions du public (estimations qualitatives IA).
        </p>
      </div>

      <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5 max-w-3xl">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#7F7F8E] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ex : mystères bibliques, Isaac Newton foi, documentaire histoire..."
            className="w-full bg-[#141418] border border-[#2C2C38] rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#71717A] outline-none focus:border-[#3B82F6]"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 disabled:opacity-55 text-xs font-semibold text-white flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          Analyser
        </button>
      </form>

      {error && (
        <p className="text-xs text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg px-3.5 py-2.5 max-w-3xl">
          {error}
        </p>
      )}

      {!result && !loading && (
        <div className="p-8 rounded-xl border border-dashed border-[#2C2C38] bg-[#131318] max-w-3xl space-y-3">
          <p className="text-sm font-semibold text-white">Prêt à trouver votre prochain sujet porteur</p>
          <p className="text-xs text-[#9A9AA6] leading-relaxed">
            Saisissez un thème pour obtenir 10 à 12 requêtes francophones classées par intention, demande, concurrence et potentiel éditorial, avec des idées de titres prêtes à lancer.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {["Isaac Newton et la Bible", "Mystères de l'archéologie", "Découvertes scientifiques oubliées"].map((seed) => (
              <button
                key={seed}
                type="button"
                onClick={() => {
                  setQuery(seed);
                  handleSearch(undefined, seed);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#1E1E28] hover:bg-[#2A2A38] border border-[#2F2F3C] text-xs text-[#D4D4D8]"
              >
                {seed}
              </button>
            ))}
          </div>
        </div>
      )}

      {result && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418] space-y-1.5">
            <p className="text-xs font-semibold text-white">Synthèse · {result.query}</p>
            <p className="text-xs text-[#B4B4C2] leading-relaxed">{result.summary}</p>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-white">
                Mots-clés connexes ({visibleKeywords.length})
              </h3>
              <div className="flex items-center gap-1 bg-[#141418] border border-[#27272A] rounded-lg p-0.5 text-[11px]">
                {(["all", "Excellente", "Bonne"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilterOpportunity(f)}
                    className={`px-2.5 py-1 rounded-md ${
                      filterOpportunity === f ? "bg-[#252532] text-white" : "text-[#9A9AA6] hover:text-white"
                    }`}
                  >
                    {f === "all" ? "Tous" : f}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#27272A] bg-[#141418] overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-[#24242C] text-[11px] text-[#8E8E9E] uppercase tracking-wider">
                    <th className="py-2.5 px-4 font-medium">Mot-clé</th>
                    <th className="py-2.5 px-3 font-medium">Intention</th>
                    <th className="py-2.5 px-3 font-medium">Demande</th>
                    <th className="py-2.5 px-3 font-medium">Concurrence</th>
                    <th className="py-2.5 px-3 font-medium">Opportunité</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202028] text-xs">
                  {visibleKeywords.map((kw, idx) => (
                    <tr key={`${kw.term}-${idx}`} className="hover:bg-[#1B1B24] transition-colors">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-white">{kw.term}</p>
                        <p className="text-[11px] text-[#8E8E9E] truncate max-w-[300px]">{kw.sampleTitle}</p>
                      </td>
                      <td className="py-2.5 px-3 text-[#B4B4C2]">{kw.intent}</td>
                      <td className="py-2.5 px-3 text-[#D4D4D8]">{kw.demandLevel}</td>
                      <td className="py-2.5 px-3 text-[#D4D4D8]">{kw.competitionLevel}</td>
                      <td className={`py-2.5 px-3 font-semibold ${toneForOpp(kw.opportunity)}`}>
                        {kw.opportunity}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(kw.term).catch(() => {});
                              showToast(`Mot-clé copié : ${kw.term}`);
                            }}
                            title="Copier le mot-clé"
                            className="p-1.5 rounded bg-[#22222E] hover:bg-[#2F2F3E] text-[#C4C4D0]"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSendToAutoVideo(kw.sampleTitle || kw.term)}
                            className="px-2.5 py-1.5 rounded bg-[#2A2344] hover:bg-[#3A2F60] text-[#DDD6FE] text-[11px] font-medium inline-flex items-center gap-1"
                          >
                            <Wand2 className="w-3 h-3" />
                            Créer
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418] space-y-2.5">
              <h3 className="text-xs font-semibold text-white">Angles différenciants</h3>
              <ul className="space-y-1.5 text-xs text-[#C4C4D0] list-disc pl-4">
                {result.angles.map((a, idx) => (
                  <li key={idx}>{a}</li>
                ))}
              </ul>
            </div>
            <div className="p-4 rounded-xl border border-[#27272A] bg-[#141418] space-y-2.5">
              <h3 className="text-xs font-semibold text-white">Questions fréquentes du public</h3>
              <div className="space-y-1.5">
                {result.questionsAsked.map((q, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onSendToAutoVideo(q)}
                    className="w-full text-left px-3 py-2 rounded-lg bg-[#1A1A22] hover:bg-[#242430] text-xs text-[#D4D4D8] flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{q}</span>
                    <span className="text-[11px] text-[#A78BFA] shrink-0">Lancer</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
