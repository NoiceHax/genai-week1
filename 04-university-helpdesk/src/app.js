import { createJsonApp, finishApp, replyFromAgent, validatePrompt } from "../../shared/http.js";
import { finalAgentText } from "../../shared/text.js";
import { toolNamesUsed } from "../../shared/sources.js";

export function createApp({ agent }) {
  const app = createJsonApp();

  app.post("/helpdesk/chat", async (req, res) => {
    const v = validatePrompt(req.body);
    if (!v.ok) return res.status(400).json({ error: v.error });

    return replyFromAgent(res, async () => {
      const run = await agent.invoke({ messages: [{ role: "user", content: v.value }] });
      // Server-side trace only; intermediate messages are never sent to the client.
      console.log(`[trace] tools used: ${toolNamesUsed(run.messages).join(", ") || "(none)"}`);
      return finalAgentText(run);
    });
  });

  return finishApp(app);
}
