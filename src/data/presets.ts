import type {
  BgMusicId,
  KenBurnsMotion,
  MediaAsset,
  ProjectState,
  SceneClip,
  SfxClip,
  SfxType,
  SubtitleClip,
  SubtitlePresetConfig,
  SubtitlePresetId,
  TransitionType,
} from "../types/editor";

export const STUDIO_IMAGES = {
  hero: `${import.meta.env.BASE_URL}src/assets/images/atlantis_citadel_hero_1798052603681.jpg`,
  ruins: `${import.meta.env.BASE_URL}src/assets/images/atlantis_underwater_ruins_1798052604402.jpg`,
  scroll: `${import.meta.env.BASE_URL}src/assets/images/atlantis_plato_scroll_1798052606869.jpg`,
  storm: `${import.meta.env.BASE_URL}src/assets/images/atlantis_volcanic_storm_1798052603457.jpg`,
  sonar: `${import.meta.env.BASE_URL}src/assets/images/atlantis_sonar_expedition_1798052606178.jpg`,
};

export const SUBTITLE_PRESETS: SubtitlePresetConfig[] = [
  {
    id: "hormozi",
    name: "Hormozi Punch",
    description: "Gros caractères percutants, mot actif surligné en jaune électrique",
    fontFamily: "Anton, Impact, sans-serif",
    fontSize: 64,
    textColor: "#FFFFFF",
    accentColor: "#FACC15",
    strokeColor: "#000000",
    strokeWidth: 10,
    bgColor: "transparent",
    uppercase: true,
    karaoke: true,
    yPercent: 78,
    sampleWords: ["CETTE", "CITÉ", "A", "DISPARU"],
  },
  {
    id: "karaoke",
    name: "Karaoké Électrique",
    description: "Cartouche sombre fluide avec surbrillance violet/bleu synchronisée",
    fontFamily: "Montserrat, sans-serif",
    fontSize: 50,
    textColor: "#E4E4E7",
    accentColor: "#7C5CFF",
    strokeColor: "#0F0F12",
    strokeWidth: 4,
    bgColor: "rgba(15, 15, 18, 0.78)",
    uppercase: false,
    karaoke: true,
    yPercent: 81,
    sampleWords: ["Un", "secret", "enfoui", "ici"],
  },
  {
    id: "cinema",
    name: "Documentaire Cinéma",
    description: "Sérif éditorial élégant, idéal pour les récits historiques longs",
    fontFamily: "'Playfair Display', Georgia, serif",
    fontSize: 44,
    textColor: "#F8FAFC",
    accentColor: "#E2E8F0",
    strokeColor: "rgba(0,0,0,0.85)",
    strokeWidth: 4,
    bgColor: "rgba(0, 0, 0, 0.42)",
    uppercase: false,
    karaoke: false,
    yPercent: 84,
    sampleWords: ["Sous", "les", "vagues", "éternelles"],
  },
  {
    id: "neon",
    name: "Cyber Bleu",
    description: "Typographie grasse contrastée avec accent bleu électrique haute rétention",
    fontFamily: "Montserrat, sans-serif",
    fontSize: 56,
    textColor: "#FFFFFF",
    accentColor: "#38BDF8",
    strokeColor: "#09090B",
    strokeWidth: 8,
    bgColor: "transparent",
    uppercase: true,
    karaoke: true,
    yPercent: 76,
    sampleWords: ["REGARDEZ", "CETTE", "CARTE", "SECRÈTE"],
  },
  {
    id: "minimal",
    name: "Minimaliste Pro",
    description: "Clean, discret et ultra-lisible pour les formats éducatifs",
    fontFamily: "'Plus Jakarta Sans', sans-serif",
    fontSize: 40,
    textColor: "#F4F4F6",
    accentColor: "#A78BFA",
    strokeColor: "rgba(0,0,0,0.7)",
    strokeWidth: 2,
    bgColor: "rgba(24, 24, 28, 0.72)",
    uppercase: false,
    karaoke: true,
    yPercent: 86,
    sampleWords: ["Les", "archives", "le", "confirment"],
  },
];

export function getSubtitlePreset(id: SubtitlePresetId): SubtitlePresetConfig {
  return SUBTITLE_PRESETS.find((p) => p.id === id) ?? SUBTITLE_PRESETS[0];
}

export const TRANSITION_OPTIONS: Array<{
  id: TransitionType;
  label: string;
  description: string;
}> = [
  { id: "crossfade", label: "Fondu", description: "Enchaînement doux en opacité" },
  { id: "zoom-burst", label: "Zoom", description: "Accélération optique dynamique" },
  { id: "whip-pan", label: "Whip Pan", description: "Balayage rapide cinématique" },
  { id: "slide", label: "Glissement", description: "Translation latérale nette" },
  { id: "flash", label: "Flash", description: "Impulsion lumineuse brève" },
  { id: "cut", label: "Coupe franche", description: "Raccord sec instantané" },
];

export const MOTION_OPTIONS: Array<{
  id: KenBurnsMotion;
  label: string;
}> = [
  { id: "zoom-in", label: "Zoom avant (Ken Burns)" },
  { id: "zoom-out", label: "Zoom arrière" },
  { id: "pan-left", label: "Travelling gauche" },
  { id: "pan-right", label: "Travelling droite" },
  { id: "static", label: "Plan fixe" },
];

export const SFX_CATALOG: Array<{
  id: SfxType;
  name: string;
  duration: number;
  description: string;
  color: string;
}> = [
  { id: "whoosh", name: "Whoosh Cinématique", duration: 0.9, description: "Transition aérienne rapide", color: "#38BDF8" },
  { id: "bass-drop", name: "Bass Drop", duration: 1.8, description: "Impact grave pour les révélations", color: "#7C5CFF" },
  { id: "riser", name: "Riser Tension", duration: 2.2, description: "Montée progressive de suspense", color: "#F59E0B" },
  { id: "pop", name: "Pop UI", duration: 0.25, description: "Apparition nette de texte ou visuel", color: "#34D399" },
  { id: "cinematic-hit", name: "Hit Orchestral", duration: 1.5, description: "Coup sourd dramatique", color: "#F43F5E" },
  { id: "glitch", name: "Glitch Digital", duration: 0.5, description: "Coupure électrique courte", color: "#60A5FA" },
  { id: "click", name: "Clic Mécanique", duration: 0.15, description: "Repère discret pour listes", color: "#A1A1AA" },
  { id: "shutter", name: "Obturateur Photo", duration: 0.35, description: "Arrêt sur image archive", color: "#E879F9" },
];

export const MUSIC_CATALOG: Array<{
  id: BgMusicId;
  name: string;
  mood: string;
  bpm: string;
}> = [
  { id: "none", name: "Aucune musique", mood: "Voix off pure", bpm: "—" },
  { id: "mystery", name: "Abysses & Mystère", mood: "Nappe grave, énigme historique", bpm: "68 BPM" },
  { id: "epic", name: "Horizon Épique", mood: "Pulsation cinématique montante", bpm: "96 BPM" },
  { id: "documentary", name: "Archive Nocturne", mood: "Ambiance douce type reportage", bpm: "74 BPM" },
  { id: "lofi", name: "Studio Calme", mood: "Accords feutrés pour tutoriels", bpm: "82 BPM" },
];

export const VISUAL_STYLES = [
  { id: "Documentaire cinématique", label: "Documentaire cinématique", promptSuffix: "photorealistic historical documentary film frame, dramatic volumetric lighting, 35mm lens, muted rich color grade, 8k, no text" },
  { id: "Peinture historique épique", label: "Peinture historique épique", promptSuffix: "epic classical oil painting style, dramatic chiaroscuro lighting, richly detailed historical atmosphere, museum masterpiece, no text" },
  { id: "Illustration sombre 3D", label: "Illustration sombre 3D", promptSuffix: "stylized dark cinematic 3D render, moody atmospheric fog, subtle rim lighting, high detail unreal engine aesthetic, no text" },
  { id: "Archive vintage 1920", label: "Archive vintage", promptSuffix: "authentic archival photograph, subtle film grain, warm sepia and charcoal contrast, historic documentary aesthetic, no text" },
  { id: "Sci-Fi futuriste", label: "Sci-Fi réaliste", promptSuffix: "grounded cinematic sci-fi concept art, sleek metallic architecture, deep atmospheric perspective, cool slate and electric blue lighting, no text" },
];

export const BROLL_SUGGESTIONS: Array<{
  id: string;
  name: string;
  category: string;
  prompt: string;
}> = [
  { id: "broll-1", name: "Océan Atlantique orageux", category: "Nature", prompt: "Dramatic aerial shot of dark stormy Atlantic ocean waves at dusk, cinematic documentary photography, no text" },
  { id: "broll-2", name: "Bibliothèque ancienne", category: "Histoire", prompt: "Vast ancient candlelit library filled with tall wooden shelves and dusty leather scrolls, warm cinematic lighting, no text" },
  { id: "broll-3", name: "Carte maritime dorée", category: "Mystère", prompt: "Close-up of an antique nautical brass compass resting on an old world map, soft moody side lighting, 8k documentary shot" },
  { id: "broll-4", name: "Temple grec antique", category: "Histoire", prompt: "Majestic ancient Greek marble temple ruins at golden sunrise on a cliff overlooking the sea, atmospheric haze, no text" },
  { id: "broll-5", name: "Abysse sous-marin", category: "Océan", prompt: "Deep sea submarine spotlight illuminating mysterious stone formations on the ocean floor, deep teal water, volumetric rays" },
  { id: "broll-6", name: "Éruption nocturne", category: "Drame", prompt: "Volcanic eruption at night seen from across a calm dark bay, glowing lava reflecting on sea and ash clouds, documentary 35mm" },
];

const ATLANTIS_SCRIPT_DATA: Array<{
  chapter: string;
  narration: string;
  imgKey: keyof typeof STUDIO_IMAGES;
  prompt: string;
  motion: KenBurnsMotion;
  transition: TransitionType;
  sfx?: SfxType;
}> = [
  // Chapitre 1 — Accroche (0:00 - 0:50)
  { chapter: "Accroche", narration: "Et si la plus grande civilisation de l'Antiquité avait réellement disparu en une seule nuit ?", imgKey: "hero", prompt: "Aerial sunset view of Atlantis concentric canals and golden domes", motion: "zoom-in", transition: "crossfade", sfx: "bass-drop" },
  { chapter: "Accroche", narration: "Depuis plus de deux mille quatre cents ans, un nom obsède les chercheurs du monde entier.", imgKey: "scroll", prompt: "Ancient parchment scroll illuminated by flickering oil lamp", motion: "pan-right", transition: "crossfade" },
  { chapter: "Accroche", narration: "Ce nom, vous le connaissez déjà : l'Atlantide, l'empire englouti sous les eaux.", imgKey: "ruins", prompt: "Colossal submerged marble arches under deep teal ocean light", motion: "zoom-in", transition: "zoom-burst", sfx: "cinematic-hit" },
  { chapter: "Accroche", narration: "Mais derrière le mythe se cachent des indices géologiques et historiques troublants.", imgKey: "sonar", prompt: "Oceanographic research ship deploying blue sonar mapping lights at dusk", motion: "pan-left", transition: "crossfade" },
  { chapter: "Accroche", narration: "Des textes antiques aux scans sonar modernes, chaque découverte relance l'enquête.", imgKey: "scroll", prompt: "Bronze astrolabe beside faded concentric circle diagram on dark oak", motion: "zoom-out", transition: "whip-pan", sfx: "whoosh" },
  { chapter: "Accroche", narration: "Dans les cinq prochaines minutes, nous allons remonter la piste jusqu'à son origine exacte.", imgKey: "hero", prompt: "Golden sunbeams piercing storm clouds over ancient marble harbor", motion: "pan-left", transition: "crossfade" },
  { chapter: "Accroche", narration: "Préparez-vous à découvrir pourquoi certains scientifiques refusent toujours de clore ce dossier.", imgKey: "ruins", prompt: "Sunlight filtering down onto coral-covered ancient Greek columns", motion: "zoom-in", transition: "crossfade", sfx: "riser" },
  { chapter: "Accroche", narration: "Car ce que Platon a décrit ne ressemble pas à une simple fable morale.", imgKey: "scroll", prompt: "Close-up of weathered ink circles on ancient Greek manuscript", motion: "zoom-in", transition: "flash", sfx: "pop" },
  { chapter: "Accroche", narration: "C'est un récit truffé de mesures précises, de dates et de détails d'ingénierie.", imgKey: "hero", prompt: "Monumental circular stone bridge leading to gilded temple acropolis", motion: "zoom-out", transition: "crossfade" },
  { chapter: "Accroche", narration: "Commençons par le témoignage qui a tout déclenché en trois cent soixante avant Jésus-Christ.", imgKey: "scroll", prompt: "Scholar desk with lamp, scroll and brass compass in moody darkness", motion: "pan-right", transition: "slide", sfx: "whoosh" },

  // Chapitre 2 — Le récit de Platon
  { chapter: "Le récit de Platon", narration: "Tout repose à l'origine sur deux dialogues célèbres : le Timée et le Critias.", imgKey: "scroll", prompt: "Ancient Greek scrolls stacked on dark wooden table with dust motes", motion: "zoom-in", transition: "crossfade" },
  { chapter: "Le récit de Platon", narration: "Platon y affirme tenir son récit de Solon, l'un des sept sages d'Athènes.", imgKey: "scroll", prompt: "Warm oil lamp casting shadows across concentric geometric map", motion: "pan-left", transition: "crossfade" },
  { chapter: "Le récit de Platon", narration: "Lors d'un voyage en Égypte, des prêtres lui auraient confié une chronique oubliée.", imgKey: "hero", prompt: "Grand ancient harbor reflecting amber sunset clouds over calm sea", motion: "pan-right", transition: "crossfade" },
  { chapter: "Le récit de Platon", narration: "Selon ces archives, une île-continent dominait l'océan au-delà des colonnes d'Hercule.", imgKey: "sonar", prompt: "Twilight horizon across the deep open Atlantic ocean", motion: "zoom-in", transition: "crossfade" },
  { chapter: "Le récit de Platon", narration: "Sa capitale était organisée en anneaux concentriques de terre et de canaux navigables.", imgKey: "hero", prompt: "High aerial view of concentric turquoise canals around gilded citadel", motion: "zoom-out", transition: "zoom-burst", sfx: "bass-drop" },
  { chapter: "Le récit de Platon", narration: "Des ponts de pierre blanche reliaient chaque cercle vers un temple central étincelant.", imgKey: "hero", prompt: "White marble causeway connecting ancient Mediterranean island rings", motion: "pan-left", transition: "crossfade" },
  { chapter: "Le récit de Platon", narration: "Les murs étaient recouverts de bronze, d'étain et d'un métal légendaire : l'orichalque.", imgKey: "scroll", prompt: "Antique metallic bronze astrolabe glowing softly under warm light", motion: "zoom-in", transition: "crossfade", sfx: "pop" },
  { chapter: "Le récit de Platon", narration: "En deux mille quinze, des lingots d'orichalque ont été retrouvés dans une épave en Sicile.", imgKey: "ruins", prompt: "Ancient submerged artifacts resting beneath beams of teal sunlight", motion: "zoom-in", transition: "flash", sfx: "shutter" },
  { chapter: "Le récit de Platon", narration: "Il s'agissait d'un alliage de cuivre et de zinc, d'une valeur presque égale à l'or.", imgKey: "scroll", prompt: "Warm close-up of weathered scholar map and bronze instruments", motion: "pan-right", transition: "crossfade" },
  { chapter: "Le récit de Platon", narration: "Cette trouvaille ne prouve pas tout, mais elle valide l'existence réelle du métal cité.", imgKey: "ruins", prompt: "Underwater ruins framed by drifting particles and rocky reef", motion: "pan-left", transition: "whip-pan", sfx: "whoosh" },

  // Chapitre 3 — L'âge d'or et la chute
  { chapter: "La chute", narration: "Selon Platon, la puissance maritime des Atlantes s'étendait jusqu'en Europe et en Afrique.", imgKey: "hero", prompt: "Fleet of small ancient boats crossing sparkling concentric canals", motion: "pan-right", transition: "crossfade" },
  { chapter: "La chute", narration: "Leur port abritait des milliers de navires marchands venus des quatre coins du monde connu.", imgKey: "hero", prompt: "Ancient coastal city bustling under golden evening rays", motion: "zoom-in", transition: "crossfade" },
  { chapter: "La chute", narration: "Mais au fil des générations, la prospérité laissa place à l'orgueil et à la guerre.", imgKey: "storm", prompt: "Dark storm clouds gathering over classical stone towers by the sea", motion: "zoom-in", transition: "crossfade", sfx: "riser" },
  { chapter: "La chute", narration: "Puis vint la catastrophe décrite dans un passage qui glace encore le sang.", imgKey: "storm", prompt: "Massive volcano erupting magma behind coastal ancient stone city", motion: "zoom-out", transition: "flash", sfx: "cinematic-hit" },
  { chapter: "La chute", narration: "De violents tremblements de terre secouèrent la mer pendant un jour et une nuit entiers.", imgKey: "storm", prompt: "Lightning flashing across ash clouds above ancient island ruins", motion: "pan-left", transition: "whip-pan", sfx: "bass-drop" },
  { chapter: "La chute", narration: "Des vagues monumentales engloutirent les ports, les remparts et les palais dorés.", imgKey: "storm", prompt: "Towering dark ocean wave crashing against ancient stone fortress", motion: "zoom-in", transition: "crossfade" },
  { chapter: "La chute", narration: "Au lever du soleil, la cité avait disparu sous une épaisse mer de boue et d'écume.", imgKey: "ruins", prompt: "Submerged broken stone columns resting in deep silent teal ocean", motion: "zoom-out", transition: "crossfade" },
  { chapter: "La chute", narration: "Les survivants n'emportèrent avec eux que des fragments de mémoire devenus légendes.", imgKey: "scroll", prompt: "Ancient map scroll faded at the edges resting on dark table", motion: "pan-left", transition: "crossfade" },
  { chapter: "La chute", narration: "Mais Platon donne une date troublante : neuf mille ans avant Solon.", imgKey: "scroll", prompt: "Moody editorial detail of antique ink lines and circular chart", motion: "zoom-in", transition: "crossfade", sfx: "click" },
  { chapter: "La chute", narration: "Or cette époque correspond précisément à la fin brutale de la dernière glaciation.", imgKey: "sonar", prompt: "Cold dark Atlantic waters under brooding blue-grey dusk sky", motion: "pan-right", transition: "slide", sfx: "whoosh" },

  // Chapitre 4 — Les preuves géologiques
  { chapter: "Preuves géologiques", narration: "Vers neuf mille six cents avant notre ère, le niveau des océans a monté de façon fulgurante.", imgKey: "sonar", prompt: "Modern oceanographic vessel navigating cold twilight ocean swell", motion: "zoom-in", transition: "crossfade" },
  { chapter: "Preuves géologiques", narration: "En quelques siècles, des millions de kilomètres carrés de côtes ont disparu sous les flots.", imgKey: "ruins", prompt: "Sunlit underwater temple facade covered with delicate marine coral", motion: "pan-left", transition: "crossfade" },
  { chapter: "Preuves géologiques", narration: "La première piste sérieuse mène en mer Égée, sur l'île volcanique de Santorin.", imgKey: "storm", prompt: "Dramatic fiery volcano erupting above Mediterranean stone walls", motion: "zoom-in", transition: "zoom-burst", sfx: "bass-drop" },
  { chapter: "Preuves géologiques", narration: "Vers mille six cents avant Jésus-Christ, l'éruption de Théra détruisit l'île minoenne.", imgKey: "storm", prompt: "Glowing lava flowing down dark caldera into churning sea at night", motion: "pan-right", transition: "crossfade" },
  { chapter: "Preuves géologiques", narration: "L'onde de choc provoqua un tsunami géant qui ravagea la civilisation crétoise.", imgKey: "storm", prompt: "Gigantic storm wave illuminated by lightning hitting stone towers", motion: "zoom-out", transition: "crossfade", sfx: "cinematic-hit" },
  { chapter: "Preuves géologiques", narration: "Les fresques retrouvées à Akrotiri montrent des navires, des canaux et une société brillante.", imgKey: "hero", prompt: "Sunlit ancient Mediterranean port architecture and turquoise channels", motion: "pan-left", transition: "crossfade" },
  { chapter: "Preuves géologiques", narration: "Certains historiens pensent qu'une erreur de traduction a transformé neuf cents ans en neuf mille.", imgKey: "scroll", prompt: "Close-up of scholar desk map with concentric harbor rings", motion: "zoom-in", transition: "crossfade", sfx: "pop" },
  { chapter: "Preuves géologiques", narration: "Ce seul chiffre ramènerait exactement la catastrophe à l'explosion de Santorin.", imgKey: "storm", prompt: "Volcanic smoke plume rising glowing orange above stormy night sea", motion: "pan-left", transition: "crossfade" },
  { chapter: "Preuves géologiques", narration: "Mais d'autres chercheurs pointent vers un lieu totalement différent, loin de la Grèce.", imgKey: "sonar", prompt: "Ocean research crew watching illuminated blue waters at bow", motion: "zoom-out", transition: "whip-pan", sfx: "whoosh" },
  { chapter: "Preuves géologiques", narration: "Bienvenue dans l'hypothèse la plus fascinante de ces vingt dernières années.", imgKey: "sonar", prompt: "Deep indigo sea horizon under research vessel deck floodlights", motion: "zoom-in", transition: "crossfade", sfx: "riser" },

  // Chapitre 5 — Les théories modernes
  { chapter: "Théories modernes", narration: "En Afrique de l'Ouest, en plein désert de Mauritanie, se cache une anomalie visible de l'espace.", imgKey: "scroll", prompt: "Concentric circle cartography diagram resembling geological dome", motion: "zoom-out", transition: "flash", sfx: "bass-drop" },
  { chapter: "Théories modernes", narration: "La structure de Richat, surnommée l'Œil du Sahara, mesure près de quarante kilomètres.", imgKey: "hero", prompt: "Vast concentric rings echoing the geometry of ancient Atlantis", motion: "zoom-in", transition: "crossfade" },
  { chapter: "Théories modernes", narration: "Ses anneaux géologiques correspondent à un ancien dôme érodé il y a des millions d'années.", imgKey: "scroll", prompt: "Ancient circular diagram bathed in warm flickering candlelight", motion: "pan-right", transition: "crossfade" },
  { chapter: "Théories modernes", narration: "Mais pour les géologues, aucune trace de port ou de ville n'y a jamais été confirmée.", imgKey: "sonar", prompt: "Scientific team surveying dark twilight horizon from steel vessel", motion: "pan-left", transition: "crossfade" },
  { chapter: "Théories modernes", narration: "Une autre piste nous ramène au sud de l'Espagne, dans le parc marécageux de Doñana.", imgKey: "ruins", prompt: "Ancient stone archway half-submerged in mysterious sunlit water", motion: "zoom-in", transition: "crossfade" },
  { chapter: "Théories modernes", narration: "Des images satellites y ont détecté des formes géométriques enfouies sous les sédiments.", imgKey: "sonar", prompt: "Blue bathymetric mapping light glowing across dark ocean surface", motion: "pan-right", transition: "crossfade", sfx: "shutter" },
  { chapter: "Théories modernes", narration: "Cette région correspondrait au royaume disparu de Tartessos, célèbre pour ses richesses.", imgKey: "hero", prompt: "Golden domed ancient coastal citadel at dramatic sunset", motion: "zoom-in", transition: "crossfade" },
  { chapter: "Théories modernes", narration: "Et si l'Atlantide n'était pas un lieu unique, mais la mémoire fusionnée de plusieurs cités ?", imgKey: "ruins", prompt: "Massive underwater marble ruins fading into deep blue distance", motion: "zoom-out", transition: "crossfade" },
  { chapter: "Théories modernes", narration: "Dans le bassin méditerranéen, plus de deux cents villes antiques dorment déjà sous l'eau.", imgKey: "ruins", prompt: "Coral-covered classical Greek columns under calm shimmering surface", motion: "pan-left", transition: "crossfade" },
  { chapter: "Théories modernes", narration: "De Pavlopetri à Héracléion, la réalité dépasse parfois les récits les plus fous.", imgKey: "ruins", prompt: "Underwater arch illuminated by natural sunrays and tiny reef fish", motion: "zoom-in", transition: "slide", sfx: "whoosh" },

  // Chapitre 6 — La vérité derrière le mythe & Conclusion
  { chapter: "Conclusion", narration: "Pour la majorité des historiens, Platon a surtout inventé une allégorie politique magistrale.", imgKey: "scroll", prompt: "Philosopher scroll with brass astrolabe in shadowed library", motion: "pan-right", transition: "crossfade" },
  { chapter: "Conclusion", narration: "Il voulait montrer ce qui arrive à une puissance brillante lorsqu'elle perd sa sagesse.", imgKey: "hero", prompt: "Golden sunset over tranquil concentric canals and classical domes", motion: "zoom-out", transition: "crossfade" },
  { chapter: "Conclusion", narration: "Pourtant, il s'est probablement inspiré de véritables cataclysmes survenus avant son époque.", imgKey: "storm", prompt: "Dramatic eruption illuminating dark sea clouds over ancient harbor", motion: "zoom-in", transition: "crossfade", sfx: "cinematic-hit" },
  { chapter: "Conclusion", narration: "C'est cette frontière floue entre histoire et fiction qui rend l'Atlantide immortelle.", imgKey: "ruins", prompt: "Ethereal sunbeams piercing deep ocean water over marble arch", motion: "pan-left", transition: "crossfade" },
  { chapter: "Conclusion", narration: "Aujourd'hui encore, plus de quatre-vingts pour cent des fonds océaniques restent inexplorés.", imgKey: "sonar", prompt: "Research ship moving steadily through dark twilight Atlantic waves", motion: "zoom-in", transition: "crossfade", sfx: "riser" },
  { chapter: "Conclusion", narration: "Chaque année, la robotique sous-marine révèle de nouvelles épaves et structures englouties.", imgKey: "sonar", prompt: "Glowing cyan lights reflecting off waves beneath research vessel stern", motion: "pan-right", transition: "crossfade" },
  { chapter: "Conclusion", narration: "Alors, simple légende philosophique ou souvenir déformé d'un empire oublié ?", imgKey: "hero", prompt: "Wide breathtaking sunset vista of lost city rising from deep blue sea", motion: "zoom-in", transition: "zoom-burst", sfx: "bass-drop" },
  { chapter: "Conclusion", narration: "Dites-moi en commentaire quelle théorie vous semble la plus crédible.", imgKey: "scroll", prompt: "Antique map lit by warm flickering lamp on dark oak desk", motion: "pan-left", transition: "crossfade", sfx: "pop" },
  { chapter: "Conclusion", narration: "Et si vous aimez les grandes énigmes de l'histoire, abonnez-vous pour ne rien manquer.", imgKey: "hero", prompt: "Epic calm aerial shot of ancient gilded domes at twilight", motion: "zoom-out", transition: "crossfade" },
  { chapter: "Conclusion", narration: "Car l'océan garde encore des secrets qu'aucune carte n'a jamais osé tracer.", imgKey: "ruins", prompt: "Silent submerged marble pillars descending into dark deep ocean", motion: "zoom-in", transition: "crossfade" },
];

export function createInitialAtlantisProject(): ProjectState {
  const scenes: SceneClip[] = [];
  const subtitles: SubtitleClip[] = [];
  const sfxClips: SfxClip[] = [];
  let cursor = 0;

  ATLANTIS_SCRIPT_DATA.forEach((item, index) => {
    const id = `scene-${index + 1}`;
    const wordCount = item.narration.split(/\s+/).filter(Boolean).length;
    // Pace scenes around 5.0 - 6.0s for optimal YouTube Automation retention (~5m20 total)
    const duration = Number(Math.min(6.2, Math.max(4.6, wordCount * 0.34)).toFixed(1));

    scenes.push({
      id,
      title: `Scène ${index + 1}`,
      chapter: item.chapter,
      narration: item.narration,
      imagePrompt: `${item.prompt}, documentary film grading, photorealistic 8k, no text`,
      mediaUrl: STUDIO_IMAGES[item.imgKey],
      mediaType: "image",
      startTime: Number(cursor.toFixed(2)),
      duration,
      motion: item.motion,
      transition: index === 0 ? "crossfade" : item.transition,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      opacity: 1,
      volume: 1,
      brightness: 100,
      contrast: 104,
      saturation: 108,
    });

    const preset = getSubtitlePreset("hormozi");
    subtitles.push({
      id: `sub-${index + 1}`,
      sceneId: id,
      text: item.narration,
      startTime: Number(cursor.toFixed(2)),
      duration,
      presetId: "hormozi",
      fontSize: preset.fontSize,
      yPercent: preset.yPercent,
      accentColor: preset.accentColor,
      textColor: preset.textColor,
      fontFamily: preset.fontFamily,
      uppercase: preset.uppercase,
      karaoke: preset.karaoke,
    });

    if (item.sfx) {
      const sfxMeta = SFX_CATALOG.find((s) => s.id === item.sfx) ?? SFX_CATALOG[0];
      sfxClips.push({
        id: `sfx-${index + 1}`,
        name: sfxMeta.name,
        sfxType: item.sfx,
        startTime: Number(cursor.toFixed(2)),
        duration: sfxMeta.duration,
        volume: 0.65,
      });
    }

    cursor += duration;
  });

  const mediaLibrary: MediaAsset[] = [
    { id: "asset-hero", name: "Cité de l'Atlantide (Coucher de soleil)", url: STUDIO_IMAGES.hero, type: "image", source: "studio" },
    { id: "asset-ruins", name: "Ruines sous-marines antiques", url: STUDIO_IMAGES.ruins, type: "image", source: "studio" },
    { id: "asset-scroll", name: "Manuscrit & Astrolabe", url: STUDIO_IMAGES.scroll, type: "image", source: "studio" },
    { id: "asset-storm", name: "Éruption & Tempête nocturne", url: STUDIO_IMAGES.storm, type: "image", source: "studio" },
    { id: "asset-sonar", name: "Navire océanographique sonar", url: STUDIO_IMAGES.sonar, type: "image", source: "studio" },
  ];

  return {
    projectName: "Les Mystères de l'Atlantide",
    aspectRatio: "16:9",
    scenes,
    subtitles,
    sfxClips,
    mediaLibrary,
    subtitlePreset: "hormozi",
    globalEffects: {
      filmGrain: 16,
      particles: 30,
      vignette: 42,
      chromatic: 0,
      letterbox: false,
    },
    voiceSettings: {
      enabled: true,
      voiceURI: "",
      rate: 1.04,
      pitch: 1.0,
      volume: 0.9,
    },
    musicSettings: {
      trackId: "mystery",
      volume: 0.28,
    },
    defaultTransition: "crossfade",
  };
}
