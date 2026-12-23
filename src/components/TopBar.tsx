import React, { useState } from "react";
import {
  Download,
  Film,
  Redo2,
  RotateCcw,
  Undo2,
  Wand2,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import { formatRulerTime } from "../engine/canvasRenderer";

export const TopBar: React.FC = () => {
  const {
    project,
    totalDuration,
    canUndo,
    canRedo,
    undo,
    redo,
    dispatch,
    setAutoModalOpen,
    setExportModalOpen,
    showToast,
  } = useEditor();

  const [editingName, setEditingName] = useState(false);

  return (
    <header className="h-14 shrink-0 bg-[#141418] border-b border-[#27272A] px-4 flex items-center justify-between gap-4 select-none">
      {/* Left: Brand mark & editable project title */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-md bg-gradient-to-br from-[#7C5CFF] to-[#3B82F6] flex items-center justify-center">
            <Film className="w-4 h-4 text-white" />
          </div>
          <span className="font-display font-bold text-[15px] tracking-tight text-white whitespace-nowrap">
            Duo Cut Studio
          </span>
        </div>

        <span className="text-[#3F3F46] hidden sm:inline" aria-hidden="true">
          /
        </span>

        {editingName ? (
          <input
            type="text"
            value={project.projectName}
            autoFocus
            onChange={(e) => dispatch({ type: "SET_PROJECT_NAME", name: e.target.value })}
            onBlur={() => setEditingName(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "Escape") setEditingName(false);
            }}
            className="bg-[#202026] border border-[#7C5CFF] rounded px-2 py-1 text-sm text-white outline-none w-56 max-w-[260px]"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditingName(true)}
            title="Renommer le projet"
            className="hidden sm:block text-sm font-medium text-[#E4E4E7] hover:text-white truncate max-w-[220px] px-1.5 py-1 rounded hover:bg-[#202026] transition-colors text-left"
          >
            {project.projectName}
          </button>
        )}

        <div className="hidden lg:flex items-center gap-1.5 text-xs text-[#9A9AA6] pl-2 font-mono-time whitespace-nowrap">
          <span>{project.scenes.length} scènes</span>
          <span aria-hidden="true">·</span>
          <span>{formatRulerTime(totalDuration)}</span>
        </div>
      </div>

      {/* Center: Primary AI Automation Action & Resolution Switcher */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={() => setAutoModalOpen(true)}
          className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 active:scale-[0.99] transition-all whitespace-nowrap shrink-0"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Générer avec l&apos;IA (Auto-Vidéo 5+ min)</span>
          <span className="md:hidden">Auto-Vidéo IA</span>
        </button>

        <div
          className="hidden sm:flex items-center bg-[#0F0F12] border border-[#27272A] rounded-lg p-0.5"
          role="group"
          aria-label="Format vidéo"
        >
          <button
            type="button"
            onClick={() => dispatch({ type: "SET_ASPECT_RATIO", ratio: "16:9" })}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              project.aspectRatio === "16:9"
                ? "bg-[#24242B] text-white"
                : "text-[#9A9AA6] hover:text-white"
            }`}
          >
            1080p 16:9
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: "SET_ASPECT_RATIO", ratio: "9:16" })}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              project.aspectRatio === "9:16"
                ? "bg-[#24242B] text-white"
                : "text-[#9A9AA6] hover:text-white"
            }`}
          >
            9:16
          </button>
        </div>
      </div>

      {/* Right: Undo/Redo, Reset & Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          title="Annuler (Ctrl+Z)"
          aria-label="Annuler"
          className="p-2 rounded-lg text-[#9A9AA6] hover:text-white hover:bg-[#202026] disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          title="Rétablir (Ctrl+Y)"
          aria-label="Rétablir"
          className="p-2 rounded-lg text-[#9A9AA6] hover:text-white hover:bg-[#202026] disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
        >
          <Redo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            dispatch({ type: "RESET_DEMO_PROJECT" });
            showToast("Projet de démonstration Atlantide rechargé");
          }}
          title="Recharger le projet démo Atlantide"
          aria-label="Recharger le projet démo"
          className="hidden xl:flex p-2 rounded-lg text-[#9A9AA6] hover:text-white hover:bg-[#202026] transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setExportModalOpen(true)}
          className="ml-1 flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#F4F4F6] text-[#0F0F12] hover:bg-white transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Exporter</span>
        </button>
      </div>
    </header>
  );
};
