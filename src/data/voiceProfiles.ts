import type { BgMusicId } from "../types/editor";

export type TtsProviderId = "gemini" | "browser" | "elevenlabs" | "minimax";

export interface UnifiedVoiceProfile {
  id: string;
  label: string;
  description: string;
  gender: "male" | "female";
  elevenLabsVoiceId: string;
  minimaxVoiceId: string;
  browserKeywords: string[];
  recommendedMusic?: BgMusicId;
}

/**
 * Unified French voice archetypes so switching between ElevenLabs, MiniMax Audio,
 * and browser SpeechSynthesis keeps a consistent tone and character identity.
 */
export const UNIFIED_VOICE_PROFILES: UnifiedVoiceProfile[] = [
  {
    id: "narrateur-doc",
    label: "Narrateur Documentaire (Homme)",
    description: "Voix posée, claire et crédible pour documentaires 5–15 min",
    gender: "male",
    elevenLabsVoiceId: "pNInz6obpgDQGcFmaJgB", // Adam (multilingual v2)
    minimaxVoiceId: "French_DeepNarrator",
    browserKeywords: ["thomas", "henri", "paul", "mathieu", "male"],
    recommendedMusic: "documentary",
  },
  {
    id: "mystere-grave",
    label: "Voix Grave Mystère (Homme)",
    description: "Timbre profond et captivant pour énigmes, histoire et suspense",
    gender: "male",
    elevenLabsVoiceId: "ErXwobaYiN019PkySvjV", // Antoni (multilingual v2)
    minimaxVoiceId: "French_MysteryMan",
    browserKeywords: ["daniel", "nicolas", "antoine", "henri"],
    recommendedMusic: "mystery",
  },
  {
    id: "conteuse-dynamique",
    label: "Conteuse Dynamique (Femme)",
    description: "Énergie narrative fluide pour storytime et vidéos à forte rétention",
    gender: "female",
    elevenLabsVoiceId: "21m00Tcm4TlvDq8ikWAM", // Rachel (multilingual v2)
    minimaxVoiceId: "French_WarmFemale",
    browserKeywords: ["amelie", "amélie", "denise", "julie", "hortense", "audrey", "female"],
    recommendedMusic: "epic",
  },
  {
    id: "experte-claire",
    label: "Experte Pédagogique (Femme)",
    description: "Ton rassurant, articulations nettes pour tutoriels et psychologie",
    gender: "female",
    elevenLabsVoiceId: "EXAVITQu4vr4xnSDxMaL", // Bella (multilingual v2)
    minimaxVoiceId: "French_CalmLady",
    browserKeywords: ["celine", "céline", "marie", "charlotte", "google français"],
    recommendedMusic: "lofi",
  },
];

export const YOUTUBE_CATEGORIES = [
  { id: "27", label: "Éducation" },
  { id: "24", label: "Divertissement" },
  { id: "22", label: "People et blogs" },
  { id: "28", label: "Science et technologie" },
  { id: "25", label: "Actualités et politique" },
  { id: "1", label: "Films et animation" },
  { id: "20", label: "Jeux vidéo" },
];
