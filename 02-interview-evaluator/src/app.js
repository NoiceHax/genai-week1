import { createJsonApp, finishApp } from "../../shared/http.js";
import { contentToText } from "../../shared/text.js";
import { validateEvaluateRequest } from "./validation.js";
import { buildMessages } from "./prompt.js";

// `llm` is a LangChain chat model (anything with .invoke(messages) -> AIMessage). No agent is needed here.
export function createApp({ llm }) {
  const app = createJsonApp();

  app.post("/interview/evaluate", async (req, res) => {
    const result = validateEvaluateRequest(req.body); // 400 BEFORE any model call
    if (!result.ok) return res.status(400).json({ error: result.error });

    try {
      const message = await llm.invoke(buildMessages(result.value));
      const text = contentToText(message?.content).trim(); // an AIMessage, not a string
      if (!text) return res.status(502).json({ error: "The evaluator could not produce feedback. Please try again." });
      return res.status(200).json({ response: text });
    } catch (err) {
      console.error("Model call failed:", err?.message ?? err);
      return res.status(502).json({ error: "The evaluator is temporarily unavailable. Please try again." });
    }
  });

  return finishApp(app);
}
