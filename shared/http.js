import express from "express";

// Express app with JSON parsing. Call `finishApp(app)` AFTER registering routes.
export function createJsonApp() {
  const app = express();
  app.use(express.json({ limit: "50kb" }));
  return app;
}

// Malformed or oversized JSON bodies -> 400 instead of a stack trace.
export function finishApp(app) {
  app.use((err, _req, res, _next) => {
    if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "Request body is not valid JSON." });
    if (err?.type === "entity.too.large") return res.status(400).json({ error: "Request body is too large." });
    console.error(err);
    return res.status(500).json({ error: "Internal server error." });
  });
  return app;
}

export const isNonBlankString = (v) => typeof v === "string" && v.trim().length > 0;

// Validate { prompt } for the chat-style agent endpoints. Returns { ok, value } or { ok, error }.
export function validatePrompt(body, maxLength = 2000) {
  const prompt = body?.prompt;
  if (!isNonBlankString(prompt)) return { ok: false, error: "prompt must be a non-empty string." };
  if (prompt.trim().length > maxLength) return { ok: false, error: `prompt must be at most ${maxLength} characters.` };
  return { ok: true, value: prompt.trim() };
}

// Shared "invoke an agent and reply" flow: 502 on upstream failure or empty text, only final text returned.
export async function replyFromAgent(res, run) {
  try {
    const text = await run();
    if (!text) return res.status(502).json({ error: "The assistant could not produce an answer. Please try again." });
    return res.status(200).json({ response: text });
  } catch (err) {
    console.error("Agent call failed:", err?.message ?? err);
    return res.status(502).json({ error: "The assistant is temporarily unavailable. Please try again." });
  }
}
