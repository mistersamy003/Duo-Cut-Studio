import React, { useState } from "react";
import {
  Download,
  Film,
  FolderOpen,
  Image as ImageIcon,
  PanelLeft,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
  Undo2,
  Wand2,
  Youtube,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import { formatRulerTime } from "../engine/canvasRenderer";
import { ProjectsModal } from "./ProjectsModal";
import { PWAInstallButton } from "./PWAInstallButton";

interface TopBarProps {
  activeDrawer: "none" | "left" | "inspector";
  onToggleLeft: () => void;
  onToggleInspector: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeDrawer,
  onToggleLeft,
  onToggleInspector,
}) => {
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
    setThumbnailModalOpen,
    setYoutubeModalOpen,
    openVidiq,
    showToast,
  } = useEditor();

  const [editingName, setEditingName] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);

  return (
    <header className="h-14 shrink-0 bg-[#141418] border-b border-[#27272A] px-2.5 sm:px-4 pt-[env(safe-area-inset-top)] flex items-center justify-between gap-2 select-none">
      {/* Left: Tablet drawer toggle + Brand mark + editable project title */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleLeft}
          title="Ouvrir les outils et médias"
          aria-label="Outils et médias"
          className={`lg:hidden p-2 rounded-lg transition-colors shrink-0 ${
            activeDrawer === "left"
              ? "bg-[#7C5CFF] text-white"
              : "bg-[#202028] text-[#E4E4E7] hover:bg-[#2A2A35]"
          }`}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-md bg-gradient-to-br from-[#7C5CFF] to-[#3B82F6] flex items-center justify-center">
            <Film className="w-4 h-4 text-white" />
          </div>
          <span className="hidden sm:inline font-display font-bold text-[15px] tracking-tight text-white whitespace-nowrap">
            Duo Cut Studio
          </span>
        </div>

        <button type="button" onClick={() => setProjectsOpen(true)} title="Nouveau projet ou projet récent" aria-label="Projets"
          className="flex p-2 rounded-lg bg-[#202028] hover:bg-[#2A2A35] text-[#E4E4E7] shrink-0">
          <FolderOpen className="w-4 h-4" />
        </button>
        {projectsOpen && <ProjectsModal onClose={() => setProjectsOpen(false)} />}

        <span className="text-[#3F3F46] hidden xl:inline" aria-hidden="true">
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
            className="bg-[#202026] border border-[#7C5CFF] rounded px-2 py-1 text-sm text-white outline-none w-48 max-w-[220px]"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditingName(true)}
            title="Renommer le projet"
            className="hidden xl:block text-sm font-medium text-[#E4E4E7] hover:text-white truncate max-w-[200px] px-1.5 py-1 rounded hover:bg-[#202026] transition-colors text-left"
          >
            {project.projectName}
          </button>
        )}

        <div className="hidden 2xl:flex items-center gap-1.5 text-xs text-[#9A9AA6] pl-1 font-mono-time whitespace-nowrap">
          <span>{project.scenes.length} scènes</span>
          <span aria-hidden="true">·</span>
          <span>{formatRulerTime(totalDuration)}</span>
        </div>
      </div>

      {/* Center: Primary AI Automation Action, Thumbnail & Resolution Switcher */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          data-agent="open-auto" onClick={() => setAutoModalOpen(true)}
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 active:scale-[0.99] transition-all whitespace-nowrap shrink-0"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Auto-Vidéo IA (5+ min)</span>
          <span className="hidden sm:inline lg:hidden">Auto IA</span>
        </button>

        <button
          type="button"
          onClick={() => setThumbnailModalOpen(true)}
          title="Générer une miniature YouTube"
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-medium text-[#E4E4E7] bg-[#202028] hover:bg-[#2A2A35] border border-[#2F2F3B] transition-colors whitespace-nowrap shrink-0"
        >
          <ImageIcon className="w-3.5 h-3.5 text-[#FACC15]" />
          <span className="hidden md:inline">Miniature</span>
        </button>

        <button
          type="button"
          onClick={() => openVidiq("thumbnails")}
          title="Ouvrir Croissance IQ (style VidIQ + Montage Pro)"
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-semibold text-[#BFDBFE] bg-[#172033] hover:bg-[#1F2C45] border border-[#2B4068] transition-colors whitespace-nowrap shrink-0"
        >
          <TrendingUp className="w-3.5 h-3.5 text-[#60A5FA]" />
          <span className="hidden md:inline">Croissance IQ</span>
        </button>

        <div
          className="hidden md:flex items-center bg-[#0F0F12] border border-[#27272A] rounded-lg p-0.5"
          role="group"
          aria-label="Format vidéo"
        >
          <button
            type="button"
            onClick={() => dispatch({ type: "SET_ASPECT_RATIO", ratio: "16:9" })}
            className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              project.aspectRatio === "16:9"
                ? "bg-[#24242B] text-white"
                : "text-[#9A9AA6] hover:text-white"
            }`}
          >
            16:9
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: "SET_ASPECT_RATIO", ratio: "9:16" })}
            className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              project.aspectRatio === "9:16"
                ? "bg-[#24242B] text-white"
                : "text-[#9A9AA6] hover:text-white"
            }`}
          >
            9:16
          </button>
        </div>
      </div>

      {/* Right: Undo/Redo, Inspector toggle (< lg), PWA Install, YouTube & Export */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          title="Annuler (Ctrl+Z)"
          aria-label="Annuler"
          className="hidden sm:flex p-2 rounded-lg text-[#9A9AA6] hover:text-white hover:bg-[#202026] disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          title="Rétablir (Ctrl+Y)"
          aria-label="Rétablir"
          className="hidden sm:flex p-2 rounded-lg text-[#9A9AA6] hover:text-white hover:bg-[#202026] disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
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
          className="hidden 2xl:flex p-2 rounded-lg text-[#9A9AA6] hover:text-white hover:bg-[#202026] transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <PWAInstallButton />

        <button
          type="button"
          onClick={onToggleInspector}
          title="Inspecteur de la scène"
          aria-label="Inspecteur"
          className={`lg:hidden p-2 rounded-lg transition-colors shrink-0 ${
            activeDrawer === "inspector"
              ? "bg-[#7C5CFF] text-white"
              : "bg-[#202028] text-[#E4E4E7] hover:bg-[#2A2A35]"
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>

        <button
          type="button"
          data-agent="open-youtube" onClick={() => setYoutubeModalOpen(true)}
          title="Publier sur YouTube"
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-semibold bg-[#DC2626] hover:bg-[#EF4444] text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Youtube className="w-3.5 h-3.5" />
          <span className="hidden md:inline">YouTube</span>
        </button>

        <button
          type="button"
          data-agent="open-export" onClick={() => setExportModalOpen(true)}
          title="Exporter la vidéo"
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-semibold bg-[#F4F4F6] text-[#0F0F12] hover:bg-white transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Exporter</span>
        </button>
      </div>
    </header>
  );
};
