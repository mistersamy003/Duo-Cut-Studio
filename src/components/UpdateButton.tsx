import React, { useEffect, useState } from "react";
import { Download, ExternalLink, RefreshCw, X } from "lucide-react";

export interface UpdateState {
  status: string;
  value?: string;
}

const RELEASES_URL = "https://github.com/mistersamy003/Duo-Cut-Studio/releases/latest";

function useDesktopUpdateState() {
  const bridge = (window as any).duocut;
  const [state, setState] = useState<UpdateState>({ status: "idle", value: "" });

  useEffect(() => {
    if (!bridge) return undefined;
    let active = true;
    bridge.getUpdateState?.().then((initial: UpdateState | undefined) => {
      if (active && initial?.status) setState(initial);
    }).catch(() => {});
    const unsub = bridge.onUpdate?.((next: UpdateState) => {
      if (active && next?.status) setState(next);
    });
    return () => {
      active = false;
      if (typeof unsub === "function") unsub();
    };
  }, [bridge]);

  const openReleases = () => {
    if (bridge?.openReleases) {
      bridge.openReleases();
    } else {
      window.open(RELEASES_URL, "_blank", "noopener,noreferrer");
    }
  };

  const triggerAction = () => {
    if (!bridge) return;
    if ((window as any).duocutBusy || document.querySelector('[data-agent="exporting"]')) {
      setState((prev) => ({ status: "busy", value: prev.value }));
      return;
    }
    if (state.status === "downloaded") {
      bridge.installUpdate?.();
      return;
    }
    if (state.status === "available" || state.status === "busy") {
      bridge.startUpdate?.();
      return;
    }
    setState({ status: "checking", value: "" });
    bridge.checkUpdate?.();
  };

  return { bridge, state, triggerAction, openReleases };
}

/** Control button displayed exclusively inside Paramètres → Mises à jour */
export const UpdateButton: React.FC = () => {
  const { bridge, state, triggerAction, openReleases } = useDesktopUpdateState();
  if (!bridge) return null;

  const { status, value } = state;
  const pct = status === "progress" ? Math.max(0, Math.min(100, Number(value) || 0)) : 0;

  const label =
    {
      idle: "Rechercher une mise à jour",
      checking: "Recherche…",
      none: "À jour ✓",
      busy: "Attendez la fin du travail",
      progress: `Téléchargement ${pct} %`,
      downloaded: "Redémarrer et installer",
      error: "Échec, réessayer",
      available: value ? `Installer v${value}` : "Installer la mise à jour",
    }[status] ?? "Rechercher une mise à jour";

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={status === "progress" || status === "checking"}
        onClick={triggerAction}
        className="w-full whitespace-nowrap rounded-lg bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 disabled:opacity-70 px-3 py-2 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 shrink-0 ${
            status === "checking" || status === "progress"
              ? "animate-spin"
              : status === "available"
                ? "animate-pulse"
                : ""
          }`}
        />
        <span>{label}</span>
      </button>

      {status === "progress" && (
        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#7C5CFF] to-[#38BDF8] transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      {status === "downloaded" && (
        <p className="text-[11px] text-emerald-300 leading-snug">
          Mise à jour prête. L’installateur va s’ouvrir automatiquement…
        </p>
      )}

      {status === "error" && (
        <div className="space-y-1.5 rounded-lg bg-rose-500/10 border border-rose-500/25 p-2">
          <p className="text-[10px] text-rose-200 leading-snug break-words">
            {value || "La mise à jour automatique n’a pas pu aboutir."}
          </p>
          <button
            type="button"
            onClick={openReleases}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A78BFA] hover:text-white transition-colors"
          >
            <ExternalLink className="w-3 h-3 shrink-0" />
            Télécharger sur GitHub
          </button>
        </div>
      )}
    </div>
  );
};

/** Non-intrusive notification banner shown when a desktop update is available */
export const UpdateNotification: React.FC = () => {
  const { bridge, state, triggerAction, openReleases } = useDesktopUpdateState();
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);

  if (!bridge) return null;
  const { status, value } = state;
  const visibleStatuses = ["available", "progress", "downloaded"];
  if (!visibleStatuses.includes(status)) return null;
  if (status === "available" && dismissedVersion && dismissedVersion === (value || "new")) {
    return null;
  }

  const pct = status === "progress" ? Math.max(0, Math.min(100, Number(value) || 0)) : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-16 right-4 z-50 w-[300px] max-w-[calc(100vw-2rem)] rounded-xl bg-[#181820]/95 backdrop-blur-md border border-[#7C5CFF]/60 shadow-2xl p-3 text-white space-y-2"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#7C5CFF]/20 text-[#A78BFA] flex items-center justify-center shrink-0">
            <Download className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">
              {status === "available" && (value ? `Mise à jour v${value} disponible` : "Nouvelle mise à jour")}
              {status === "progress" && `Téléchargement : ${pct} %`}
              {status === "downloaded" && "Mise à jour prête à installer"}
            </p>
            <p className="text-[10px] text-[#A1A1AA] truncate">
              {status === "available" && "Disponible aussi dans Paramètres"}
              {status === "progress" && "Ne fermez pas l'application"}
              {status === "downloaded" && "Redémarrage imminent…"}
            </p>
          </div>
        </div>
        {status === "available" && (
          <button
            type="button"
            onClick={() => setDismissedVersion(value || "new")}
            aria-label="Fermer la notification"
            className="p-1 rounded text-[#8E8E9E] hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {status === "progress" && (
        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#7C5CFF] to-[#38BDF8] transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      {status === "available" && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={triggerAction}
            className="flex-1 py-1.5 px-2.5 rounded-lg bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 text-[11px] font-semibold text-white whitespace-nowrap"
          >
            Mettre à jour
          </button>
          <button
            type="button"
            onClick={openReleases}
            className="py-1.5 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-[#D4D4D8] whitespace-nowrap"
            title="Télécharger manuellement sur GitHub"
          >
            GitHub
          </button>
        </div>
      )}

      {status === "downloaded" && (
        <button
          type="button"
          onClick={triggerAction}
          className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-semibold text-white whitespace-nowrap"
        >
          Redémarrer et installer
        </button>
      )}
    </div>
  );
};
