import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  ImagePlus,
  RefreshCw,
  Send,
  Upload,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";

type FlowModel = "Nano Banana Pro" | "Nano Banana 2";

interface QueueProgressPayload {
  running: boolean;
  currentIndex: number;
  total: number;
  statusText: string;
  items: Array<{ sceneId: string; index: number; status: string }>;
}

const FLOW_URL = "https://labs.google/fx/tools/flow";

function needsGeneration(scene: { mediaUrl?: string; usePollinations?: boolean }): boolean {
  if (!scene.mediaUrl) return true;
  if (scene.usePollinations) return true;
  if (scene.mediaUrl.includes("pollinations.ai")) return true;
  return false;
}

export const FlowImages: React.FC = () => {
  const { project, dispatch, showToast } = useEditor();
  const bridge = (window as any).duocut;

  const [extConnected, setExtConnected] = useState(false);
  const [localExtAlive, setLocalExtAlive] = useState(false);
  const [flowTabOpen, setFlowTabOpen] = useState(false);
  const [aiReaderReady, setAiReaderReady] = useState(false);
  const [reuseOpenTab, setReuseOpenTab] = useState<boolean>(() => {
    try {
      return localStorage.getItem("duocut-flow-reuse-tab") !== "false";
    } catch {
      return true;
    }
  });
  const [model, setModel] = useState<FlowModel>("Nano Banana Pro");
  const [autoPickFirst, setAutoPickFirst] = useState(false);
  const [autoDownload, setAutoDownload] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    project.scenes.forEach((s) => {
      if (needsGeneration(s)) initial.add(s.id);
    });
    if (initial.size === 0 && project.scenes[0]) initial.add(project.scenes[0].id);
    return initial;
  });
  const [targetIdx, setTargetIdx] = useState(0);
  const [queueStatus, setQueueStatus] = useState<string>("");
  const [doneIds, setDoneIds] = useState<Set<string>>(new Set());
  const [showGuide, setShowGuide] = useState(false);

  const scenesRef = useRef(project.scenes);
  scenesRef.current = project.scenes;
  const targetIdxRef = useRef(targetIdx);
  targetIdxRef.current = targetIdx;

  const buildPrompt = (idx: number) => {
    const s = project.scenes[idx];
    if (!s) return "";
    const ratioLabel = project.aspectRatio === "9:16" ? "9:16 vertical portrait" : "16:9 widescreen landscape";
    const base = (s.imagePrompt || s.narration || "").trim();
    return `${base}. Format ${ratioLabel}, ultra detailed, cinematic lighting, no text, no watermark.`;
  };

  const applyImageToScene = (sceneId: string | undefined, url: string) => {
    const list = scenesRef.current;
    const sc = sceneId
      ? list.find((s) => s.id === sceneId)
      : list[targetIdxRef.current];
    if (!sc) {
      showToast("Toutes les scènes ont été remplacées.");
      return;
    }
    const idx = list.findIndex((s) => s.id === sc.id);
    dispatch({
      type: "UPDATE_SCENE",
      id: sc.id,
      patch: { mediaUrl: url, mediaType: "image", usePollinations: false },
    });
    setDoneIds((prev) => new Set(prev).add(sc.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(sc.id);
      return next;
    });
    showToast(`Scène ${idx + 1} remplacée depuis Google Flow ✓`);
    if (idx + 1 < list.length) setTargetIdx(idx + 1);
  };

  const applyRef = useRef(applyImageToScene);
  applyRef.current = applyImageToScene;

  // Listen to Brave extension bridge (window.postMessage)
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || !event.data) return;
      const { source, type, payload } = event.data;
      if (source !== "DUOCUT_FLOW_EXT") return;

      if (type === "DUOCUT_EXT_READY") {
        setExtConnected(true);
        return;
      }

      if (type === "DUOCUT_IMAGE_READY" && payload?.dataUrl) {
        applyRef.current(payload.sceneId, payload.dataUrl);
        return;
      }

      if (type === "DUOCUT_QUEUE_PROGRESS" && payload) {
        const p = payload as QueueProgressPayload;
        if (p.statusText) setQueueStatus(p.statusText);
      }
    };

    window.addEventListener("message", onMessage);
    window.postMessage({ source: "DUOCUT_STUDIO", type: "DUOCUT_EXT_PING" }, "*");
    const timer = window.setTimeout(() => {
      window.postMessage({ source: "DUOCUT_STUDIO", type: "DUOCUT_EXT_PING" }, "*");
    }, 600);

    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
    };
  }, []);

  // Optional Windows Desktop downloads folder watcher & local Brave bridge polling
  useEffect(() => {
    const cleanups: Array<() => void> = [];

    if (bridge?.onDownloadedImage && bridge?.watchDownloads) {
      const stop = bridge.onDownloadedImage((url: string) => applyRef.current(undefined, url));
      bridge.watchDownloads(true);
      cleanups.push(() => {
        stop?.();
        bridge.watchDownloads(false);
      });
    }

    const pollId = window.setInterval(async () => {
      try {
        const res = await fetch("/api/flow/images");
        if (!res.ok) return;
        const data = (await res.json()) as {
          images?: Array<{ sceneId?: string; dataUrl?: string }>;
        };
        (data.images || []).forEach((img) => {
          if (img.dataUrl) applyRef.current(img.sceneId, img.dataUrl);
        });
      } catch {
        // ignore offline/static mode
      }
    }, 2000);
    cleanups.push(() => window.clearInterval(pollId));

    const fetchStatus = async () => {
      try {
        const res = await fetch("/api/flow/status");
        if (!res.ok) return;
        const data = (await res.json()) as {
          extensionAlive?: boolean;
          flowTabOpen?: boolean;
          geminiReady?: boolean;
        };
        setLocalExtAlive(Boolean(data.extensionAlive));
        setFlowTabOpen(Boolean(data.flowTabOpen));
        setAiReaderReady(Boolean(data.geminiReady));
      } catch {
        // ignore offline/static mode
      }
    };
    fetchStatus();
    const statusId = window.setInterval(fetchStatus, 2500);
    cleanups.push(() => window.clearInterval(statusId));

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [bridge]);

  const queueItems = useMemo(() => {
    return project.scenes
      .map((s, index) => ({
        sceneId: s.id,
        index,
        title: s.title,
        prompt: buildPrompt(index),
      }))
      .filter((it) => selectedIds.has(it.sceneId));
  }, [project.scenes, project.aspectRatio, selectedIds]);

  const toggleScene = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectPending = () => {
    const next = new Set<string>();
    project.scenes.forEach((s) => {
      if (needsGeneration(s)) next.add(s.id);
    });
    if (next.size === 0) {
      showToast("Toutes les scènes ont déjà une image personnalisée.");
    }
    setSelectedIds(next);
  };

  const selectAll = () => setSelectedIds(new Set(project.scenes.map((s) => s.id)));
  const selectNone = () => setSelectedIds(new Set());

  const handleSendToBrave = async () => {
    if (queueItems.length === 0) {
      showToast("Cochez au moins une scène à générer dans Google Flow.");
      return;
    }

    const payload = {
      model,
      aspectRatio: project.aspectRatio,
      autoRun: true,
      autoPickFirst,
      autoDownload,
      items: queueItems,
    };

    // Always copy first scene prompt as safety clipboard fallback
    navigator.clipboard.writeText(queueItems[0].prompt).catch(() => {});
    setTargetIdx(queueItems[0].index);

    // Push queue to local server so the Brave extension grabs it automatically even when running from the Windows Electron app!
    let pushedToLocalServer = false;
    let isTabAlreadyOpen = flowTabOpen || localExtAlive;
    try {
      const res = await fetch("/api/flow/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        pushedToLocalServer = true;
        const d = (await res.json().catch(() => ({}))) as {
          extensionAlive?: boolean;
          flowTabOpen?: boolean;
        };
        if (typeof d.flowTabOpen === "boolean") {
          setFlowTabOpen(d.flowTabOpen);
          isTabAlreadyOpen = d.flowTabOpen || Boolean(d.extensionAlive);
        } else if (typeof d.extensionAlive === "boolean") {
          isTabAlreadyOpen = d.extensionAlive;
        }
        if (typeof d.extensionAlive === "boolean") {
          setLocalExtAlive(d.extensionAlive);
        }
      }
    } catch {
      pushedToLocalServer = false;
    }

    if (extConnected) {
      window.postMessage(
        { source: "DUOCUT_STUDIO", type: "DUOCUT_FLOW_QUEUE", payload },
        "*"
      );
      setQueueStatus(`${queueItems.length} scène(s) envoyées vers l'onglet Flow (${model} · ${project.aspectRatio})`);
      showToast(`File de ${queueItems.length} scène(s) envoyée vers Google Flow !`);
    } else if (pushedToLocalServer && (isTabAlreadyOpen || reuseOpenTab)) {
      // Never open a duplicate tab in Brave when reusing the existing Flow tab!
      setQueueStatus(
        isTabAlreadyOpen
          ? `${queueItems.length} scène(s) envoyées à votre onglet Google Flow déjà ouvert ✓`
          : `File prête (${queueItems.length} scène(s)) dans votre onglet Flow ouvert — si aucun onglet Flow n'est ouvert, cliquez « Ouvrir Google Flow seul » ci-dessous.`
      );
      showToast(`File envoyée à votre onglet Google Flow (${queueItems.length} scène(s)) !`);
    } else {
      if (bridge?.openFlow) bridge.openFlow();
      else window.open(FLOW_URL, "duocut_google_flow");
      if (pushedToLocalServer) {
        setQueueStatus(`File prête (${queueItems.length} scènes). Dès que Flow s'ouvre dans Brave, l'IA lit la page et démarre.`);
        showToast("Google Flow ouvert — l'extension Brave démarre automatiquement !");
      } else {
        setShowGuide(true);
        showToast("Prompt copié ! Installez ou rechargez l'extension Brave.");
      }
    }
  };

  const handleManualFile = (file?: File) => {
    if (!file?.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => applyRef.current(undefined, String(reader.result || ""));
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="flex-1 overflow-y-auto p-3 space-y-3 text-xs text-white"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        handleManualFile(e.dataTransfer.files[0]);
      }}
    >
      {/* Connection status */}
      <div
        className={`rounded-lg px-2.5 py-2 border flex items-center justify-between gap-2 ${
          extConnected || flowTabOpen || localExtAlive
            ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-200"
            : "bg-[#181822] border-[#2C2C38] text-[#C4C4CE]"
        }`}
      >
        <span className="flex items-center gap-1.5 text-[11px] font-medium truncate">
          {extConnected || flowTabOpen || localExtAlive ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <ImagePlus className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
          )}
          {extConnected || flowTabOpen
            ? `Onglet Flow connecté${aiReaderReady ? " · IA active" : ""}`
            : localExtAlive
              ? "Extension Brave prête"
              : "Extension Brave non détectée"}
        </span>
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="text-[10px] text-[#A78BFA] hover:text-white underline whitespace-nowrap shrink-0"
        >
          {showGuide ? "Masquer" : "Installer"}
        </button>
      </div>

      {/* Collapsible Brave installation instructions */}
      {showGuide && (
        <div className="rounded-lg bg-[#131319] border border-[#2D2D3B] p-2.5 space-y-1.5 text-[11px] text-[#D4D4D8] leading-snug">
          <p className="font-semibold text-white">Installer l&apos;extension dans Brave :</p>
          <ol className="list-decimal list-inside space-y-1 text-[#B4B4C2]">
            <li>Ouvrez <code className="text-[#C4B5FD]">brave://extensions</code></li>
            <li>Activez <strong>Mode développeur</strong></li>
            <li>Cliquez <strong>Charger l&apos;extension non empaquetée</strong></li>
            <li>Choisissez le dossier <code className="text-[#C4B5FD]">extensions/duocut-flow-bridge</code></li>
          </ol>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText("extensions/duocut-flow-bridge").catch(() => {});
              showToast("Chemin du dossier copié");
            }}
            className="mt-1 inline-flex items-center gap-1 text-[10px] text-[#A78BFA] hover:text-white"
          >
            <Copy className="w-3 h-3" /> Copier le chemin du dossier
          </button>
        </div>
      )}

      {/* Model & Format */}
      <div className="rounded-lg bg-[#14141B] border border-[#272732] p-2.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#A1A1AA]">Modèle Flow</span>
          <span className="text-[10px] font-mono-time px-1.5 py-0.5 rounded bg-[#232332] text-[#C4B5FD]">
            Format {project.aspectRatio}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(["Nano Banana Pro", "Nano Banana 2"] as FlowModel[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModel(m)}
              className={`py-1.5 px-2 rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                model === m
                  ? "bg-[#221F36] border-[#7C5CFF] text-white"
                  : "bg-[#111115] border-[#2C2C35] text-[#A1A1AA] hover:text-white"
              }`}
            >
              {m === "Nano Banana Pro" ? "Nano Banana Pro" : "Nano Banana 2"}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-[11px] text-[#D4D4D8] cursor-pointer">
          <input
            type="checkbox"
            checked={autoPickFirst}
            onChange={(e) => setAutoPickFirst(e.target.checked)}
            className="accent-[#7C5CFF]"
          />
          Prendre auto la 1ère image générée
        </label>
        <label className="flex items-center gap-2 text-[11px] text-[#D4D4D8] cursor-pointer">
          <input
            type="checkbox"
            checked={autoDownload}
            onChange={(e) => setAutoDownload(e.target.checked)}
            className="accent-[#7C5CFF]"
          />
          Télécharger aussi chaque image
        </label>
        <label className="flex items-center gap-2 text-[11px] text-[#D4D4D8] cursor-pointer">
          <input
            type="checkbox"
            checked={reuseOpenTab}
            onChange={(e) => {
              setReuseOpenTab(e.target.checked);
              try {
                localStorage.setItem("duocut-flow-reuse-tab", String(e.target.checked));
              } catch {
                // ignore
              }
            }}
            className="accent-[#7C5CFF]"
          />
          Réutiliser l&apos;onglet Flow ouvert (ne pas dupliquer)
        </label>
      </div>

      {/* Primary Action */}
      <button
        type="button"
        onClick={handleSendToBrave}
        className="w-full rounded-lg bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 py-2.5 px-3 font-semibold text-xs text-white flex items-center justify-center gap-1.5 transition"
      >
        <Send className="w-3.5 h-3.5" />
        Envoyer {queueItems.length} scène{queueItems.length > 1 ? "s" : ""} vers Google Flow
      </button>

      {queueStatus && (
        <p className="text-[11px] text-[#93C5FD] bg-[#141A24] border border-[#22344F] rounded-md px-2.5 py-1.5 leading-snug">
          {queueStatus}
        </p>
      )}

      {/* Selection Helpers */}
      <div className="flex items-center justify-between gap-1.5 pt-1">
        <span className="text-[11px] font-semibold text-[#E4E4E7]">
          File ({queueItems.length}/{project.scenes.length})
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={selectPending}
            className="px-2 py-1 rounded bg-[#1E1E28] hover:bg-[#292938] text-[10px] text-[#C4B5FD] whitespace-nowrap"
          >
            À générer
          </button>
          <button
            type="button"
            onClick={selectAll}
            className="px-2 py-1 rounded bg-[#1E1E28] hover:bg-[#292938] text-[10px] text-[#D4D4D8] whitespace-nowrap"
          >
            Tout
          </button>
          <button
            type="button"
            onClick={selectNone}
            className="px-2 py-1 rounded bg-[#1E1E28] hover:bg-[#292938] text-[10px] text-[#8E8E9E] whitespace-nowrap"
          >
            Aucune
          </button>
        </div>
      </div>

      {/* Scene Cards */}
      <div className="space-y-2">
        {project.scenes.map((s, i) => {
          const isSelected = selectedIds.has(s.id);
          const isTarget = i === targetIdx;
          const isDone = doneIds.has(s.id);
          const isPending = needsGeneration(s);
          return (
            <div
              key={s.id}
              className={`rounded-lg overflow-hidden border transition-colors bg-[#131318] ${
                isSelected
                  ? "border-[#7C5CFF]"
                  : isTarget
                    ? "border-[#38BDF8]/60"
                    : "border-[#27272A]"
              }`}
            >
              <div className="relative aspect-video bg-black overflow-hidden">
                <img src={s.mediaUrl} alt={s.title} loading="lazy" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => toggleScene(s.id)}
                  title={isSelected ? "Retirer de la file" : "Ajouter à la file"}
                  className={`absolute top-1.5 left-1.5 w-5 h-5 rounded flex items-center justify-center border transition ${
                    isSelected
                      ? "bg-[#7C5CFF] border-[#C4B5FD] text-white"
                      : "bg-black/65 border-white/40 text-transparent"
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-semibold text-white">
                  {isDone ? "Remplacée ✓" : isPending ? "À générer" : "Prête"}
                </span>
              </div>

              <div className="p-2 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTargetIdx(i);
                      navigator.clipboard.writeText(buildPrompt(i)).catch(() => {});
                      showToast(`Prompt scène ${i + 1} copié`);
                    }}
                    className="text-left text-[11px] font-semibold text-white hover:text-[#A78BFA] truncate"
                  >
                    Scène {i + 1} · {s.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIds((prev) => new Set(prev).add(s.id));
                      showToast(`Scène ${i + 1} marquée à regénérer`);
                    }}
                    title="Marquer à regénérer"
                    className="p-1 rounded text-[#8E8E9E] hover:text-white hover:bg-white/10 shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </div>
                <p className="text-[10px] text-[#8E8E9E] line-clamp-2 leading-snug">
                  {s.imagePrompt || s.narration}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Manual Upload & Direct Open */}
      <div className="pt-2 border-t border-[#27272A] space-y-1.5">
        <label className="flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-[#1A1A23] hover:bg-[#242430] border border-[#2C2C38] text-[11px] text-[#E4E4E7] cursor-pointer">
          <Upload className="w-3.5 h-3.5" />
          Importer une image manuellement
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              handleManualFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            if (bridge?.openFlow) bridge.openFlow();
            else window.open(FLOW_URL, "duocut_google_flow");
          }}
          className="w-full py-1.5 px-2.5 rounded-lg bg-transparent hover:bg-white/5 text-[11px] text-[#A1A1AA] hover:text-white flex items-center justify-center gap-1"
        >
          <ExternalLink className="w-3 h-3" /> Ouvrir Google Flow seul
        </button>
      </div>
    </div>
  );
};
