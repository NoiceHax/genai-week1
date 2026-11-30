import "dotenv/config";
import { createApp } from "./app.js";
import { createHelpdeskAgent } from "./agent.js";
import { createChatModel } from "../../shared/chatModel.js";

const llm = createChatModel({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL });
const port = Number(process.env.PORT) || 3004;
createApp({ agent: createHelpdeskAgent({ llm }) }).listen(port, () =>
  console.log(`University helpdesk on http://localhost:${port}`),
);
