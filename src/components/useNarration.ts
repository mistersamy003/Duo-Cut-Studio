import { useRef } from "react";
import { useEditor } from "../store/useEditorStore";
import { narrateProject } from "../engine/narrate";

export function useNarration() {
  const { project, dispatch } = useEditor();
  const latest = useRef(project);
  latest.current = project;
  return async (progress: (t: string) => void, gate?: () => Promise<void>) => {
    const { sfx, ...voice } = await narrateProject(latest.current, progress, gate);
    dispatch({ type: "ALIGN_TO_VOICEOVER", ...voice });
    if (!latest.current.sfxClips.length) sfx.forEach((s) => dispatch({ type: "ADD_SFX", ...s }));
  };
}
