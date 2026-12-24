import { useNarration } from "./useNarration";
import { getCachedNarrationCount, type NarrationCountdown } from "../engine/narrate";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  Play,
  Scissors,
  Square,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import {
  UNIFIED_VOICE_PROFILES,
  type TtsProviderId,
} from "../data/voiceProfiles";
import { ttsEngine } from "../engine/ttsEngine";
import { audioEngine } from "../engine/audioEngine";
import {
  alignScenesToVoiceAudio,
  analyzeVoiceoverFiles,
  audioBufferSliceToWavBlob,
  buildSrtContent,
} from "../engine/audioSplitter";

interface ProviderStatus {
  browser: boolean;
  elevenlabs: boolean;
  minimax: boolean;
}

function formatDurationMMSS(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const VoiceStudioTab: React.FC = () => {
  const { project, dispatch, activeScene, voiceAudioBufferRef, showToast } = useEditor();

  const [provider, setProvider] = useState<TtsProviderId>("gemini");
  const [profileId, setProfileId] = useState<string>(UNIFIED_VOICE_PROFILES[0].id);
  const [autoFallback, setAutoFallback] = useState(true);
  const [status, setStatus] = useState<ProviderStatus>({
    browser: true,
    elevenlabs: false,
    minimax: false,
  });

  const [generating, setGenerating] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [lastSnappedCount, setLastSnappedCount] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [generatedAudioUrl, setGeneratedAudioUrl] = useState<string | null>(null);
  const [generatedSourceLabel, setGeneratedSourceLabel] = useState<string | null>(null);
  const narrate = useNarration();
  const [narration, setNarration] = useState("");
  const [geminiVoice, setGeminiVoice] = useState("Charon");
  const [countdown, setCountdown] = useState<NarrationCountdown | null>(null);
  const [cachedScenes, setCachedScenes] = useState(0);
  const abortNarrationRef = useRef<AbortController | null>(null);
  const skipWaitRef = useRef<(() => void) | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetch("/api/tts/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setStatus(d as ProviderStatus);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setCachedScenes(getCachedNarrationCount(project, geminiVoice));
  }, [project.scenes, geminiVoice]);

  useEffect(() => {
    const loadVoices = () => setVoices(ttsEngine.getVoices());
    loadVoices();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
      return () => window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
    }
    return undefined;
  }, []);

  useEffect(() => {
    return () => {
      if (generatedAudioUrl) URL.revokeObjectURL(generatedAudioUrl);
    };
  }, [generatedAudioUrl]);

  const activeProfile =
    UNIFIED_VOICE_PROFILES.find((p) => p.id === profileId) ?? UNIFIED_VOICE_PROFILES[0];

  const matchedBrowserVoiceURI = useMemo(() => {
    const frVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("fr"));
    const pool = frVoices.length > 0 ? frVoices : voices;
    const hit = pool.find((v) =>
      activeProfile.browserKeywords.some((kw) => v.name.toLowerCase().includes(kw))
    );
    return hit?.voiceURI || project.voiceSettings.voiceURI || "";
  }, [voices, activeProfile, project.voiceSettings.voiceURI]);

  // Split full script into clean chunks (~1400 chars) for pasting into ElevenLabs / MiniMax web UI
  const scriptChunks = useMemo(() => {
    const chunks: string[] = [];
    let current = "";
    project.scenes.forEach((sc) => {
      const sentence = sc.narration.trim();
      if (!sentence) return;
      if ((current + " " + sentence).length > 1400 && current) {
        chunks.push(current.trim());
        current = sentence;
      } else {
        current = current ? `${current} ${sentence}` : sentence;
      }
    });
    if (current.trim()) chunks.push(current.trim());
    return chunks;
  }, [project.scenes]);

  const totalChars = useMemo(
    () => project.scenes.reduce((sum, s) => sum + s.narration.length, 0),
    [project.scenes]
  );

  const safeProjectSlug =
    project.projectName.toLowerCase().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "video";

  const narrateAll = async () => {
    setErrorMsg(null);
    setCountdown(null);
    const controller = new AbortController();
    abortNarrationRef.current = controller;
    try {
      await narrate(setNarration, undefined, {
        voiceId: geminiVoice,
        signal: controller.signal,
        skipWaitRef,
        onCountdown: setCountdown,
        onCacheProgress: (count) => setCachedScenes(count),
      });
      showToast("Voix off de toutes les scènes prête ✓");
    } catch (err) {
      const msg = (err as Error)?.message || "Erreur lors de la génération de la voix off.";
      setErrorMsg(msg);
      setCachedScenes(getCachedNarrationCount(project, geminiVoice));
    } finally {
      abortNarrationRef.current = null;
      skipWaitRef.current = null;
      setCountdown(null);
      setNarration("");
    }
  };

  const stopNarration = () => {
    abortNarrationRef.current?.abort();
  };

  const resumeNow = () => {
    skipWaitRef.current?.();
  };

  const callServerTts = async (targetProvider: "gemini" | "elevenlabs" | "minimax", text: string) => {
    const voiceId =
      targetProvider === "gemini" ? geminiVoice :
      targetProvider === "elevenlabs"
        ? activeProfile.elevenLabsVoiceId
        : activeProfile.minimaxVoiceId;
    const res = await fetch("/api/tts/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: targetProvider,
        text,
        voiceId,
        speed: project.voiceSettings.rate,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.message || `Erreur ${targetProvider}`);
    }
    const bytes = Uint8Array.from(atob(data.audioBase64), (c) => c.charCodeAt(0));
    return new Blob([bytes], { type: data.mimeType || "audio/mpeg" });
  };

  const handleGenerateVoice = async () => {
    const text =
      activeScene?.narration ||
      project.scenes[0]?.narration ||
      "Bienvenue dans Duo Cut Studio.";

    setErrorMsg(null);
    if (provider === "browser") {
      ttsEngine.speak(text, {
        ...project.voiceSettings,
        voiceURI: matchedBrowserVoiceURI,
      });
      setGeneratedSourceLabel(`Voix navigateur (${activeProfile.label})`);
      return;
    }

    setGenerating(true);
    try {
      const order: Array<"gemini" | "elevenlabs" | "minimax"> =
        provider === "gemini" ? ["gemini"] : provider === "elevenlabs" ? ["elevenlabs", "minimax"] : ["minimax", "elevenlabs"];
      const attempts = autoFallback ? order : [provider];

      let lastErr = "";
      for (const eng of attempts) {
        try {
          const blob = await callServerTts(eng, text);
          if (generatedAudioUrl) URL.revokeObjectURL(generatedAudioUrl);
          const url = URL.createObjectURL(blob);
          setGeneratedAudioUrl(url);
          setGeneratedSourceLabel(
            `${eng === "gemini" ? "Gemini" : eng === "elevenlabs" ? "ElevenLabs" : "MiniMax Audio"} · ${activeProfile.label}`
          );
          showToast(
            `Audio généré via ${eng === "gemini" ? "Gemini" : eng === "elevenlabs" ? "ElevenLabs" : "MiniMax Audio"} !`
          );
          setGenerating(false);
          return;
        } catch (err) {
          lastErr = err instanceof Error ? err.message : String(err);
        }
      }

      if (autoFallback) {
        ttsEngine.speak(text, {
          ...project.voiceSettings,
          voiceURI: matchedBrowserVoiceURI,
        });
        setGeneratedSourceLabel(`Bascule auto → Voix navigateur (${activeProfile.label})`);
      }
      setErrorMsg(lastErr);
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyChunk = async (chunk: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(chunk);
      showToast(`Bloc ${idx + 1} copié (${chunk.length} car.)`);
    } catch {
      showToast("Copie impossible dans ce navigateur.");
    }
  };

  const handleDownloadFullScript = () => {
    const body = scriptChunks
      .map((c, i) => `=== BLOC ${i + 1} (${c.length} caractères) ===\n\n${c}`)
      .join("\n\n\n");
    const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `script-voix-off-${safeProjectSlug}.txt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Script découpé téléchargé (.txt)");
  };

  const handleExportSrt = () => {
    const srt = buildSrtContent(project.subtitles);
    if (!srt) {
      showToast("Aucun sous-titre à exporter.");
      return;
    }
    const blob = new Blob([srt], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeProjectSlug}.srt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Sous-titres YouTube exportés (.srt)");
  };

  const handleImportVoiceover = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setAnalyzing(true);
    setErrorMsg(null);
    try {
      const analyzed = await analyzeVoiceoverFiles(files);

      // Clean previous session blob URL if any
      const prevUrl = project.voiceSettings.importedAudioUrl;
      if (prevUrl && prevUrl.startsWith("blob:")) {
        audioEngine.stopVoiceoverTrack();
        URL.revokeObjectURL(prevUrl);
      }

      voiceAudioBufferRef.current = analyzed.combinedBuffer;

      const aligned = alignScenesToVoiceAudio(project.scenes, project.subtitles, analyzed);
      const displayName =
        files.length === 1 ? files[0].name : `${files.length} blocs MP3 fusionnés`;

      dispatch({
        type: "ALIGN_TO_VOICEOVER",
        scenes: aligned.scenes,
        subtitles: aligned.subtitles,
        audioUrl: analyzed.wavUrl,
        audioName: displayName,
        duration: analyzed.duration,
        waveform: analyzed.waveform,
        silenceCount: analyzed.silenceMidpoints.length,
      });

      setLastSnappedCount(aligned.snappedCuts);
      showToast(
        `Voix off calée (${formatDurationMMSS(analyzed.duration)}) · ${aligned.snappedCuts} raccord(s) sur silences`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Impossible de lire ce fichier audio.";
      setErrorMsg(msg);
      showToast("Erreur lors de l'analyse audio");
    } finally {
      setAnalyzing(false);
      if (uploadInputRef.current) uploadInputRef.current.value = "";
    }
  };

  const handleDownloadActiveSceneWav = () => {
    const buffer = voiceAudioBufferRef.current;
    if (!buffer || !activeScene) {
      showToast("Réimportez votre fichier MP3 dans cette session pour découper la scène.");
      return;
    }
    const blob = audioBufferSliceToWavBlob(
      buffer,
      activeScene.startTime,
      activeScene.startTime + activeScene.duration
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const idx = Math.max(1, project.scenes.findIndex((s) => s.id === activeScene.id) + 1);
    a.download = `${safeProjectSlug}-scene-${String(idx).padStart(2, "0")}.wav`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Extrait audio « ${activeScene.title} » téléchargé (.wav)`);
  };

  const handleClearImportedVoice = () => {
    const prevUrl = project.voiceSettings.importedAudioUrl;
    audioEngine.stopVoiceoverTrack();
    if (prevUrl && prevUrl.startsWith("blob:")) {
      URL.revokeObjectURL(prevUrl);
    }
    voiceAudioBufferRef.current = null;
    setLastSnappedCount(null);
    dispatch({ type: "CLEAR_IMPORTED_VOICE" });
    showToast("Voix off importée retirée de la timeline");
  };

  const hasImportedVoice = Boolean(project.voiceSettings.importedAudioName);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#E4E4E7] font-medium">Lecture voix off navigateur</span>
        <input
          type="checkbox"
          checked={project.voiceSettings.enabled}
          onChange={(e) =>
            dispatch({
              type: "UPDATE_VOICE_SETTINGS",
              patch: { enabled: e.target.checked },
            })
          }
          className="accent-[#7C5CFF] w-4 h-4"
        />
      </div>

      {/* Engine Selector */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-[#E4E4E7] block">Moteur de voix off</label>
        <div className="grid grid-cols-3 gap-1 bg-[#111115] border border-[#27272A] rounded-lg p-0.5">
          {(
            [
              { id: "gemini", label: "Gemini (gratuit)", ok: (status as any).gemini },
              { id: "elevenlabs", label: "ElevenLabs", ok: status.elevenlabs },
              { id: "minimax", label: "MiniMax", ok: status.minimax },
              { id: "browser", label: "Gratuit", ok: true },
            ] as const
          ).map((item) => {
            const active = provider === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setProvider(item.id)}
                className={`py-1.5 px-1 rounded-md text-[11px] font-medium transition-colors flex flex-col items-center leading-tight ${
                  active ? "bg-[#242136] text-white" : "text-[#9A9AA6] hover:text-white"
                }`}
              >
                <span>{item.label}</span>
                <span className={`text-[9px] mt-0.5 ${item.ok ? "text-emerald-400" : "text-[#71717A]"}`}>
                  {item.ok ? "Prêt" : "Config"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Unified Voice Lock */}
      <div className="space-y-1.5 p-2.5 rounded-lg bg-[#131318] border border-[#27272A]">
        <label className="text-[11px] font-semibold text-[#E4E4E7] flex items-center gap-1.5">
          <Lock className="w-3 h-3 text-[#A78BFA]" />
          Profil vocal verrouillé (voix identique)
        </label>
        <select
          value={profileId}
          onChange={(e) => {
            const nextId = e.target.value;
            setProfileId(nextId);
            const prof = UNIFIED_VOICE_PROFILES.find((p) => p.id === nextId);
            if (prof) {
              const hit = voices.find((v) =>
                prof.browserKeywords.some((kw) => v.name.toLowerCase().includes(kw))
              );
              if (hit) {
                dispatch({
                  type: "UPDATE_VOICE_SETTINGS",
                  patch: { voiceURI: hit.voiceURI },
                });
              }
            }
          }}
          className="w-full bg-[#0F0F13] border border-[#2F2F39] rounded px-2 py-1.5 text-xs text-white outline-none focus:border-[#7C5CFF]"
        >
          {UNIFIED_VOICE_PROFILES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <p className="text-[10px] text-[#9A9AA6] leading-snug">{activeProfile.description}</p>
        <p className="text-[10px] font-mono-time text-[#8E8E9E]">
          EL: {activeProfile.elevenLabsVoiceId.slice(0, 8)}… · MM: {activeProfile.minimaxVoiceId}
        </p>
      </div>

      {/* Gemini batch narration with resume & live quota countdown */}
      {provider === "gemini" && (
        <div className="space-y-2">
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={Boolean(narration)}
              onClick={narrateAll}
              className="flex-1 rounded-lg bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] py-2 px-3 text-xs font-semibold text-white disabled:opacity-70 flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {narration ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : <Play className="w-3.5 h-3.5 shrink-0" />}
              <span className="truncate">
                {narration
                  ? narration
                  : cachedScenes > 0 && cachedScenes < project.scenes.length
                    ? `Continuer (${cachedScenes}/${project.scenes.length} prêtes)`
                    : "Voix off de toutes les scènes"}
              </span>
            </button>
            {narration && (
              <button
                type="button"
                onClick={stopNarration}
                title="Mettre en pause et garder les scènes déjà prêtes"
                className="rounded-lg bg-[#272732] hover:bg-rose-600/80 border border-[#383847] px-2.5 text-xs font-semibold text-white flex items-center gap-1 shrink-0"
              >
                <Square className="w-3 h-3" /> Stop
              </button>
            )}
          </div>

          {countdown && (
            <div className="p-2.5 rounded-lg bg-[#161529] border border-[#7C5CFF]/60 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1.5 text-[#E4E4E7] font-medium">
                  <Clock className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                  Quota Gemini (scène {countdown.sceneIndex + 1}/{countdown.totalScenes})
                </span>
                <span className="font-mono-time text-sm font-bold text-[#38BDF8] tabular-nums">
                  {countdown.secondsLeft} s
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[#24243A] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#7C5CFF] to-[#38BDF8] transition-all duration-1000 ease-linear"
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, ((countdown.totalSeconds - countdown.secondsLeft) / Math.max(1, countdown.totalSeconds)) * 100)
                    )}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#A1A1AA]">
                  Reprise automatique à 0 s · tentative {countdown.attempt}
                </span>
                <button
                  type="button"
                  onClick={resumeNow}
                  className="px-2 py-1 rounded bg-[#7C5CFF] hover:bg-[#8E71FF] text-[10px] font-semibold text-white whitespace-nowrap shrink-0"
                >
                  Reprendre maintenant
                </button>
              </div>
            </div>
          )}

          <select aria-label="Voix Gemini" value={geminiVoice} onChange={(e) => setGeminiVoice(e.target.value)}
            className="w-full rounded-lg bg-[#131317] border border-[#27272A] p-2 text-xs text-white">
            {[["Charon", "posée, informative"], ["Kore", "ferme"], ["Aoede", "légère"], ["Sulafat", "chaleureuse"], ["Puck", "enjouée"], ["Gacrux", "mûre"]].map(([v, d]) => (
              <option key={v} value={v}>{v} : {d}</option>
            ))}
          </select>
        </div>
      )}
        <label className="flex items-center justify-between text-[11px] text-[#D4D4D8] cursor-pointer">
        <span>Bascule auto (ElevenLabs → MiniMax → Gratuit)</span>
        <input
          type="checkbox"
          checked={autoFallback}
          onChange={(e) => setAutoFallback(e.target.checked)}
          className="accent-[#7C5CFF] w-3.5 h-3.5"
        />
      </label>

      {/* Speed slider */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="text-[#A1A1AA]">Débit vocal</span>
          <span className="font-mono-time text-white">{project.voiceSettings.rate.toFixed(2)}×</span>
        </div>
        <input
          type="range"
          min={0.7}
          max={1.4}
          step={0.05}
          value={project.voiceSettings.rate}
          onChange={(e) =>
            dispatch({
              type: "UPDATE_VOICE_SETTINGS",
              patch: { rate: Number(e.target.value) },
            })
          }
          className="studio-slider w-full"
        />
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          disabled={generating}
          onClick={handleGenerateVoice}
          className="flex-1 py-2 px-3 rounded-lg bg-[#7C5CFF] hover:bg-[#8A6EFF] disabled:opacity-60 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
        >
          {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
          {provider === "browser" ? "Pré-écouter" : "Générer la scène"}
        </button>
        <button
          type="button"
          onClick={() => ttsEngine.stop()}
          className="py-2 px-3 rounded-lg bg-[#1E1E26] hover:bg-[#2A2A34] text-xs font-medium text-[#A1A1AA] hover:text-white whitespace-nowrap"
        >
          Stop
        </button>
      </div>

      {generatedSourceLabel && (
        <p className="text-[10px] text-[#A7F3D0] font-mono-time">
          Dernière source : {generatedSourceLabel}
        </p>
      )}

      {generatedAudioUrl && (
        <audio controls src={generatedAudioUrl} className="w-full h-8" />
      )}

      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-amber-950/35 border border-amber-500/40 text-[11px] text-amber-100 flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Manual Studio Companion: split script + multi-MP3 auto-alignment */}
      <div className="pt-3 border-t border-[#27272A] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold text-[#E4E4E7] truncate">
            Blocs à coller ({totalChars.toLocaleString("fr-FR")} car.)
          </h3>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportSrt}
              className="text-[10px] font-medium text-[#60A5FA] hover:text-white flex items-center gap-1 whitespace-nowrap"
              title="Exporter les sous-titres YouTube (.srt)"
            >
              <FileText className="w-3 h-3" /> .SRT
            </button>
            <button
              type="button"
              onClick={handleDownloadFullScript}
              className="text-[10px] font-medium text-[#A78BFA] hover:text-white flex items-center gap-1 whitespace-nowrap"
              title="Télécharger le script découpé (.txt)"
            >
              <Download className="w-3 h-3" /> .TXT
            </button>
          </div>
        </div>

        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
          {scriptChunks.map((chunk, idx) => (
            <div
              key={idx}
              className="px-2.5 py-1.5 rounded bg-[#121216] border border-[#25252D] flex items-center justify-between gap-2 text-[11px]"
            >
              <span className="text-[#D4D4D8] truncate">
                Bloc {idx + 1} ·{" "}
                <span className="font-mono-time text-[#9A9AA6]">{chunk.length} car.</span>
              </span>
              <button
                type="button"
                onClick={() => handleCopyChunk(chunk, idx)}
                className="p-1 rounded bg-[#22222B] hover:bg-[#7C5CFF] text-white transition-colors shrink-0"
                title={`Copier le bloc ${idx + 1}`}
              >
                <Copy className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          <a
            href="https://elevenlabs.io/app/speech-synthesis"
            target="_blank"
            rel="noreferrer"
            className="py-1.5 px-2 rounded bg-[#1B1B22] hover:bg-[#262632] border border-[#2D2D38] text-[#D4D4D8] flex items-center justify-center gap-1 whitespace-nowrap"
          >
            ElevenLabs <ExternalLink className="w-2.5 h-2.5" />
          </a>
          <a
            href="https://www.minimax.io/audio"
            target="_blank"
            rel="noreferrer"
            className="py-1.5 px-2 rounded bg-[#1B1B22] hover:bg-[#262632] border border-[#2D2D38] text-[#D4D4D8] flex items-center justify-center gap-1 whitespace-nowrap"
          >
            MiniMax <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>

        {/* Multi-MP3 Upload & Automatic Silence Alignment */}
        <input
          ref={uploadInputRef}
          type="file"
          accept="audio/*"
          multiple
          className="hidden"
          onChange={(e) => handleImportVoiceover(e.target.files)}
        />
        <button
          type="button"
          disabled={analyzing}
          onClick={() => uploadInputRef.current?.click()}
          className="w-full py-2.5 px-3 rounded-lg border border-dashed border-[#4B4478] hover:border-[#7C5CFF] bg-[#161423] hover:bg-[#1D1930] disabled:opacity-60 text-xs font-medium text-[#E4E4E7] flex items-center justify-center gap-1.5 transition-colors"
        >
          {analyzing ? (
            <Loader2 className="w-3.5 h-3.5 text-[#A78BFA] animate-spin shrink-0" />
          ) : (
            <Upload className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
          )}
          <span className="truncate">
            {analyzing
              ? "Analyse des silences & synchro..."
              : "Importer & caler voix off (.mp3 / .wav)"}
          </span>
        </button>

        {/* Active Synced Voiceover Status Box */}
        {hasImportedVoice && (
          <div className="p-2.5 rounded-lg bg-[#10201B] border border-emerald-500/35 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-emerald-100 truncate">
                    {project.voiceSettings.importedAudioName}
                  </p>
                  <p className="text-[10px] font-mono-time text-emerald-300/90 mt-0.5">
                    {formatDurationMMSS(project.voiceSettings.importedAudioDuration ?? 0)} ·{" "}
                    {project.voiceSettings.silenceCount ?? 0} silences détectés
                    {lastSnappedCount !== null ? ` · ${lastSnappedCount} calés` : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClearImportedVoice}
                title="Retirer la voix off importée"
                className="p-1 rounded hover:bg-rose-500/20 text-[#9A9AA6] hover:text-rose-300 transition-colors shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-emerald-200/80 flex items-center gap-1">
                  <Volume2 className="w-3 h-3" /> Volume voix off
                </span>
                <span className="font-mono-time text-white">
                  {Math.round(project.voiceSettings.volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(project.voiceSettings.volume * 100)}
                onChange={(e) =>
                  dispatch({
                    type: "UPDATE_VOICE_SETTINGS",
                    patch: { volume: Number(e.target.value) / 100 },
                  })
                }
                className="studio-slider w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleDownloadActiveSceneWav}
                className="py-1.5 px-2 rounded bg-[#18332B] hover:bg-[#20453A] border border-emerald-500/30 text-[10px] font-medium text-emerald-100 flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                title="Télécharger l'extrait audio de la scène sélectionnée"
              >
                <Scissors className="w-3 h-3" /> WAV scène
              </button>
              <button
                type="button"
                onClick={handleExportSrt}
                className="py-1.5 px-2 rounded bg-[#182638] hover:bg-[#213650] border border-sky-500/30 text-[10px] font-medium text-sky-100 flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                title="Exporter les sous-titres synchronisés pour YouTube"
              >
                <FileText className="w-3 h-3" /> Export .SRT
              </button>
            </div>
          </div>
        )}

        <p className="text-[10px] text-[#8E8E9E] leading-relaxed">
          Sélectionnez 1 ou plusieurs MP3 (Bloc 1, 2, 3…) : l&apos;outil les fusionne, détecte les
          silences et cale automatiquement chaque image et sous-titre sur la voix off.
        </p>
      </div>
    </div>
  );
};
