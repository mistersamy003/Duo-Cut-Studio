import React, { useEffect, useRef, useState } from "react";
import { useEditor } from "../store/useEditorStore";

export const FlowImages: React.FC = () => {
  const { project, dispatch, showToast } = useEditor();
  const bridge = (window as any).duocut;
  const [target, setTarget] = useState(0);
  const apply = useRef((_url: string) => {});

  const prompt = (i: number) => {
    const s = project.scenes[i];
    return s ? `${s.imagePrompt || s.narration}. Format ${project.aspectRatio}, sans texte.` : "";
  };
  const choose = (i: number) => {
    setTarget(i);
    navigator.clipboard.writeText(prompt(i)).catch(() => {});
  };

  // Remplace la scène choisie, puis passe à la suivante
  apply.current = (url: string) => {
    const scene = project.scenes[target];
    if (!scene) return showToast("Toutes les scènes ont été remplacées.");
    dispatch({ type: "UPDATE_SCENE", id: scene.id, patch: { mediaUrl: url, mediaType: "image", usePollinations: false } });
    showToast(`Scène ${target + 1} remplacée`);
    if (target + 1 < project.scenes.length) choose(target + 1);
    else setTarget(project.scenes.length);
  };

  useEffect(() => {
    const stop = bridge.onDownloadedImage((url: string) => apply.current(url));
    bridge.watchDownloads(true);
    return () => {
      stop();
      bridge.watchDownloads(false);
    };
  }, []);

  const importFile = (file?: File) => {
    if (!file?.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => apply.current(reader.result as string);
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs text-white"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); importFile(e.dataTransfer.files[0]); }}>
      <button type="button" onClick={() => { choose(Math.min(target, project.scenes.length - 1)); bridge.openFlow(); }}
        className="w-full rounded-lg bg-[#7C5CFF] py-2 font-semibold">Ouvrir Google Flow</button>
      <p className="text-[#A1A1AA]">Choisissez une scène, collez son texte dans Flow (Ctrl+V), générez avec Nano Banana 3, puis téléchargez. Gardez cet onglet ouvert : la scène est remplacée toute seule.</p>
      <label className="block">Ou importer un fichier
        <input type="file" accept="image/*" className="mt-1 w-full"
          onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {project.scenes.map((s, i) => (
        <button key={s.id} type="button" onClick={() => choose(i)}
          className={`w-full rounded-lg overflow-hidden text-left border ${i === target ? "border-[#7C5CFF]" : "border-[#27272A]"}`}>
          <img src={s.mediaUrl} alt="" loading="lazy" className="w-full aspect-video object-cover" />
          <span className="block p-1">Scène {i + 1}{i === target ? " : en attente (texte copié)" : ""}</span>
        </button>
      ))}
    </div>
  );
};
