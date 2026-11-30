import { createJsonApp, finishApp, replyFromAgent, validatePrompt } from "../../shared/http.js";
import { finalAgentText } from "../../shared/text.js";
import { stripUnretrievedUrls, toolNamesUsed } from "../../shared/sources.js";

export function createApp({ agent }) {
  const app = createJsonApp();

  app.post("/shopping/chat", async (req, res) => {
    const v = validatePrompt(req.body);
    if (!v.ok) return res.status(400).json({ error: v.error });

    return replyFromAgent(res, async () => {
      const run = await agent.invoke({ messages: [{ role: "user", content: v.value }] });
      // Trace lets you check that internal queries did not trigger a web search.
      console.log(`[trace] tools used: ${toolNamesUsed(run.messages).join(", ") || "(none)"}`);
      const text = finalAgentText(run); // final text only
      if (!text) return "";
      return stripUnretrievedUrls(text, run.messages).text; // links must come from real search results
    });
  });

  return finishApp(app);
}
