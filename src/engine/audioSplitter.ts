import type { SceneClip, SubtitleClip } from "../types/editor";

export interface AnalyzedVoiceAudio {
  combinedBuffer: AudioBuffer;
  wavUrl: string;
  duration: number;
  waveform: number[];
  silenceMidpoints: number[];
  blockBoundaries: number[]; // Cumulative end times of each uploaded MP3 block
}

export interface AlignmentResult {
  scenes: SceneClip[];
  subtitles: SubtitleClip[];
  totalDuration: number;
  snappedCuts: number;
}

function writeString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Encodes a mono/stereo AudioBuffer slice into a downloadable/playable 16-bit PCM WAV Blob.
 */
export function audioBufferSliceToWavBlob(
  buffer: AudioBuffer,
  startSec = 0,
  endSec = buffer.duration
): Blob {
  const sampleRate = buffer.sampleRate;
  const startSample = Math.max(0, Math.floor(startSec * sampleRate));
  const endSample = Math.min(buffer.length, Math.max(startSample + 1, Math.floor(endSec * sampleRate)));
  const frameCount = endSample - startSample;
  const channels = Math.min(2, buffer.numberOfChannels);
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frameCount * blockAlign;

  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  writeString(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, "WAVE");
  writeString(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, "data");
  view.setUint32(40, dataSize, true);

  const channelData: Float32Array[] = [];
  for (let ch = 0; ch < channels; ch++) {
    channelData.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < frameCount; i++) {
    for (let ch = 0; ch < channels; ch++) {
      const s = Math.max(-1, Math.min(1, channelData[ch][startSample + i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}

function concatAudioBuffers(ctx: AudioContext, buffers: AudioBuffer[]): { buffer: AudioBuffer; blockBoundaries: number[] } {
  if (buffers.length === 1) {
    return { buffer: buffers[0], blockBoundaries: [buffers[0].duration] };
  }
  const sampleRate = buffers[0].sampleRate;
  const channels = Math.min(2, Math.max(...buffers.map((b) => b.numberOfChannels)));
  // Add a tiny natural 0.25s breath between concatenated MP3 blocks
  const gapSamples = Math.floor(sampleRate * 0.25);

  const totalLength = buffers.reduce(
    (sum, b, idx) => sum + Math.round((b.length / b.sampleRate) * sampleRate) + (idx > 0 ? gapSamples : 0),
    0
  );

  const out = ctx.createBuffer(channels, Math.max(1, totalLength), sampleRate);
  const blockBoundaries: number[] = [];
  let cursor = 0;

  buffers.forEach((b, idx) => {
    if (idx > 0) cursor += gapSamples;
    const ratio = b.sampleRate / sampleRate;
    const dstLen = Math.round((b.length / b.sampleRate) * sampleRate);
    for (let ch = 0; ch < channels; ch++) {
      const src = b.getChannelData(Math.min(ch, b.numberOfChannels - 1));
      const dst = out.getChannelData(ch);
      for (let i = 0; i < dstLen && cursor + i < totalLength; i++) {
        const srcIdx = Math.min(src.length - 1, Math.floor(i * ratio));
        dst[cursor + i] = src[srcIdx];
      }
    }
    cursor += dstLen;
    blockBoundaries.push(Number((cursor / sampleRate).toFixed(2)));
  });

  return { buffer: out, blockBoundaries };
}

export function computeWaveformPeaks(buffer: AudioBuffer, barsCount = 420): number[] {
  const data = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(data.length / barsCount));
  const peaks: number[] = [];
  let maxPeak = 0.001;

  for (let i = 0; i < barsCount; i++) {
    const start = i * blockSize;
    let sumSq = 0;
    let count = 0;
    const step = Math.max(1, Math.floor(blockSize / 64));
    for (let j = start; j < Math.min(data.length, start + blockSize); j += step) {
      const v = data[j];
      sumSq += v * v;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    peaks.push(rms);
    if (rms > maxPeak) maxPeak = rms;
  }

  return peaks.map((p) => Math.max(6, Math.min(98, Math.round((p / maxPeak) * 96))));
}

/**
 * Detects natural pauses / silence midpoints inside a voiceover AudioBuffer
 * using adaptive RMS energy thresholding.
 */
function detectSilenceMidpoints(buffer: AudioBuffer, minSilenceSec = 0.22): number[] {
  const data = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  const windowSize = Math.max(1, Math.floor(sampleRate * 0.04)); // 40ms windows
  const numWindows = Math.floor(data.length / windowSize);
  const energies: number[] = new Array(numWindows);
  let sumEnergy = 0;

  for (let w = 0; w < numWindows; w++) {
    const start = w * windowSize;
    let sq = 0;
    const step = 4;
    let c = 0;
    for (let i = start; i < start + windowSize && i < data.length; i += step) {
      sq += data[i] * data[i];
      c++;
    }
    const rms = c > 0 ? Math.sqrt(sq / c) : 0;
    energies[w] = rms;
    sumEnergy += rms;
  }

  const avg = numWindows > 0 ? sumEnergy / numWindows : 0.02;
  const threshold = Math.max(0.008, avg * 0.34);

  const midpoints: number[] = [];
  let silenceStart = -1;

  for (let w = 0; w < numWindows; w++) {
    if (energies[w] < threshold) {
      if (silenceStart === -1) silenceStart = w;
    } else if (silenceStart !== -1) {
      const durSec = ((w - silenceStart) * windowSize) / sampleRate;
      if (durSec >= minSilenceSec) {
        const midWindow = (silenceStart + w) / 2;
        midpoints.push(Number(((midWindow * windowSize) / sampleRate).toFixed(2)));
      }
      silenceStart = -1;
    }
  }

  return midpoints;
}

export async function analyzeVoiceoverFiles(files: File[]): Promise<AnalyzedVoiceAudio> {
  if (files.length === 0) {
    throw new Error("Aucun fichier audio sélectionné.");
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();

  try {
    const decoded: AudioBuffer[] = [];
    for (const file of files) {
      const arr = await file.arrayBuffer();
      const buf = await ctx.decodeAudioData(arr);
      decoded.push(buf);
    }

    const { buffer: combinedBuffer, blockBoundaries } = concatAudioBuffers(ctx, decoded);
    const wavBlob = audioBufferSliceToWavBlob(combinedBuffer);
    const wavUrl = URL.createObjectURL(wavBlob);
    const waveform = computeWaveformPeaks(combinedBuffer, 440);
    const silenceMidpoints = detectSilenceMidpoints(combinedBuffer, 0.22);

    return {
      combinedBuffer,
      wavUrl,
      duration: Number(combinedBuffer.duration.toFixed(2)),
      waveform,
      silenceMidpoints,
      blockBoundaries,
    };
  } finally {
    ctx.close().catch(() => {});
  }
}

/**
 * Aligns every scene & subtitle precisely to the real duration and silence pauses
 * of the imported voiceover MP3(s), weighted by each scene's narration length.
 */
export function alignScenesToVoiceAudio(
  scenes: SceneClip[],
  subtitles: SubtitleClip[],
  analyzed: AnalyzedVoiceAudio
): AlignmentResult {
  if (scenes.length === 0) {
    return { scenes, subtitles, totalDuration: analyzed.duration, snappedCuts: 0 };
  }

  const weights = scenes.map((s) => {
    const clean = s.narration.trim();
    return Math.max(8, clean.length);
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  const cuts: number[] = [0];
  let accWeight = 0;
  let snappedCuts = 0;

  for (let i = 0; i < scenes.length - 1; i++) {
    accWeight += weights[i];
    const idealTime = (accWeight / totalWeight) * analyzed.duration;
    const prevCut = cuts[cuts.length - 1];
    const minCut = prevCut + 1.4;
    const remainingScenes = scenes.length - 1 - i;
    const maxCut = analyzed.duration - remainingScenes * 1.4;

    // Look for nearest detected silence pause within +/- 1.8 seconds of the ideal text-weighted cut
    let bestTime = Math.max(minCut, Math.min(maxCut, idealTime));
    let bestDist = 1.85;

    for (const mid of analyzed.silenceMidpoints) {
      if (mid >= minCut && mid <= maxCut) {
        const d = Math.abs(mid - idealTime);
        if (d < bestDist) {
          bestDist = d;
          bestTime = mid;
        }
      }
    }

    if (bestDist < 1.85) snappedCuts++;
    cuts.push(Number(bestTime.toFixed(2)));
  }
  cuts.push(Number(analyzed.duration.toFixed(2)));

  const nextScenes: SceneClip[] = scenes.map((s, idx) => {
    const startTime = cuts[idx];
    const duration = Math.max(1.2, Number((cuts[idx + 1] - startTime).toFixed(2)));
    return { ...s, startTime, duration };
  });

  const bySceneId = new Map<string, SceneClip>();
  nextScenes.forEach((s) => bySceneId.set(s.id, s));

  const nextSubs: SubtitleClip[] = subtitles.map((sub) => {
    if (sub.sceneId && bySceneId.has(sub.sceneId)) {
      const sc = bySceneId.get(sub.sceneId)!;
      return { ...sub, startTime: sc.startTime, duration: sc.duration };
    }
    return sub;
  });

  return {
    scenes: nextScenes,
    subtitles: nextSubs,
    totalDuration: analyzed.duration,
    snappedCuts,
  };
}

/**
 * Generates standard YouTube .SRT subtitles content from timeline SubtitleClips.
 */
export function buildSrtContent(subtitles: SubtitleClip[]): string {
  const fmt = (sec: number): string => {
    const safe = Math.max(0, sec);
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = Math.floor(safe % 60);
    const ms = Math.floor((safe - Math.floor(safe)) * 1000);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
  };

  return subtitles
    .filter((sub) => sub.text.trim().length > 0)
    .map(
      (sub, idx) =>
        `${idx + 1}\n${fmt(sub.startTime)} --> ${fmt(sub.startTime + sub.duration)}\n${sub.text.trim()}`
    )
    .join("\n\n");
}
