import React, { useEffect, useState } from "react";
import {
  Gauge,
  Home,
  Image as ImageIcon,
  Menu,
  MessageSquarePlus,
  Scissors,
  Search,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import {
  loadVidiqWorkspace,
  pushVidiqRecent,
  saveVidiqWorkspace,
  type VidiqSection,
  type VidiqWorkspaceState,
} from "../lib/vidiqStore";
import type { SeoPackTransfer } from "../engine/vidiqAudit";
import { VidiqThumbnailsView } from "./vidiq/VidiqThumbnailsView";
import { VidiqOptimizeView } from "./vidiq/VidiqOptimizeView";
import { VidiqKeywordsView } from "./vidiq/VidiqKeywordsView";
import { VidiqCoachView, VidiqFeedView } from "./vidiq/VidiqFeedCoachView";
import { VidiqRetentionView, VidiqShortsView } from "./vidiq/VidiqRetentionShortsView";

interface VidiqStudioModalProps {
  open: boolean;
  initialSection?: VidiqSection;
  onClose: () => void;
}

const NAV_ITEMS: Array<{
  id: VidiqSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: "main" | "editing";
}> = [
  { id: "coach", label: "Nouveau chat", icon: MessageSquarePlus, group: "main" },
  { id: "feed", label: "Fil d'actu", icon: Home, group: "main" },
  { id: "optimize", label: "Optimize", icon: TrendingUp, group: "main" },
  { id: "keywords", label: "Recherche", icon: Search, group: "main" },
  { id: "thumbnails", label: "Miniatures", icon: ImageIcon, group: "main" },
  { id: "retention", label: "Montage & Rétention", icon: Gauge, group: "editing" },
  { id: "shorts", label: "Shorts 9:16", icon: Scissors, group: "editing" },
];

export const VidiqStudioModal: React.FC<VidiqStudioModalProps> = ({
  open,
  initialSection = "thumbnails",
  onClose,
}) => {
  const {
    setAutoModalOpen,
    setThumbnailModalOpen,
    setYoutubeModalOpen,
    setPendingSeoPack,
    setCurrentTime,
    setSelected,
    showToast,
  } = useEditor();

  const [section, setSection] = useState<VidiqSection>(initialSection);
  const [workspace, setWorkspace] = useState<VidiqWorkspaceState>(() => loadVidiqWorkspace());
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (open && initialSection) {
      setSection(initialSection);
    }
  }, [open, initialSection]);

  if (!open) return null;

  const recordRecent = (label: string) => {
    setWorkspace((prev) => pushVidiqRecent(prev, section, label));
  };

  const updateNiche = (value: string) => {
    setWorkspace((prev) => {
      const next = { ...prev, niche: value };
      saveVidiqWorkspace(next);
      return next;
    });
  };

  const handleSavePack = (pack: Required<SeoPackTransfer>) => {
    setWorkspace((prev) => {
      const next: VidiqWorkspaceState = {
        ...prev,
        lastSeoPack: { ...pack, updatedAt: Date.now() },
      };
      saveVidiqWorkspace(next);
      return next;
    });
  };

  const handleApplyToYoutube = (pack: SeoPackTransfer) => {
    setPendingSeoPack(pack);
    onClose();
    setYoutubeModalOpen(true);
    showToast("Pack SEO transféré vers Publication YouTube !");
  };

  const handleSendToAutoVideo = (topic: string) => {
    navigator.clipboard.writeText(topic).catch(() => {});
    onClose();
    setAutoModalOpen(true);
    showToast(`Sujet copié : « ${topic.slice(0, 48)} » — collez-le dans Auto-Vidéo IA.`);
  };

  const handleCloseAndJump = (timeSec: number, sceneId?: string) => {
    onClose();
    setCurrentTime(timeSec);
    if (sceneId) setSelected({ kind: "scene", id: sceneId });
  };

  const handleToggleSaveIdea = (idea: {
    title: string;
    hook: string;
    format: string;
    pillar: string;
    suggestedDurationMin: number;
  }) => {
    setWorkspace((prev) => {
      const exists = prev.savedIdeas.some((s) => s.title === idea.title);
      const savedIdeas = exists
        ? prev.savedIdeas.filter((s) => s.title !== idea.title)
        : [
            {
              id: `idea-${Date.now()}`,
              ...idea,
              savedAt: Date.now(),
            },
            ...prev.savedIdeas,
          ].slice(0, 30);
      const next = { ...prev, savedIdeas };
      saveVidiqWorkspace(next);
      return next;
    });
  };

  const handleDeleteSavedIdea = (id: string) => {
    setWorkspace((prev) => {
      const next = { ...prev, savedIdeas: prev.savedIdeas.filter((s) => s.id !== id) };
      saveVidiqWorkspace(next);
      return next;
    });
  };

  const renderSidebar = () => (
    <aside className="w-[244px] shrink-0 bg-[#0D0D11] border-r border-[#202028] flex flex-col h-full">
      <div className="px-4 h-14 border-b border-[#1D1D25] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#2563EB] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <span className="text-sm font-bold text-white truncate">Croissance IQ</span>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1 rounded text-[#8E8E9E] hover:text-white"
          aria-label="Fermer le menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto px-2.5 py-3 space-y-5">
        <div className="space-y-0.5">
          {NAV_ITEMS.filter((i) => i.group === "main").map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[#1C1D28] text-white"
                    : "text-[#A1A1AA] hover:text-white hover:bg-[#16161F]"
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#60A5FA]" : ""}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-1">
          <p className="px-3 text-[11px] font-medium text-[#6B6B7A]">Expertise montage</p>
          <div className="space-y-0.5">
            {NAV_ITEMS.filter((i) => i.group === "editing").map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap ${
                    active
                      ? "bg-[#1C1D28] text-white"
                      : "text-[#A1A1AA] hover:text-white hover:bg-[#16161F]"
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#A78BFA]" : ""}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <p className="px-3 text-[11px] font-medium text-[#6B6B7A]">Récents</p>
          {workspace.recents.length === 0 ? (
            <p className="px-3 py-1 text-[11px] text-[#5B5B6A]">Aucun historique</p>
          ) : (
            <div className="space-y-0.5">
              {workspace.recents.slice(0, 6).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setSection(r.section);
                    setSidebarOpen(false);
                  }}
                  className="w-full px-3 py-1.5 rounded-lg text-left text-[11px] text-[#9A9AA6] hover:text-white hover:bg-[#16161F] truncate"
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </nav>

      {/* Channel niche context */}
      <div className="p-3 border-t border-[#1D1D25] space-y-1.5 shrink-0">
        <label htmlFor="vidiq-niche-input" className="text-[11px] font-medium text-[#8E8E9E] block">
          Niche de votre chaîne
        </label>
        <input
          id="vidiq-niche-input"
          type="text"
          value={workspace.niche}
          onChange={(e) => updateNiche(e.target.value)}
          placeholder="Ex: Histoire biblique & science"
          className="w-full bg-[#14141A] border border-[#272732] rounded-lg px-2.5 py-1.5 text-[11px] text-white outline-none focus:border-[#3B82F6]"
        />
      </div>
    </aside>
  );

  const activeLabel = NAV_ITEMS.find((n) => n.id === section)?.label || "Croissance IQ";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center sm:p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Suite Croissance IQ (style VidIQ)"
    >
      <div className="w-full h-full sm:h-[94dvh] sm:max-w-[1440px] bg-[#111115] sm:rounded-2xl border border-[#272732] flex overflow-hidden shadow-2xl relative">
        {/* Desktop Sidebar */}
        <div className="hidden lg:flex h-full">{renderSidebar()}</div>

        {/* Mobile Drawer Sidebar */}
        {sidebarOpen && (
          <>
            <div
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 z-30 bg-black/60 lg:hidden"
              aria-hidden="true"
            />
            <div className="fixed inset-y-0 left-0 z-40 lg:hidden">{renderSidebar()}</div>
          </>
        )}

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 flex flex-col h-full">
          <header className="h-14 shrink-0 px-4 sm:px-6 border-b border-[#202028] bg-[#111115] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Ouvrir la navigation"
                className="lg:hidden p-1.5 rounded-lg bg-[#1A1A22] text-[#E4E4E7] hover:bg-[#24242F]"
              >
                <Menu className="w-4 h-4" />
              </button>
              <span className="text-xs text-[#7F7F8E] hidden sm:inline">Croissance IQ</span>
              <span className="text-[#3A3A48] hidden sm:inline">/</span>
              <h1 className="text-sm font-semibold text-white truncate">{activeLabel}</h1>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer Croissance IQ"
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-white hover:bg-[#1E1E28] flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Fermer</span>
            </button>
          </header>

          <div className="flex-1 min-h-0">
            {section === "thumbnails" && (
              <VidiqThumbnailsView
                onRecordRecent={recordRecent}
                onOpenLegacyThumbStudio={() => {
                  onClose();
                  setThumbnailModalOpen(true);
                }}
              />
            )}
            {section === "optimize" && (
              <VidiqOptimizeView
                niche={workspace.niche}
                initialPack={workspace.lastSeoPack}
                onSavePack={handleSavePack}
                onRecordRecent={recordRecent}
                onApplyToYoutube={handleApplyToYoutube}
              />
            )}
            {section === "keywords" && (
              <VidiqKeywordsView
                niche={workspace.niche}
                onRecordRecent={recordRecent}
                onSendToAutoVideo={handleSendToAutoVideo}
              />
            )}
            {section === "feed" && (
              <VidiqFeedView
                niche={workspace.niche}
                savedIdeas={workspace.savedIdeas}
                onToggleSaveIdea={handleToggleSaveIdea}
                onDeleteSavedIdea={handleDeleteSavedIdea}
                onRecordRecent={recordRecent}
                onSendToAutoVideo={handleSendToAutoVideo}
              />
            )}
            {section === "coach" && (
              <VidiqCoachView niche={workspace.niche} onRecordRecent={recordRecent} />
            )}
            {section === "retention" && (
              <VidiqRetentionView onCloseModalAndJump={handleCloseAndJump} />
            )}
            {section === "shorts" && (
              <VidiqShortsView
                onRecordRecent={recordRecent}
                onCloseModalAndJump={handleCloseAndJump}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
