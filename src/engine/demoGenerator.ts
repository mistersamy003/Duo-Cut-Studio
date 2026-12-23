import type { GeneratedScenePayload, GeneratedScriptResponse, KenBurnsMotion, SfxType, TransitionType } from "../types/editor";
import { STUDIO_IMAGES, VISUAL_STYLES } from "../data/presets";

export function buildPollinationsUrl(prompt: string, width = 1280, height = 720, seed = 42): string {
  const cleanPrompt = prompt.trim().slice(0, 420);
  const encoded = encodeURIComponent(cleanPrompt);
  return `https://image.pollinations.ai/prompt/${encoded}?width=${width}&height=${height}&seed=${seed}&nologo=true&enhance=true`;
}

export function pickFallbackStudioImage(index: number): string {
  const list = [
    STUDIO_IMAGES.hero,
    STUDIO_IMAGES.ruins,
    STUDIO_IMAGES.scroll,
    STUDIO_IMAGES.storm,
    STUDIO_IMAGES.sonar,
  ];
  return list[index % list.length];
}

const MOTIONS: KenBurnsMotion[] = ["zoom-in", "pan-right", "zoom-out", "pan-left"];
const TRANSITIONS: TransitionType[] = ["crossfade", "zoom-burst", "crossfade", "whip-pan", "slide", "flash"];
const SFX_CYCLE: Array<SfxType | "none"> = ["bass-drop", "none", "whoosh", "none", "none", "pop", "none", "riser", "none", "cinematic-hit"];

/**
 * Generates a structured 50-70 scene YouTube Automation script locally
 * when the user opts for the offline demonstration mode.
 */
export function generateLocalDemoScript(
  topic: string,
  visualStyleId: string,
  sceneCount = 60
): GeneratedScriptResponse {
  const cleanTopic = topic.trim() || "Les secrets oubliés de l'Histoire";
  const styleObj = VISUAL_STYLES.find((s) => s.id === visualStyleId) ?? VISUAL_STYLES[0];
  const count = Math.min(70, Math.max(12, Math.round(sceneCount)));

  const chapters = [
    { name: "Accroche", templates: [
      `Et si tout ce qu'on vous a raconté sur ${cleanTopic} n'était que la surface visible de l'iceberg ?`,
      `Pendant des décennies, ce sujet a intrigué les spécialistes et alimenté les plus grands débats.`,
      `Aujourd'hui, nous allons décortiquer chaque indice majeur pour comprendre la véritable histoire.`,
      `Restez attentif jusqu'à la fin : la dernière découverte change totalement la perspective.`,
      `Plongeons immédiatement dans le premier chapitre de cette enquête fascinante.`,
    ]},
    { name: "Les origines", templates: [
      `Pour comprendre ${cleanTopic}, il faut revenir très loin en arrière, au cœur des archives les plus anciennes.`,
      `Les premiers témoignages décrivent un phénomène si singulier qu'il semblait impossible à l'époque.`,
      `Chaque détail géographique et humain a joué un rôle décisif dans la suite des événements.`,
      `Des documents rares permettent de reconstituer l'atmosphère exacte de cette période clé.`,
      `Et pourtant, un élément précis a échappé aux observateurs pendant très longtemps.`,
    ]},
    { name: "Les indices cachés", templates: [
      `En croisant plusieurs sources indépendantes, une tendance troublante finit par apparaître.`,
      `Les dates, les mesures et les récits convergent vers un même point de bascule.`,
      `Regardez la cohérence de ces traces : rien ne semble vraiment laissé au hasard.`,
      `Les experts modernes ont utilisé des outils d'analyse inédits pour vérifier ces hypothèses.`,
      `Ce qu'ils ont mis au jour a surpris même les observateurs les plus sceptiques.`,
    ]},
    { name: "Le tournant", templates: [
      `C'est précisément à ce moment-là que le cours de l'histoire autour de ${cleanTopic} s'est accéléré.`,
      `Une suite de décisions audacieuses et d'imprévus a transformé l'équilibre en quelques instants.`,
      `Personne n'avait anticipé une telle amplitude ni des conséquences aussi durables.`,
      `Les récits contemporains témoignent d'une tension croissante impossible à ignorer.`,
      `Dès lors, plus rien ne pouvait revenir à l'état d'origine.`,
    ]},
    { name: "Les théories modernes", templates: [
      `Aujourd'hui encore, plusieurs explications scientifiques s'affrontent autour de ${cleanTopic}.`,
      `La première hypothèse privilégie des causes naturelles et mesurables à grande échelle.`,
      `La seconde met l'accent sur l'ingéniosité humaine et des facteurs culturels sous-estimés.`,
      `Enfin, une troisième approche combine ces deux lectures avec des découvertes très récentes.`,
      `Chaque année, la technologie apporte de nouveaux éléments pour affiner le puzzle.`,
    ]},
    { name: "Conclusion", templates: [
      `Au final, ${cleanTopic} continue de captiver notre imaginaire car tout n'a pas encore été révélé.`,
      `Cette histoire nous rappelle combien notre compréhension du monde reste en constante évolution.`,
      `Dites en commentaire quelle hypothèse vous semble la plus convaincante.`,
      `Abonnez-vous et activez la cloche pour découvrir notre prochaine grande enquête vidéo.`,
      `Merci d'avoir regardé jusqu'au bout, et à très vite pour un nouveau mystère.`,
    ]},
  ];

  const scenes: GeneratedScenePayload[] = [];
  for (let i = 0; i < count; i++) {
    const chIdx = Math.min(chapters.length - 1, Math.floor((i / count) * chapters.length));
    const chapter = chapters[chIdx];
    const lineIdx = i % chapter.templates.length;
    const narration = chapter.templates[lineIdx];
    const angleVariations = [
      "dramatic wide aerial establishing shot",
      "cinematic close-up with shallow depth of field",
      "atmospheric low-angle tracking view",
      "moody medium documentary composition",
      "sweeping twilight panoramic frame",
    ];
    const angle = angleVariations[i % angleVariations.length];

    scenes.push({
      index: i + 1,
      chapter: chapter.name,
      narration,
      imagePrompt: `${cleanTopic}, ${chapter.name} scene ${i + 1}, ${angle}, ${styleObj.promptSuffix}`,
      duration: Number((5.0 + (i % 3) * 0.4).toFixed(1)),
      motion: MOTIONS[i % MOTIONS.length],
      transition: i === 0 ? "crossfade" : TRANSITIONS[i % TRANSITIONS.length],
      sfx: i === 0 ? "bass-drop" : i === count - 1 ? "none" : SFX_CYCLE[i % SFX_CYCLE.length],
    });
  }

  return {
    source: "local-demo",
    title: `${cleanTopic} : Ce qu'on ne vous dit jamais`,
    summary: `Script documentaire structuré en ${count} scènes avec changements visuels toutes les 5 secondes, prêt à être enrichi avec Pollinations.ai et la voix off française.`,
    scenes,
  };
}
