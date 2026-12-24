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
 * Generates a structured YouTube Automation script locally
 * with a biblical connection (no invented verses) and a thought-provoking
 * closing question teasing a follow-up video conditioned on comments/likes/subscriptions.
 */
export function generateLocalDemoScript(
  topic: string,
  visualStyleId: string,
  sceneCount = 60
): GeneratedScriptResponse {
  const cleanTopic = topic.trim() || "David et Goliath : la foi face au géant";
  const styleObj =
    visualStyleId === "auto"
      ? VISUAL_STYLES[0]
      : VISUAL_STYLES.find((s) => s.id === visualStyleId) ?? VISUAL_STYLES[0];
  const count = Math.min(70, Math.max(10, Math.round(sceneCount)));

  const chapters = [
    { name: "Accroche", templates: [
      `Et si tout ce qu'on croit savoir sur ${cleanTopic} cachait une leçon spirituelle bouleversante ?`,
      `À travers l'histoire humaine et les grandes découvertes, une vérité profonde ne cesse de réapparaître.`,
      `Aujourd'hui, explorons ce récit fascinant sous la lumière de la Parole de Dieu.`,
      `Restez attentif jusqu'à la fin : une question finale vous invite à décider de la suite.`,
      `Entrons ensemble dans le premier chapitre de cette histoire inspirante.`,
    ]},
    { name: "Les origines", templates: [
      `Pour comprendre ${cleanTopic}, remontons aux circonstances exactes qui ont tout déclenché.`,
      `Les écrits anciens et historiques révèlent des détails souvent ignorés dans les résumés rapides.`,
      `Dans la simplicité d'une décision ou d'une observation, la providence divine se manifeste discrètement.`,
      `Comme le rappelle l'Écriture dans les Proverbes, la sagesse vaut mieux que la force brute.`,
      `Un tournant silencieux se préparait déjà dans l'ombre de cet événement clé.`,
    ]},
    { name: "Foi & révélations", templates: [
      `Plus on observe ${cleanTopic}, plus l'ordre et le sens apparaissent derrière le chaos apparent.`,
      `De nombreux grands savants et témoins de l'histoire ont vu la main du Créateur dans cette harmonie.`,
      `Les Psaumes affirment que les cieux racontent la gloire de Dieu et l'œuvre de ses mains.`,
      `Chaque étape de ce récit invite à regarder au-delà de ce que nos yeux perçoivent immédiatement.`,
      `La persévérance et l'humilité ont souvent transformé l'impossible en témoignage durable.`,
    ]},
    { name: "Le tournant", templates: [
      `C'est précisément à ce moment décisif autour de ${cleanTopic} que tout a basculé.`,
      `Face au doute et à l'adversité, la confiance en Dieu reste une ancre inébranlable.`,
      `Ce passage de l'histoire montre comment un seul acte de foi change des générations entières.`,
      `Personne n'imaginait alors l'impact immense qu'aurait cette vérité jusqu'à aujourd'hui.`,
      `Dès cet instant, plus rien n'allait être considéré de la même manière.`,
    ]},
    { name: "Ce que cela nous apprend", templates: [
      `Que retenir concrètement de ${cleanTopic} pour nos propres défis d'aujourd'hui ?`,
      `La recherche de la vérité, qu'elle soit scientifique ou historique, nous rapproche de la sagesse biblique.`,
      `Dans la Parole de Dieu, ceux qui cherchent avec un cœur sincère finissent toujours par trouver.`,
      `Cette histoire nous encourage à garder courage, discernement et émerveillement.`,
      `Mais une grande question demeure encore ouverte pour chacun d'entre nous.`,
    ]},
    { name: "Question & Suite", templates: [
      `Après avoir découvert ${cleanTopic}, comment appliquez-vous cette vérité dans votre vie quotidienne ?`,
      `Selon vous, qu'est-ce qui a le plus marqué ce récit : la foi, la sagesse ou le courage ?`,
      `Écrivez votre avis en commentaire : vos réponses guideront directement notre prochaine vidéo sur ce thème !`,
      `Si ce sujet vous a fait réfléchir, mettez un like et abonnez-vous pour ne pas manquer la suite.`,
      `Merci d'avoir regardé jusqu'au bout, et que la paix de Dieu vous accompagne jusqu'à notre prochain épisode.`,
    ]},
  ];

  const scenes: GeneratedScenePayload[] = [];
  for (let i = 0; i < count; i++) {
    const isFinalThree = i >= count - 3;
    const chIdx = isFinalThree
      ? chapters.length - 1
      : Math.min(chapters.length - 2, Math.floor((i / Math.max(1, count - 3)) * (chapters.length - 1)));
    const chapter = chapters[chIdx];
    const lineIdx = isFinalThree ? 2 + (i - (count - 3)) : i % chapter.templates.length;
    const narration = chapter.templates[Math.min(chapter.templates.length - 1, lineIdx)];
    const angleVariations = [
      "dramatic wide aerial establishing shot",
      "cinematic close-up with shallow depth of field",
      "atmospheric low-angle tracking view",
      "moody medium documentary composition",
      "sweeping golden hour panoramic frame",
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
    title: `${cleanTopic} : Ce que révèle vraiment la Parole de Dieu`,
    summary: `Script de ${count} scènes relié à la Parole de Dieu et conclu par une question de réflexion invitant aux commentaires, likes et abonnements pour la suite.`,
    scenes,
  };
}
