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

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const app = express();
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
    const rawStyle = typeof req.body?.visualStyle === "string" ? req.body.visualStyle.trim() : "Documentaire cinématique";
    const rawTone = typeof req.body?.tone === "string" ? req.body.tone.trim() : "Captivant et mystérieux";
    const rawCount = Number(req.body?.sceneCount);

    if (rawTopic.length < 3) {
      res.status(400).json({
        error: "INVALID_TOPIC",
        message: "Veuillez saisir un sujet d'au moins 3 caractères.",
      });
      return;
    }

    const topic = rawTopic.slice(0, 240);
    const visualStyle = rawStyle.slice(0, 120);
    const tone = rawTone.slice(0, 120);
    const sceneCount = Number.isFinite(rawCount) ? Math.min(70, Math.max(10, Math.round(rawCount))) : 60;

    const systemInstruction = [
      "Tu es un scénariste YouTube Automation senior et réalisateur de montage vidéo.",
      "Tu crées des scripts en français ultra-engageants conçus pour maximiser la rétention sur des vidéos YouTube de plus de 5 minutes.",
      "Règles strictes :",
      `- Génère exactement ${sceneCount} scènes séquentielles.`,
      "- Chaque scène dure environ 5 à 6 secondes (14 à 18 mots de voix off par scène, soit environ 850 à 1050 mots au total pour 60 scènes).",
      "- Commence par un hook très percutant dans les 3 premières scènes, développe l'intrigue en chapitres cohérents, et termine par une conclusion mémorable avec appel à l'abonnement.",
      "- Pour chaque scène, fournis un prompt d'image EN ANGLAIS extrêmement descriptif, cinématique, sans texte ni watermark, adapté au style visuel demandé.",
      "- Varie intelligemment les mouvements de caméra (Ken Burns), les transitions et les effets sonores (SFX) pour maintenir un rythme dynamique.",
      "- Réponds uniquement avec le JSON structuré demandé.",
    ].join("\n");

    const prompt = `Sujet de la vidéo YouTube : "${topic}"
Style visuel : ${visualStyle}
Ton narratif : ${tone}
Nombre exact de scènes à générer : ${sceneCount}

Produis un titre accrocheur YouTube, un résumé court, la liste des chapitres, et exactement ${sceneCount} scènes prêtes à être injectées dans une timeline vidéo.`;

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

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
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

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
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

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Duo Cut Studio prêt sur http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Impossible de démarrer le serveur Duo Cut Studio:", err);
  process.exit(1);
});
