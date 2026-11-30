import express from "express";
import { validateSupportRequest } from "./validation.js";
import { buildPrompt } from "./prompt.js";

// `generate(prompt) -> Promise<string>` is injected so the HTTP layer can be tested without Gemini.
export function createApp({ generate }) {
  const app = express();
  app.use(express.json({ limit: "20kb" }));

  app.post("/support/reply", async (req, res) => {
    // 1. Validate first: an invalid request must never reach the model.
    const result = validateSupportRequest(req.body);
    if (!result.ok) return res.status(400).json({ error: result.error });

    try {
      // 2. Build the prompt and call the model.
      const text = await generate(buildPrompt(result.value));

      // 3. An empty answer counts as an upstream failure.
      if (typeof text !== "string" || !text.trim()) {
        return res.status(502).json({ error: "The assistant could not produce a reply. Please try again." });
      }
      return res.status(200).json({ response: text.trim() });
    } catch (err) {
      // Log the detail server-side, return a generic message to the client.
      console.error("Model call failed:", err?.message ?? err);
      return res.status(502).json({ error: "The assistant is temporarily unavailable. Please try again." });
    }
  });

  // Malformed JSON bodies end up here -> 400 instead of a stack trace.
  app.use((err, _req, res, _next) => {
    if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "Request body is not valid JSON." });
    if (err?.type === "entity.too.large") return res.status(400).json({ error: "Request body is too large." });
    console.error(err);
    return res.status(500).json({ error: "Internal server error." });
  });

  return app;
}
