import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

export const UpdateButton: React.FC = () => {
  const bridge = (window as any).duocut;
  const [state, setState] = useState<{ status: string; value?: string } | null>(null);
  useEffect(() => bridge?.onUpdate(setState), []);
  if (!bridge) return null;
  const { status, value } = state || { status: "idle", value: "" };
  return (
    <button type="button" disabled={status === "progress" || status === "checking"}
      onClick={() => {
        if ((window as any).duocutBusy || document.querySelector('[data-agent="exporting"]'))
          return setState({ status: "busy", value });
        if (status !== "available" && status !== "busy") {
          setState({ status: "checking" });
          return bridge.checkUpdate();
        }
        bridge.startUpdate();
      }}
      className="shrink-0 whitespace-nowrap rounded-lg bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] px-3 py-2 text-xs font-semibold text-white inline-flex items-center gap-1.5">
      <RefreshCw className={`w-3.5 h-3.5 ${status === "checking" || status === "progress" ? "animate-spin" : status === "available" ? "animate-pulse" : "spin-once"}`} />
      {{ idle: "Rechercher MAJ", checking: "Recherche…", none: "À jour ✓", busy: "Attendez la fin du travail",
        progress: `Téléchargement ${value} %`, error: "Échec, réessayer", available: `Installer ${value}` }[status]}
    </button>
  );
};
