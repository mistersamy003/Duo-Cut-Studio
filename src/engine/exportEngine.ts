import type { ProjectState } from "../types/editor";
import { audioEngine } from "./audioEngine";
import { getLogicalDimensions, renderEditorFrame } from "./canvasRenderer";
import { CTA_BELL_PROGRESS, CTA_CLICK_PROGRESS } from "./ctaRenderer";

export interface ExportOptions {
  project: ProjectState;
  rangeStart: number;
  rangeEnd: number;
  fps?: number;
  format: "webm" | "mp4";
  onProgress: (percent: number, elapsedSec: number, totalSec: number) => void;
  signal: AbortSignal;
}

export interface ExportResult {
  blob: Blob;
  mimeType: string;
  extension: string;
}

function pickSupportedMime(format: "webm" | "mp4"): { mimeType: string; extension: string } {
  const candidates =
    format === "mp4"
      ? [
          { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" },
          { mimeType: "video/mp4", extension: "mp4" },
          { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
          { mimeType: "video/webm", extension: "webm" },
        ]
      : [
          { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
          { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
          { mimeType: "video/webm", extension: "webm" },
        ];

  for (const c of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: "video/webm", extension: "webm" };
}

export async function exportProjectVideo(options: ExportOptions): Promise<ExportResult> {
  const { project, rangeStart, rangeEnd, fps = 30, format, onProgress, signal } = options;
  const totalDuration = Math.max(1, rangeEnd - rangeStart);
  const { width, height } = getLogicalDimensions(project.aspectRatio);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Impossible d'initialiser le canvas d'exportation.");
  }

  // Initial draw before recording starts
  renderEditorFrame({
    ctx,
    width,
    height,
    scenes: project.scenes,
    subtitles: project.subtitles,
    effects: project.globalEffects,
    ctaSettings: project.ctaSettings,
    currentTime: rangeStart,
  });

  const videoStream = canvas.captureStream(fps);
  const audioStream = audioEngine.getExportAudioStream();
  const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
  if (audioStream) {
    audioStream.getAudioTracks().forEach((t) => combinedTracks.push(t));
  }
  const combinedStream = new MediaStream(combinedTracks);

  const chosen = pickSupportedMime(format);
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(combinedStream, {
      mimeType: chosen.mimeType,
      videoBitsPerSecond: 6_000_000,
    });
  } catch {
    recorder = new MediaRecorder(combinedStream);
  }

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  // Start background music & imported voiceover during export so both are captured
  audioEngine.setTrackMutes({
    voice: Boolean(project.voiceSettings.muted),
    music: Boolean(project.musicSettings.muted),
    sfx: Boolean(project.sfxMuted),
  });
  if (project.musicSettings.trackId !== "none" || project.musicSettings.customAudioUrl) {
    audioEngine.startMusic(
      project.musicSettings.trackId,
      project.musicSettings.volume,
      project.musicSettings.customAudioUrl
    );
  }
  if (project.voiceSettings.importedAudioUrl) {
    audioEngine.startVoiceoverTrack(
      project.voiceSettings.importedAudioUrl,
      rangeStart,
      project.voiceSettings.volume,
      1.0
    );
  }

  const triggeredSfx = new Set<string>();

  return new Promise<ExportResult>((resolve, reject) => {
    let rafId = 0;
    const startWall = performance.now();

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      audioEngine.stopMusic();
      audioEngine.pauseVoiceoverTrack();
      videoStream.getTracks().forEach((t) => t.stop());
    };

    const handleAbort = () => {
      cleanup();
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
      reject(new Error("Exportation annulée."));
    };

    signal.addEventListener("abort", handleAbort, { once: true });

    recorder.onerror = () => {
      cleanup();
      signal.removeEventListener("abort", handleAbort);
      reject(new Error("Erreur du moteur MediaRecorder pendant l'exportation."));
    };

    recorder.onstop = () => {
      cleanup();
      signal.removeEventListener("abort", handleAbort);
      if (signal.aborted) return;
      const blob = new Blob(chunks, { type: chosen.mimeType });
      resolve({
        blob,
        mimeType: chosen.mimeType,
        extension: chosen.extension,
      });
    };

    recorder.start(250);

    const tick = () => {
      if (signal.aborted) return;
      const elapsedSec = (performance.now() - startWall) / 1000;
      const timelineT = Math.min(rangeEnd, rangeStart + elapsedSec);

      // Fire SFX cues crossing current playback head
      project.sfxClips.forEach((clip) => {
        if (!triggeredSfx.has(clip.id) && timelineT >= clip.startTime && timelineT < clip.startTime + 0.35) {
          triggeredSfx.add(clip.id);
          audioEngine.playSfx(clip.sfxType, clip.volume);
        }
      });

      // Fire synchronized Subscribe cursor click & notification bell chime during export
      if (project.ctaSettings?.enabled && project.ctaSettings.soundEnabled !== false && !project.sfxMuted) {
        (project.ctaSettings.clips || []).forEach((clip) => {
          const clickT = clip.startTime + clip.duration * CTA_CLICK_PROGRESS;
          const bellT = clip.startTime + clip.duration * CTA_BELL_PROGRESS;
          const clickKey = `cta-click-${clip.id}`;
          const bellKey = `cta-bell-${clip.id}`;
          if (!triggeredSfx.has(clickKey) && timelineT >= clickT && timelineT < clickT + 0.35) {
            triggeredSfx.add(clickKey);
            audioEngine.playCursorClick(0.75);
          }
          if (
            project.ctaSettings?.showBell !== false &&
            !triggeredSfx.has(bellKey) &&
            timelineT >= bellT &&
            timelineT < bellT + 0.35
          ) {
            triggeredSfx.add(bellKey);
            audioEngine.playBellChime(0.68);
          }
        });
      }

      renderEditorFrame({
        ctx,
        width,
        height,
        scenes: project.scenes,
        subtitles: project.subtitles,
        effects: project.globalEffects,
        ctaSettings: project.ctaSettings,
        currentTime: timelineT,
      });

      const pct = Math.min(100, (elapsedSec / totalDuration) * 100);
      onProgress(pct, Math.min(totalDuration, elapsedSec), totalDuration);

      if (elapsedSec >= totalDuration) {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}
