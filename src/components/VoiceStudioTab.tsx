import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  Play,
  Upload,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import {
  UNIFIED_VOICE_PROFILES,
  type TtsProviderId,
} from "../data/voiceProfiles";
import { ttsEngine } from "../engine/ttsEngine";

interface ProviderStatus {
  browser: boolean;
  elevenlabs: boolean;
  minimax: boolean;
}

export const VoiceStudioTab: React.FC = () => {
  const { project, dispatch, activeScene, showToast } = useEditor();

  const [provider, setProvider] = useState<TtsProviderId>("browser");
  const [profileId, setProfileId] = useState<string>(UNIFIED_VOICE_PROFILES[0].id);
  const [autoFallback, setAutoFallback] = useState(true);
  const [status, setStatus] = useState<ProviderStatus>({
    browser: true,
    elevenlabs: false,
    minimax: false,
  });

  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [generatedAudioUrl, setGeneratedAudioUrl] = useState<string | null>(null);
  const [generatedSourceLabel, setGeneratedSourceLabel] = useState<string | null>(null);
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

  // Auto-match best browser voice when locking a profile
  const matchedBrowserVoiceURI = useMemo(() => {
    const frVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("fr"));
    const pool = frVoices.length > 0 ? frVoices : voices;
    const hit = pool.find((v) =>
      activeProfile.browserKeywords.some((kw) => v.name.toLowerCase().includes(kw))
    );
    return hit?.voiceURI || project.voiceSettings.voiceURI || "";
  }, [voices, activeProfile, project.voiceSettings.voiceURI]);

  // Split full script into clean chunks (~1400 chars) for easy pasting into ElevenLabs / MiniMax web UI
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

  const callServerTts = async (targetProvider: "elevenlabs" | "minimax", text: string) => {
    const voiceId =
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
      const order: Array<"elevenlabs" | "minimax"> =
        provider === "elevenlabs" ? ["elevenlabs", "minimax"] : ["minimax", "elevenlabs"];
      const attempts = autoFallback ? order : [provider];

      let lastErr = "";
      for (const eng of attempts) {
        try {
          const blob = await callServerTts(eng, text);
          if (generatedAudioUrl) URL.revokeObjectURL(generatedAudioUrl);
          const url = URL.createObjectURL(blob);
          setGeneratedAudioUrl(url);
          setGeneratedSourceLabel(
            `${eng === "elevenlabs" ? "ElevenLabs" : "MiniMax Audio"} · ${activeProfile.label}`
          );
          showToast(
            `Audio généré via ${eng === "elevenlabs" ? "ElevenLabs" : "MiniMax Audio"} !`
          );
          setGenerating(false);
          return;
        } catch (err) {
          lastErr = err instanceof Error ? err.message : String(err);
        }
      }

      // Clean fallback to free browser voice if enabled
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
    a.download = `script-voix-off-${project.projectName.toLowerCase().replace(/[^a-z0-9]+/gi, "-") || "video"}.txt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Script découpé téléchargé (.txt)");
  };

  const handleImportVoiceover = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    dispatch({
      type: "UPDATE_MUSIC_SETTINGS",
      patch: { customAudioUrl: url, customAudioName: file.name },
    });
    showToast(`Voix off importée : ${file.name}`);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#E4E4E7] font-medium">Lecture voix off auto</span>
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
        <p className="text-[10px] text-[#9A9AA6] leading-snug">
          {activeProfile.description}
        </p>
        <p className="text-[10px] font-mono-time text-[#8E8E9E]">
          ID EL: {activeProfile.elevenLabsVoiceId.slice(0, 8)}… · MM: {activeProfile.minimaxVoiceId}
        </p>
      </div>

      {/* Fallback toggle */}
      <label className="flex items-center justify-between text-[11px] text-[#D4D4D8] cursor-pointer">
        <span>Bascule auto (ElevenLabs → MiniMax → Gratuit)</span>
        <input
          type="checkbox"
          checked={autoFallback}
          onChange={(e) => setAutoFallback(e.target.checked)}
          className="accent-[#7C5CFF] w-3.5 h-3.5"
        />
      </label>

      {/* Speed & pitch sliders */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="text-[#A1A1AA]">Débit</span>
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
          className="flex-1 py-2 px-3 rounded-lg bg-[#7C5CFF] hover:bg-[#8A6EFF] disabled:opacity-60 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
        >
          {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
          {provider === "browser" ? "Pré-écouter" : "Générer la scène"}
        </button>
        <button
          type="button"
          onClick={() => ttsEngine.stop()}
          className="py-2 px-3 rounded-lg bg-[#1E1E26] hover:bg-[#2A2A34] text-xs font-medium text-[#A1A1AA] hover:text-white"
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

      {/* Manual Studio Companion: split script + MP3 import */}
      <div className="pt-3 border-t border-[#27272A] space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold text-[#E4E4E7]">
            Blocs prêts à coller ({totalChars.toLocaleString("fr-FR")} car.)
          </h3>
          <button
            type="button"
            onClick={handleDownloadFullScript}
            className="text-[10px] font-medium text-[#A78BFA] hover:text-white flex items-center gap-1"
          >
            <Download className="w-3 h-3" /> .TXT
          </button>
        </div>

        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
          {scriptChunks.map((chunk, idx) => (
            <div
              key={idx}
              className="px-2.5 py-1.5 rounded bg-[#121216] border border-[#25252D] flex items-center justify-between gap-2 text-[11px]"
            >
              <span className="text-[#D4D4D8] truncate">
                Bloc {idx + 1} · <span className="font-mono-time text-[#9A9AA6]">{chunk.length} car.</span>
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
            className="py-1.5 px-2 rounded bg-[#1B1B22] hover:bg-[#262632] border border-[#2D2D38] text-[#D4D4D8] flex items-center justify-center gap-1"
          >
            ElevenLabs <ExternalLink className="w-2.5 h-2.5" />
          </a>
          <a
            href="https://www.minimax.io/audio"
            target="_blank"
            rel="noreferrer"
            className="py-1.5 px-2 rounded bg-[#1B1B22] hover:bg-[#262632] border border-[#2D2D38] text-[#D4D4D8] flex items-center justify-center gap-1"
          >
            MiniMax <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>

        <input
          ref={uploadInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => handleImportVoiceover(e.target.files?.[0])}
        />
        <button
          type="button"
          onClick={() => uploadInputRef.current?.click()}
          className="w-full py-2 px-3 rounded-lg border border-dashed border-[#3B3B48] hover:border-[#7C5CFF] bg-[#121216] text-xs font-medium text-[#E4E4E7] flex items-center justify-center gap-1.5 transition-colors"
        >
          <Upload className="w-3.5 h-3.5 text-[#7C5CFF]" />
          Importer ma voix off (.mp3 / .wav)
        </button>

        <p className="text-[10px] text-[#8E8E9E] leading-relaxed">
          Utilisez vos profils navigateur manuellement pour ElevenLabs/MiniMax puis importez vos MP3 ici, ou configurez les clés API serveur dans Settings &gt; Secrets.
        </p>
      </div>
    </div>
  );
};
