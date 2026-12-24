import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download, Loader2, X } from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import { exportProjectVideo } from "../engine/exportEngine";
import { formatRulerTime } from "../engine/canvasRenderer";

export const ExportModal: React.FC = () => {
  const {
    exportModalOpen,
    setExportModalOpen,
    setYoutubeModalOpen,
    setExportedVideoBlob,
    setExportedVideoFilename,
    project,
    totalDuration,
    pause,
    showToast,
  } = useEditor();

  const [format, setFormat] = useState<"webm" | "mp4">("webm");
  const [rangeMode, setRangeMode] = useState<"15" | "60" | "full">("15");
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [targetSec, setTargetSec] = useState(15);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [downloadInfo, setDownloadInfo] = useState<{ url: string; filename: string; sizeMb: string } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
    };
  }, [downloadInfo?.url]);

  if (!exportModalOpen) return null;

  const computedEnd =
    rangeMode === "full"
      ? totalDuration
      : Math.min(totalDuration, Number(rangeMode));

  const handleClose = () => {
    if (exporting) {
      abortRef.current?.abort();
      setExporting(false);
    }
    setExportModalOpen(false);
  };

  const handleStartExport = async () => {
    pause();
    setErrorMsg(null);
    if (downloadInfo?.url) {
      URL.revokeObjectURL(downloadInfo.url);
      setDownloadInfo(null);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setExporting(true);
    setProgress(0);
    setElapsedSec(0);
    setTargetSec(computedEnd);

    try {
      const result = await exportProjectVideo({
        project,
        rangeStart: 0,
        rangeEnd: computedEnd,
        fps: 30,
        format,
        signal: controller.signal,
        onProgress: (pct, elapsed, total) => {
          setProgress(pct);
          setElapsedSec(elapsed);
          setTargetSec(total);
        },
      });

      const url = URL.createObjectURL(result.blob);
      const safeName =
        project.projectName
          .toLowerCase()
          .replace(/[^a-z0-9]+/gi, "-")
          .replace(/^-|-$/g, "") || "duo-cut-video";
      const filename = `${safeName}.${result.extension}`;
      const sizeMb = (result.blob.size / (1024 * 1024)).toFixed(2);
      setDownloadInfo({ url, filename, sizeMb });
      setExportedVideoBlob(result.blob);
      setExportedVideoFilename(filename);
      showToast(`Export terminé (${sizeMb} Mo) — prêt pour YouTube !`);
    } catch (err) {
      if (!controller.signal.aborted) {
        setErrorMsg(err instanceof Error ? err.message : "Échec de l'exportation vidéo.");
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-title"
    >
      <div className="w-full max-w-md bg-[#18181C] border border-[#2C2C36] rounded-xl overflow-hidden animate-modal-enter">
        <div className="px-5 py-4 border-b border-[#27272A] flex items-center justify-between">
          <div>
            <h2 id="export-title" className="text-sm font-bold text-white">
              Exporter la vidéo
            </h2>
            <p className="text-xs text-[#9A9AA6] mt-0.5 font-mono-time">
              {project.aspectRatio === "16:9" ? "1280 × 720 (HD 16:9)" : "720 × 1280 (9:16)"} · 30 ips
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fermer"
            className="p-1.5 rounded-md text-[#9A9AA6] hover:text-white hover:bg-[#24242D]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#E4E4E7] block">Durée exportée</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "15", label: "Aperçu 15s" },
                { id: "60", label: "Extrait 1 min" },
                { id: "full", label: `Tout (${formatRulerTime(totalDuration)})` },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={exporting}
                  onClick={() => setRangeMode(opt.id as "15" | "60" | "full")}
                  className={`py-2 px-2 rounded-lg text-[11px] font-medium border transition-colors ${
                    rangeMode === opt.id
                      ? "bg-[#242136] border-[#7C5CFF] text-white"
                      : "bg-[#111115] border-[#2F2F39] text-[#9A9AA6] hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#8E8E9E] leading-snug pt-0.5">
              Le rendu s&apos;effectue en temps réel dans le navigateur via <span className="font-mono-time">MediaRecorder</span> (canvas + musique + SFX).
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#E4E4E7] block">Format de fichier</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={() => setFormat("webm")}
                className={`py-2 rounded-lg text-xs font-medium border transition-colors ${
                  format === "webm"
                    ? "bg-[#242136] border-[#7C5CFF] text-white"
                    : "bg-[#111115] border-[#2F2F39] text-[#9A9AA6]"
                }`}
              >
                WebM (Recommandé)
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => setFormat("mp4")}
                className={`py-2 rounded-lg text-xs font-medium border transition-colors ${
                  format === "mp4"
                    ? "bg-[#242136] border-[#7C5CFF] text-white"
                    : "bg-[#111115] border-[#2F2F39] text-[#9A9AA6]"
                }`}
              >
                MP4 (si supporté)
              </button>
            </div>
          </div>

          {exporting && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-white font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7C5CFF]" />
                  Rendu en cours…
                </span>
                <span className="font-mono-time text-[#A78BFA]">
                  {Math.round(progress)}% · {formatRulerTime(elapsedSec)} / {formatRulerTime(targetSec)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#27272A] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-500/40 flex items-center gap-2 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {downloadInfo && !exporting && (
            <div className="p-3.5 rounded-lg bg-emerald-950/35 border border-emerald-500/40 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  Vidéo prête
                </p>
                <p className="text-[11px] text-emerald-200/80 font-mono-time truncate">
                  {downloadInfo.filename} · {downloadInfo.sizeMb} Mo
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setExportModalOpen(false);
                    setYoutubeModalOpen(true);
                  }}
                  className="px-2.5 py-1.5 rounded-md bg-[#DC2626] hover:bg-[#EF4444] text-white text-xs font-semibold transition-colors"
                >
                  YouTube
                </button>
                <a
                  href={downloadInfo.url}
                  download={downloadInfo.filename}
                  className="px-3 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-[#052E16] text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Télécharger
                </a>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#141418] flex items-center justify-end gap-2">
          <button
            type="button"
            data-agent={exporting ? "exporting" : "close-export"}
            onClick={handleClose}
            className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-white hover:bg-[#22222A] transition-colors"
          >
            {exporting ? "Annuler" : "Fermer"}
          </button>
          {!exporting && (
            <button
              type="button"
              data-agent="export" onClick={handleStartExport}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#F4F4F6] text-[#0F0F12] hover:bg-white transition-colors"
            >
              Lancer l&apos;export
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
