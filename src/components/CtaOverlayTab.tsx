import React, { useEffect, useRef, useState } from "react";
import {
  BellRing,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import type { CtaAnimationStyle, CtaOverlaySettings, CtaPosition } from "../types/editor";
import {
  CTA_BELL_PROGRESS,
  CTA_CLICK_PROGRESS,
  DEFAULT_CTA_SETTINGS,
  drawCtaOverlay,
} from "../engine/ctaRenderer";
import { formatRulerTime } from "../engine/canvasRenderer";
import { audioEngine } from "../engine/audioEngine";

const COLOR_SWATCHES = [
  { hex: "#FF4F4F", name: "Corail YouTube" },
  { hex: "#DC2626", name: "Rouge vif" },
  { hex: "#7C5CFF", name: "Violet Studio" },
  { hex: "#2563EB", name: "Bleu Royal" },
  { hex: "#D97706", name: "Or Lumineux" },
  { hex: "#059669", name: "Émeraude" },
  { hex: "#DB2777", name: "Rose Vibrant" },
];

const ANIM_OPTIONS: Array<{ id: CtaAnimationStyle; label: string; desc: string }> = [
  { id: "clean-white", label: "Pilule blanche", desc: "Design épuré YouTube + cloche" },
  { id: "slide-up", label: "Glissé sombre", desc: "Entrée fluide fond sombre" },
  { id: "pop-bounce", label: "Pop rebond", desc: "Apparition ressort dynamique" },
  { id: "glass-pill", label: "Verre fumé", desc: "Capsule arrondie translucide" },
  { id: "minimal-bar", label: "Barre épurée", desc: "Ligne accentuée moderne" },
];

const POSITION_OPTIONS: Array<{ id: CtaPosition; label: string }> = [
  { id: "bottom-center", label: "Bas centre" },
  { id: "bottom-left", label: "Bas gauche" },
  { id: "bottom-right", label: "Bas droite" },
  { id: "top-right", label: "Haut droite" },
];

export const CtaOverlayTab: React.FC = () => {
  const { project, currentTime, setCurrentTime, dispatch, showToast } = useEditor();
  const settings: CtaOverlaySettings = project.ctaSettings ?? DEFAULT_CTA_SETTINGS;

  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [replaySeed, setReplaySeed] = useState(0);
  const soundOnReplayRef = useRef(false);

  const update = (patch: Partial<CtaOverlaySettings>) => {
    dispatch({ type: "UPDATE_CTA_SETTINGS", patch });
  };

  const soundEnabled = settings.soundEnabled !== false;

  // Continuous looping motion-graphics preview inside the panel (with optional sound on button click)
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();
    const cycleMs = 4600;
    const W = canvas.width;
    const H = canvas.height;
    let lastCycle = 0;
    let clickedInCycle = false;
    let bellInCycle = false;
    let allowAudio = soundOnReplayRef.current;

    const drawCheckerBackdrop = () => {
      const sq = 14;
      for (let y = 0; y < H; y += sq) {
        for (let x = 0; x < W; x += sq) {
          ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? "#1F2430" : "#252B39";
          ctx.fillRect(x, y, sq, sq);
        }
      }
      // Inner slate preview stage matching the reference layout
      ctx.fillStyle = "rgba(42, 49, 63, 0.92)";
      ctx.fillRect(18, 12, W - 36, H - 24);
    };

    const loop = (now: number) => {
      const elapsed = now - start;
      const cycleIdx = Math.floor(elapsed / cycleMs);
      const p = (elapsed % cycleMs) / cycleMs;

      if (cycleIdx !== lastCycle) {
        lastCycle = cycleIdx;
        clickedInCycle = false;
        bellInCycle = false;
        // Only play sound automatically on the user-triggered replay cycle
        allowAudio = false;
      }

      if (allowAudio && soundEnabled) {
        if (!clickedInCycle && p >= CTA_CLICK_PROGRESS) {
          clickedInCycle = true;
          audioEngine.playCursorClick(0.75);
        }
        if (settings.showBell && !bellInCycle && p >= CTA_BELL_PROGRESS) {
          bellInCycle = true;
          audioEngine.playBellChime(0.68);
        }
      }

      drawCheckerBackdrop();

      drawCtaOverlay(
        ctx,
        { ...settings, scale: Math.min(1.0, settings.scale * 0.88) },
        0,
        W,
        H,
        {
          previewProgress: p,
          centerInCanvas: true,
        }
      );

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [settings, replaySeed, soundEnabled]);

  const handleTestWithSound = () => {
    audioEngine.ensureContext();
    soundOnReplayRef.current = true;
    setReplaySeed((s) => s + 1);
  };

  const handleAvatarUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 200;
        const off = document.createElement("canvas");
        off.width = size;
        off.height = size;
        const cctx = off.getContext("2d");
        if (!cctx) return;
        const r = img.naturalWidth / img.naturalHeight;
        let sx = 0;
        let sy = 0;
        let sw = img.naturalWidth;
        let sh = img.naturalHeight;
        if (r > 1) {
          sw = img.naturalHeight;
          sx = (img.naturalWidth - sw) / 2;
        } else {
          sh = img.naturalWidth;
          sy = (img.naturalHeight - sh) / 2;
        }
        cctx.fillStyle = "#FFFFFF";
        cctx.fillRect(0, 0, size, size);
        cctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
        const dataUrl = off.toDataURL("image/jpeg", 0.9);
        update({ avatarUrl: dataUrl });
        showToast("Photo de profil de la chaîne mise à jour");
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-4">
      {/* Live Motion Preview */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#E4E4E7] flex items-center gap-1.5">
            <BellRing className="w-3.5 h-3.5 text-[#FF4F4F]" />
            Aperçu motion en direct
          </span>
          <button
            type="button"
            onClick={handleTestWithSound}
            className="text-[10px] font-medium text-[#A78BFA] hover:text-white flex items-center gap-1 whitespace-nowrap"
            title="Rejouer avec le son du clic et de la cloche"
          >
            <Volume2 className="w-3 h-3" /> Tester avec le son
          </button>
        </div>
        <div className="rounded-lg overflow-hidden border border-[#2C2C36] bg-[#1F2430]">
          <canvas ref={previewRef} width={560} height={176} className="w-full h-auto block" />
        </div>
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => {
              audioEngine.ensureContext();
              audioEngine.playCursorClick(0.8);
            }}
            className="flex-1 py-1 px-2 rounded bg-[#18181F] hover:bg-[#23232D] border border-[#2A2A35] text-[10px] text-[#D4D4D8] whitespace-nowrap"
          >
            Écouter le clic
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.ensureContext();
              audioEngine.playBellChime(0.75);
            }}
            className="flex-1 py-1 px-2 rounded bg-[#18181F] hover:bg-[#23232D] border border-[#2A2A35] text-[10px] text-[#D4D4D8] whitespace-nowrap"
          >
            Écouter la cloche
          </button>
        </div>
      </div>

      {/* Global enable & sound toggles */}
      <div className="space-y-1.5">
        <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#131317] border border-[#27272A] cursor-pointer text-xs">
          <span className="font-semibold text-white">Afficher dans le montage &amp; l&apos;export</span>
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            className="accent-[#7C5CFF] w-4 h-4"
          />
        </label>

        <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#131317] border border-[#27272A] cursor-pointer text-[11px]">
          <span className="text-[#E4E4E7] flex items-center gap-1.5">
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-[#38BDF8]" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[#71717A]" />
            )}
            Son du clic &amp; de la cloche
          </span>
          <input
            type="checkbox"
            checked={soundEnabled}
            onChange={(e) => update({ soundEnabled: e.target.checked })}
            className="accent-[#7C5CFF] w-4 h-4"
          />
        </label>
      </div>

      {/* Channel Identity */}
      <div className="space-y-2.5 pt-2 border-t border-[#27272A]">
        <h3 className="text-xs font-semibold text-[#E4E4E7]">Profil de la chaîne</h3>

        <div className="flex items-center gap-2.5">
          <div className="w-11 h-11 rounded-full overflow-hidden border border-[#3F3F4C] bg-white shrink-0 flex items-center justify-center">
            {settings.avatarUrl ? (
              <img src={settings.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
            ) : (
              <span
                className="w-full h-full flex items-center justify-center text-xs font-bold text-white"
                style={{ backgroundColor: settings.accentColor }}
              >
                {(settings.channelName || "YT").slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
          />
          <div className="flex flex-wrap gap-1.5 flex-1">
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              className="px-2.5 py-1.5 rounded-md bg-[#23232C] hover:bg-[#30303C] text-[11px] font-medium text-white flex items-center gap-1 whitespace-nowrap"
            >
              <Upload className="w-3 h-3" /> Photo de profil
            </button>
            {settings.avatarUrl && (
              <button
                type="button"
                onClick={() => update({ avatarUrl: undefined })}
                className="px-2 py-1.5 rounded-md bg-[#1B1B22] hover:bg-rose-950/50 text-[11px] text-[#A1A1AA] hover:text-rose-300"
                title="Retirer la photo"
              >
                Retirer
              </button>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] text-[#A1A1AA] block">Nom de la chaîne</label>
          <input
            type="text"
            value={settings.channelName}
            onChange={(e) => update({ channelName: e.target.value })}
            placeholder="Ex : Mister S"
            className="w-full bg-[#111115] border border-[#2C2C35] rounded-md px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#7C5CFF]"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] text-[#A1A1AA] block">Sous-titre / slogan</label>
          <input
            type="text"
            value={settings.channelHandle}
            onChange={(e) => update({ channelHandle: e.target.value })}
            placeholder="Ex : Business en ligne et IA"
            className="w-full bg-[#111115] border border-[#2C2C35] rounded-md px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#7C5CFF]"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div className="space-y-1">
            <label className="text-[10px] text-[#A1A1AA] block">Bouton</label>
            <input
              type="text"
              value={settings.buttonText}
              onChange={(e) => update({ buttonText: e.target.value })}
              className="w-full bg-[#111115] border border-[#2C2C35] rounded px-2 py-1 text-[11px] text-white outline-none focus:border-[#7C5CFF]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] text-[#A1A1AA] block">Activé</label>
            <input
              type="text"
              value={settings.subscribedText}
              onChange={(e) => update({ subscribedText: e.target.value })}
              className="w-full bg-[#111115] border border-[#2C2C35] rounded px-2 py-1 text-[11px] text-white outline-none focus:border-[#7C5CFF]"
            />
          </div>
        </div>
      </div>

      {/* Colors */}
      <div className="space-y-2 pt-2 border-t border-[#27272A]">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[#E4E4E7]">Couleur du bouton</h3>
          <input
            type="color"
            value={settings.accentColor}
            onChange={(e) => update({ accentColor: e.target.value })}
            className="w-7 h-6 rounded bg-transparent border border-[#343440] cursor-pointer"
            title="Couleur personnalisée"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {COLOR_SWATCHES.map((sw) => (
            <button
              key={sw.hex}
              type="button"
              onClick={() => update({ accentColor: sw.hex })}
              title={sw.name}
              style={{ backgroundColor: sw.hex }}
              className={`w-6 h-6 rounded-full border-2 transition-transform ${
                settings.accentColor.toLowerCase() === sw.hex.toLowerCase()
                  ? "border-white scale-110"
                  : "border-transparent hover:scale-105"
              }`}
            />
          ))}
        </div>
      </div>

      {/* Motion Style & Position */}
      <div className="space-y-2.5 pt-2 border-t border-[#27272A]">
        <h3 className="text-xs font-semibold text-[#E4E4E7]">Style &amp; animation motion</h3>
        <div className="grid grid-cols-2 gap-1.5">
          {ANIM_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                update({ animationStyle: opt.id });
                soundOnReplayRef.current = false;
                setReplaySeed((s) => s + 1);
              }}
              className={`p-2 rounded-lg border text-left transition-colors ${
                opt.id === "clean-white" ? "col-span-2" : ""
              } ${
                settings.animationStyle === opt.id
                  ? "bg-[#221F36] border-[#7C5CFF] text-white"
                  : "bg-[#131317] border-[#27272A] text-[#C4C4CE] hover:border-[#424250]"
              }`}
            >
              <p className="text-[11px] font-semibold">{opt.label}</p>
              <p className="text-[10px] text-[#8E8E9E] leading-tight mt-0.5">{opt.desc}</p>
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] text-[#A1A1AA] block">Position à l&apos;écran</span>
          <div className="grid grid-cols-2 gap-1.5">
            {POSITION_OPTIONS.map((pos) => (
              <button
                key={pos.id}
                type="button"
                onClick={() => update({ position: pos.id, customX: undefined, customY: undefined })}
                className={`py-1.5 px-2 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                  settings.position === pos.id
                    ? "bg-[#221F36] border-[#7C5CFF] text-white"
                    : "bg-[#111115] border-[#2C2C35] text-[#A1A1AA] hover:text-white"
                }`}
              >
                {pos.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-[#A1A1AA]">Taille</span>
            <span className="font-mono-time text-white">{Math.round(settings.scale * 100)}%</span>
          </div>
          <input
            type="range"
            min={65}
            max={135}
            value={Math.round(settings.scale * 100)}
            onChange={(e) => update({ scale: Number(e.target.value) / 100 })}
            className="studio-slider w-full"
          />
        </div>

        <div className="flex items-center gap-4 text-[11px] text-[#D4D4D8] pt-1">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.showLike}
              onChange={(e) => update({ showLike: e.target.checked })}
              className="accent-[#7C5CFF]"
            />
            Icône pouce
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.showBell}
              onChange={(e) => update({ showBell: e.target.checked })}
              className="accent-[#7C5CFF]"
            />
            Cloche animée
          </label>
        </div>
      </div>

      {/* Strategic Automatic Placement */}
      <div className="space-y-2.5 pt-2 border-t border-[#27272A]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#E4E4E7]">Placements stratégiques</h3>
          <label className="flex items-center gap-1.5 text-[10px] text-[#A78BFA] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoPlace}
              onChange={(e) => update({ autoPlace: e.target.checked })}
              className="accent-[#7C5CFF]"
            />
            Auto
          </label>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              dispatch({ type: "REGENERATE_CTA_CLIPS" });
              showToast("Boutons S'abonner placés aux moments clés !");
            }}
            className="py-1.5 px-2 rounded-md bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] text-white text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Sparkles className="w-3 h-3" /> Auto-placer
          </button>
          <button
            type="button"
            onClick={() => {
              dispatch({ type: "ADD_CTA_CLIP", startTime: currentTime });
              showToast(`Animation ajoutée à ${formatRulerTime(currentTime)}`);
            }}
            className="py-1.5 px-2 rounded-md bg-[#23232C] hover:bg-[#30303E] text-white text-[11px] font-medium flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3 h-3" /> À la tête
          </button>
        </div>

        <div className="space-y-1.5">
          {(settings.clips || []).length === 0 ? (
            <p className="text-[11px] text-[#8E8E9E] text-center py-2">
              Aucun emplacement défini. Cliquez sur « Auto-placer ».
            </p>
          ) : (
            settings.clips.map((clip) => (
              <div
                key={clip.id}
                className="px-2.5 py-2 rounded-lg bg-[#131317] border border-[#27272A] flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => setCurrentTime(clip.startTime)}
                  className="text-left min-w-0 flex-1 group"
                  title="Aller à ce moment"
                >
                  <p className="text-[11px] font-medium text-white group-hover:text-[#A78BFA] truncate transition-colors">
                    {clip.label}
                  </p>
                  <p className="text-[10px] font-mono-time text-[#8E8E9E]">
                    {formatRulerTime(clip.startTime)} · {clip.duration.toFixed(1)}s
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dispatch({ type: "DELETE_CTA_CLIP", id: clip.id });
                    showToast("Emplacement retiré");
                  }}
                  title="Supprimer"
                  className="p-1 rounded text-[#8E8E9E] hover:text-rose-400 hover:bg-[#22222A]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
