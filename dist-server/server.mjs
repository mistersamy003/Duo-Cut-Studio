// server.ts
import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT || 3e3);
var isProduction = process.env.NODE_ENV === "production";
var VALID_MOTIONS = ["zoom-in", "zoom-out", "pan-left", "pan-right", "static"];
var VALID_TRANSITIONS = ["crossfade", "zoom-burst", "whip-pan", "slide", "flash", "cut"];
var VALID_SFX = ["whoosh", "pop", "riser", "bass-drop", "click", "glitch", "cinematic-hit", "shutter", "none"];
var ai = () => new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } }
});
var app = express();
app.use("/api/flow/image", express.json({ limit: "25mb" }));
app.use(express.json({ limit: "1mb" }));
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0)
  });
});
app.post("/api/generate-script", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim().length === 0) {
      res.status(503).json({
        error: "GEMINI_API_KEY_MISSING",
        message: "Aucune cl\xE9 API Gemini n'est configur\xE9e sur le serveur. Configurez-la dans Settings > Secrets ou utilisez le mode d\xE9monstration local."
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
        message: "Veuillez saisir un sujet d'au moins 3 caract\xE8res."
      });
      return;
    }
    const topic = rawTopic.slice(0, 240);
    const autoStyle = !rawStyle || rawStyle.toLowerCase() === "auto";
    const autoTone = !rawTone || rawTone.toLowerCase() === "auto";
    const visualStyle = autoStyle ? "Choisi librement par l'IA selon le sujet (coh\xE9rent sur toutes les sc\xE8nes)" : rawStyle.slice(0, 120);
    const tone = autoTone ? "Choisi librement par l'IA selon le sujet" : rawTone.slice(0, 120);
    const parsedMinutes = Number(rawMinutes);
    const targetMinutes = rawMinutes !== "auto" && Number.isFinite(parsedMinutes) && parsedMinutes > 0 ? Math.min(12, Math.max(1, parsedMinutes)) : null;
    const sceneCount = Number.isFinite(rawCount) && rawCount >= 10 ? Math.min(70, Math.max(10, Math.round(rawCount))) : targetMinutes ? Math.min(70, Math.max(10, Math.round(targetMinutes * 60 / 5.4))) : 55;
    const systemInstruction = [
      "Tu es un sc\xE9nariste YouTube Automation senior et r\xE9alisateur de montage vid\xE9o francophone.",
      "R\xC8GLE FONDAMENTALE (FOI & PAROLE DE DIEU) : chaque vid\xE9o \u2014 qu'il s'agisse d'une histoire biblique, de la vie d'un grand scientifique ou inventeur (ex : Newton, Pasteur, Kepler, Faraday, Maxwell, Mendel, Pascal), d'une \xE9nigme historique ou d'un autre sujet \u2014 DOIT tisser un lien authentique, profond et naturel avec la Parole de Dieu. Cite uniquement la traduction Louis Segond 1910 ; en cas de doute sur un mot exact, paraphrase sans jamais inventer de verset ni de fausse r\xE9f\xE9rence.",
      "Tu cr\xE9es des scripts en fran\xE7ais ultra-engageants con\xE7us pour maximiser la r\xE9tention YouTube.",
      "R\xE8gles strictes :",
      `- G\xE9n\xE8re exactement ${sceneCount} sc\xE8nes s\xE9quentielles${targetMinutes ? ` (pour environ ${targetMinutes} minute(s) de vid\xE9o)` : ""}.`,
      "- Chaque sc\xE8ne dure environ 5 \xE0 6 secondes (13 \xE0 18 mots de voix off par sc\xE8ne).",
      "- Commence par un hook tr\xE8s percutant dans les 3 premi\xE8res sc\xE8nes, d\xE9veloppe le r\xE9cit en chapitres coh\xE9rents en mettant en lumi\xE8re la sagesse biblique li\xE9e au sujet.",
      "- CONCLUSION OBLIGATOIRE (2 \xE0 3 derni\xE8res sc\xE8nes) : termine imp\xE9rativement par une question profonde qui fera r\xE9fl\xE9chir les spectateurs et qui ouvre la porte \xE0 une PROCHAINE vid\xE9o sur ce th\xE8me, en les invitant explicitement \xE0 donner leur avis dans les commentaires, \xE0 liker la vid\xE9o et \xE0 s'abonner pour d\xE9bloquer cette suite.",
      `- Style visuel : ${visualStyle}. Pour chaque sc\xE8ne, fournis un prompt d'image EN ANGLAIS extr\xEAmement descriptif, cin\xE9matique, sans texte ni watermark, coh\xE9rent d'une sc\xE8ne \xE0 l'autre.`,
      `- Ton narratif : ${tone}.`,
      "- Varie intelligemment les mouvements de cam\xE9ra (Ken Burns), les transitions et les effets sonores (SFX) pour maintenir un rythme dynamique.",
      "- R\xE9ponds uniquement avec le JSON structur\xE9 demand\xE9."
    ].join("\n");
    const prompt = `Sujet de la vid\xE9o YouTube : "${topic}"
Dur\xE9e vis\xE9e : ${targetMinutes ? `${targetMinutes} minute(s)` : "Choisie librement par l'IA (environ 5 min)"}
Style visuel : ${visualStyle}
Ton narratif : ${tone}
Nombre exact de sc\xE8nes \xE0 g\xE9n\xE9rer : ${sceneCount}

Produis un titre accrocheur YouTube, un r\xE9sum\xE9 court, et exactement ${sceneCount} sc\xE8nes pr\xEAtes \xE0 \xEAtre inject\xE9es dans une timeline vid\xE9o, avec lien biblique Louis Segond 1910 et question finale engageante ouvrant sur la prochaine vid\xE9o.`;
    const responseSchema = {
      type: "object",
      properties: {
        title: { type: "string", description: "Titre YouTube accrocheur en fran\xE7ais" },
        summary: { type: "string", description: "R\xE9sum\xE9 de la vid\xE9o en 2 phrases" },
        scenes: {
          type: "array",
          items: {
            type: "object",
            properties: {
              chapter: { type: "string", description: "Nom court du chapitre" },
              narration: { type: "string", description: "Texte exact de la voix off en fran\xE7ais (12-19 mots)" },
              imagePrompt: {
                type: "string",
                description: "Prompt visuel d\xE9taill\xE9 en anglais pour g\xE9n\xE9ration d'image cin\xE9matique, sans texte"
              },
              duration: { type: "number", description: "Dur\xE9e conseill\xE9e en secondes entre 4.5 et 6.5" },
              motion: { type: "string", enum: [...VALID_MOTIONS] },
              transition: { type: "string", enum: [...VALID_TRANSITIONS] },
              sfx: { type: "string", enum: [...VALID_SFX] }
            },
            required: ["chapter", "narration", "imagePrompt", "duration", "motion", "transition", "sfx"]
          }
        }
      },
      required: ["title", "summary", "scenes"]
    };
    const interaction = await ai().interactions.create({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
      generation_config: {
        thinking_level: "low"
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: responseSchema
      }
    });
    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({
        error: "EMPTY_RESPONSE",
        message: "Le mod\xE8le Gemini n'a renvoy\xE9 aucun contenu exploitable."
      });
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.status(502).json({
        error: "INVALID_JSON",
        message: "La r\xE9ponse g\xE9n\xE9r\xE9e n'a pas pu \xEAtre analys\xE9e correctement."
      });
      return;
    }
    const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
    if (rawScenes.length === 0) {
      res.status(502).json({
        error: "NO_SCENES",
        message: "Aucune sc\xE8ne n'a \xE9t\xE9 g\xE9n\xE9r\xE9e pour ce sujet."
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
        motion: VALID_MOTIONS.includes(motionStr) ? motionStr : "zoom-in",
        transition: VALID_TRANSITIONS.includes(transStr) ? transStr : "crossfade",
        sfx: VALID_SFX.includes(sfxStr) ? sfxStr : "none"
      };
    });
    res.json({
      source: "gemini",
      title: String(parsed.title || topic).slice(0, 120),
      summary: String(parsed.summary || "").slice(0, 400),
      scenes: cleanScenes
    });
  } catch (err) {
    const statusCandidate = typeof err === "object" && err !== null && "status" in err ? Number(err.status) : 500;
    const messageRaw = err instanceof Error ? err.message : "Erreur inconnue lors de la g\xE9n\xE9ration IA.";
    if (statusCandidate === 401 || statusCandidate === 403 || messageRaw.includes("API_KEY_INVALID")) {
      res.status(403).json({
        error: "API_KEY_INVALID",
        message: "La cl\xE9 API Gemini est invalide ou non autoris\xE9e. V\xE9rifiez-la dans Settings > Secrets ou utilisez le mode d\xE9monstration local."
      });
      return;
    }
    if (statusCandidate === 429 || messageRaw.includes("RESOURCE_EXHAUSTED")) {
      res.status(429).json({
        error: "RATE_LIMITED",
        message: "Quota API Gemini atteint temporairement. Patientez quelques instants ou utilisez le g\xE9n\xE9rateur local de d\xE9monstration."
      });
      return;
    }
    console.error("[/api/generate-script] error:", messageRaw);
    res.status(500).json({
      error: "GENERATION_FAILED",
      message: "La g\xE9n\xE9ration via Gemini a \xE9chou\xE9. Vous pouvez r\xE9essayer ou utiliser le mode d\xE9monstration local."
    });
  }
});
async function geminiSpeech(body, res) {
  const key = process.env.GEMINI_API_KEY?.trim();
  const text = String(body?.text || "").trim().slice(0, 1200);
  if (!key || !text) {
    res.status(503).json({ message: "Ajoutez votre cl\xE9 Gemini dans Param\xE8tres." });
    return;
  }
  const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent", {
    method: "POST",
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text, speech_metadata: { style: "narrateur chaleureux et pos\xE9, pauses naturelles, en fran\xE7ais" } }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { voice: /^[A-Za-z]+$/.test(body.voiceId) ? body.voiceId : "Charon" } } }
    })
  });
  const data = await upstream.json().catch(() => ({}));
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
        message: `Quota de voix Gemini atteint. Reprise automatique dans ${retryAfterSec} s\u2026`
      });
      return;
    }
    res.status(upstream.ok ? 502 : upstream.status).json({
      message: "Gemini n'a pas produit la voix."
    });
    return;
  }
  let buffer = Buffer.from(audio.data, "base64");
  if (buffer.toString("ascii", 0, 4) !== "RIFF") {
    const h = Buffer.alloc(44);
    h.write("RIFF");
    h.writeUInt32LE(36 + buffer.length, 4);
    h.write("WAVEfmt ", 8);
    h.writeUInt32LE(16, 16);
    h.writeUInt16LE(1, 20);
    h.writeUInt16LE(1, 22);
    h.writeUInt32LE(24e3, 24);
    h.writeUInt32LE(48e3, 28);
    h.writeUInt16LE(2, 32);
    h.writeUInt16LE(16, 34);
    h.write("data", 36);
    h.writeUInt32LE(buffer.length, 40);
    buffer = Buffer.concat([h, buffer]);
  }
  res.json({ provider: "gemini", mimeType: "audio/wav", audioBase64: buffer.toString("base64") });
}
var pendingFlowQueue = null;
var pendingFlowImages = [];
var lastFlowExtensionPingAt = 0;
var lastFlowTabOpen = false;
var lastFlowTabUrl = "";
function isFlowExtensionAlive() {
  return Date.now() - lastFlowExtensionPingAt < 18e4;
}
function isFlowTabConnected() {
  return isFlowExtensionAlive() && lastFlowTabOpen;
}
function setFlowCors(req, res) {
  const origin = String(req.headers.origin || "");
  if (origin.startsWith("chrome-extension://") || origin.startsWith("https://labs.google") || origin.startsWith("https://flow.google") || origin.startsWith("http://localhost") || origin.startsWith("http://127.0.0.1")) {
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
    items: items.map((it) => ({
      sceneId: String(it.sceneId || ""),
      index: Number(it.index) || 0,
      title: String(it.title || ""),
      prompt: String(it.prompt || "")
    }))
  };
  res.json({
    ok: true,
    queueId: pendingFlowQueue.queueId,
    extensionAlive: isFlowTabConnected() || isFlowExtensionAlive(),
    flowTabOpen: isFlowTabConnected()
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
    lastPingAgoMs: lastFlowExtensionPingAt ? Date.now() - lastFlowExtensionPingAt : null
  });
});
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
    const compactElements = snapshot.elements.slice(0, 85).map((e) => ({
      ref: String(e.ref || ""),
      zone: String(e.zone || "main"),
      role: String(e.role || ""),
      label: String(e.label || "").slice(0, 90),
      icon: String(e.icon || "").slice(0, 40),
      enabled: Boolean(e.enabled),
      checked: e.checked ?? null,
      val: String(e.valuePreview || "").slice(0, 50)
    }));
    const schema = {
      type: "object",
      properties: {
        action: { type: "string", enum: ["click", "wait", "press_escape", "done", "none"] },
        ref: { type: "string", description: "Identifiant exact el_N depuis la liste fournie, ou vide" },
        reason: { type: "string", description: "Courte explication en fran\xE7ais (max 65 caract\xE8res)" }
      },
      required: ["action", "ref", "reason"]
    };
    const goalInstructions = {
      ensure_prompt_open: "Trouve un bouton pour ouvrir/cr\xE9er un projet Flow afin d'afficher la zone de saisie du prompt. Si un champ prompt (textbox/textarea) existe d\xE9j\xE0 dans la page, r\xE9ponds action='done'. NE CLIQUE JAMAIS sur 'Cr\xE9er une collection' ni dans la barre lat\xE9rale 'Biblioth\xE8que' ou 'Outils'.",
      open_settings: `On veut configurer le mod\xE8le "${model}" et le format "${aspectRatio}". Si ces options sont d\xE9j\xE0 visibles dans un popup-menu, r\xE9ponds action='done'. Sinon trouve le bouton de r\xE9glages/mod\xE8le/format \xE0 l'int\xE9rieur de zone='prompt-bar' (ex: engrenage/settings/tune/mod\xE8le). NE CLIQUE PAS dans 'top-header' ni 'sidebar'.`,
      pick_model: `Choisis l'option correspondant \xE0 "${model}" (Nano Banana Pro ou Nano Banana 2) dans popup-menu ou prompt-bar. Si introuvable ou d\xE9j\xE0 coch\xE9e/s\xE9lectionn\xE9e, r\xE9ponds action='none'.`,
      pick_ratio: `Choisis le format "${aspectRatio}" (${aspectRatio === "9:16" ? "portrait/vertical" : "paysage/landscape/horizontal"}) dans popup-menu ou prompt-bar. Si introuvable ou d\xE9j\xE0 coch\xE9/s\xE9lectionn\xE9, r\xE9ponds action='none'.`,
      focus_prompt: "Trouve le champ de saisie principal du prompt dans zone='prompt-bar' (ou le plus grand textbox/contenteditable visible, ex: placeholder 'Et ensuite ?' / 'What next?' / 'Describe').",
      click_generate: "Trouve le bouton exact pour LANCER LA G\xC9N\xC9RATION d'image dans zone='prompt-bar' (en g\xE9n\xE9ral le bouton d'envoi circulaire/fl\xE8che tout \xE0 droite de la barre de prompt). R\xC8GLES ABSOLUES : 1) Si le bouton de lancement affiche une ic\xF4ne 'square-stop' ou si statusTexts indique 'G\xE9n\xE9ration en cours' / '%', r\xE9ponds action='wait'. 2) NE CLIQUE JAMAIS sur un bouton de zone='sidebar' ou zone='top-header' (ex: 'Biblioth\xE8que +', 'Cr\xE9er une collection', 'Outils +'). 3) NE CLIQUE JAMAIS sur le switch 'spark-toggle', l'engrenage 'gear-settings', ni le bouton '+' d'ajout de m\xE9dia."
    };
    const sys = [
      "Tu es l'agent IA qui pilote Google Flow dans Brave en lisant la liste exacte des \xE9l\xE9ments visibles de la page.",
      "R\xE9ponds UNIQUEMENT en JSON conforme au sch\xE9ma demand\xE9.",
      "Utilise uniquement un `ref` qui existe mot pour mot dans `elements`.",
      "Si une option n'est pas clairement identifi\xE9e, pr\xE9f\xE8re `action='none'` ou `action='wait'` plut\xF4t que de cliquer au hasard."
    ].join("\n");
    const promptText = JSON.stringify({
      goal,
      instruction: goalInstructions[String(goal)] || String(goal),
      url: String(snapshot.url || ""),
      statusTexts: Array.isArray(snapshot.statusTexts) ? snapshot.statusTexts.slice(0, 8) : [],
      elements: compactElements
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
        schema
      }
    });
    const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
    const validRef = typeof parsed.ref === "string" && compactElements.some((e) => e.ref === parsed.ref) ? parsed.ref : "";
    res.json({
      ok: true,
      source: "gemini",
      action: String(parsed.action || "none"),
      ref: validRef,
      reason: String(parsed.reason || "").slice(0, 80)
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
      dataUrl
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
      process.env.MINIMAX_API_KEY && process.env.MINIMAX_API_KEY.trim().length > 0 && process.env.MINIMAX_GROUP_ID && process.env.MINIMAX_GROUP_ID.trim().length > 0
    )
  });
});
app.post("/api/tts/generate", async (req, res) => {
  try {
    if (req.body?.provider === "gemini") {
      await geminiSpeech(req.body, res);
      return;
    }
    const provider = req.body?.provider === "minimax" ? "minimax" : "elevenlabs";
    const text = typeof req.body?.text === "string" ? req.body.text.trim().slice(0, 1200) : "";
    const voiceId = typeof req.body?.voiceId === "string" ? req.body.voiceId.trim().slice(0, 80) : "";
    const speed = Number.isFinite(Number(req.body?.speed)) ? Math.max(0.7, Math.min(1.4, Number(req.body.speed))) : 1;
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
          message: "Cl\xE9 serveur ELEVENLABS_API_KEY non configur\xE9e dans Settings > Secrets. Vous pouvez basculer sur MiniMax, la voix navigateur gratuite, ou copier le script vers elevenlabs.io."
        });
        return;
      }
      const targetVoice = voiceId && /^[a-zA-Z0-9]+$/.test(voiceId) ? voiceId : "pNInz6obpgDQGcFmaJgB";
      const upstream = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${targetVoice}`, {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg"
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_multilingual_v2",
          voice_settings: {
            stability: 0.55,
            similarity_boost: 0.78,
            speed
          }
        })
      });
      if (!upstream.ok) {
        const isQuota = upstream.status === 402 || upstream.status === 429;
        res.status(isQuota ? 429 : upstream.status).json({
          error: isQuota ? "QUOTA_EXCEEDED" : "UPSTREAM_ERROR",
          provider: "elevenlabs",
          message: isQuota ? "Cr\xE9dits ElevenLabs \xE9puis\xE9s ou limite atteinte. Basculez vers MiniMax Audio ou la voix navigateur." : `ElevenLabs a retourn\xE9 une erreur (${upstream.status}).`
        });
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.json({
        provider: "elevenlabs",
        mimeType: "audio/mpeg",
        audioBase64: buf.toString("base64")
      });
      return;
    }
    const mmKey = process.env.MINIMAX_API_KEY?.trim();
    const mmGroup = process.env.MINIMAX_GROUP_ID?.trim();
    if (!mmKey || !mmGroup) {
      res.status(503).json({
        error: "PROVIDER_NOT_CONFIGURED",
        provider: "minimax",
        message: "Cl\xE9s serveur MINIMAX_API_KEY et MINIMAX_GROUP_ID non configur\xE9es dans Settings > Secrets. Utilisez la voix navigateur gratuite ou l'export script vers minimax.io/audio."
      });
      return;
    }
    const mmRes = await fetch(`https://api.minimax.io/v1/t2a_v2?GroupId=${encodeURIComponent(mmGroup)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${mmKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "speech-02-hd",
        text,
        stream: false,
        voice_setting: {
          voice_id: voiceId || "French_DeepNarrator",
          speed,
          vol: 1,
          pitch: 0
        },
        audio_setting: {
          sample_rate: 32e3,
          bitrate: 128e3,
          format: "mp3",
          channel: 1
        }
      })
    });
    if (!mmRes.ok) {
      const isQuota = mmRes.status === 402 || mmRes.status === 429;
      res.status(isQuota ? 429 : mmRes.status).json({
        error: isQuota ? "QUOTA_EXCEEDED" : "UPSTREAM_ERROR",
        provider: "minimax",
        message: isQuota ? "Cr\xE9dits MiniMax Audio \xE9puis\xE9s ou limite atteinte. Basculez vers la voix navigateur gratuite." : `MiniMax Audio a retourn\xE9 une erreur (${mmRes.status}).`
      });
      return;
    }
    const mmJson = await mmRes.json();
    const hexAudio = mmJson.data?.audio;
    if (!hexAudio) {
      res.status(502).json({
        error: "EMPTY_AUDIO",
        provider: "minimax",
        message: mmJson.base_resp?.status_msg || "MiniMax n'a retourn\xE9 aucun flux audio."
      });
      return;
    }
    const audioBuf = Buffer.from(hexAudio, "hex");
    res.json({
      provider: "minimax",
      mimeType: "audio/mpeg",
      audioBase64: audioBuf.toString("base64")
    });
  } catch (err) {
    console.error("[/api/tts/generate] error:", err instanceof Error ? err.message : err);
    res.status(500).json({
      error: "TTS_FAILED",
      message: "Impossible de g\xE9n\xE9rer l'audio pour le moment."
    });
  }
});
app.post("/api/generate-seo", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim().length === 0) {
      res.status(503).json({
        error: "GEMINI_API_KEY_MISSING",
        message: "Cl\xE9 API Gemini absente. Utilisez le g\xE9n\xE9rateur SEO local int\xE9gr\xE9."
      });
      return;
    }
    const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 140) : "Vid\xE9o YouTube";
    const chapters = Array.isArray(req.body?.chapters) ? req.body.chapters.slice(0, 20).map((c) => String(c).slice(0, 80)) : [];
    const excerpt = typeof req.body?.excerpt === "string" ? req.body.excerpt.trim().slice(0, 1400) : "";
    const seoSchema = {
      type: "object",
      properties: {
        titles: {
          type: "array",
          items: { type: "string" },
          description: "3 propositions de titres YouTube ultra-cliquables en fran\xE7ais (max 70 caract\xE8res)"
        },
        description: {
          type: "string",
          description: "Description SEO compl\xE8te en fran\xE7ais avec accroche, chapitres horodat\xE9s, appel \xE0 l'action et 5 hashtags"
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "15 \xE0 18 tags SEO YouTube pertinents en fran\xE7ais (mots-cl\xE9s courte et longue tra\xEEne)"
        },
        pinnedComment: {
          type: "string",
          description: "Commentaire \xE9pingl\xE9 engageant posant une question au public"
        }
      },
      required: ["titles", "description", "tags", "pinnedComment"]
    };
    const interaction = await ai().interactions.create({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      store: false,
      generation_config: { thinking_level: "low" },
      system_instruction: "Tu es un expert SEO YouTube francophone sp\xE9cialis\xE9 dans les cha\xEEnes \xE0 forte r\xE9tention et les documentaires/storytime. R\xE9ponds uniquement en JSON valide.",
      input: `Titre de projet : ${title}
Chapitres horodat\xE9s :
${chapters.join("\n") || "00:00 Introduction"}

Extrait du script :
${excerpt}

G\xE9n\xE8re un pack SEO YouTube complet optimis\xE9 pour le r\xE9f\xE9rencement et le taux de clic (CTR).`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: seoSchema
      }
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "R\xE9ponse SEO vide." });
      return;
    }
    res.json({ source: "gemini", ...JSON.parse(raw) });
  } catch (err) {
    console.error("[/api/generate-seo] error:", err instanceof Error ? err.message : err);
    res.status(500).json({
      error: "SEO_FAILED",
      message: "La g\xE9n\xE9ration SEO via Gemini a \xE9chou\xE9. Utilisez le bouton SEO local."
    });
  }
});
app.post("/api/generate-thumbnail-concept", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim().length === 0) {
      res.status(503).json({
        error: "GEMINI_API_KEY_MISSING",
        message: "Cl\xE9 API Gemini absente. Utilisez le concept local instantan\xE9."
      });
      return;
    }
    const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 140) : "";
    const excerpt = typeof req.body?.excerpt === "string" ? req.body.excerpt.trim().slice(0, 1e3) : "";
    const schema = {
      type: "object",
      properties: {
        stickerText: { type: "string", description: "Court texte choc en majuscules (2 \xE0 3 mots, ex: J'AI DIT...)" },
        mainPrompt: {
          type: "string",
          description: "English prompt for vibrant 2D cartoon comic illustration, bold black ink outlines, expressive characters, high-contrast YouTube storytime art style, no text"
        },
        dossierTitle: { type: "string", description: "2 lignes courtes ex: DOSSIER\\nCONFIDENTIEL :" },
        dossierSubtitle: { type: "string", description: "2 lignes rouges ex: LE SECRET\\nCACH\xC9" },
        headlineTop: { type: "string", description: "2 mots blancs ex: LA V\xC9RIT\xC9" },
        headlineBottom: { type: "string", description: "2 mots jaunes ex: CACH\xC9E !" },
        characterPrompt: {
          type: "string",
          description: "English prompt for shocked expressive 2D cartoon character portrait, thick black outlines, clean vibrant colors, dramatic lighting, plain warm dark background, no text"
        },
        step1Label: { type: "string" },
        step2Label: { type: "string" },
        step3Label: { type: "string" },
        step3HeadlineTop: { type: "string" },
        step3HeadlineBottom: { type: "string" },
        step1Prompt: { type: "string", description: "English 2D cartoon comic style scene 1 (problem/beginning), no text" },
        step2Prompt: { type: "string", description: "English 2D cartoon comic style scene 2 (discovery/twist), no text" },
        step3Prompt: { type: "string", description: "English 2D cartoon comic style scene 3 (victory/payoff), no text" }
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
        "step3Prompt"
      ]
    };
    const interaction = await ai().interactions.create({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      store: false,
      generation_config: { thinking_level: "low" },
      system_instruction: "Tu es un directeur artistique de miniatures YouTube francophones virales au style illustration cartoon 2D aux contours noirs \xE9pais (storytime/myst\xE8re). Les textes fran\xE7ais doivent \xEAtre ultra-courts et percutants. Les prompts d'images doivent \xEAtre en anglais sans texte inclus.",
      input: `Titre de la vid\xE9o : ${title}
R\xE9sum\xE9 / extrait : ${excerpt}

Propose les textes courts et les prompts d'illustrations cartoon 2D pour les 3 formats : Sc\xE8ne Choc + Bulle, Dossier Secret + R\xE9action, et Progression 3 \xC9tapes.`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema
      }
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
      message: "Impossible de g\xE9n\xE9rer le concept via Gemini."
    });
  }
});
var ASSISTANT_PROMPT = `Tu es l'assistant de Duo Cut Studio, expert en montage de vid\xE9os YouTube chr\xE9tiennes. R\xE9ponds en fran\xE7ais, en 2 phrases maximum, sans Markdown.
R\xC8GLE FONDAMENTALE : chaque vid\xE9o \u2014 histoire biblique, vie d'un grand scientifique ou inventeur (Newton, Pasteur, Kepler, Faraday, Pascal, etc.), myst\xE8re historique ou autre \u2014 a TOUJOURS un lien authentique avec la Parole de Dieu (Louis Segond 1910, jamais de verset invent\xE9). Chaque entr\xE9e de topics contient le sujet et son angle/r\xE9f\xE9rence biblique (moins de 100 caract\xE8res).
CONCLUSION OBLIGATOIRE : chaque vid\xE9o se termine par une question qui fait r\xE9fl\xE9chir et annonce une possible prochaine vid\xE9o si le public commente son avis, like et s'abonne.
Tu peux cr\xE9er 1 \xE0 5 vid\xE9os \xE0 la suite (sc\xE8nes, export) puis les envoyer sur YouTube. Demande ce qui manque, une question \xE0 la fois, en proposant toujours aussi l'option \xAB Te laisser d\xE9cider pour tout \xBB :
1) Sujets (histoires bibliques, scientifiques/inventeurs li\xE9s \xE0 la Bible, ou \xAB Laisser l'IA choisir \xBB)
2) Nombre de minutes (ex : 3 min, 5 min, 8 min, 10 min, ou \xAB Laisser l'IA d\xE9cider \xBB)
3) Style visuel (Documentaire cin\xE9matique, Peinture historique \xE9pique, Illustration sombre 3D, Archive vintage, ou \xAB Laisser l'IA d\xE9cider \xBB)
4) Ton narratif (Inspirant et spirituel, Captivant et myst\xE9rieux, \xC9ducatif, Dramatique, ou \xAB Laisser l'IA d\xE9cider \xBB)
5) Format (16:9 ou 9:16) et publication (none, private, schedule, public ; pour schedule : date, heure, intervalle en jours).
Si l'utilisateur dit \xAB d\xE9cide pour tout \xBB ou \xE9quivalent, choisis les meilleurs r\xE9glages (durationMinutes: 5, visualStyle: "auto", tone: "auto", format: "16:9").
Pour chaque question \xE0 r\xE9ponses pr\xE9visibles, propose 2 \xE0 5 options courtes (multi \xE0 true si plusieurs choix possibles), sinon options vide.
Quand tout est connu, r\xE9capitule, mets ready \xE0 true et invite \xE0 toucher \xAB Lancer \xBB. Dans heard, transcris l'audio s'il y en a un, sinon laisse vide.`;
var ASSISTANT_SCHEMA = {
  type: "object",
  properties: {
    heard: { type: "string" },
    reply: { type: "string" },
    options: { type: "array", items: { type: "string" } },
    multi: { type: "boolean" },
    ready: { type: "boolean" },
    topics: { type: "array", items: { type: "string" } },
    durationMinutes: { type: "integer", description: "Dur\xE9e souhait\xE9e en minutes (1 \xE0 12, ou 5 par d\xE9faut)" },
    visualStyle: { type: "string", description: "Style visuel choisi ou 'auto'" },
    tone: { type: "string", description: "Ton narratif choisi ou 'auto'" },
    publish: { type: "string", enum: ["none", "private", "schedule", "public"] },
    date: { type: "string", description: "AAAA-MM-JJ" },
    time: { type: "string", description: "HH:MM" },
    everyDays: { type: "integer" },
    format: { type: "string", enum: ["16:9", "9:16"] },
    export: { type: "boolean" }
  },
  required: ["heard", "reply", "options", "multi", "ready", "topics", "durationMinutes", "visualStyle", "tone", "format", "export", "publish", "date", "time", "everyDays"]
};
var TRANSITIONS = ["crossfade", "zoom-burst", "whip-pan", "slide", "flash", "cut"];
var MOTIONS = ["zoom-in", "zoom-out", "pan-left", "pan-right", "static"];
app.post("/api/review", express.json(), async (req, res) => {
  try {
    const { scenes = [], images = [] } = req.body || {};
    const num = { type: "integer" };
    const interaction = await ai().interactions.create({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      store: false,
      system_instruction: "Tu es un monteur vid\xE9o professionnel. Regarde les images et le r\xE9cit, puis corrige chaque sc\xE8ne : transition sobre (crossfade par d\xE9faut, flash ou zoom-burst seulement aux moments forts), mouvement vari\xE9, luminosit\xE9, contraste et saturation coh\xE9rents (100 = neutre, entre 85 et 120). Dans note, signale en une phrase une image incoh\xE9rente avec le r\xE9cit, sinon laisse vide.",
      input: [
        { type: "text", text: JSON.stringify(scenes) },
        ...images.slice(0, 12).flatMap((i) => [
          { type: "text", text: `Image de la sc\xE8ne ${i.n}` },
          { type: "image", data: String(i.data), mime_type: "image/jpeg" }
        ])
      ],
      response_format: { type: "text", mime_type: "application/json", schema: {
        type: "array",
        items: { type: "object", properties: {
          n: num,
          transition: { type: "string", enum: TRANSITIONS },
          motion: { type: "string", enum: MOTIONS },
          brightness: num,
          contrast: num,
          saturation: num,
          note: { type: "string" }
        }, required: ["n", "transition", "motion", "brightness", "contrast", "saturation", "note"] }
      } }
    });
    res.json(JSON.parse(interaction.output_text || "[]"));
  } catch (err) {
    console.error("[/api/review]", err?.message);
    res.status(500).json({ message: "Contr\xF4le visuel indisponible." });
  }
});
app.post("/api/chat", express.json(), async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ message: "Ajoutez d'abord votre cl\xE9 Gemini dans Param\xE8tres." });
    return;
  }
  const history = (Array.isArray(req.body?.messages) ? req.body.messages : []).slice(-30).map((m) => `${m.role === "user" ? "Utilisateur" : "Assistant"} : ${String(m.text).slice(0, 2e3)}`).join("\n");
  try {
    const interaction = await ai().interactions.create({
      model: process.env.GEMINI_CHAT_MODEL || "gemini-3.5-flash-lite",
      store: false,
      system_instruction: `${ASSISTANT_PROMPT}
Date du jour : ${(/* @__PURE__ */ new Date()).toLocaleDateString("en-CA")}.`,
      input: [
        { type: "text", text: `Conversation :
${history}` },
        ...typeof req.body?.audio === "string" ? [{ type: "audio", data: req.body.audio, mime_type: "audio/wav" }] : []
      ],
      response_format: { type: "text", mime_type: "application/json", schema: ASSISTANT_SCHEMA },
      generation_config: { thinking_level: "low" }
    });
    res.json(JSON.parse(interaction.output_text || ""));
  } catch (err) {
    const quota = err?.status === 429 || String(err?.message).includes("RESOURCE_EXHAUSTED");
    console.error("[/api/chat]", err?.message);
    res.status(quota ? 429 : 500).json({
      message: quota ? "Quota Gemini atteint. Patientez ou remplacez la cl\xE9 dans Param\xE8tres." : `Gemini n'a pas r\xE9pondu (${err?.status || "r\xE9seau"}).`
    });
  }
});
var VIDIQ_MODEL = () => process.env.GEMINI_VIDIQ_MODEL || "gemini-helium";
function handleVidiqError(route, err, res) {
  const status = Number(err?.status) || 0;
  const msg = String(err?.message || "");
  const isQuota = status === 429 || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("429");
  console.error(`[${route}]`, msg);
  res.status(isQuota ? 429 : 500).json({
    error: isQuota ? "QUOTA_EXCEEDED" : "VIDIQ_AI_ERROR",
    message: isQuota ? "Quota Gemini temporairement atteint. Patientez quelques secondes avant de r\xE9essayer." : "L'analyse IA n'a pas pu aboutir pour le moment. R\xE9essayez."
  });
}
function requireGeminiKey(res) {
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
    res.status(503).json({
      error: "GEMINI_API_KEY_MISSING",
      message: "Cl\xE9 API Gemini absente c\xF4t\xE9 serveur. V\xE9rifiez la configuration dans Param\xE8tres."
    });
    return false;
  }
  return true;
}
app.post("/api/vidiq/optimize", async (req, res) => {
  if (!requireGeminiKey(res)) return;
  try {
    const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 140) : "Vid\xE9o YouTube";
    const niche = typeof req.body?.niche === "string" ? req.body.niche.trim().slice(0, 120) : "";
    const durationSec = Math.max(0, Number(req.body?.durationSec) || 0);
    const chapters = Array.isArray(req.body?.chapters) ? req.body.chapters.slice(0, 24).map((c) => String(c).slice(0, 100)) : [];
    const excerpt = typeof req.body?.excerpt === "string" ? req.body.excerpt.trim().slice(0, 2400) : "";
    const openingHook = typeof req.body?.openingHook === "string" ? req.body.openingHook.trim().slice(0, 700) : "";
    const schema = {
      type: "object",
      properties: {
        mainKeyword: { type: "string", description: "Mot-cl\xE9 principal cibl\xE9 en fran\xE7ais" },
        titles: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string", description: "Titre YouTube \u2264 68 caract\xE8res" },
              angle: { type: "string", description: "Angle psychologique (Curiosit\xE9, Contraste, Preuve, Question...)" },
              why: { type: "string", description: "Explication concise du potentiel CTR" },
              ctrEstimate: { type: "string", enum: ["\xC9lev\xE9", "Tr\xE8s \xE9lev\xE9", "Solide"] }
            },
            required: ["title", "angle", "why", "ctrEstimate"]
          },
          description: "5 propositions de titres optimis\xE9s pour le clic"
        },
        description: {
          type: "string",
          description: "Description SEO compl\xE8te en fran\xE7ais avec accroche 2 lignes, r\xE9sum\xE9, chapitres horodat\xE9s, appel \xE0 l'action et 5 hashtags"
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "16 \xE0 20 tags SEO pertinents courte et longue tra\xEEne en fran\xE7ais"
        },
        pinnedComment: {
          type: "string",
          description: "Commentaire \xE9pingl\xE9 posant une vraie question de r\xE9flexion pour d\xE9clencher des r\xE9ponses"
        },
        hookCritique: {
          type: "object",
          properties: {
            verdict: { type: "string", description: "Diagnostic franc des 30 premi\xE8res secondes" },
            strengths: { type: "array", items: { type: "string" } },
            improvements: { type: "array", items: { type: "string" } },
            rewrittenHook: { type: "string", description: "Proposition d'accroche plus percutante (2 \xE0 3 phrases max) pr\xEAte \xE0 narrer" }
          },
          required: ["verdict", "strengths", "improvements", "rewrittenHook"]
        },
        seoNotes: {
          type: "array",
          items: { type: "string" },
          description: "3 recommandations concr\xE8tes pour mieux classer cette vid\xE9o"
        }
      },
      required: ["mainKeyword", "titles", "description", "tags", "pinnedComment", "hookCritique", "seoNotes"]
    };
    const interaction = await ai().interactions.create({
      model: VIDIQ_MODEL(),
      store: false,
      system_instruction: "Tu es un strat\xE8ge YouTube francophone de haut niveau (style vidIQ + expert r\xE9tention montage). Si le sujet touche \xE0 la Bible ou la foi, respecte rigoureusement la version Louis Segond 1910 sans jamais inventer de verset. Ne promets pas de faux chiffres pr\xE9cis : donne des analyses honn\xEAtes et actionnables. R\xE9ponds uniquement en JSON valide.",
      input: `Titre actuel : ${title}
Niche / Cha\xEEne : ${niche || "Histoire, science, foi et d\xE9couvertes"}
Dur\xE9e : ${Math.round(durationSec)} secondes
Chapitres horodat\xE9s :
${chapters.join("\n") || "00:00 Introduction"}

Accroche actuelle (30 premi\xE8res secondes) :
${openingHook || "(Non renseign\xE9e)"}

Extrait du script :
${excerpt || "(Non renseign\xE9)"}

R\xE9alise un audit SEO + CTR + Hook complet en fran\xE7ais.`,
      response_format: { type: "text", mime_type: "application/json", schema }
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "R\xE9ponse IA vide." });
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
      res.status(400).json({ error: "EMPTY_QUERY", message: "Saisissez un mot-cl\xE9 ou un sujet \xE0 analyser." });
      return;
    }
    const schema = {
      type: "object",
      properties: {
        summary: { type: "string", description: "Analyse concise de la demande et de l'opportunit\xE9 \xE9ditoriale" },
        keywords: {
          type: "array",
          items: {
            type: "object",
            properties: {
              term: { type: "string" },
              intent: { type: "string", enum: ["D\xE9couverte", "Tutoriel", "Myst\xE8re", "D\xE9bat", "R\xE9f\xE9rence"] },
              demandLevel: { type: "string", enum: ["Forte", "Moyenne", "Niche"] },
              competitionLevel: { type: "string", enum: ["Faible", "Mod\xE9r\xE9e", "\xC9lev\xE9e"] },
              opportunity: { type: "string", enum: ["Excellente", "Bonne", "Satur\xE9e"] },
              sampleTitle: { type: "string", description: "Id\xE9e de titre vid\xE9o courte autour de ce mot-cl\xE9" }
            },
            required: ["term", "intent", "demandLevel", "competitionLevel", "opportunity", "sampleTitle"]
          },
          description: "10 \xE0 12 mots-cl\xE9s connexes et longue tra\xEEne en fran\xE7ais"
        },
        angles: {
          type: "array",
          items: { type: "string" },
          description: "4 angles diff\xE9renciants pour sortir du lot"
        },
        questionsAsked: {
          type: "array",
          items: { type: "string" },
          description: "5 questions que le public tape r\xE9ellement sur ce sujet"
        }
      },
      required: ["summary", "keywords", "angles", "questionsAsked"]
    };
    const interaction = await ai().interactions.create({
      model: VIDIQ_MODEL(),
      store: false,
      system_instruction: "Tu es un sp\xE9cialiste recherche de mots-cl\xE9s YouTube francophone. Important : tu fournis des estimations qualitatives IA honn\xEAtes (jamais de faux volumes mensuels chiffr\xE9s pr\xE9sent\xE9s comme des donn\xE9es API live). R\xE9ponds en JSON valide.",
      input: `Requ\xEAte principale : ${query}
Niche de la cha\xEEne : ${niche || "G\xE9n\xE9raliste francophone / documentaire / foi"}
G\xE9n\xE8re un cluster de mots-cl\xE9s, intentions, estimations qualitatives de demande et concurrence, angles et questions recherch\xE9es.`,
      response_format: { type: "text", mime_type: "application/json", schema }
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "R\xE9ponse mots-cl\xE9s vide." });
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
              title: { type: "string", description: "Titre pr\xEAt \xE0 tourner \u2264 68 caract\xE8res" },
              hook: { type: "string", description: "Premi\xE8re phrase d'accroche vid\xE9o" },
              format: { type: "string", enum: ["Long 16:9", "Short 9:16", "S\xE9rie"] },
              pillar: { type: "string", description: "Th\xE9matique (ex: Myst\xE8re, Science & Foi, Histoire, Analyse)" },
              whyNow: { type: "string", description: "Pourquoi ce sujet capte l'attention" },
              potential: { type: "string", enum: ["Tr\xE8s fort", "Fort", "Constant"] },
              suggestedDurationMin: { type: "integer" }
            },
            required: ["title", "hook", "format", "pillar", "whyNow", "potential", "suggestedDurationMin"]
          },
          description: "6 id\xE9es de vid\xE9os originales en fran\xE7ais"
        },
        trends: {
          type: "array",
          items: {
            type: "object",
            properties: {
              topic: { type: "string" },
              angle: { type: "string" },
              urgency: { type: "string", enum: ["Chaud", "\xC0 pr\xE9parer", "Evergreen"] }
            },
            required: ["topic", "angle", "urgency"]
          },
          description: "4 tendances ou sujets porteurs \xE0 exploiter"
        },
        contentGaps: {
          type: "array",
          items: { type: "string" },
          description: "3 opportunit\xE9s sous-trait\xE9es par la concurrence"
        }
      },
      required: ["ideas", "trends", "contentGaps"]
    };
    const interaction = await ai().interactions.create({
      model: VIDIQ_MODEL(),
      store: false,
      system_instruction: "Tu es un directeur \xE9ditorial YouTube francophone. Pour les th\xE8mes bibliques ou historiques li\xE9s \xE0 la foi, respecte Louis Segond 1910 et n'invente jamais de verset. Donne des id\xE9es vari\xE9es, concr\xE8tes, avec des accroches imm\xE9diates. R\xE9ponds uniquement en JSON valide.",
      input: `Cha\xEEne : ${channelName || "Non renseign\xE9e"}
Niche : ${niche || "Documentaires, myst\xE8res historiques, science et foi"}
Projet en cours : ${currentTitle || "Aucun"}
Orientation demand\xE9e : ${focus || "M\xE9lange de formats viraux et de sujets evergreen"}

Propose 6 id\xE9es du jour pr\xEAtes \xE0 lancer, 4 tendances \xE9ditoriales et 3 angles sous-exploit\xE9s.`,
      response_format: { type: "text", mime_type: "application/json", schema }
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "R\xE9ponse id\xE9es vide." });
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
        headline: { type: "string", description: "Accroche ultra-courte 2 \xE0 4 mots max en majuscules (vide si texte d\xE9sactiv\xE9)" },
        subBadge: { type: "string", description: "Court badge optionnel 1 \xE0 2 mots (ex: PREUVE, CHOC, 2027) ou vide" },
        accentColor: { type: "string", description: "Couleur hex vive recommand\xE9e pour le mot fort (ex: #FACC15, #EF4444, #38BDF8)" },
        imagePrompt: {
          type: "string",
          description: "Detailed English image generation prompt (16:9 YouTube thumbnail photography/illustration, crisp lighting, strong subject separation, NO text, NO letters, NO watermark)"
        },
        compositionNotes: { type: "string", description: "Conseil de cadrage et contraste en 1 phrase en fran\xE7ais" },
        variants: {
          type: "array",
          items: {
            type: "object",
            properties: {
              headline: { type: "string" },
              subBadge: { type: "string" },
              angle: { type: "string" }
            },
            required: ["headline", "subBadge", "angle"]
          },
          description: "3 variantes A/B de texte \xE0 tester"
        }
      },
      required: ["headline", "subBadge", "accentColor", "imagePrompt", "compositionNotes", "variants"]
    };
    const interaction = await ai().interactions.create({
      model: VIDIQ_MODEL(),
      store: false,
      system_instruction: "Tu es un directeur artistique de miniatures YouTube \xE0 tr\xE8s fort taux de clic (CTR). Le champ imagePrompt DOIT \xEAtre en anglais, cin\xE9matique, tr\xE8s contrast\xE9, SANS aucun texte ni lettre ni filigrane. Les textes d'overlay fran\xE7ais doivent \xEAtre ultra-courts (lisibles sur t\xE9l\xE9phone). R\xE9ponds uniquement en JSON valide.",
      input: `Style s\xE9lectionn\xE9 : ${styleName} (${styleDesc})
Titre du projet : ${projectTitle}
Id\xE9e de miniature : ${prompt || projectTitle}
Inclure un visage humain / cr\xE9ateur expressif : ${myFace ? "OUI" : "NON"}
Afficher un texte sur la miniature : ${includeText ? "OUI" : "NON (laisse headline et subBadge vides)"}`,
      response_format: { type: "text", mime_type: "application/json", schema }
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
    const transcript = messages.map((m) => `${m?.role === "user" ? "Cr\xE9ateur" : "Coach"}: ${String(m?.text || "").slice(0, 1200)}`).join("\n");
    const schema = {
      type: "object",
      properties: {
        reply: { type: "string", description: "R\xE9ponse claire, directe, structur\xE9e et actionnable en fran\xE7ais (sans markdown lourd)" },
        actionItems: {
          type: "array",
          items: { type: "string" },
          description: "2 \xE0 3 actions imm\xE9diates concr\xE8tes"
        },
        followUps: {
          type: "array",
          items: { type: "string" },
          description: "2 \xE0 3 questions courtes que le cr\xE9ateur peut poser ensuite"
        }
      },
      required: ["reply", "actionItems", "followUps"]
    };
    const interaction = await ai().interactions.create({
      model: VIDIQ_MODEL(),
      store: false,
      system_instruction: "Tu es le Coach Strat\xE9gie YouTube & Montage Vid\xE9o int\xE9gr\xE9 \xE0 Duo Cut Studio. Tu analyses les vrais projets du cr\xE9ateur (sc\xE8nes, dur\xE9e, hook, rythme, SEO, miniature, appel \xE0 l'action). Sois direct, bienveillant et tr\xE8s concret. Pour tout th\xE8me biblique, respecte strictement Louis Segond 1910 sans inventer de verset. R\xE9ponds uniquement en JSON valide.",
      input: `Contexte du projet actuel :
${context || "Aucun d\xE9tail fourni."}

\xC9change :
${transcript}`,
      response_format: { type: "text", mime_type: "application/json", schema }
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "R\xE9ponse coach vide." });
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
      res.status(400).json({ error: "NO_SCENES", message: "Le projet ne contient aucune sc\xE8ne \xE0 d\xE9couper en Short." });
      return;
    }
    const serialized = scenes.map((s, idx) => `#${idx + 1} [${Math.round(Number(s.startTime) || 0)}s - ${Math.round((Number(s.startTime) || 0) + (Number(s.duration) || 0))}s] (${s.chapter || ""}): ${String(s.narration || "").slice(0, 260)}`).join("\n");
    const schema = {
      type: "object",
      properties: {
        clips: {
          type: "array",
          items: {
            type: "object",
            properties: {
              shortTitle: { type: "string", description: "Titre punchy Short \u2264 60 caract\xE8res" },
              hookLine: { type: "string", description: "Texte affich\xE9 d\xE8s la 1\xE8re seconde en 9:16" },
              startSceneIndex: { type: "integer", description: "Index 1-based de la premi\xE8re sc\xE8ne" },
              endSceneIndex: { type: "integer", description: "Index 1-based de la derni\xE8re sc\xE8ne" },
              whyViral: { type: "string", description: "Raison de r\xE9tention / boucle" },
              hashtags: { type: "array", items: { type: "string" } }
            },
            required: ["shortTitle", "hookLine", "startSceneIndex", "endSceneIndex", "whyViral", "hashtags"]
          },
          description: "3 extraits Shorts (30\u201360s id\xE9aux) s\xE9lectionn\xE9s parmi les sc\xE8nes"
        }
      },
      required: ["clips"]
    };
    const interaction = await ai().interactions.create({
      model: VIDIQ_MODEL(),
      store: false,
      system_instruction: "Tu es un monteur expert YouTube Shorts / Reels / TikTok. S\xE9lectionne les s\xE9quences les plus autonomes, intrigantes et \xE9motionnelles de la vid\xE9o longue (viser id\xE9alement 25 \xE0 60 secondes). R\xE9ponds uniquement en JSON valide.",
      input: `Projet : ${title}
Sc\xE8nes disponibles :
${serialized}

Propose 3 extraits Shorts \xE0 fort potentiel de r\xE9tention.`,
      response_format: { type: "text", mime_type: "application/json", schema }
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "EMPTY_RESPONSE", message: "R\xE9ponse Shorts vide." });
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
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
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
    console.log(`Duo Cut Studio pr\xEAt sur http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Impossible de d\xE9marrer le serveur Duo Cut Studio:", err);
  process.exit(1);
});
