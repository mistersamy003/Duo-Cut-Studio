import { ProjectState } from "../types/editor";
import { audioBufferSliceToWavBlob, computeWaveformPeaks } from "./audioSplitter";

const cache = new Map<string, ArrayBuffer>(); // évite de repayer le quota après une erreur
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function speech(text: string, progress: (t: string) => void) {
  const known = cache.get(text);
  if (known) return known;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch("/api/tts/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "gemini", voiceId: "Charon", text }),
    });
    const data = await res.json();
    if (res.ok) {
      const bytes = Uint8Array.from(atob(data.audioBase64), (c) => c.charCodeAt(0)).buffer;
      cache.set(text, bytes);
      return bytes;
    }
    if (res.status !== 429 || attempt >= 3) throw new Error(data.message);
    progress("Quota par minute atteint, reprise dans 40 s…");
    await wait(40000);
  }
}

/** Voix de chaque scène, durée calée sur la voix, pause entre les phrases et les chapitres */
export async function narrateProject(
  project: ProjectState,
  progress: (t: string) => void,
  gate: () => Promise<void> = async () => {}
) {
  if (!project.scenes.length) throw new Error("Aucune scène à raconter.");
  const ctx = new AudioContext({ sampleRate: 24000 });
  try {
    const voices: AudioBuffer[] = [];
    for (const [i, scene] of project.scenes.entries()) {
      await gate();
      progress(`Voix off ${i + 1}/${project.scenes.length}`);
      voices.push(await ctx.decodeAudioData((await speech(scene.narration, progress)).slice(0)));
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
    return {
      scenes,
      subtitles,
      audioUrl: URL.createObjectURL(audioBufferSliceToWavBlob(track)),
      audioName: "Voix off Gemini",
      duration: Number(track.duration.toFixed(2)),
      waveform: computeWaveformPeaks(track, 440),
      silenceCount: scenes.length - 1,
      // Bruitages discrets : ouverture, puis chaque nouveau chapitre
      sfx: scenes.filter((s, i) => i === 0 || s.chapter !== scenes[i - 1].chapter)
        .map((s, i) => ({ sfxType: i === 0 ? ("cinematic-hit" as const) : ("whoosh" as const), startTime: s.startTime })),
    };
  } finally {
    ctx.close();
  }
}
