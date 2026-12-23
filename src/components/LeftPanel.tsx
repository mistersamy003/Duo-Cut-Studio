import React, { useEffect, useRef, useState } from "react";
import {
  Captions,
  FolderOpen,
  ImagePlus,
  Layers,
  Mic,
  Music,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
  Volume2,
  Wand2,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import {
  BROLL_SUGGESTIONS,
  MUSIC_CATALOG,
  SFX_CATALOG,
  SUBTITLE_PRESETS,
  TRANSITION_OPTIONS,
} from "../data/presets";
import type { BgMusicId, LeftPanelTab, MediaAsset, TransitionType } from "../types/editor";
import { audioEngine } from "../engine/audioEngine";
import { ttsEngine } from "../engine/ttsEngine";
import { buildPollinationsUrl } from "../engine/demoGenerator";
import { formatRulerTime } from "../engine/canvasRenderer";

const TABS: Array<{ id: LeftPanelTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "ai", label: "IA & Script", icon: Wand2 },
  { id: "media", label: "Médias", icon: FolderOpen },
  { id: "subtitles", label: "Sous-titres", icon: Captions },
  { id: "transitions", label: "Effets", icon: Layers },
  { id: "audio", label: "Audio & SFX", icon: Music },
];

export const LeftPanel: React.FC = () => {
  const {
    project,
    leftTab,
    setLeftTab,
    currentTime,
    setCurrentTime,
    selected,
    setSelected,
    dispatch,
    regenerateSceneImage,
    setAutoModalOpen,
    showToast,
  } = useEditor();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const [brollQuery, setBrollQuery] = useState("");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [aiSubTab, setAiSubTab] = useState<"storyboard" | "voice">("storyboard");

  useEffect(() => {
    const loadVoices = () => setVoices(ttsEngine.getVoices());
    loadVoices();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
      return () => window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
    }
    return undefined;
  }, []);

  const handleLocalUpload = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      const url = URL.createObjectURL(file);
      const isVideo = file.type.startsWith("video/");
      const isAudio = file.type.startsWith("audio/");
      if (isAudio) {
        dispatch({
          type: "UPDATE_MUSIC_SETTINGS",
          patch: { customAudioUrl: url, customAudioName: file.name },
        });
        showToast(`Piste audio chargée : ${file.name}`);
        return;
      }
      const asset: MediaAsset = {
        id: `local-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: file.name.replace(/\.[^/.]+$/, ""),
        url,
        type: isVideo ? "video" : "image",
        source: "local",
      };
      dispatch({ type: "ADD_MEDIA_ASSET", asset });
      dispatch({ type: "ADD_SCENE_FROM_ASSET", asset });
    });
    showToast(`${files.length} média(s) importé(s) dans le projet`);
  };

  const handleAddBroll = (name: string, prompt: string) => {
    const w = project.aspectRatio === "16:9" ? 1280 : 720;
    const h = project.aspectRatio === "16:9" ? 720 : 1280;
    const url = buildPollinationsUrl(prompt, w, h, Math.floor(Math.random() * 99999));
    const asset: MediaAsset = {
      id: `broll-${Date.now()}`,
      name,
      url,
      type: "image",
      source: "pollinations",
      prompt,
    };
    dispatch({ type: "ADD_MEDIA_ASSET", asset });
    dispatch({ type: "ADD_SCENE_FROM_ASSET", asset });
    showToast(`B-Roll « ${name} » ajouté à la timeline`);
  };

  const totalWords = project.scenes.reduce(
    (sum, s) => sum + s.narration.split(/\s+/).filter(Boolean).length,
    0
  );

  return (
    <aside
      className="w-[330px] xl:w-[356px] shrink-0 bg-[#18181C] border-r border-[#27272A] flex min-h-0 select-none"
      aria-label="Médias et outils"
    >
      {/* Vertical Icon Rail */}
      <nav className="w-[68px] shrink-0 bg-[#131317] border-r border-[#27272A] py-2 flex flex-col items-center gap-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = leftTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setLeftTab(tab.id)}
              className={`w-14 py-2.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors ${
                active
                  ? "bg-[#22222B] text-[#A78BFA]"
                  : "text-[#9A9AA6] hover:text-white hover:bg-[#1B1B22]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none whitespace-nowrap">
                {tab.label.split(" ")[0]}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Active Drawer Content */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        {/* Drawer Header */}
        <div className="h-11 shrink-0 px-4 border-b border-[#27272A] flex items-center justify-between">
          <h2 className="text-xs font-semibold text-white">
            {TABS.find((t) => t.id === leftTab)?.label}
          </h2>
          {leftTab === "ai" && (
            <span className="text-[11px] font-mono-time text-[#9A9AA6]">
              {totalWords} mots
            </span>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4">
          {/* TAB 1: GÉNÉRATEUR IA (Script, Storyboard, Voix Off) */}
          {leftTab === "ai" && (
            <>
              <button
                type="button"
                onClick={() => setAutoModalOpen(true)}
                className="w-full py-2.5 px-3 rounded-lg bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Création Automatique (5+ min)
              </button>

              <div className="grid grid-cols-2 bg-[#111115] border border-[#27272A] rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setAiSubTab("storyboard")}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                    aiSubTab === "storyboard" ? "bg-[#23232C] text-white" : "text-[#9A9AA6] hover:text-white"
                  }`}
                >
                  Storyboard ({project.scenes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAiSubTab("voice")}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                    aiSubTab === "voice" ? "bg-[#23232C] text-white" : "text-[#9A9AA6] hover:text-white"
                  }`}
                >
                  <Mic className="w-3 h-3" />
                  Voix Off
                </button>
              </div>

              {aiSubTab === "storyboard" && (
                <div className="space-y-2">
                  {project.scenes.map((scene) => {
                    const isSelected = selected?.kind === "scene" && selected.id === scene.id;
                    return (
                      <div
                        key={scene.id}
                        onClick={() => {
                          setSelected({ kind: "scene", id: scene.id });
                          setCurrentTime(scene.startTime);
                        }}
                        className={`p-2 rounded-lg border cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-[#22202E] border-[#7C5CFF]"
                            : "bg-[#131317] border-[#27272A] hover:border-[#3A3A44]"
                        }`}
                      >
                        <div className="flex gap-2.5">
                          <div className="w-16 h-10 rounded overflow-hidden bg-[#0A0A0D] shrink-0 relative">
                            <img
                              src={scene.mediaUrl}
                              alt={scene.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-semibold text-white truncate">
                                {scene.title}
                              </span>
                              <span className="text-[10px] font-mono-time text-[#9A9AA6] shrink-0">
                                {formatRulerTime(scene.startTime)} · {scene.duration.toFixed(1)}s
                              </span>
                            </div>
                            <p className="text-[11px] text-[#A1A1AA] line-clamp-2 mt-0.5 leading-snug">
                              {scene.narration}
                            </p>
                          </div>
                        </div>

                        <div className="mt-2 pt-1.5 border-t border-[#23232A] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              ttsEngine.speak(scene.narration, project.voiceSettings);
                            }}
                            className="flex items-center gap-1 text-[10px] font-medium text-[#A1A1AA] hover:text-white transition-colors"
                          >
                            <Play className="w-2.5 h-2.5" />
                            Voix
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              regenerateSceneImage(scene.id);
                            }}
                            className="flex items-center gap-1 text-[10px] font-medium text-[#A78BFA] hover:text-white transition-colors"
                          >
                            <RefreshCw className="w-2.5 h-2.5" />
                            Image IA
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {aiSubTab === "voice" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs py-1">
                    <span className="text-[#E4E4E7] font-medium">Activer la synthèse vocale</span>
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

                  <div className="space-y-1.5">
                    <label className="text-xs text-[#A1A1AA] block">Voix française (navigateur)</label>
                    <select
                      value={project.voiceSettings.voiceURI}
                      onChange={(e) =>
                        dispatch({
                          type: "UPDATE_VOICE_SETTINGS",
                          patch: { voiceURI: e.target.value },
                        })
                      }
                      className="w-full bg-[#111115] border border-[#2C2C35] rounded-md px-2.5 py-2 text-xs text-white outline-none focus:border-[#7C5CFF]"
                    >
                      <option value="">Voix française par défaut</option>
                      {voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#A1A1AA]">Débit</span>
                      <span className="font-mono-time text-white">{project.voiceSettings.rate.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.7}
                      max={1.5}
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

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#A1A1AA]">Tonalité</span>
                      <span className="font-mono-time text-white">{project.voiceSettings.pitch.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.7}
                      max={1.3}
                      step={0.05}
                      value={project.voiceSettings.pitch}
                      onChange={(e) =>
                        dispatch({
                          type: "UPDATE_VOICE_SETTINGS",
                          patch: { pitch: Number(e.target.value) },
                        })
                      }
                      className="studio-slider w-full"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const sample =
                          project.scenes[0]?.narration ||
                          "Bienvenue dans Duo Cut Studio, votre éditeur vidéo automatisé.";
                        ttsEngine.speak(sample, project.voiceSettings);
                      }}
                      className="flex-1 py-2 px-3 rounded-lg bg-[#24242D] hover:bg-[#30303C] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 text-[#7C5CFF]" />
                      Pré-écouter
                    </button>
                    <button
                      type="button"
                      onClick={() => ttsEngine.stop()}
                      className="py-2 px-3 rounded-lg bg-[#1C1C22] hover:bg-[#272730] text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
                    >
                      Stop
                    </button>
                  </div>

                  <p className="text-[11px] text-[#9A9AA6] leading-relaxed">
                    La synthèse vocale utilise l&apos;API native gratuite du navigateur (<span className="font-mono-time">speechSynthesis</span>). Aucune clé ni quota requis.
                  </p>
                </div>
              )}
            </>
          )}

          {/* TAB 2: BIBLIOTHÈQUE MÉDIAS & B-ROLL */}
          {leftTab === "media" && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,video/*,audio/*"
                className="hidden"
                onChange={(e) => handleLocalUpload(e.target.files)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleLocalUpload(e.dataTransfer.files);
                }}
                className="w-full py-5 px-3 rounded-lg border border-dashed border-[#3B3B46] hover:border-[#7C5CFF] bg-[#131317] hover:bg-[#191824] flex flex-col items-center justify-center gap-1.5 transition-colors"
              >
                <Upload className="w-5 h-5 text-[#7C5CFF]" />
                <span className="text-xs font-semibold text-white">Importer images, vidéos ou audio</span>
                <span className="text-[11px] text-[#9A9AA6]">Glisser-déposer ou parcourir</span>
              </button>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#E4E4E7]">Médias du projet</h3>
                <div className="grid grid-cols-2 gap-2">
                  {project.mediaLibrary.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => {
                        dispatch({ type: "ADD_SCENE_FROM_ASSET", asset });
                        showToast(`« ${asset.name} » ajouté à la timeline`);
                      }}
                      className="group rounded-lg overflow-hidden border border-[#27272A] hover:border-[#7C5CFF] bg-[#121216] text-left transition-colors"
                    >
                      <div className="aspect-video w-full bg-[#0A0A0D] overflow-hidden relative">
                        {asset.type === "video" ? (
                          <video src={asset.url} className="w-full h-full object-cover" muted />
                        ) : (
                          <img
                            src={asset.url}
                            alt={asset.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        )}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Plus className="w-5 h-5 text-white" />
                        </div>
                      </div>
                      <p className="px-2 py-1.5 text-[11px] text-[#D4D4D8] truncate">{asset.name}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-[#27272A]">
                <h3 className="text-xs font-semibold text-[#E4E4E7]">Générateur B-Roll gratuit (Pollinations.ai)</h3>
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={brollQuery}
                      onChange={(e) => setBrollQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && brollQuery.trim()) {
                          handleAddBroll(brollQuery.trim(), `${brollQuery.trim()}, cinematic documentary 16:9 shot, no text`);
                          setBrollQuery("");
                        }
                      }}
                      placeholder="Décrire un plan B-Roll..."
                      className="w-full bg-[#111115] border border-[#2C2C35] rounded-md pl-8 pr-2 py-1.5 text-xs text-white outline-none focus:border-[#7C5CFF]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!brollQuery.trim()) return;
                      handleAddBroll(brollQuery.trim(), `${brollQuery.trim()}, cinematic documentary 16:9 shot, no text`);
                      setBrollQuery("");
                    }}
                    className="px-2.5 rounded-md bg-[#7C5CFF] hover:bg-[#8A6EFF] text-white text-xs font-semibold flex items-center"
                    title="Générer et ajouter"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  {BROLL_SUGGESTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleAddBroll(item.name, item.prompt)}
                      className="w-full px-2.5 py-2 rounded-md bg-[#131317] hover:bg-[#1E1E26] border border-[#27272A] flex items-center justify-between text-left transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#E4E4E7] truncate">{item.name}</p>
                        <p className="text-[10px] text-[#9A9AA6]">{item.category}</p>
                      </div>
                      <Plus className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 3: SOUS-TITRES ANIMÉS */}
          {leftTab === "subtitles" && (
            <div className="space-y-2.5">
              <p className="text-xs text-[#9A9AA6] leading-relaxed">
                Appliquez un style de sous-titres animés à l&apos;ensemble de la timeline en un clic.
              </p>

              {SUBTITLE_PRESETS.map((preset) => {
                const active = project.subtitlePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      dispatch({ type: "APPLY_SUBTITLE_PRESET_ALL", presetId: preset.id });
                      showToast(`Style « ${preset.name} » appliqué à toutes les scènes`);
                    }}
                    className={`w-full p-3 rounded-lg border text-left transition-colors ${
                      active
                        ? "bg-[#201E2E] border-[#7C5CFF]"
                        : "bg-[#131317] border-[#27272A] hover:border-[#3D3D49]"
                    }`}
                  >
                    <div className="h-11 rounded bg-[#0A0A0D] flex items-center justify-center gap-1.5 px-2 mb-2 overflow-hidden">
                      {preset.sampleWords.map((word, idx) => (
                        <span
                          key={word}
                          style={{
                            fontFamily: preset.fontFamily,
                            color: idx === 1 ? preset.accentColor : preset.textColor,
                          }}
                          className={`text-xs sm:text-sm font-extrabold ${preset.uppercase ? "uppercase" : ""}`}
                        >
                          {word}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">{preset.name}</span>
                      {active && <span className="text-[10px] font-medium text-[#A78BFA]">Actif</span>}
                    </div>
                    <p className="text-[11px] text-[#9A9AA6] mt-0.5 leading-snug">{preset.description}</p>
                  </button>
                );
              })}
            </div>
          )}

          {/* TAB 4: TRANSITIONS & EFFETS */}
          {leftTab === "transitions" && (
            <div className="space-y-5">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#E4E4E7]">Transitions entre les plans</h3>
                <div className="grid grid-cols-2 gap-2">
                  {TRANSITION_OPTIONS.map((t) => {
                    const active = project.defaultTransition === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          dispatch({ type: "APPLY_TRANSITION_ALL", transition: t.id as TransitionType });
                          showToast(`Transition « ${t.label} » appliquée partout`);
                        }}
                        className={`p-2.5 rounded-lg border text-left transition-colors ${
                          active
                            ? "bg-[#201E2E] border-[#7C5CFF] text-white"
                            : "bg-[#131317] border-[#27272A] hover:border-[#3D3D49] text-[#E4E4E7]"
                        }`}
                      >
                        <p className="text-xs font-semibold">{t.label}</p>
                        <p className="text-[10px] text-[#9A9AA6] mt-0.5 leading-snug">{t.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3.5 pt-3 border-t border-[#27272A]">
                <h3 className="text-xs font-semibold text-[#E4E4E7]">Effets cinématiques globaux</h3>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#A1A1AA]">Grain de film</span>
                    <span className="font-mono-time text-white">{project.globalEffects.filmGrain}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={project.globalEffects.filmGrain}
                    onChange={(e) =>
                      dispatch({ type: "UPDATE_GLOBAL_EFFECTS", patch: { filmGrain: Number(e.target.value) } })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#A1A1AA]">Particules atmosphériques</span>
                    <span className="font-mono-time text-white">{project.globalEffects.particles}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={project.globalEffects.particles}
                    onChange={(e) =>
                      dispatch({ type: "UPDATE_GLOBAL_EFFECTS", patch: { particles: Number(e.target.value) } })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#A1A1AA]">Vignette sombre</span>
                    <span className="font-mono-time text-white">{project.globalEffects.vignette}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={project.globalEffects.vignette}
                    onChange={(e) =>
                      dispatch({ type: "UPDATE_GLOBAL_EFFECTS", patch: { vignette: Number(e.target.value) } })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#A1A1AA]">Halo chromatique</span>
                    <span className="font-mono-time text-white">{project.globalEffects.chromatic}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={project.globalEffects.chromatic}
                    onChange={(e) =>
                      dispatch({ type: "UPDATE_GLOBAL_EFFECTS", patch: { chromatic: Number(e.target.value) } })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <label className="flex items-center justify-between text-xs pt-1">
                  <span className="text-[#E4E4E7]">Bandes cinéma (Letterbox)</span>
                  <input
                    type="checkbox"
                    checked={project.globalEffects.letterbox}
                    onChange={(e) =>
                      dispatch({ type: "UPDATE_GLOBAL_EFFECTS", patch: { letterbox: e.target.checked } })
                    }
                    className="accent-[#7C5CFF] w-4 h-4"
                  />
                </label>
              </div>
            </div>
          )}

          {/* TAB 5: AUDIO & SFX */}
          {leftTab === "audio" && (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#E4E4E7]">Musique de fond</h3>
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="text-[11px] font-medium text-[#A78BFA] hover:text-white transition-colors"
                  >
                    Importer MP3
                  </button>
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => handleLocalUpload(e.target.files)}
                  />
                </div>

                <div className="space-y-1.5">
                  {MUSIC_CATALOG.map((track) => {
                    const active =
                      !project.musicSettings.customAudioUrl && project.musicSettings.trackId === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => {
                          dispatch({
                            type: "UPDATE_MUSIC_SETTINGS",
                            patch: { trackId: track.id as BgMusicId, customAudioUrl: undefined, customAudioName: undefined },
                          });
                          if (track.id === "none") {
                            audioEngine.stopMusic();
                          } else {
                            audioEngine.startMusic(track.id as BgMusicId, project.musicSettings.volume);
                            window.setTimeout(() => audioEngine.stopMusic(), 3200);
                          }
                        }}
                        className={`w-full px-3 py-2 rounded-lg border text-left transition-colors flex items-center justify-between ${
                          active
                            ? "bg-[#201E2E] border-[#7C5CFF]"
                            : "bg-[#131317] border-[#27272A] hover:border-[#3D3D49]"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{track.name}</p>
                          <p className="text-[10px] text-[#9A9AA6] truncate">{track.mood}</p>
                        </div>
                        <span className="font-mono-time text-[10px] text-[#9A9AA6] shrink-0 ml-2">{track.bpm}</span>
                      </button>
                    );
                  })}
                </div>

                {project.musicSettings.customAudioName && (
                  <p className="text-[11px] text-[#A78BFA] truncate">
                    Fichier chargé : {project.musicSettings.customAudioName}
                  </p>
                )}

                <div className="space-y-1.5 pt-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#A1A1AA]">Volume musique</span>
                    <span className="font-mono-time text-white">
                      {Math.round(project.musicSettings.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(project.musicSettings.volume * 100)}
                    onChange={(e) =>
                      dispatch({ type: "UPDATE_MUSIC_SETTINGS", patch: { volume: Number(e.target.value) / 100 } })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-[#27272A]">
                <h3 className="text-xs font-semibold text-[#E4E4E7]">Bruitages (SFX Web Audio API)</h3>
                <div className="space-y-1.5">
                  {SFX_CATALOG.map((sfx) => (
                    <div
                      key={sfx.id}
                      className="px-2.5 py-2 rounded-lg bg-[#131317] border border-[#27272A] flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => audioEngine.playSfx(sfx.id, 0.75)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left group"
                        title="Pré-écouter"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#38BDF8] shrink-0 group-hover:scale-110 transition-transform" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate">{sfx.name}</p>
                          <p className="text-[10px] text-[#9A9AA6] truncate">{sfx.description}</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          dispatch({ type: "ADD_SFX", sfxType: sfx.id, startTime: currentTime });
                          audioEngine.playSfx(sfx.id, 0.65);
                          showToast(`« ${sfx.name} » ajouté à ${currentTime.toFixed(1)}s`);
                        }}
                        title="Placer à la tête de lecture"
                        className="p-1.5 rounded bg-[#23232C] hover:bg-[#7C5CFF] text-white transition-colors shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
