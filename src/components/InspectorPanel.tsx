import React, { useEffect, useRef, useState } from "react";
import {
  Copy,
  ImagePlus,
  Play,
  SlidersHorizontal,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import {
  MOTION_OPTIONS,
  SUBTITLE_PRESETS,
  TRANSITION_OPTIONS,
} from "../data/presets";
import type { KenBurnsMotion, SubtitlePresetId, TransitionType } from "../types/editor";
import { audioEngine } from "../engine/audioEngine";
import { ttsEngine } from "../engine/ttsEngine";

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step = 1, unit = "", onChange }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-xs">
      <span className="text-[#A1A1AA]">{label}</span>
      <span className="font-mono-time text-[#E4E4E7]">
        {Number.isInteger(step) ? Math.round(value) : value.toFixed(1)}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="studio-slider w-full"
    />
  </div>
);

export const InspectorPanel: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const {
    project,
    selected,
    dispatch,
    regenerateSceneImage,
    deleteSelected,
    showToast,
  } = useEditor();

  const selectedScene =
    selected?.kind === "scene" ? project.scenes.find((s) => s.id === selected.id) : null;
  const selectedSub =
    selected?.kind === "subtitle" ? project.subtitles.find((s) => s.id === selected.id) : null;
  const selectedSfx =
    selected?.kind === "sfx" ? project.sfxClips.find((s) => s.id === selected.id) : null;

  const [isPreviewingSfx, setIsPreviewingSfx] = useState(false);
  const sfxPreviewTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setIsPreviewingSfx(false);
    if (sfxPreviewTimerRef.current !== null) {
      window.clearTimeout(sfxPreviewTimerRef.current);
      sfxPreviewTimerRef.current = null;
    }
  }, [selected?.id]);

  useEffect(() => {
    return () => {
      if (sfxPreviewTimerRef.current !== null) {
        window.clearTimeout(sfxPreviewTimerRef.current);
      }
    };
  }, []);

  return (
    <aside
      className="w-[min(320px,90vw)] lg:w-[290px] xl:w-[310px] shrink-0 h-full bg-[#18181C] border-l border-[#27272A] flex flex-col min-h-0 select-none"
      aria-label="Inspecteur de propriétés"
    >
      <div className="h-11 shrink-0 px-4 border-b border-[#27272A] flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#F4F4F6]">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#7C5CFF]" />
          <span>Inspecteur</span>
        </div>
        <div className="flex items-center gap-1">
          {selected && (
            <button
              type="button"
              onClick={deleteSelected}
              title="Supprimer la sélection"
              className="p-1.5 rounded text-[#9A9AA6] hover:text-rose-400 hover:bg-[#24242B] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer l'inspecteur"
              className="lg:hidden p-1.5 rounded text-[#9A9AA6] hover:text-white hover:bg-[#24242B] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
        {/* Scene Inspector */}
        {selectedScene && (
          <>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#27272A]">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{selectedScene.title}</p>
                <p className="text-xs text-[#9A9AA6] truncate">{selectedScene.chapter}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: "DUPLICATE_SCENE", id: selectedScene.id });
                  showToast("Scène dupliquée");
                }}
                title="Dupliquer cette scène"
                className="p-1.5 rounded-md bg-[#22222A] hover:bg-[#2C2C35] text-[#E4E4E7] transition-colors shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-[#E4E4E7]">Animation & Transition</h3>

              <div className="space-y-1.5">
                <label className="text-xs text-[#A1A1AA] block">Mouvement Ken Burns</label>
                <select
                  value={selectedScene.motion}
                  onChange={(e) =>
                    dispatch({
                      type: "UPDATE_SCENE",
                      id: selectedScene.id,
                      patch: { motion: e.target.value as KenBurnsMotion },
                    })
                  }
                  className="w-full bg-[#111115] border border-[#2C2C35] rounded-md px-2.5 py-2 text-xs text-white outline-none focus:border-[#7C5CFF]"
                >
                  {MOTION_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#A1A1AA] block">Transition entrante</label>
                <select
                  value={selectedScene.transition}
                  onChange={(e) =>
                    dispatch({
                      type: "UPDATE_SCENE",
                      id: selectedScene.id,
                      patch: { transition: e.target.value as TransitionType },
                    })
                  }
                  className="w-full bg-[#111115] border border-[#2C2C35] rounded-md px-2.5 py-2 text-xs text-white outline-none focus:border-[#7C5CFF]"
                >
                  {TRANSITION_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <SliderRow
                label="Durée de la scène"
                value={selectedScene.duration}
                min={2}
                max={20}
                step={0.1}
                unit="s"
                onChange={(v) =>
                  dispatch({
                    type: "UPDATE_SCENE",
                    id: selectedScene.id,
                    patch: { duration: v },
                  })
                }
              />
            </div>

            <div className="space-y-3 pt-3 border-t border-[#27272A]">
              <h3 className="text-xs font-semibold text-[#E4E4E7]">Cadrage & Lumière</h3>
              <SliderRow
                label="Échelle"
                value={Math.round(selectedScene.scale * 100)}
                min={70}
                max={220}
                unit="%"
                onChange={(v) =>
                  dispatch({
                    type: "UPDATE_SCENE",
                    id: selectedScene.id,
                    patch: { scale: v / 100 },
                  })
                }
              />
              <SliderRow
                label="Position X"
                value={selectedScene.offsetX}
                min={-40}
                max={40}
                unit="%"
                onChange={(v) =>
                  dispatch({
                    type: "UPDATE_SCENE",
                    id: selectedScene.id,
                    patch: { offsetX: v },
                  })
                }
              />
              <SliderRow
                label="Position Y"
                value={selectedScene.offsetY}
                min={-40}
                max={40}
                unit="%"
                onChange={(v) =>
                  dispatch({
                    type: "UPDATE_SCENE",
                    id: selectedScene.id,
                    patch: { offsetY: v },
                  })
                }
              />
              <SliderRow
                label="Opacité"
                value={Math.round(selectedScene.opacity * 100)}
                min={0}
                max={100}
                unit="%"
                onChange={(v) =>
                  dispatch({
                    type: "UPDATE_SCENE",
                    id: selectedScene.id,
                    patch: { opacity: v / 100 },
                  })
                }
              />
              <SliderRow
                label="Luminosité"
                value={selectedScene.brightness}
                min={50}
                max={150}
                unit="%"
                onChange={(v) =>
                  dispatch({
                    type: "UPDATE_SCENE",
                    id: selectedScene.id,
                    patch: { brightness: v },
                  })
                }
              />
              <SliderRow
                label="Contraste"
                value={selectedScene.contrast}
                min={60}
                max={160}
                unit="%"
                onChange={(v) =>
                  dispatch({
                    type: "UPDATE_SCENE",
                    id: selectedScene.id,
                    patch: { contrast: v },
                  })
                }
              />
            </div>

            <div className="space-y-3 pt-3 border-t border-[#27272A]">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#E4E4E7]">Voix off de la scène</h3>
                <button
                  type="button"
                  onClick={() => ttsEngine.speak(selectedScene.narration, project.voiceSettings)}
                  className="flex items-center gap-1 text-[11px] font-medium text-[#A78BFA] hover:text-white transition-colors"
                >
                  <Play className="w-3 h-3" />
                  Écouter
                </button>
              </div>
              <textarea
                rows={3}
                value={selectedScene.narration}
                onChange={(e) =>
                  dispatch({
                    type: "UPDATE_SCENE",
                    id: selectedScene.id,
                    patch: { narration: e.target.value },
                  })
                }
                className="w-full bg-[#111115] border border-[#2C2C35] rounded-md p-2.5 text-xs text-[#F4F4F6] leading-relaxed outline-none focus:border-[#7C5CFF] resize-none"
              />
            </div>

            <div className="space-y-2.5 pt-3 border-t border-[#27272A]">
              <h3 className="text-xs font-semibold text-[#E4E4E7]">Prompt visuel IA</h3>
              <textarea
                rows={3}
                value={selectedScene.imagePrompt}
                onChange={(e) =>
                  dispatch({
                    type: "UPDATE_SCENE",
                    id: selectedScene.id,
                    patch: { imagePrompt: e.target.value },
                  })
                }
                className="w-full bg-[#111115] border border-[#2C2C35] rounded-md p-2.5 text-xs text-[#D4D4D8] leading-relaxed outline-none focus:border-[#7C5CFF] resize-none"
              />
              <button
                type="button"
                onClick={() => regenerateSceneImage(selectedScene.id)}
                className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold bg-[#24242D] hover:bg-[#2F2F3B] text-white border border-[#32323E] transition-colors"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#7C5CFF]" />
                Régénérer l&apos;image (Pollinations.ai)
              </button>
            </div>
          </>
        )}

        {/* Subtitle Inspector */}
        {selectedSub && (
          <div className="space-y-4">
            <div className="pb-3 border-b border-[#27272A]">
              <p className="text-sm font-semibold text-white">Sous-titre animé</p>
              <p className="text-xs text-[#9A9AA6] font-mono-time">
                {selectedSub.startTime.toFixed(1)}s · {selectedSub.duration.toFixed(1)}s
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#A1A1AA] block">Texte affiché</label>
              <textarea
                rows={3}
                value={selectedSub.text}
                onChange={(e) =>
                  dispatch({
                    type: "UPDATE_SUBTITLE",
                    id: selectedSub.id,
                    patch: { text: e.target.value },
                  })
                }
                className="w-full bg-[#111115] border border-[#2C2C35] rounded-md p-2.5 text-xs text-white outline-none focus:border-[#7C5CFF] resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#A1A1AA] block">Style prédéfini</label>
              <select
                value={selectedSub.presetId}
                onChange={(e) => {
                  const p = SUBTITLE_PRESETS.find((item) => item.id === e.target.value);
                  if (!p) return;
                  dispatch({
                    type: "UPDATE_SUBTITLE",
                    id: selectedSub.id,
                    patch: {
                      presetId: p.id as SubtitlePresetId,
                      fontFamily: p.fontFamily,
                      fontSize: p.fontSize,
                      accentColor: p.accentColor,
                      textColor: p.textColor,
                      uppercase: p.uppercase,
                      karaoke: p.karaoke,
                      yPercent: p.yPercent,
                    },
                  });
                }}
                className="w-full bg-[#111115] border border-[#2C2C35] rounded-md px-2.5 py-2 text-xs text-white outline-none focus:border-[#7C5CFF]"
              >
                {SUBTITLE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <SliderRow
              label="Taille de police"
              value={selectedSub.fontSize}
              min={26}
              max={88}
              unit="px"
              onChange={(v) =>
                dispatch({
                  type: "UPDATE_SUBTITLE",
                  id: selectedSub.id,
                  patch: { fontSize: v },
                })
              }
            />

            <SliderRow
              label="Position verticale"
              value={selectedSub.yPercent}
              min={15}
              max={92}
              unit="%"
              onChange={(v) =>
                dispatch({
                  type: "UPDATE_SUBTITLE",
                  id: selectedSub.id,
                  patch: { yPercent: v },
                })
              }
            />

            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="space-y-1 text-xs text-[#A1A1AA]">
                <span className="block">Couleur texte</span>
                <input
                  type="color"
                  value={selectedSub.textColor}
                  onChange={(e) =>
                    dispatch({
                      type: "UPDATE_SUBTITLE",
                      id: selectedSub.id,
                      patch: { textColor: e.target.value },
                    })
                  }
                  className="w-full h-8 rounded bg-[#111115] border border-[#2C2C35] p-0.5"
                />
              </label>
              <label className="space-y-1 text-xs text-[#A1A1AA]">
                <span className="block">Surbrillance</span>
                <input
                  type="color"
                  value={selectedSub.accentColor}
                  onChange={(e) =>
                    dispatch({
                      type: "UPDATE_SUBTITLE",
                      id: selectedSub.id,
                      patch: { accentColor: e.target.value },
                    })
                  }
                  className="w-full h-8 rounded bg-[#111115] border border-[#2C2C35] p-0.5"
                />
              </label>
            </div>

            <div className="flex items-center justify-between pt-2 text-xs">
              <span className="text-[#D4D4D8]">Karaoké mot à mot</span>
              <input
                type="checkbox"
                checked={selectedSub.karaoke}
                onChange={(e) =>
                  dispatch({
                    type: "UPDATE_SUBTITLE",
                    id: selectedSub.id,
                    patch: { karaoke: e.target.checked },
                  })
                }
                className="accent-[#7C5CFF] w-4 h-4"
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-[#D4D4D8]">Tout en majuscules</span>
              <input
                type="checkbox"
                checked={selectedSub.uppercase}
                onChange={(e) =>
                  dispatch({
                    type: "UPDATE_SUBTITLE",
                    id: selectedSub.id,
                    patch: { uppercase: e.target.checked },
                  })
                }
                className="accent-[#7C5CFF] w-4 h-4"
              />
            </div>
          </div>
        )}

        {/* SFX Inspector */}
        {selectedSfx && (
          <div className="space-y-4">
            <div className="pb-3 border-b border-[#27272A]">
              <p className="text-sm font-semibold text-white">{selectedSfx.name}</p>
              <p className="text-xs text-[#9A9AA6] font-mono-time">
                Départ : {selectedSfx.startTime.toFixed(2)}s · {selectedSfx.duration.toFixed(2)}s
              </p>
            </div>

            <SliderRow
              label="Volume du bruitage"
              value={Math.round(selectedSfx.volume * 100)}
              min={0}
              max={100}
              unit="%"
              onChange={(v) =>
                dispatch({
                  type: "UPDATE_SFX",
                  id: selectedSfx.id,
                  patch: { volume: v / 100 },
                })
              }
            />

            <SliderRow
              label="Position temporelle"
              value={selectedSfx.startTime}
              min={0}
              max={Math.max(30, Math.ceil(project.scenes.reduce((a, b) => a + b.duration, 0)))}
              step={0.1}
              unit="s"
              onChange={(v) =>
                dispatch({
                  type: "UPDATE_SFX",
                  id: selectedSfx.id,
                  patch: { startTime: v },
                })
              }
            />

            <button
              type="button"
              onClick={() => {
                audioEngine.playSfx(selectedSfx.sfxType, selectedSfx.volume);
                setIsPreviewingSfx(true);
                if (sfxPreviewTimerRef.current !== null) {
                  window.clearTimeout(sfxPreviewTimerRef.current);
                }
                const ms = Math.max(450, Math.round(selectedSfx.duration * 1000));
                sfxPreviewTimerRef.current = window.setTimeout(() => {
                  setIsPreviewingSfx(false);
                  sfxPreviewTimerRef.current = null;
                }, ms);
              }}
              className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                isPreviewingSfx
                  ? "bg-[#112230] border-[#38BDF8] text-[#7DD3FC] ring-1 ring-[#38BDF8]/40"
                  : "bg-[#24242D] hover:bg-[#2F2F3B] text-white border-[#32323E]"
              }`}
            >
              <Volume2 className={`w-3.5 h-3.5 text-[#38BDF8] ${isPreviewingSfx ? "animate-pulse" : ""}`} />
              {isPreviewingSfx ? "Écoute en cours…" : "Pré-écouter le bruitage"}
            </button>
          </div>
        )}

        {/* Default empty selection state */}
        {!selected && (
          <div className="space-y-4">
            <div className="pb-3 border-b border-[#27272A]">
              <p className="text-sm font-semibold text-white">Réglages globaux</p>
              <p className="text-xs text-[#9A9AA6] mt-0.5">
                Cliquez sur un clip de la timeline pour ajuster ses propriétés précises.
              </p>
            </div>
            <SliderRow
              label="Grain de film"
              value={project.globalEffects.filmGrain}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => dispatch({ type: "UPDATE_GLOBAL_EFFECTS", patch: { filmGrain: v } })}
            />
            <SliderRow
              label="Particules flottantes"
              value={project.globalEffects.particles}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => dispatch({ type: "UPDATE_GLOBAL_EFFECTS", patch: { particles: v } })}
            />
            <SliderRow
              label="Vignette cinématique"
              value={project.globalEffects.vignette}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => dispatch({ type: "UPDATE_GLOBAL_EFFECTS", patch: { vignette: v } })}
            />
            <SliderRow
              label="Volume musique de fond"
              value={Math.round(project.musicSettings.volume * 100)}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => dispatch({ type: "UPDATE_MUSIC_SETTINGS", patch: { volume: v / 100 } })}
            />
          </div>
        )}
      </div>
    </aside>
  );
};
