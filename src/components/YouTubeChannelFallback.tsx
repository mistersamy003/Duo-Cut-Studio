import React, { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Trash2, Youtube } from "lucide-react";
import {
  clearSavedYouTubeChannel,
  loadSavedYouTubeChannel,
  saveYouTubeChannelFallback,
  subscribeSavedYouTubeChannel,
  type SavedYouTubeChannel,
} from "../lib/youtubeChannel";
import { useEditor } from "../store/useEditorStore";

interface YouTubeChannelFallbackProps {
  compact?: boolean;
}

export const YouTubeChannelFallback: React.FC<YouTubeChannelFallbackProps> = ({ compact }) => {
  const { dispatch, showToast } = useEditor();
  const [saved, setSaved] = useState<SavedYouTubeChannel | null>(() => loadSavedYouTubeChannel());
  const [input, setInput] = useState(() => loadSavedYouTubeChannel()?.raw || "");

  useEffect(() => {
    return subscribeSavedYouTubeChannel((ch) => {
      setSaved(ch);
      if (ch) setInput(ch.raw);
    });
  }, []);

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    const res = saveYouTubeChannelFallback(input);
    if (!res) {
      showToast("Entrez un @nomdechaine, un ID UC... ou le lien de votre chaîne.");
      return;
    }
    setSaved(res);
    setInput(res.display);
    dispatch({
      type: "UPDATE_CTA_SETTINGS",
      patch: { channelHandle: res.display },
    });
    showToast(`Chaîne enregistrée : ${res.display}`);
  };

  const handleClear = () => {
    clearSavedYouTubeChannel();
    setSaved(null);
    setInput("");
    showToast("Chaîne de secours retirée");
  };

  return (
    <div className={compact ? "space-y-2" : "px-2 space-y-2.5"}>
      <form onSubmit={handleSave} className="flex items-center gap-1.5">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="@votrechaine ou ID UC..."
          className="flex-1 min-w-0 bg-[#111115] border border-[#2C2C35] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#7C5CFF]"
        />
        <button
          type="submit"
          className="px-3 py-1.5 rounded-lg bg-[#23232F] hover:bg-[#7C5CFF] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          Enregistrer
        </button>
      </form>

      {saved ? (
        <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{saved.display}</p>
              <p className="text-[10px] text-emerald-200/80 truncate">
                {saved.kind === "id" ? "Identifiant chaîne (secours)" : "Nom de chaîne (secours)"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <a
              href={saved.studioUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Ouvrir YouTube Studio"
              className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-white"
            >
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={handleClear}
              title="Retirer"
              className="p-1.5 rounded text-[#A1A1AA] hover:text-rose-400 hover:bg-white/10"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      ) : (
        <p className="text-[10.5px] text-[#9A9AA6] leading-snug flex items-start gap-1.5">
          <Youtube className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
          <span>
            Option secours : collez votre <strong>@nom</strong>, votre <strong>ID (UC...)</strong> ou l&apos;URL de la chaîne pour la lier au logiciel sans connexion Google.
          </span>
        </p>
      )}
    </div>
  );
};
