import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const VALID_MOTIONS = ["zoom-in", "zoom-out", "pan-left", "pan-right", "static"] as const;
const VALID_TRANSITIONS = ["crossfade", "zoom-burst", "whip-pan", "slide", "flash", "cut"] as const;
const VALID_SFX = ["whoosh", "pop", "riser", "bass-drop", "click", "glitch", "cinematic-hit", "shutter", "none"] as const;

// Recréé à chaque appel pour prendre en compte une clé ajoutée ou remplacée
const ai = () => new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const app = express();
app.use("/api/flow/image", express.json({ limit: "25mb" }));
app.use(express.json({ limit: "1mb" }));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
  });
});

// Generate full 5+ minute YouTube Automation script & storyboard via Gemini Interactions API
app.post("/api/generate-script", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim().length === 0) {
      res.status(503).json({
        error: "GEMINI_API_KEY_MISSING",
        message:
          "Aucune clé API Gemini n'est configurée sur le serveur. Configurez-la dans Settings > Secrets ou utilisez le mode démonstration local.",
      });
      return;
    }

    const rawTopic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
    const rawStyle = typeof req.body?.visualStyle === "string" ? req.body.visualStyle.trim() : "auto";
    const rawTone = typeof req.body?.tone === "string" ? req.body.tone.trim() : "auto";
    const rawMinutes = req.body?.durationMinutes;
    const rawCount = Number(req.body?.sceneCount);

    if (rawTopic.length < 3) {
      res.status(400).json({
        error: "INVALID_TOPIC",
        message: "Veuillez saisir un sujet d'au moins 3 caractères.",
      });
      return;
    }

    const topic = rawTopic.slice(0, 240);
    const autoStyle = !rawStyle || rawStyle.toLowerCase() === "auto";
    const autoTone = !rawTone || rawTone.toLowerCase() === "auto";
    const visualStyle = autoStyle
      ? "Choisi librement par l'IA selon le sujet (cohérent sur toutes les scènes)"
      : rawStyle.slice(0, 120);
    const tone = autoTone
      ? "Choisi librement par l'IA selon le sujet"
      : rawTone.slice(0, 120);

    const parsedMinutes = Number(rawMinutes);
    const targetMinutes =
      rawMinutes !== "auto" && Number.isFinite(parsedMinutes) && parsedMinutes > 0
        ? Math.min(12, Math.max(1, parsedMinutes))
        : null;

    const sceneCount = Number.isFinite(rawCount) && rawCount >= 10
      ? Math.min(70, Math.max(10, Math.round(rawCount)))
      : targetMinutes
        ? Math.min(70, Math.max(10, Math.round((targetMinutes * 60) / 5.4)))
        : 55;

    const systemInstruction = [
      "Tu es un scénariste YouTube Automation senior et réalisateur de montage vidéo francophone.",
      "RÈGLE FONDAMENTALE (FOI & PAROLE DE DIEU) : chaque vidéo — qu'il s'agisse d'une histoire biblique, de la vie d'un grand scientifique ou inventeur (ex : Newton, Pasteur, Kepler, Faraday, Maxwell, Mendel, Pascal), d'une énigme historique ou d'un autre sujet — DOIT tisser un lien authentique, profond et naturel avec la Parole de Dieu. Cite uniquement la traduction Louis Segond 1910 ; en cas de doute sur un mot exact, paraphrase sans jamais inventer de verset ni de fausse référence.",
      "Tu crées des scripts en français ultra-engageants conçus pour maximiser la rétention YouTube.",
      "Règles strictes :",
      `- Génère exactement ${sceneCount} scènes séquentielles${targetMinutes ? ` (pour environ ${targetMinutes} minute(s) de vidéo)` : ""}.`,
      "- Chaque scène dure environ 5 à 6 secondes (13 à 18 mots de voix off par scène).",
      "- Commence par un hook très percutant dans les 3 premières scènes, développe le récit en chapitres cohérents en mettant en lumière la sagesse biblique liée au sujet.",
      "- CONCLUSION OBLIGATOIRE (2 à 3 dernières scènes) : termine impérativement par une question profonde qui fera réfléchir les spectateurs et qui ouvre la porte à une PROCHAINE vidéo sur ce thème, en les invitant explicitement à donner leur avis dans les commentaires, à liker la vidéo et à s'abonner pour débloquer cette suite.",
      `- Style visuel : ${visualStyle}. Pour chaque scène, fournis un prompt d'image EN ANGLAIS extrêmement descriptif, cinématique, sans texte ni watermark, cohérent d'une scène à l'autre.`,
      `- Ton narratif : ${tone}.`,
      "- Varie intelligemment les mouvements de caméra (Ken Burns), les transitions et les effets sonores (SFX) pour maintenir un rythme dynamique.",
      "- Réponds uniquement avec le JSON structuré demandé.",
    ].join("\n");

    const prompt = `Sujet de la vidéo YouTube : "${topic}"
Durée visée : ${targetMinutes ? `${targetMinutes} minute(s)` : "Choisie librement par l'IA (environ 5 min)"}
Style visuel : ${visualStyle}
Ton narratif : ${tone}
Nombre exact de scènes à générer : ${sceneCount}

Produis un titre accrocheur YouTube, un résumé court, et exactement ${sceneCount} scènes prêtes à être injectées dans une timeline vidéo, avec lien biblique Louis Segond 1910 et question finale engageante ouvrant sur la prochaine vidéo.`;

    const responseSchema = {
      type: "object",
      properties: {
        title: { type: "string", description: "Titre YouTube accrocheur en français" },
        summary: { type: "string", description: "Résumé de la vidéo en 2 phrases" },
        scenes: {
          type: "array",
          items: {
            type: "object",
            properties: {
              chapter: { type: "string", description: "Nom court du chapitre" },
              narration: { type: "string", description: "Texte exact de la voix off en français (12-19 mots)" },
              imagePrompt: {
                type: "string",
                description: "Prompt visuel détaillé en anglais pour génération d'image cinématique, sans texte",
              },
              duration: { type: "number", description: "Durée conseillée en secondes entre 4.5 et 6.5" },
              motion: { type: "string", enum: [...VALID_MOTIONS] },
              transition: { type: "string", enum: [...VALID_TRANSITIONS] },
              sfx: { type: "string", enum: [...VALID_SFX] },
            },
            required: ["chapter", "narration", "imagePrompt", "duration", "motion", "transition", "sfx"],
          },
        },
      },
      required: ["title", "summary", "scenes"],
    };

    const interaction = await ai().interactions.create({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
      generation_config: {
        thinking_level: "low",
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: responseSchema,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({
        error: "EMPTY_RESPONSE",
        message: "Le modèle Gemini n'a renvoyé aucun contenu exploitable.",
      });
      return;
    }

    let parsed: {
      title?: string;
      summary?: string;
      scenes?: Array<Record<string, unknown>>;
    };
    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.status(502).json({
        error: "INVALID_JSON",
        message: "La réponse générée n'a pas pu être analysée correctement.",
      });
      return;
    }

    const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
    if (rawScenes.length === 0) {
      res.status(502).json({
        error: "NO_SCENES",
        message: "Aucune scène n'a été générée pour ce sujet.",
      });
      return;
    }

    const cleanScenes = rawScenes.slice(0, 70).map((scene, idx) => {
      const motionStr = String(scene.motion ?? "zoom-in");
      const transStr = String(scene.transition ?? "crossfade");
      const sfxStr = String(scene.sfx ?? "none");
      const dur = Number(scene.duration);

      return {
        index: idx + 1,
        chapter: String(scene.chapter ?? "Chapitre").slice(0, 60),
        narration: String(scene.narration ?? "").trim(),
        imagePrompt: String(scene.imagePrompt ?? `${topic}, ${visualStyle}, cinematic 16:9 frame`).trim(),
        duration: Number.isFinite(dur) ? Math.min(12, Math.max(3, Number(dur.toFixed(1)))) : 5.5,
        motion: (VALID_MOTIONS as readonly string[]).includes(motionStr) ? motionStr : "zoom-in",
        transition: (VALID_TRANSITIONS as readonly string[]).includes(transStr) ? transStr : "crossfade",
        sfx: (VALID_SFX as readonly string[]).includes(sfxStr) ? sfxStr : "none",
      };
    });

    res.json({
      source: "gemini",
      title: String(parsed.title || topic).slice(0, 120),
      summary: String(parsed.summary || "").slice(0, 400),
      scenes: cleanScenes,
    });
  } catch (err: unknown) {
    const statusCandidate =
      typeof err === "object" && err !== null && "status" in err ? Number((err as { status?: unknown }).status) : 500;
    const messageRaw = err instanceof Error ? err.message : "Erreur inconnue lors de la génération IA.";

    if (statusCandidate === 401 || statusCandidate === 403 || messageRaw.includes("API_KEY_INVALID")) {
      res.status(403).json({
        error: "API_KEY_INVALID",
        message:
          "La clé API Gemini est invalide ou non autorisée. Vérifiez-la dans Settings > Secrets ou utilisez le mode démonstration local.",
      });
      return;
    }

    if (statusCandidate === 429 || messageRaw.includes("RESOURCE_EXHAUSTED")) {
      res.status(429).json({
        error: "RATE_LIMITED",
        message:
          "Quota API Gemini atteint temporairement. Patientez quelques instants ou utilisez le générateur local de démonstration.",
      });
      return;
    }

    console.error("[/api/generate-script] error:", messageRaw);
    res.status(500).json({
      error: "GENERATION_FAILED",
      message: "La génération via Gemini a échoué. Vous pouvez réessayer ou utiliser le mode démonstration local.",
    });
  }
});

// Check which optional voiceover providers are configured on the server
// Voix naturelles Gemini : palier gratuit, avec quota
async function geminiSpeech(body: any, res: express.Response) {
  const key = process.env.GEMINI_API_KEY?.trim();
  const text = String(body?.text || "").trim().slice(0, 1200);
  if (!key || !text) {
    res.status(503).json({ message: "Ajoutez votre clé Gemini dans Paramètres." });
    return;
  }
  const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent", {
    method: "POST",
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text, speech_metadata: { style: "narrateur chaleureux et posé, pauses naturelles, en français" } }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { voice: /^[A-Za-z]+$/.test(body.voiceId) ? body.voiceId : "Charon" } } },
    }),
  });
  const data: any = await upstream.json().catch(() => ({}));
  const audio = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!audio?.data) {
    const errMsg = String(data?.error?.message || "");
    console.error("[tts gemini]", errMsg);
    if (upstream.status === 429 || errMsg.includes("RESOURCE_EXHAUSTED")) {
      let retryAfterSec = 0;
      const hdr = Number(upstream.headers.get("retry-after"));
      if (Number.isFinite(hdr) && hdr > 0) retryAfterSec = Math.ceil(hdr);
      if (!retryAfterSec && Array.isArray(data?.error?.details)) {
        for (const d of data.error.details) {
          const delay = String(d?.retryDelay || "");
          const m = delay.match(/(\d+(?:\.\d+)?)s/i);
          if (m) {
            retryAfterSec = Math.ceil(Number(m[1]));
            break;
          }
        }
      }
      if (!retryAfterSec) {
        const m = errMsg.match(/retry in\s+(\d+(?:\.\d+)?)\s*s/i) || errMsg.match(/(\d+(?:\.\d+)?)\s*second/i);
        if (m) retryAfterSec = Math.ceil(Number(m[1]));
      }
      retryAfterSec = Math.max(5, Math.min(120, (retryAfterSec || 30) + 2));
      res.status(429).json({
        error: "RATE_LIMITED",
        retryAfterSec,
        message: `Quota de voix Gemini atteint. Reprise automatique dans ${retryAfterSec} s…`,
      });
      return;
    }
    res.status(upstream.ok ? 502 : upstream.status).json({
      message: "Gemini n'a pas produit la voix.",
    });
    return;
  }
  let buffer = Buffer.from(audio.data, "base64");
  if (buffer.toString("ascii", 0, 4) !== "RIFF") {
    // PCM 16 bits 24 kHz mono : on ajoute l'en-tête WAV
    const h = Buffer.alloc(44);
    h.write("RIFF"); h.writeUInt32LE(36 + buffer.length, 4); h.write("WAVEfmt ", 8);
    h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
    h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
    h.write("data", 36); h.writeUInt32LE(buffer.length, 40);
    buffer = Buffer.concat([h, buffer]);
  }
  res.json({ provider: "gemini", mimeType: "audio/wav", audioBase64: buffer.toString("base64") });
}

// Local bridge routes so the installed Windows app can send queues to the Brave Google Flow extension
let pendingFlowQueue: Record<string, unknown> | null = null;
const pendingFlowImages: Array<{ sceneId: string; index: number; dataUrl: string }> = [];
let lastFlowExtensionPingAt = 0;
let lastFlowTabOpen = false;
let lastFlowTabUrl = "";

function isFlowExtensionAlive(): boolean {
  return Date.now() - lastFlowExtensionPingAt < 180_000;
}

function isFlowTabConnected(): boolean {
  return isFlowExtensionAlive() && lastFlowTabOpen;
}

function setFlowCors(req: express.Request, res: express.Response): boolean {
  const origin = String(req.headers.origin || "");
  if (
    origin.startsWith("chrome-extension://") ||
    origin.startsWith("https://labs.google") ||
    origin.startsWith("https://flow.google") ||
    origin.startsWith("http://localhost") ||
    origin.startsWith("http://127.0.0.1")
  ) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
  }
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return true;
  }
  return false;
}

app.options("/api/flow/queue", (req, res) => {
  setFlowCors(req, res);
});
app.post("/api/flow/queue", (req, res) => {
  if (setFlowCors(req, res)) return;
  const body = req.body || {};
  const items = Array.isArray(body.items) ? body.items : [];
  pendingFlowQueue = {
    queueId: String(Date.now()),
    model: String(body.model || "Nano Banana Pro"),
    aspectRatio: String(body.aspectRatio || "16:9"),
    autoRun: body.autoRun !== false,
    autoDownload: Boolean(body.autoDownload),
    autoPickFirst: Boolean(body.autoPickFirst),
    items: items.map((it: any) => ({
      sceneId: String(it.sceneId || ""),
      index: Number(it.index) || 0,
      title: String(it.title || ""),
      prompt: String(it.prompt || ""),
    })),
  };
  res.json({
    ok: true,
    queueId: pendingFlowQueue.queueId,
    extensionAlive: isFlowTabConnected() || isFlowExtensionAlive(),
    flowTabOpen: isFlowTabConnected(),
  });
});
app.get("/api/flow/queue", (req, res) => {
  if (setFlowCors(req, res)) return;
  lastFlowExtensionPingAt = Date.now();
  if (req.query.flowTabOpen === "1" || req.query.flowTabOpen === "true") {
    lastFlowTabOpen = true;
  } else if (req.query.flowTabOpen === "0" || req.query.flowTabOpen === "false") {
    lastFlowTabOpen = false;
  }
  if (typeof req.query.flowUrl === "string") {
    lastFlowTabUrl = req.query.flowUrl.slice(0, 200);
  }
  res.json(pendingFlowQueue || { items: [] });
});
app.options("/api/flow/status", (req, res) => {
  setFlowCors(req, res);
});
app.get("/api/flow/status", (req, res) => {
  if (setFlowCors(req, res)) return;
  res.json({
    extensionAlive: isFlowExtensionAlive(),
    flowTabOpen: isFlowTabConnected(),
    flowUrl: lastFlowTabUrl,
    geminiReady: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
    lastPingAgoMs: lastFlowExtensionPingAt ? Date.now() - lastFlowExtensionPingAt : null,
  });
});

// Semantic AI page reader & action planner for the Google Flow Brave extension
app.options("/api/flow/decide", (req, res) => {
  setFlowCors(req, res);
});
app.post("/api/flow/decide", async (req, res) => {
  if (setFlowCors(req, res)) return;
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const { goal, model, aspectRatio, snapshot } = req.body || {};
  if (!apiKey || !snapshot || !Array.isArray(snapshot.elements)) {
    res.json({ ok: false, source: "fallback", action: "none", ref: "", reason: "Analyse locale" });
    return;
  }

  try {
    const compactElements = snapshot.elements.slice(0, 85).map((e: any) => ({
      ref: String(e.ref || ""),
      zone: String(e.zone || "main"),
      role: String(e.role || ""),
      label: String(e.label || "").slice(0, 90),
      icon: String(e.icon || "").slice(0, 40),
      enabled: Boolean(e.enabled),
      checked: e.checked ?? null,
      val: String(e.valuePreview || "").slice(0, 50),
    }));

    const schema = {
      type: "object",
      properties: {
        action: { type: "string", enum: ["click", "wait", "press_escape", "done", "none"] },
        ref: { type: "string", description: "Identifiant exact el_N depuis la liste fournie, ou vide" },
        reason: { type: "string", description: "Courte explication en français (max 65 caractères)" },
      },
      required: ["action", "ref", "reason"],
    };

    const goalInstructions: Record<string, string> = {
      ensure_prompt_open:
        "Trouve un bouton pour ouvrir/créer un projet Flow afin d'afficher la zone de saisie du prompt. Si un champ prompt (textbox/textarea) existe déjà dans la page, réponds action='done'. NE CLIQUE JAMAIS sur 'Créer une collection' ni dans la barre latérale 'Bibliothèque' ou 'Outils'.",
      open_settings:
        `On veut configurer le modèle "${model}" et le format "${aspectRatio}". Si ces options sont déjà visibles dans un popup-menu, réponds action='done'. Sinon trouve le bouton de réglages/modèle/format à l'intérieur de zone='prompt-bar' (ex: engrenage/settings/tune/modèle). NE CLIQUE PAS dans 'top-header' ni 'sidebar'.`,
      pick_model:
        `Choisis l'option correspondant à "${model}" (Nano Banana Pro ou Nano Banana 2) dans popup-menu ou prompt-bar. Si introuvable ou déjà cochée/sélectionnée, réponds action='none'.`,
      pick_ratio:
        `Choisis le format "${aspectRatio}" (${aspectRatio === "9:16" ? "portrait/vertical" : "paysage/landscape/horizontal"}) dans popup-menu ou prompt-bar. Si introuvable ou déjà coché/sélectionné, réponds action='none'.`,
      focus_prompt:
        "Trouve le champ de saisie principal du prompt dans zone='prompt-bar' (ou le plus grand textbox/contenteditable visible, ex: placeholder 'Et ensuite ?' / 'What next?' / 'Describe').",
      click_generate:
        "Trouve le bouton exact pour LANCER LA GÉNÉRATION d'image dans zone='prompt-bar' (en général le bouton d'envoi circulaire/flèche tout à droite de la barre de prompt). RÈGLES ABSOLUES : 1) Si le bouton de lancement affiche une icône 'square-stop' ou si statusTexts indique 'Génération en cours' / '%', réponds action='wait'. 2) NE CLIQUE JAMAIS sur un bouton de zone='sidebar' ou zone='top-header' (ex: 'Bibliothèque +', 'Créer une collection', 'Outils +'). 3) NE CLIQUE JAMAIS sur le switch 'spark-toggle', l'engrenage 'gear-settings', ni le bouton '+' d'ajout de média.",
    };

    const sys = [
      "Tu es l'agent IA qui pilote Google Flow dans Brave en lisant la liste exacte des éléments visibles de la page.",
      "Réponds UNIQUEMENT en JSON conforme au schéma demandé.",
      "Utilise uniquement un `ref` qui existe mot pour mot dans `elements`.",
      "Si une option n'est pas clairement identifiée, préfère `action='none'` ou `action='wait'` plutôt que de cliquer au hasard.",
    ].join("\n");

    const promptText = JSON.stringify({
      goal,
      instruction: goalInstructions[String(goal)] || String(goal),
      url: String(snapshot.url || ""),
      statusTexts: Array.isArray(snapshot.statusTexts) ? snapshot.statusTexts.slice(0, 8) : [],
      elements: compactElements,
    });

    const interaction = await ai().interactions.create({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      input: promptText,
      system_instruction: sys,
      store: false,
      generation_config: { thinking_level: "low" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
    const validRef =
      typeof parsed.ref === "string" && compactElements.some((e: any) => e.ref === parsed.ref)
        ? parsed.ref
        : "";
    res.json({
      ok: true,
      source: "gemini",
      action: String(parsed.action || "none"),
      ref: validRef,
      reason: String(parsed.reason || "").slice(0, 80),
    });
  } catch (err) {
    console.error("[/api/flow/decide]", err instanceof Error ? err.message : err);
    res.json({ ok: false, source: "fallback", action: "none", ref: "", reason: "Analyse locale" });
  }
});

app.options("/api/flow/image", (req, res) => {
  setFlowCors(req, res);
});
app.post("/api/flow/image", (req, res) => {
  if (setFlowCors(req, res)) return;
  const { sceneId, index, dataUrl } = req.body || {};
  if (typeof dataUrl === "string" && dataUrl.startsWith("data:image/")) {
    pendingFlowImages.push({
      sceneId: String(sceneId || ""),
      index: Number(index) || 0,
      dataUrl,
    });
  }
  res.json({ ok: true });
});
app.get("/api/flow/images", (req, res) => {
  if (setFlowCors(req, res)) return;
  const out = pendingFlowImages.splice(0, pendingFlowImages.length);
  res.json({ images: out });
});

app.get("/api/tts/status", (_req, res) => {
  res.json({
    browser: true,
    gemini: Boolean(process.env.GEMINI_API_KEY),
    elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_API_KEY.trim().length > 0),
    minimax: Boolean(
      process.env.MINIMAX_API_KEY &&
        process.env.MINIMAX_API_KEY.trim().length > 0 &&
        process.env.MINIMAX_GROUP_ID &&
        process.env.MINIMAX_GROUP_ID.trim().length > 0
    ),
  });
});

// Server-side proxy for ElevenLabs and MiniMax Audio official APIs (keeps secrets on the server)
app.post("/api/tts/generate", async (req, res) => {
  try {
    if (req.body?.provider === "gemini") {
      await geminiSpeech(req.body, res);
      return;
    }
    const provider = req.body?.provider === "minimax" ? "minimax" : "elevenlabs";
    const text = typeof req.body?.text === "string" ? req.body.text.trim().slice(0, 1200) : "";
    const voiceId = typeof req.body?.voiceId === "string" ? req.body.voiceId.trim().slice(0, 80) : "";
    const speed = Number.isFinite(Number(req.body?.speed))
      ? Math.max(0.7, Math.min(1.4, Number(req.body.speed)))
      : 1.0;

    if (!text) {
      res.status(400).json({ error: "EMPTY_TEXT", message: "Le texte de voix off est vide." });
      return;
    }

    if (provider === "elevenlabs") {
      const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
      if (!apiKey) {
        res.status(503).json({
          error: "PROVIDER_NOT_CONFIGURED",
          provider: "elevenlabs",
          message:
            "Clé serveur ELEVENLABS_API_KEY non configurée dans Settings > Secrets. Vous pouvez basculer sur MiniMax, la voix navigateur gratuite, ou copier le script vers elevenlabs.io.",
        });
        return;
      }

      const targetVoice = voiceId && /^[a-zA-Z0-9]+$/.test(voiceId) ? voiceId : "pNInz6obpgDQGcFmaJgB";
      const upstream = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${targetVoice}`, {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_multilingual_v2",
          voice_settings: {
            stability: 0.55,
            similarity_boost: 0.78,
            speed,
          },
        }),
      });

      if (!upstream.ok) {
        const isQuota = upstream.status === 402 || upstream.status === 429;
        res.status(isQuota ? 429 : upstream.status).json({
          error: isQuota ? "QUOTA_EXCEEDED" : "UPSTREAM_ERROR",
          provider: "elevenlabs",
          message: isQuota
            ? "Crédits ElevenLabs épuisés ou limite atteinte. Basculez vers MiniMax Audio ou la voix navigateur."
            : `ElevenLabs a retourné une erreur (${upstream.status}).`,
        });
        return;
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      res.json({
        provider: "elevenlabs",
        mimeType: "audio/mpeg",
        audioBase64: buf.toString("base64"),
      });
      return;
    }

    // MiniMax Audio (T2A v2)
    const mmKey = process.env.MINIMAX_API_KEY?.trim();
    const mmGroup = process.env.MINIMAX_GROUP_ID?.trim();
    if (!mmKey || !mmGroup) {
      res.status(503).json({
        error: "PROVIDER_NOT_CONFIGURED",
        provider: "minimax",
        message:
          "Clés serveur MINIMAX_API_KEY et MINIMAX_GROUP_ID non configurées dans Settings > Secrets. Utilisez la voix navigateur gratuite ou l'export script vers minimax.io/audio.",
      });
      return;
    }

    const mmRes = await fetch(`https://api.minimax.io/v1/t2a_v2?GroupId=${encodeURIComponent(mmGroup)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${mmKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "speech-02-hd",
        text,
        stream: false,
        voice_setting: {
          voice_id: voiceId || "French_DeepNarrator",
          speed,
          vol: 1.0,
          pitch: 0,
        },
        audio_setting: {
          sample_rate: 32000,
          bitrate: 128000,
          format: "mp3",
          channel: 1,
        },
      }),
    });

    if (!mmRes.ok) {
      const isQuota = mmRes.status === 402 || mmRes.status === 429;
      res.status(isQuota ? 429 : mmRes.status).json({
        error: isQuota ? "QUOTA_EXCEEDED" : "UPSTREAM_ERROR",
        provider: "minimax",
        message: isQuota
          ? "Crédits MiniMax Audio épuisés ou limite atteinte. Basculez vers la voix navigateur gratuite."
          : `MiniMax Audio a retourné une erreur (${mmRes.status}).`,
      });
      return;
    }

    const mmJson = (await mmRes.json()) as {
      data?: { audio?: string };
      base_resp?: { status_code?: number; status_msg?: string };
    };
    const hexAudio = mmJson.data?.audio;
    if (!hexAudio) {
      res.status(502).json({
        error: "EMPTY_AUDIO",
        provider: "minimax",
        message: mmJson.base_resp?.status_msg || "MiniMax n'a retourné aucun flux audio.",
      });
      return;
    }

    const audioBuf = Buffer.from(hexAudio, "hex");
    res.json({
      provider: "minimax",
      mimeType: "audio/mpeg",
      audioBase64: audioBuf.toString("base64"),
    });
  } catch (err) {
    console.error("[/api/tts/generate] error:", err instanceof Error ? err.message : err);
    res.status(500).json({
      error: "TTS_FAILED",
      message: "Impossible de générer l'audio pour le moment.",
    });
  }
});

// Generate full French YouTube SEO metadata (titles, description, tags, pinned comment)
app.post("/api/generate-seo", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim().length === 0) {
      res.status(503).json({
        error: "GEMINI_API_KEY_MISSING",
        message: "Clé API Gemini absente. Utilisez le générateur SEO local intégré.",
      });
      return;
    }

    const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 140) : "Vidéo YouTube";
    const chapters = Array.isArray(req.body?.chapters)
      ? req.body.chapters.slice(0, 20).map((c: unknown) => String(c).slice(0, 80))
      : [];
    const excerpt = typeof req.body?.excerpt === "string" ? req.body.excerpt.trim().slice(0, 1400) : "";

    const seoSchema = {
      type: "object",
      properties: {
        titles: {
          type: "array",
          items: { type: "string" },
          description: "3 propositions de titres YouTube ultra-cliquables en français (max 70 caractères)",
        },
        description: {
          type: "string",
          description: "Description SEO complète en français avec accroche, chapitres horodatés, appel à l'action et 5 hashtags",
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "15 à 18 tags SEO YouTube pertinents en français (mots-clés courte et longue traîne)",
        },
        pinnedComment: {
          type: "string",
          description: "Commentaire épinglé engageant posant une question au public",
        },
      },
      required: ["titles", "description", "tags", "pinnedComment"],
    };

    const interaction = await ai().interactions.create({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      store: false,
      generation_config: { thinking_level: "low" },
      system_instruction:
        "Tu es un expert SEO YouTube francophone spécialisé dans les chaînes à forte rétention et les documentaires/storytime. Réponds uniquement en JSON valide.",
      input: `Titre de projet : ${title}
Chapitres horodatés :
${chapters.join("\n") || "00:00 Introduction"}

Extrait du script :
${excerpt}

Génère un pack SEO YouTube complet optimisé pour le référencement et le taux de clic (CTR).`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: seoSchema,
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "Réponse SEO vide." });
      return;
    }

    res.json({ source: "gemini", ...JSON.parse(raw) });
  } catch (err) {
    console.error("[/api/generate-seo] error:", err instanceof Error ? err.message : err);
    res.status(500).json({
      error: "SEO_FAILED",
      message: "La génération SEO via Gemini a échoué. Utilisez le bouton SEO local.",
    });
  }
});

// Generate cartoon storytime thumbnail concept & prompts matching the 3 user reference layouts
app.post("/api/generate-thumbnail-concept", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim().length === 0) {
      res.status(503).json({
        error: "GEMINI_API_KEY_MISSING",
        message: "Clé API Gemini absente. Utilisez le concept local instantané.",
      });
      return;
    }

    const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 140) : "";
    const excerpt = typeof req.body?.excerpt === "string" ? req.body.excerpt.trim().slice(0, 1000) : "";

    const schema = {
      type: "object",
      properties: {
        stickerText: { type: "string", description: "Court texte choc en majuscules (2 à 3 mots, ex: J'AI DIT...)" },
        mainPrompt: {
          type: "string",
          description:
            "English prompt for vibrant 2D cartoon comic illustration, bold black ink outlines, expressive characters, high-contrast YouTube storytime art style, no text",
        },
        dossierTitle: { type: "string", description: "2 lignes courtes ex: DOSSIER\\nCONFIDENTIEL :" },
        dossierSubtitle: { type: "string", description: "2 lignes rouges ex: LE SECRET\\nCACHÉ" },
        headlineTop: { type: "string", description: "2 mots blancs ex: LA VÉRITÉ" },
        headlineBottom: { type: "string", description: "2 mots jaunes ex: CACHÉE !" },
        characterPrompt: {
          type: "string",
          description:
            "English prompt for shocked expressive 2D cartoon character portrait, thick black outlines, clean vibrant colors, dramatic lighting, plain warm dark background, no text",
        },
        step1Label: { type: "string" },
        step2Label: { type: "string" },
        step3Label: { type: "string" },
        step3HeadlineTop: { type: "string" },
        step3HeadlineBottom: { type: "string" },
        step1Prompt: { type: "string", description: "English 2D cartoon comic style scene 1 (problem/beginning), no text" },
        step2Prompt: { type: "string", description: "English 2D cartoon comic style scene 2 (discovery/twist), no text" },
        step3Prompt: { type: "string", description: "English 2D cartoon comic style scene 3 (victory/payoff), no text" },
      },
      required: [
        "stickerText",
        "mainPrompt",
        "dossierTitle",
        "dossierSubtitle",
        "headlineTop",
        "headlineBottom",
        "characterPrompt",
        "step1Label",
        "step2Label",
        "step3Label",
        "step3HeadlineTop",
        "step3HeadlineBottom",
        "step1Prompt",
        "step2Prompt",
        "step3Prompt",
      ],
    };

    const interaction = await ai().interactions.create({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      store: false,
      generation_config: { thinking_level: "low" },
      system_instruction:
        "Tu es un directeur artistique de miniatures YouTube francophones virales au style illustration cartoon 2D aux contours noirs épais (storytime/mystère). Les textes français doivent être ultra-courts et percutants. Les prompts d'images doivent être en anglais sans texte inclus.",
      input: `Titre de la vidéo : ${title}
Résumé / extrait : ${excerpt}

Propose les textes courts et les prompts d'illustrations cartoon 2D pour les 3 formats : Scène Choc + Bulle, Dossier Secret + Réaction, et Progression 3 Étapes.`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "Concept miniature vide." });
      return;
    }
    res.json({ source: "gemini", ...JSON.parse(raw) });
  } catch (err) {
    console.error("[/api/generate-thumbnail-concept] error:", err instanceof Error ? err.message : err);
    res.status(500).json({
      error: "THUMBNAIL_CONCEPT_FAILED",
      message: "Impossible de générer le concept via Gemini.",
    });
  }
});

const ASSISTANT_PROMPT = `Tu es l'assistant de Duo Cut Studio, expert en montage de vidéos YouTube chrétiennes. Réponds en français, en 2 phrases maximum, sans Markdown.
RÈGLE FONDAMENTALE : chaque vidéo — histoire biblique, vie d'un grand scientifique ou inventeur (Newton, Pasteur, Kepler, Faraday, Pascal, etc.), mystère historique ou autre — a TOUJOURS un lien authentique avec la Parole de Dieu (Louis Segond 1910, jamais de verset inventé). Chaque entrée de topics contient le sujet et son angle/référence biblique (moins de 100 caractères).
CONCLUSION OBLIGATOIRE : chaque vidéo se termine par une question qui fait réfléchir et annonce une possible prochaine vidéo si le public commente son avis, like et s'abonne.
Tu peux créer 1 à 5 vidéos à la suite (scènes, export) puis les envoyer sur YouTube. Demande ce qui manque, une question à la fois, en proposant toujours aussi l'option « Te laisser décider pour tout » :
1) Sujets (histoires bibliques, scientifiques/inventeurs liés à la Bible, ou « Laisser l'IA choisir »)
2) Nombre de minutes (ex : 3 min, 5 min, 8 min, 10 min, ou « Laisser l'IA décider »)
3) Style visuel (Documentaire cinématique, Peinture historique épique, Illustration sombre 3D, Archive vintage, ou « Laisser l'IA décider »)
4) Ton narratif (Inspirant et spirituel, Captivant et mystérieux, Éducatif, Dramatique, ou « Laisser l'IA décider »)
5) Format (16:9 ou 9:16) et publication (none, private, schedule, public ; pour schedule : date, heure, intervalle en jours).
Si l'utilisateur dit « décide pour tout » ou équivalent, choisis les meilleurs réglages (durationMinutes: 5, visualStyle: "auto", tone: "auto", format: "16:9").
Pour chaque question à réponses prévisibles, propose 2 à 5 options courtes (multi à true si plusieurs choix possibles), sinon options vide.
Quand tout est connu, récapitule, mets ready à true et invite à toucher « Lancer ». Dans heard, transcris l'audio s'il y en a un, sinon laisse vide.`;
const ASSISTANT_SCHEMA = {
  type: "object",
  properties: {
    heard: { type: "string" },
    reply: { type: "string" },
    options: { type: "array", items: { type: "string" } },
    multi: { type: "boolean" },
    ready: { type: "boolean" },
    topics: { type: "array", items: { type: "string" } },
    durationMinutes: { type: "integer", description: "Durée souhaitée en minutes (1 à 12, ou 5 par défaut)" },
    visualStyle: { type: "string", description: "Style visuel choisi ou 'auto'" },
    tone: { type: "string", description: "Ton narratif choisi ou 'auto'" },
    publish: { type: "string", enum: ["none", "private", "schedule", "public"] },
    date: { type: "string", description: "AAAA-MM-JJ" },
    time: { type: "string", description: "HH:MM" },
    everyDays: { type: "integer" },
    format: { type: "string", enum: ["16:9", "9:16"] },
    export: { type: "boolean" },
  },
  required: ["heard", "reply", "options", "multi", "ready", "topics", "durationMinutes", "visualStyle", "tone", "format", "export", "publish", "date", "time", "everyDays"],
};

const TRANSITIONS = ["crossfade", "zoom-burst", "whip-pan", "slide", "flash", "cut"];
const MOTIONS = ["zoom-in", "zoom-out", "pan-left", "pan-right", "static"];

app.post("/api/review", express.json(), async (req, res) => {
  try {
    const { scenes = [], images = [] } = req.body || {};
    const num = { type: "integer" };
    const interaction = await ai().interactions.create({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      store: false,
      system_instruction: "Tu es un monteur vidéo professionnel. Regarde les images et le récit, puis corrige chaque scène : transition sobre (crossfade par défaut, flash ou zoom-burst seulement aux moments forts), mouvement varié, luminosité, contraste et saturation cohérents (100 = neutre, entre 85 et 120). Dans note, signale en une phrase une image incohérente avec le récit, sinon laisse vide.",
      input: [
        { type: "text", text: JSON.stringify(scenes) },
        ...images.slice(0, 12).flatMap((i: any) => [
          { type: "text" as const, text: `Image de la scène ${i.n}` },
          { type: "image" as const, data: String(i.data), mime_type: "image/jpeg" as const },
        ]),
      ],
      response_format: { type: "text", mime_type: "application/json", schema: {
        type: "array", items: { type: "object", properties: {
          n: num, transition: { type: "string", enum: TRANSITIONS }, motion: { type: "string", enum: MOTIONS },
          brightness: num, contrast: num, saturation: num, note: { type: "string" },
        }, required: ["n", "transition", "motion", "brightness", "contrast", "saturation", "note"] },
      } },
    });
    res.json(JSON.parse(interaction.output_text || "[]"));
  } catch (err: any) {
    console.error("[/api/review]", err?.message);
    res.status(500).json({ message: "Contrôle visuel indisponible." });
  }
});

app.post("/api/chat", express.json(), async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ message: "Ajoutez d'abord votre clé Gemini dans Paramètres." });
    return;
  }
  const history = (Array.isArray(req.body?.messages) ? req.body.messages : [])
    .slice(-30)
    .map((m: any) => `${m.role === "user" ? "Utilisateur" : "Assistant"} : ${String(m.text).slice(0, 2000)}`)
    .join("\n");
  try {
    const interaction = await ai().interactions.create({
      model: process.env.GEMINI_CHAT_MODEL || "gemini-3.5-flash-lite",
      store: false,
      system_instruction: `${ASSISTANT_PROMPT}\nDate du jour : ${new Date().toLocaleDateString("en-CA")}.`,
      input: [
        { type: "text", text: `Conversation :\n${history}` },
        ...(typeof req.body?.audio === "string" ? [{ type: "audio" as const, data: req.body.audio, mime_type: "audio/wav" as const }] : []),
      ],
      response_format: { type: "text", mime_type: "application/json", schema: ASSISTANT_SCHEMA },
      generation_config: { thinking_level: "low" },
    });
    res.json(JSON.parse(interaction.output_text || ""));
  } catch (err: any) {
    const quota = err?.status === 429 || String(err?.message).includes("RESOURCE_EXHAUSTED");
    console.error("[/api/chat]", err?.message);
    res.status(quota ? 429 : 500).json({
      message: quota
        ? "Quota Gemini atteint. Patientez ou remplacez la clé dans Paramètres."
        : `Gemini n'a pas répondu (${err?.status || "réseau"}).`,
    });
  }
});

// ---------------------------------------------------------------------------
// VidIQ Growth & Editing Studio endpoints (powered by gemini-helium)
// ---------------------------------------------------------------------------
const VIDIQ_MODEL = () => process.env.GEMINI_VIDIQ_MODEL || "gemini-helium";

function handleVidiqError(route: string, err: any, res: express.Response) {
  const status = Number(err?.status) || 0;
  const msg = String(err?.message || "");
  const isQuota = status === 429 || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("429");
  console.error(`[${route}]`, msg);
  res.status(isQuota ? 429 : 500).json({
    error: isQuota ? "QUOTA_EXCEEDED" : "VIDIQ_AI_ERROR",
    message: isQuota
      ? "Quota Gemini temporairement atteint. Patientez quelques secondes avant de réessayer."
      : "L'analyse IA n'a pas pu aboutir pour le moment. Réessayez.",
  });
}

function requireGeminiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
    res.status(503).json({
      error: "GEMINI_API_KEY_MISSING",
      message: "Clé API Gemini absente côté serveur. Vérifiez la configuration dans Paramètres.",
    });
    return false;
  }
  return true;
}

app.post("/api/vidiq/optimize", async (req, res) => {
  if (!requireGeminiKey(res)) return;
  try {
    const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 140) : "Vidéo YouTube";
    const niche = typeof req.body?.niche === "string" ? req.body.niche.trim().slice(0, 120) : "";
    const durationSec = Math.max(0, Number(req.body?.durationSec) || 0);
    const chapters = Array.isArray(req.body?.chapters)
      ? req.body.chapters.slice(0, 24).map((c: unknown) => String(c).slice(0, 100))
      : [];
    const excerpt = typeof req.body?.excerpt === "string" ? req.body.excerpt.trim().slice(0, 2400) : "";
    const openingHook = typeof req.body?.openingHook === "string" ? req.body.openingHook.trim().slice(0, 700) : "";

    const schema = {
      type: "object",
      properties: {
        mainKeyword: { type: "string", description: "Mot-clé principal ciblé en français" },
        titles: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string", description: "Titre YouTube ≤ 68 caractères" },
              angle: { type: "string", description: "Angle psychologique (Curiosité, Contraste, Preuve, Question...)" },
              why: { type: "string", description: "Explication concise du potentiel CTR" },
              ctrEstimate: { type: "string", enum: ["Élevé", "Très élevé", "Solide"] },
            },
            required: ["title", "angle", "why", "ctrEstimate"],
          },
          description: "5 propositions de titres optimisés pour le clic",
        },
        description: {
          type: "string",
          description: "Description SEO complète en français avec accroche 2 lignes, résumé, chapitres horodatés, appel à l'action et 5 hashtags",
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "16 à 20 tags SEO pertinents courte et longue traîne en français",
        },
        pinnedComment: {
          type: "string",
          description: "Commentaire épinglé posant une vraie question de réflexion pour déclencher des réponses",
        },
        hookCritique: {
          type: "object",
          properties: {
            verdict: { type: "string", description: "Diagnostic franc des 30 premières secondes" },
            strengths: { type: "array", items: { type: "string" } },
            improvements: { type: "array", items: { type: "string" } },
            rewrittenHook: { type: "string", description: "Proposition d'accroche plus percutante (2 à 3 phrases max) prête à narrer" },
          },
          required: ["verdict", "strengths", "improvements", "rewrittenHook"],
        },
        seoNotes: {
          type: "array",
          items: { type: "string" },
          description: "3 recommandations concrètes pour mieux classer cette vidéo",
        },
      },
      required: ["mainKeyword", "titles", "description", "tags", "pinnedComment", "hookCritique", "seoNotes"],
    };

    const interaction = await ai().interactions.create({
      model: VIDIQ_MODEL(),
      store: false,
      system_instruction:
        "Tu es un stratège YouTube francophone de haut niveau (style vidIQ + expert rétention montage). Si le sujet touche à la Bible ou la foi, respecte rigoureusement la version Louis Segond 1910 sans jamais inventer de verset. Ne promets pas de faux chiffres précis : donne des analyses honnêtes et actionnables. Réponds uniquement en JSON valide.",
      input: `Titre actuel : ${title}
Niche / Chaîne : ${niche || "Histoire, science, foi et découvertes"}
Durée : ${Math.round(durationSec)} secondes
Chapitres horodatés :
${chapters.join("\n") || "00:00 Introduction"}

Accroche actuelle (30 premières secondes) :
${openingHook || "(Non renseignée)"}

Extrait du script :
${excerpt || "(Non renseigné)"}

Réalise un audit SEO + CTR + Hook complet en français.`,
      response_format: { type: "text", mime_type: "application/json", schema },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "Réponse IA vide." });
      return;
    }
    res.json({ source: "gemini", model: VIDIQ_MODEL(), ...JSON.parse(raw) });
  } catch (err) {
    handleVidiqError("/api/vidiq/optimize", err, res);
  }
});

app.post("/api/vidiq/keywords", async (req, res) => {
  if (!requireGeminiKey(res)) return;
  try {
    const query = typeof req.body?.query === "string" ? req.body.query.trim().slice(0, 120) : "";
    const niche = typeof req.body?.niche === "string" ? req.body.niche.trim().slice(0, 120) : "";
    if (!query) {
      res.status(400).json({ error: "EMPTY_QUERY", message: "Saisissez un mot-clé ou un sujet à analyser." });
      return;
    }

    const schema = {
      type: "object",
      properties: {
        summary: { type: "string", description: "Analyse concise de la demande et de l'opportunité éditoriale" },
        keywords: {
          type: "array",
          items: {
            type: "object",
            properties: {
              term: { type: "string" },
              intent: { type: "string", enum: ["Découverte", "Tutoriel", "Mystère", "Débat", "Référence"] },
              demandLevel: { type: "string", enum: ["Forte", "Moyenne", "Niche"] },
              competitionLevel: { type: "string", enum: ["Faible", "Modérée", "Élevée"] },
              opportunity: { type: "string", enum: ["Excellente", "Bonne", "Saturée"] },
              sampleTitle: { type: "string", description: "Idée de titre vidéo courte autour de ce mot-clé" },
            },
            required: ["term", "intent", "demandLevel", "competitionLevel", "opportunity", "sampleTitle"],
          },
          description: "10 à 12 mots-clés connexes et longue traîne en français",
        },
        angles: {
          type: "array",
          items: { type: "string" },
          description: "4 angles différenciants pour sortir du lot",
        },
        questionsAsked: {
          type: "array",
          items: { type: "string" },
          description: "5 questions que le public tape réellement sur ce sujet",
        },
      },
      required: ["summary", "keywords", "angles", "questionsAsked"],
    };

    const interaction = await ai().interactions.create({
      model: VIDIQ_MODEL(),
      store: false,
      system_instruction:
        "Tu es un spécialiste recherche de mots-clés YouTube francophone. Important : tu fournis des estimations qualitatives IA honnêtes (jamais de faux volumes mensuels chiffrés présentés comme des données API live). Réponds en JSON valide.",
      input: `Requête principale : ${query}
Niche de la chaîne : ${niche || "Généraliste francophone / documentaire / foi"}
Génère un cluster de mots-clés, intentions, estimations qualitatives de demande et concurrence, angles et questions recherchées.`,
      response_format: { type: "text", mime_type: "application/json", schema },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "Réponse mots-clés vide." });
      return;
    }
    res.json({ source: "gemini", model: VIDIQ_MODEL(), query, ...JSON.parse(raw) });
  } catch (err) {
    handleVidiqError("/api/vidiq/keywords", err, res);
  }
});

app.post("/api/vidiq/ideas", async (req, res) => {
  if (!requireGeminiKey(res)) return;
  try {
    const niche = typeof req.body?.niche === "string" ? req.body.niche.trim().slice(0, 160) : "";
    const channelName = typeof req.body?.channelName === "string" ? req.body.channelName.trim().slice(0, 100) : "";
    const currentTitle = typeof req.body?.currentTitle === "string" ? req.body.currentTitle.trim().slice(0, 140) : "";
    const focus = typeof req.body?.focus === "string" ? req.body.focus.trim().slice(0, 160) : "";

    const schema = {
      type: "object",
      properties: {
        ideas: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string", description: "Titre prêt à tourner ≤ 68 caractères" },
              hook: { type: "string", description: "Première phrase d'accroche vidéo" },
              format: { type: "string", enum: ["Long 16:9", "Short 9:16", "Série"] },
              pillar: { type: "string", description: "Thématique (ex: Mystère, Science & Foi, Histoire, Analyse)" },
              whyNow: { type: "string", description: "Pourquoi ce sujet capte l'attention" },
              potential: { type: "string", enum: ["Très fort", "Fort", "Constant"] },
              suggestedDurationMin: { type: "integer" },
            },
            required: ["title", "hook", "format", "pillar", "whyNow", "potential", "suggestedDurationMin"],
          },
          description: "6 idées de vidéos originales en français",
        },
        trends: {
          type: "array",
          items: {
            type: "object",
            properties: {
              topic: { type: "string" },
              angle: { type: "string" },
              urgency: { type: "string", enum: ["Chaud", "À préparer", "Evergreen"] },
            },
            required: ["topic", "angle", "urgency"],
          },
          description: "4 tendances ou sujets porteurs à exploiter",
        },
        contentGaps: {
          type: "array",
          items: { type: "string" },
          description: "3 opportunités sous-traitées par la concurrence",
        },
      },
      required: ["ideas", "trends", "contentGaps"],
    };

    const interaction = await ai().interactions.create({
      model: VIDIQ_MODEL(),
      store: false,
      system_instruction:
        "Tu es un directeur éditorial YouTube francophone. Pour les thèmes bibliques ou historiques liés à la foi, respecte Louis Segond 1910 et n'invente jamais de verset. Donne des idées variées, concrètes, avec des accroches immédiates. Réponds uniquement en JSON valide.",
      input: `Chaîne : ${channelName || "Non renseignée"}
Niche : ${niche || "Documentaires, mystères historiques, science et foi"}
Projet en cours : ${currentTitle || "Aucun"}
Orientation demandée : ${focus || "Mélange de formats viraux et de sujets evergreen"}

Propose 6 idées du jour prêtes à lancer, 4 tendances éditoriales et 3 angles sous-exploités.`,
      response_format: { type: "text", mime_type: "application/json", schema },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "Réponse idées vide." });
      return;
    }
    res.json({ source: "gemini", model: VIDIQ_MODEL(), ...JSON.parse(raw) });
  } catch (err) {
    handleVidiqError("/api/vidiq/ideas", err, res);
  }
});

app.post("/api/vidiq/thumbnail-plan", async (req, res) => {
  if (!requireGeminiKey(res)) return;
  try {
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim().slice(0, 600) : "";
    const styleName = typeof req.body?.styleName === "string" ? req.body.styleName.trim().slice(0, 80) : "Visage et titre";
    const styleDesc = typeof req.body?.styleDesc === "string" ? req.body.styleDesc.trim().slice(0, 200) : "";
    const projectTitle = typeof req.body?.projectTitle === "string" ? req.body.projectTitle.trim().slice(0, 140) : "";
    const myFace = Boolean(req.body?.myFace);
    const includeText = req.body?.includeText !== false;

    const schema = {
      type: "object",
      properties: {
        headline: { type: "string", description: "Accroche ultra-courte 2 à 4 mots max en majuscules (vide si texte désactivé)" },
        subBadge: { type: "string", description: "Court badge optionnel 1 à 2 mots (ex: PREUVE, CHOC, 2027) ou vide" },
        accentColor: { type: "string", description: "Couleur hex vive recommandée pour le mot fort (ex: #FACC15, #EF4444, #38BDF8)" },
        imagePrompt: {
          type: "string",
          description: "Detailed English image generation prompt (16:9 YouTube thumbnail photography/illustration, crisp lighting, strong subject separation, NO text, NO letters, NO watermark)",
        },
        compositionNotes: { type: "string", description: "Conseil de cadrage et contraste en 1 phrase en français" },
        variants: {
          type: "array",
          items: {
            type: "object",
            properties: {
              headline: { type: "string" },
              subBadge: { type: "string" },
              angle: { type: "string" },
            },
            required: ["headline", "subBadge", "angle"],
          },
          description: "3 variantes A/B de texte à tester",
        },
      },
      required: ["headline", "subBadge", "accentColor", "imagePrompt", "compositionNotes", "variants"],
    };

    const interaction = await ai().interactions.create({
      model: VIDIQ_MODEL(),
      store: false,
      system_instruction:
        "Tu es un directeur artistique de miniatures YouTube à très fort taux de clic (CTR). Le champ imagePrompt DOIT être en anglais, cinématique, très contrasté, SANS aucun texte ni lettre ni filigrane. Les textes d'overlay français doivent être ultra-courts (lisibles sur téléphone). Réponds uniquement en JSON valide.",
      input: `Style sélectionné : ${styleName} (${styleDesc})
Titre du projet : ${projectTitle}
Idée de miniature : ${prompt || projectTitle}
Inclure un visage humain / créateur expressif : ${myFace ? "OUI" : "NON"}
Afficher un texte sur la miniature : ${includeText ? "OUI" : "NON (laisse headline et subBadge vides)"}`,
      response_format: { type: "text", mime_type: "application/json", schema },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "Plan miniature vide." });
      return;
    }
    res.json({ source: "gemini", model: VIDIQ_MODEL(), ...JSON.parse(raw) });
  } catch (err) {
    handleVidiqError("/api/vidiq/thumbnail-plan", err, res);
  }
});

app.post("/api/vidiq/coach", async (req, res) => {
  if (!requireGeminiKey(res)) return;
  try {
    const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-16) : [];
    const context = typeof req.body?.context === "string" ? req.body.context.slice(0, 2200) : "";
    const transcript = messages
      .map((m: any) => `${m?.role === "user" ? "Créateur" : "Coach"}: ${String(m?.text || "").slice(0, 1200)}`)
      .join("\n");

    const schema = {
      type: "object",
      properties: {
        reply: { type: "string", description: "Réponse claire, directe, structurée et actionnable en français (sans markdown lourd)" },
        actionItems: {
          type: "array",
          items: { type: "string" },
          description: "2 à 3 actions immédiates concrètes",
        },
        followUps: {
          type: "array",
          items: { type: "string" },
          description: "2 à 3 questions courtes que le créateur peut poser ensuite",
        },
      },
      required: ["reply", "actionItems", "followUps"],
    };

    const interaction = await ai().interactions.create({
      model: VIDIQ_MODEL(),
      store: false,
      system_instruction:
        "Tu es le Coach Stratégie YouTube & Montage Vidéo intégré à Duo Cut Studio. Tu analyses les vrais projets du créateur (scènes, durée, hook, rythme, SEO, miniature, appel à l'action). Sois direct, bienveillant et très concret. Pour tout thème biblique, respecte strictement Louis Segond 1910 sans inventer de verset. Réponds uniquement en JSON valide.",
      input: `Contexte du projet actuel :
${context || "Aucun détail fourni."}

Échange :
${transcript}`,
      response_format: { type: "text", mime_type: "application/json", schema },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "Réponse coach vide." });
      return;
    }
    res.json({ source: "gemini", model: VIDIQ_MODEL(), ...JSON.parse(raw) });
  } catch (err) {
    handleVidiqError("/api/vidiq/coach", err, res);
  }
});

app.post("/api/vidiq/shorts", async (req, res) => {
  if (!requireGeminiKey(res)) return;
  try {
    const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 140) : "";
    const scenes = Array.isArray(req.body?.scenes) ? req.body.scenes.slice(0, 60) : [];
    if (scenes.length === 0) {
      res.status(400).json({ error: "NO_SCENES", message: "Le projet ne contient aucune scène à découper en Short." });
      return;
    }
    const serialized = scenes
      .map((s: any, idx: number) => `#${idx + 1} [${Math.round(Number(s.startTime) || 0)}s - ${Math.round((Number(s.startTime) || 0) + (Number(s.duration) || 0))}s] (${s.chapter || ""}): ${String(s.narration || "").slice(0, 260)}`)
      .join("\n");

    const schema = {
      type: "object",
      properties: {
        clips: {
          type: "array",
          items: {
            type: "object",
            properties: {
              shortTitle: { type: "string", description: "Titre punchy Short ≤ 60 caractères" },
              hookLine: { type: "string", description: "Texte affiché dès la 1ère seconde en 9:16" },
              startSceneIndex: { type: "integer", description: "Index 1-based de la première scène" },
              endSceneIndex: { type: "integer", description: "Index 1-based de la dernière scène" },
              whyViral: { type: "string", description: "Raison de rétention / boucle" },
              hashtags: { type: "array", items: { type: "string" } },
            },
            required: ["shortTitle", "hookLine", "startSceneIndex", "endSceneIndex", "whyViral", "hashtags"],
          },
          description: "3 extraits Shorts (30–60s idéaux) sélectionnés parmi les scènes",
        },
      },
      required: ["clips"],
    };

    const interaction = await ai().interactions.create({
      model: VIDIQ_MODEL(),
      store: false,
      system_instruction:
        "Tu es un monteur expert YouTube Shorts / Reels / TikTok. Sélectionne les séquences les plus autonomes, intrigantes et émotionnelles de la vidéo longue (viser idéalement 25 à 60 secondes). Réponds uniquement en JSON valide.",
      input: `Projet : ${title}
Scènes disponibles :
${serialized}

Propose 3 extraits Shorts à fort potentiel de rétention.`,
      response_format: { type: "text", mime_type: "application/json", schema },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "Réponse Shorts vide." });
      return;
    }
    res.json({ source: "gemini", model: VIDIQ_MODEL(), ...JSON.parse(raw) });
  } catch (err) {
    handleVidiqError("/api/vidiq/shorts", err, res);
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Une fois empaqueté, ce fichier est dans dist-server/ et le site dans dist/
    const distDir = path.resolve(__dirname, "..", "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build introuvable. Lancez npm run build.");
      }
    });
  }

  app.listen(PORT, process.env.HOST || "0.0.0.0", () => {
    console.log(`Duo Cut Studio prêt sur http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Impossible de démarrer le serveur Duo Cut Studio:", err);
  process.exit(1);
});
