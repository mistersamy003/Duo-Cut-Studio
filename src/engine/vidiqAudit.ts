import type { ProjectState, SceneClip } from "../types/editor";

export interface SeoPackTransfer {
  title?: string;
  description?: string;
  tags?: string[];
  pinnedComment?: string;
}

export interface TimelineAuditIssue {
  id: string;
  severity: "critical" | "warn" | "ok";
  category: "Rétention" | "Hook" | "Rythme" | "Audio" | "CTA" | "Publication";
  title: string;
  detail: string;
  sceneId?: string;
  timeSec?: number;
  fixAction?: "trim-long-scenes" | "add-chapter-sfx" | "add-cta-clips" | "vary-motion" | "generate-subtitles";
  fixLabel?: string;
}

export interface SeoChecklistItem {
  id: string;
  label: string;
  detail: string;
  passed: boolean;
  points: number;
  maxPoints: number;
  hint?: string;
}

export interface ProjectAuditReport {
  totalDuration: number;
  sceneCount: number;
  avgSceneDuration: number;
  maxSceneDuration: number;
  longScenes: SceneClip[];
  hookDurationSec: number;
  hookWords: number;
  wordsPerMinute: number;
  motionVarietyRatio: number;
  transitionCount: number;
  sfxCount: number;
  ctaCount: number;
  subtitleCoverageRatio: number;
  hasVoiceover: boolean;
  hasMusic: boolean;
  hasThumbnail: boolean;
  hasReflectionEnding: boolean;
  editingScore: number;
  seoScore: number;
  issues: TimelineAuditIssue[];
  checklist: SeoChecklistItem[];
}

export function computeChapterLines(scenes: SceneClip[]): Array<{ timeSec: number; label: string; formatted: string }> {
  const seen = new Set<string>();
  const chapters: Array<{ timeSec: number; label: string; formatted: string }> = [];
  for (const sc of scenes) {
    const label = (sc.chapter || "Chapitre").trim();
    if (!seen.has(label)) {
      seen.add(label);
      const total = Math.max(0, Math.floor(sc.startTime));
      const m = Math.floor(total / 60);
      const s = total % 60;
      chapters.push({
        timeSec: sc.startTime,
        label,
        formatted: `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")} ${label}`,
      });
    }
  }
  return chapters;
}

export function analyzeProjectForVidiq(
  project: ProjectState,
  options: {
    hasThumbnail: boolean;
    seoTitle?: string;
    seoDescription?: string;
    seoTags?: string[];
  }
): ProjectAuditReport {
  const scenes = project.scenes || [];
  const totalDuration = scenes.reduce((max, s) => Math.max(max, s.startTime + s.duration), 0);
  const sceneCount = scenes.length;
  const avgSceneDuration = sceneCount > 0 ? totalDuration / sceneCount : 0;
  const maxSceneDuration = scenes.reduce((m, s) => Math.max(m, s.duration), 0);
  const longScenes = scenes.filter((s) => s.duration > 7.5);

  const firstThree = scenes.slice(0, 3);
  const hookDurationSec = firstThree.reduce((sum, s) => sum + s.duration, 0);
  const hookText = firstThree.map((s) => s.narration || "").join(" ").trim();
  const hookWords = hookText ? hookText.split(/\s+/).filter(Boolean).length : 0;

  const totalWords = scenes.reduce(
    (sum, s) => sum + (s.narration || "").split(/\s+/).filter(Boolean).length,
    0
  );
  const wordsPerMinute = totalDuration > 1 ? Math.round((totalWords / totalDuration) * 60) : 0;

  const distinctMotions = new Set(scenes.map((s) => s.motion)).size;
  const motionVarietyRatio = sceneCount > 0 ? Math.min(1, distinctMotions / Math.min(4, sceneCount)) : 0;
  const staticCount = scenes.filter((s) => s.motion === "static").length;

  let repeatedMotionPairs = 0;
  for (let i = 1; i < scenes.length; i++) {
    if (scenes[i].motion === scenes[i - 1].motion) repeatedMotionPairs++;
  }

  const transitionCount = scenes.filter((s) => s.transition && s.transition !== "cut").length;
  const sfxCount = project.sfxClips?.length || 0;
  const ctaCount = project.ctaSettings?.clips?.length || 0;
  const subCount = project.subtitles?.length || 0;
  const subtitleCoverageRatio = sceneCount > 0 ? Math.min(1, subCount / sceneCount) : 0;

  const hasVoiceover = Boolean(project.voiceSettings?.importedAudioUrl || (project.voiceSettings?.enabled && totalWords > 0));
  const hasMusic = Boolean(
    (project.musicSettings?.trackId && project.musicSettings.trackId !== "none") ||
      project.musicSettings?.customAudioUrl
  );

  const lastNarration = scenes.slice(-2).map((s) => (s.narration || "").toLowerCase()).join(" ");
  const hasReflectionEnding =
    lastNarration.includes("?") ||
    lastNarration.includes("comment") ||
    lastNarration.includes("abonn") ||
    lastNarration.includes("avis");

  const chapters = computeChapterLines(scenes);
  const issues: TimelineAuditIssue[] = [];

  if (sceneCount === 0) {
    issues.push({
      id: "no-scenes",
      severity: "critical",
      category: "Rythme",
      title: "Timeline vide",
      detail: "Ajoutez des scènes ou lancez Auto-Vidéo IA pour analyser le rythme et la rétention.",
    });
  } else {
    // 1. Hook pacing check
    if (firstThree[0] && firstThree[0].duration > 6.5) {
      issues.push({
        id: "slow-open",
        severity: "warn",
        category: "Hook",
        title: `Plan d'ouverture trop long (${firstThree[0].duration.toFixed(1)}s)`,
        detail: "Sur YouTube, un premier plan supérieur à 6s augmente les départs immédiats. Coupez ou resserrez sous 5s.",
        sceneId: firstThree[0].id,
        timeSec: 0,
        fixAction: "trim-long-scenes",
        fixLabel: "Resserrer les plans > 7,5s",
      });
    } else if (hookWords >= 12) {
      issues.push({
        id: "hook-ok",
        severity: "ok",
        category: "Hook",
        title: `Ouverture dynamique (${firstThree[0]?.duration.toFixed(1) || 0}s)`,
        detail: `${hookWords} mots sur les ${Math.round(hookDurationSec)} premières secondes pour capter l'attention.`,
        timeSec: 0,
      });
    }

    // 2. Long static scenes check
    if (longScenes.length > 0) {
      issues.push({
        id: "long-scenes",
        severity: longScenes.length >= 3 ? "critical" : "warn",
        category: "Rétention",
        title: `${longScenes.length} scène(s) trop longue(s) (> 7,5s)`,
        detail: `Max ${maxSceneDuration.toFixed(1)}s. Un changement visuel toutes les 4 à 6s maintient la courbe de rétention.`,
        sceneId: longScenes[0].id,
        timeSec: longScenes[0].startTime,
        fixAction: "trim-long-scenes",
        fixLabel: "Plafonner à 6,5s",
      });
    } else {
      issues.push({
        id: "pacing-ok",
        severity: "ok",
        category: "Rythme",
        title: `Rythme visuel maîtrisé (${avgSceneDuration.toFixed(1)}s / scène)`,
        detail: "Aucune scène ne traîne excessivement sur la timeline.",
      });
    }

    // 3. Motion variety check
    if (sceneCount >= 3 && (repeatedMotionPairs >= Math.max(2, Math.floor(sceneCount * 0.35)) || staticCount > sceneCount * 0.5)) {
      issues.push({
        id: "motion-repeat",
        severity: "warn",
        category: "Rythme",
        title: "Mouvements Ken Burns répétitifs ou statiques",
        detail: "Alterner zoom-in, zoom-out, pan-left et pan-right évite la monotonie sur les images fixes.",
        fixAction: "vary-motion",
        fixLabel: "Varier automatiquement",
      });
    }

    // 4. Chapter SFX check
    if (chapters.length >= 2 && sfxCount < Math.min(3, chapters.length - 1)) {
      issues.push({
        id: "missing-sfx",
        severity: "warn",
        category: "Audio",
        title: "Transitions sonores (SFX) manquantes",
        detail: `Seulement ${sfxCount} bruitage(s) pour ${chapters.length} chapitres. Ajouter des whoosh/riser relance l'attention.`,
        fixAction: "add-chapter-sfx",
        fixLabel: "Placer SFX chapitres",
      });
    }

    // 5. CTA check
    if (ctaCount === 0 && totalDuration >= 25) {
      issues.push({
        id: "missing-cta",
        severity: "warn",
        category: "CTA",
        title: "Aucun rappel Liker & S'abonner sur la timeline",
        detail: "Placer un rappel discret vers 45% et en fin de vidéo booste la conversion en abonnés.",
        fixAction: "add-cta-clips",
        fixLabel: "Placer auto",
      });
    } else if (ctaCount > 0) {
      issues.push({
        id: "cta-ok",
        severity: "ok",
        category: "CTA",
        title: `${ctaCount} rappel(s) d'abonnement planifié(s)`,
        detail: "L'incitation visuelle est bien intégrée au montage.",
      });
    }

    // 6. Subtitles check
    if (subtitleCoverageRatio < 0.7) {
      issues.push({
        id: "missing-subs",
        severity: "warn",
        category: "Rétention",
        title: `Sous-titres incomplets (${Math.round(subtitleCoverageRatio * 100)}%)`,
        detail: "Les sous-titres synchronisés améliorent la compréhension et l'export .SRT pour le SEO YouTube.",
      });
    }

    // 7. Ending reflection check
    if (!hasReflectionEnding && sceneCount >= 2) {
      issues.push({
        id: "missing-ending-q",
        severity: "warn",
        category: "CTA",
        title: "Conclusion sans question ouverte",
        detail: "Terminer par une question de réflexion encourage fortement les commentaires et la suite de la série.",
        timeSec: scenes[scenes.length - 1].startTime,
      });
    }

    // 8. Thumbnail check
    if (!options.hasThumbnail) {
      issues.push({
        id: "missing-thumb",
        severity: "critical",
        category: "Publication",
        title: "Aucune miniature attachée au projet",
        detail: "Créez et validez une miniature 1280×720 contrastée dans l'onglet Miniatures avant de publier.",
      });
    }
  }

  // Real editing readiness score (0-100 based on measurable timeline signals)
  let editingScore = 0;
  if (sceneCount > 0) {
    editingScore += longScenes.length === 0 ? 22 : Math.max(4, 22 - longScenes.length * 5);
    editingScore += Math.round(motionVarietyRatio * 16);
    editingScore += Math.round(subtitleCoverageRatio * 18);
    editingScore += hasVoiceover ? 14 : 0;
    editingScore += hasMusic ? 8 : 0;
    editingScore += sfxCount >= Math.min(2, Math.max(1, chapters.length - 1)) ? 10 : Math.min(6, sfxCount * 3);
    editingScore += ctaCount > 0 ? 6 : 0;
    editingScore += hasReflectionEnding ? 6 : 0;
  }
  editingScore = Math.max(0, Math.min(100, editingScore));

  // Real SEO readiness checklist
  const effectiveTitle = (options.seoTitle ?? project.projectName ?? "").trim();
  const effectiveDesc = (options.seoDescription ?? "").trim();
  const effectiveTags = (options.seoTags ?? []).filter(Boolean);
  const hasChapters = chapters.length >= 3 || /00:00/.test(effectiveDesc);

  const checklist: SeoChecklistItem[] = [
    {
      id: "title-len",
      label: "Titre percutant (40–68 caractères)",
      detail: `${effectiveTitle.length} caractères`,
      passed: effectiveTitle.length >= 30 && effectiveTitle.length <= 70,
      points: effectiveTitle.length >= 30 && effectiveTitle.length <= 70 ? 20 : effectiveTitle.length >= 15 ? 10 : 0,
      maxPoints: 20,
      hint: "Visez 45–65 caractères pour éviter la coupure sur mobile.",
    },
    {
      id: "desc-len",
      label: "Description SEO structurée (≥ 250 car.)",
      detail: `${effectiveDesc.length} caractères`,
      passed: effectiveDesc.length >= 250,
      points: effectiveDesc.length >= 250 ? 20 : effectiveDesc.length >= 80 ? 10 : 0,
      maxPoints: 20,
      hint: "Ajoutez une accroche en 2 lignes, les chapitres et un appel à l'action.",
    },
    {
      id: "tags-count",
      label: "Tags pertinents (≥ 10 mots-clés)",
      detail: `${effectiveTags.length} tag(s)`,
      passed: effectiveTags.length >= 10,
      points: effectiveTags.length >= 10 ? 15 : Math.min(10, effectiveTags.length),
      maxPoints: 15,
      hint: "Mélangez mots-clés génériques et requêtes longue traîne.",
    },
    {
      id: "chapters",
      label: "Chapitres horodatés (00:00 + 3 sections)",
      detail: `${chapters.length} chapitre(s) détecté(s)`,
      passed: hasChapters,
      points: hasChapters ? 15 : chapters.length >= 2 ? 8 : 0,
      maxPoints: 15,
      hint: "Les chapitres apparaissent dans la recherche Google et YouTube.",
    },
    {
      id: "subtitles",
      label: "Sous-titres synchronisés (.SRT prêt)",
      detail: `${subCount}/${sceneCount || 0} scène(s)`,
      passed: sceneCount > 0 && subtitleCoverageRatio >= 0.8,
      points: sceneCount > 0 && subtitleCoverageRatio >= 0.8 ? 15 : Math.round(subtitleCoverageRatio * 10),
      maxPoints: 15,
    },
    {
      id: "thumbnail",
      label: "Miniature 1280×720 attachée",
      detail: options.hasThumbnail ? "Prête pour YouTube" : "Non attachée",
      passed: options.hasThumbnail,
      points: options.hasThumbnail ? 15 : 0,
      maxPoints: 15,
    },
  ];

  const seoScore = checklist.reduce((sum, c) => sum + c.points, 0);

  return {
    totalDuration,
    sceneCount,
    avgSceneDuration,
    maxSceneDuration,
    longScenes,
    hookDurationSec,
    hookWords,
    wordsPerMinute,
    motionVarietyRatio,
    transitionCount,
    sfxCount,
    ctaCount,
    subtitleCoverageRatio,
    hasVoiceover,
    hasMusic,
    hasThumbnail: options.hasThumbnail,
    hasReflectionEnding,
    editingScore,
    seoScore,
    issues,
    checklist,
  };
}
