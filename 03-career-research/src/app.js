import { createJsonApp, finishApp, replyFromAgent } from "../../shared/http.js";
import { finalAgentText } from "../../shared/text.js";
import { stripUnretrievedUrls, toolNamesUsed } from "../../shared/sources.js";
import { validateCareerRequest } from "./validation.js";
import { buildUserMessage } from "./agent.js";

const NO_SEARCH_NOTE =
  "Note: no live web search was performed for this answer, so the market statements below are NOT backed by current research.\n\n";

export function createApp({ agent }) {
  const app = createJsonApp();

  app.post("/career/analyze", async (req, res) => {
    const result = validateCareerRequest(req.body);
    if (!result.ok) return res.status(400).json({ error: result.error });

    return replyFromAgent(res, async () => {
      const run = await agent.invoke({ messages: [{ role: "user", content: buildUserMessage(result.value) }] });

      const used = toolNamesUsed(run.messages);
      console.log(`[trace] tools used: ${used.length ? used.join(", ") : "(none)"}`);

      let text = finalAgentText(run); // final assistant text only, never tool messages
      if (!text) return "";
      ({ text } = stripUnretrievedUrls(text, run.messages)); // links must come from real search results
      // The model may skip the tool despite instructions, so enforce disclosure in code.
      return used.length === 0 ? NO_SEARCH_NOTE + text : text;
    });
  });

  return finishApp(app);
}
