import React, { useEffect, useState } from "react";
import { Trash2, X } from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import { listProjects, type ProjectMeta } from "../lib/projectStore";
import type { AspectRatio } from "../types/editor";

export const ProjectsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { projectId, openProject, createProject, removeProject, showToast } = useEditor();
  const [items, setItems] = useState<ProjectMeta[]>([]);
  const [name, setName] = useState("");
  const [ratio, setRatio] = useState<AspectRatio>("9:16");
  const [confirmId, setConfirmId] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = () => listProjects().then(setItems).catch(() => showToast("Stockage des projets inaccessible"));
  useEffect(() => { refresh(); }, []);

  const act = async (job: () => Promise<void>, close = true) => {
    setBusy(true);
    try {
      await job();
      if (close) onClose(); else await refresh();
    } catch {
      showToast("Action impossible : stockage plein ou bloqué. Le projet ouvert est conservé.");
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Projets">
      <div className="w-full max-w-lg max-h-[85dvh] flex flex-col rounded-xl bg-[#141418] border border-[#27272A] p-4 gap-3 text-sm">
        <div className="flex justify-between items-center">
          <h2 className="font-bold text-white">Projets</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="p-1"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom du nouveau projet"
            className="flex-1 min-w-0 bg-[#202026] border border-[#2F2F3B] rounded-lg px-3 py-2 outline-none focus:border-[#7C5CFF]" />
          <select value={ratio} onChange={(e) => setRatio(e.target.value as AspectRatio)} aria-label="Format"
            className="bg-[#202026] border border-[#2F2F3B] rounded-lg px-2">
            <option>9:16</option><option>16:9</option>
          </select>
          <button type="button" disabled={busy} onClick={() => act(() => createProject(name.trim() || "Nouveau projet", ratio))}
            className="px-3 rounded-lg font-semibold bg-[#7C5CFF] text-white disabled:opacity-50">Créer</button>
        </div>
        <h3 className="text-xs text-[#9A9AA6]">Projets récents</h3>
        <ul className="overflow-y-auto space-y-1">
          {items.map((p) => (
            <li key={p.id} className="flex items-center gap-2">
              <button type="button" disabled={busy} onClick={() => act(() => openProject(p.id))}
                className={`flex-1 min-w-0 text-left rounded-lg px-3 py-2 bg-[#202028] hover:bg-[#2A2A35] border ${p.id === projectId ? "border-[#7C5CFF]" : "border-transparent"}`}>
                <span className="block truncate text-white">{p.name}</span>
                <span className="text-xs text-[#9A9AA6]">{p.aspectRatio} · {p.scenes} scènes · {new Date(p.updatedAt).toLocaleString("fr-FR")}</span>
              </button>
              {p.id !== projectId && (
                <button type="button" disabled={busy} aria-label={`Supprimer ${p.name}`}
                  onClick={() => (confirmId === p.id ? act(() => removeProject(p.id), false) : setConfirmId(p.id))}
                  className="p-2 text-xs text-[#F87171]">
                  {confirmId === p.id ? "Confirmer ?" : <Trash2 className="w-4 h-4" />}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
