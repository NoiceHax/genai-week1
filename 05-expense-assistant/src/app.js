import { createJsonApp, finishApp, replyFromAgent, validatePrompt } from "../../shared/http.js";
import { finalAgentText } from "../../shared/text.js";
import { toolNamesUsed } from "../../shared/sources.js";

// getAgent({ authorizeWrites }) returns the read-only agent, or the one with add_expense when the
// caller explicitly set authorizeWrites: true in the request.
export function createApp({ getAgent }) {
  const app = createJsonApp();

  app.post("/expenses/chat", async (req, res) => {
    const v = validatePrompt(req.body);
    if (!v.ok) return res.status(400).json({ error: v.error });

    const flag = req.body.authorizeWrites;
    if (flag !== undefined && typeof flag !== "boolean") {
      return res.status(400).json({ error: "authorizeWrites, if provided, must be true or false." });
    }

    return replyFromAgent(res, async () => {
      const agent = getAgent({ authorizeWrites: flag === true });
      const run = await agent.invoke({ messages: [{ role: "user", content: v.value }] });
      console.log(`[trace] tools used: ${toolNamesUsed(run.messages).join(", ") || "(none)"}`);
      return finalAgentText(run);
    });
  });

  return finishApp(app);
}
