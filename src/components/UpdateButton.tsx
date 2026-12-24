import React, { useEffect, useState } from "react";

export const UpdateButton: React.FC = () => {
  const bridge = (window as any).duocut;
  const [state, setState] = useState<{ status: string; value?: string } | null>(null);
  useEffect(() => bridge?.onUpdate(setState), []);
  if (!state) return null;
  const { status, value } = state;
  return (
    <button type="button" disabled={status === "progress"}
      onClick={() => {
        if ((window as any).duocutBusy || document.querySelector('[data-agent="exporting"]'))
          return setState({ status: "busy", value });
        bridge.startUpdate();
      }}
      className="shrink-0 whitespace-nowrap rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white">
      {status === "progress" ? `Téléchargement ${value} %` : status === "busy" ? "Attendez la fin du travail" : status === "error" ? "Échec, réessayer" : `Mise à jour ${value || ""}`}
    </button>
  );
};
