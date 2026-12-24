import { ProjectState } from "../types/editor";
import { audioBufferSliceToWavBlob, computeWaveformPeaks } from "./audioSplitter";

// Cache per voice + text so resuming after quota pause or stop never re-consumes already generated scenes
const cache = new Map<string, ArrayBuffer>();

export interface NarrationCountdown {
  secondsLeft: number;
  totalSeconds: number;
  sceneIndex: number;
  totalScenes: number;
  attempt: number;
}

export interface NarrationOptions {
  voiceId?: string;
  signal?: AbortSignal;
  maxRetries?: number;
  onCountdown?: (info: NarrationCountdown | null) => void;
  /** Mutable holder populated with a function that skips the current quota wait immediately */
  skipWaitRef?: { current: (() => void) | null };
  onCacheProgress?: (cachedCount: number, totalScenes: number) => void;
}

export function getCachedNarrationCount(project: ProjectState, voiceId = "Charon"): number {
  return project.scenes.filter((s) => cache.has(`${voiceId}::${s.narration}`)).length;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    const err = new Error("Génération de la voix off interrompue. Vos scènes déjà prêtes sont sauvegardées.");
    err.name = "AbortError";
    throw err;
  }
}

function waitWithCountdown(
  totalSeconds: number,
  sceneIndex: number,
  totalScenes: number,
  attempt: number,
  progress: (t: string) => void,
  options: NarrationOptions
): Promise<void> {
  const safeTotal = Math.max(1, Math.ceil(totalSeconds));
  return new Promise((resolve, reject) => {
    let remaining = safeTotal;
    let settled = false;
    let intervalId: number | null = null;

    const cleanup = () => {
      if (intervalId !== null) window.clearInterval(intervalId);
      if (options.skipWaitRef) options.skipWaitRef.current = null;
      options.signal?.removeEventListener("abort", onAbort);
      options.onCountdown?.(null);
    };

    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const err = new Error("Génération de la voix off interrompue. Cliquez « Continuer » pour reprendre.");
      err.name = "AbortError";
      reject(err);
    };

    const emit = () => {
      options.onCountdown?.({
        secondsLeft: remaining,
        totalSeconds: safeTotal,
        sceneIndex,
        totalScenes,
        attempt,
      });
      progress(`Quota Gemini · reprise auto dans ${remaining} s (scène ${sceneIndex + 1}/${totalScenes})`);
    };

    if (options.signal?.aborted) {
      onAbort();
      return;
    }

    if (options.skipWaitRef) {
      options.skipWaitRef.current = finish;
    }
    options.signal?.addEventListener("abort", onAbort, { once: true });

    emit();
    intervalId = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        finish();
      } else {
        emit();
      }
    }, 1000);
  });
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error("Génération interrompue.");
      err.name = "AbortError";
      reject(err);
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      const err = new Error("Génération interrompue.");
      err.name = "AbortError";
      reject(err);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function speech(
  text: string,
  sceneIndex: number,
  totalScenes: number,
  progress: (t: string) => void,
  options: NarrationOptions
): Promise<{ bytes: ArrayBuffer; fromCache: boolean }> {
  const voiceId = options.voiceId || "Charon";
  const cacheKey = `${voiceId}::${text}`;
  const known = cache.get(cacheKey);
  if (known) return { bytes: known, fromCache: true };

  const maxRetries = options.maxRetries ?? 20;
  for (let attempt = 1; ; attempt++) {
    throwIfAborted(options.signal);
    const res = await fetch("/api/tts/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "gemini", voiceId, text }),
      signal: options.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.audioBase64) {
      const bytes = Uint8Array.from(atob(data.audioBase64), (c) => c.charCodeAt(0)).buffer;
      cache.set(cacheKey, bytes);
      return { bytes, fromCache: false };
    }
    if (res.status !== 429 || attempt > maxRetries) {
      throw new Error(data?.message || "Impossible de générer la voix Gemini.");
    }
    const serverDelay = Number(data?.retryAfterSec);
    const waitSec =
      Number.isFinite(serverDelay) && serverDelay > 0
        ? Math.min(120, Math.max(5, Math.ceil(serverDelay)))
        : Math.min(60, 20 + attempt * 5);

    await waitWithCountdown(waitSec, sceneIndex, totalScenes, attempt, progress, options);
  }
}

/** Voix de chaque scène, durée calée sur la voix, reprise automatique avec décompte sur quota Gemini */
export async function narrateProject(
  project: ProjectState,
  progress: (t: string) => void,
  gate: () => Promise<void> = async () => {},
  options: NarrationOptions = {}
) {
  if (!project.scenes.length) throw new Error("Aucune scène à raconter.");
  const voiceId = options.voiceId || "Charon";
  const ctx = new AudioContext({ sampleRate: 24000 });
  try {
    const voices: AudioBuffer[] = [];
    for (const [i, scene] of project.scenes.entries()) {
      throwIfAborted(options.signal);
      await gate();
      progress(`Voix off ${i + 1}/${project.scenes.length}`);
      const { bytes, fromCache } = await speech(
        scene.narration,
        i,
        project.scenes.length,
        progress,
        { ...options, voiceId }
      );
      voices.push(await ctx.decodeAudioData(bytes.slice(0)));
      options.onCacheProgress?.(getCachedNarrationCount(project, voiceId), project.scenes.length);
      // Small breathing room between live Gemini free-tier requests to reduce immediate 429 bursts
      if (!fromCache && i < project.scenes.length - 1) {
        await sleepAbortable(1200, options.signal);
      }
    }
    let time = 0;
    const scenes = project.scenes.map((scene, i) => {
      const next = project.scenes[i + 1];
      const pause = !next || next.chapter !== scene.chapter ? 1.2 : 0.5;
      const duration = Number((voices[i].duration + pause).toFixed(2));
      const placed = { ...scene, startTime: Number(time.toFixed(2)), duration };
      time += duration;
      return placed;
    });
    const track = ctx.createBuffer(1, Math.ceil(time * ctx.sampleRate), ctx.sampleRate);
    scenes.forEach((s, i) => track.getChannelData(0).set(
      voices[i].getChannelData(0).subarray(0, track.length - Math.round(s.startTime * ctx.sampleRate)),
      Math.round(s.startTime * ctx.sampleRate)
    ));
    const subtitles = project.subtitles.map((sub) => {
      const i = project.scenes.findIndex((s) => s.id === sub.sceneId);
      if (i < 0) return sub;
      const old = project.scenes[i];
      const ratio = scenes[i].duration / old.duration;
      return { ...sub, startTime: scenes[i].startTime + (sub.startTime - old.startTime) * ratio, duration: sub.duration * ratio };
    });
    options.onCountdown?.(null);
    return {
      scenes,
      subtitles,
      audioUrl: URL.createObjectURL(audioBufferSliceToWavBlob(track)),
      audioName: `Voix off Gemini (${voiceId})`,
      duration: Number(track.duration.toFixed(2)),
      waveform: computeWaveformPeaks(track, 440),
      silenceCount: scenes.length - 1,
      sfx: scenes.filter((s, i) => i === 0 || s.chapter !== scenes[i - 1].chapter)
        .map((s, i) => ({ sfxType: i === 0 ? ("cinematic-hit" as const) : ("whoosh" as const), startTime: s.startTime })),
    };
  } finally {
    options.onCountdown?.(null);
    ctx.close();
  }
}
