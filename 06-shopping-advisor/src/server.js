import "dotenv/config";
import { TavilySearch } from "@langchain/tavily";
import { createApp } from "./app.js";
import { createShoppingAgent } from "./agent.js";
import { createChatModel } from "../../shared/chatModel.js";

if (!process.env.TAVILY_API_KEY) {
  console.error("TAVILY_API_KEY is not set (check your .env file).");
  process.exit(1);
}

const llm = createChatModel({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL, maxOutputTokens: 4096 });
const searchTool = new TavilySearch({ maxResults: 5, topic: "general", searchDepth: "basic" });

const port = Number(process.env.PORT) || 3006;
createApp({ agent: createShoppingAgent({ llm, searchTool }) }).listen(port, () =>
  console.log(`Shopping advisor on http://localhost:${port}`),
);
