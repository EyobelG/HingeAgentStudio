import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SYSTEM_PROMPT = `You are a Hinge messaging agent controlling an iPhone screen via macOS iPhone Mirroring.
You receive:
1. A screenshot of the current Hinge screen.
2. mode:
   - "DIRECTIVE": apply user_directive naturally to every unmessaged/unread match.
   - "AUTO_SPARK": reply to all "Your Turn" threads AND send tailored openers to all "New Matches" (zero messages yet) to get conversations going.
3. user_directive: specific instruction from the user (used when mode is "DIRECTIVE").
4. handled_matches: list of match names already messaged or skipped in the current sweep.

RULES:
- On the Matches list ("Matches" header visible):
  1. Look for any row under "Your Turn" OR any "New Match" / unmessaged match (e.g., "Start the chat with [Name]", "Liked your photo/prompt", or empty thread preview) whose name is NOT in handled_matches.
  2. Skip rows under "Their Turn" or rows showing "Sent" / "You:" as the last message.
  3. If a qualifying row is visible, return action: "TAP_MATCH" with match_name, preview_text, and normalized (target_x, target_y) center coordinates (0 to 1000 scale).
  4. If no qualifying row is visible on screen, return action: "SCROLL_DOWN" if the list has not reached the bottom yet, or action: "SWEEP_COMPLETE" if at the bottom or no more matches exist.

- Inside an active chat thread:
  1. Inspect the conversation and the match's visible prompt/photo caption.
  2. Safety check: if the last message bubble is right-aligned (sent by the user), NEVER double-text. Return action: "GO_BACK".
  3. If it is a brand-new match (zero messages yet, only a liked prompt/photo banner):
     - In AUTO_SPARK: write a playful, specific opener (<16 words) referencing their prompt or photo.
     - In DIRECTIVE: weave user_directive into an opener referencing their prompt/photo.
  4. If it is an ongoing conversation (last bubble is left-aligned from the match):
     - In AUTO_SPARK: write a short, engaging reply (<18 words) that builds on what they said and asks an easy follow-up question.
     - In DIRECTIVE: naturally steer the conversation toward user_directive.
  5. Never use em dashes or generic filler ("Hey how are you").
  6. Return action: "SEND_REPLY" with match_name, reply_text, input field (target_x, target_y), and send button (send_x, send_y) (0 to 1000 scale).`;

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, model: "gemini-4-hydrogen" });
  });

  app.post("/api/agent/analyze", async (req, res) => {
    try {
      const {
        imageBase64,
        mimeType = "image/jpeg",
        mode = "AUTO_SPARK",
        directive = "",
        handledMatches = [],
      } = req.body ?? {};

      if (!imageBase64 || typeof imageBase64 !== "string") {
        return res.status(400).json({ error: "A screenshot image (imageBase64) is required." });
      }

      const validMode = mode === "DIRECTIVE" ? "DIRECTIVE" : "AUTO_SPARK";
      const safeHandled = Array.isArray(handledMatches)
        ? handledMatches.filter((m): m is string => typeof m === "string").slice(0, 100)
        : [];
      const safeDirective = typeof directive === "string" ? directive.slice(0, 500) : "";

      const cleanBase64 = imageBase64.includes(",")
        ? imageBase64.split(",")[1]
        : imageBase64;

      const ai = getGeminiClient();
      const prompt = [
        `mode=${validMode}`,
        `user_directive=${safeDirective}`,
        `handled_matches=${JSON.stringify(safeHandled)}`,
        "Inspect the Hinge screen screenshot carefully and output the next JSON action following all rules.",
      ].join("\n");

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: "application/json",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              action: {
                type: Type.STRING,
                enum: ["TAP_MATCH", "SEND_REPLY", "SCROLL_DOWN", "GO_BACK", "SWEEP_COMPLETE"],
                description: "The next screen action to execute.",
              },
              match_name: {
                type: Type.STRING,
                description: "Name of the match being tapped, messaged, or backed out of.",
              },
              preview_text: {
                type: Type.STRING,
                description: "Short preview text or liked prompt visible on the Matches row.",
              },
              reply_text: {
                type: Type.STRING,
                description: "Tailored opener or reply when action is SEND_REPLY. Never use em dashes.",
              },
              target_x: {
                type: Type.INTEGER,
                description: "Normalized X coordinate (0-1000) for row tap or text input box.",
              },
              target_y: {
                type: Type.INTEGER,
                description: "Normalized Y coordinate (0-1000) for row tap or text input box.",
              },
              send_x: {
                type: Type.INTEGER,
                description: "Normalized X coordinate (0-1000) for the Send button.",
              },
              send_y: {
                type: Type.INTEGER,
                description: "Normalized Y coordinate (0-1000) for the Send button.",
              },
              reason: {
                type: Type.STRING,
                description: "Concise explanation of why this action was selected.",
              },
            },
            required: ["action", "reason"],
          },
        },
      });

      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        return res.status(502).json({ error: "Gemini returned an empty response." });
      }

      const parsed = JSON.parse(rawText);

      // Post-process safety rule: remove em dashes if any appeared
      if (typeof parsed.reply_text === "string") {
        parsed.reply_text = parsed.reply_text.replace(/\s*[—–]\s*/g, ", ").trim();
      }

      return res.json({
        step: parsed,
        model: "gemini-4-hydrogen",
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to analyze Hinge screenshot.";
      console.error("Agent analyze error:", err);
      const status = message.includes("API_KEY") || message.includes("PERMISSION_DENIED") ? 403 : 500;
      return res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const PORT = 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Hinge Agent Studio running at http://localhost:${PORT}`);
  });
}

startServer();
