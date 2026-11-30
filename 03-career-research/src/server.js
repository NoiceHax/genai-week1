import "dotenv/config";
import { TavilySearch } from "@langchain/tavily";
import { createApp } from "./app.js";
import { createCareerAgent } from "./agent.js";
import { createChatModel } from "../../shared/chatModel.js";

if (!process.env.TAVILY_API_KEY) {
  console.error("TAVILY_API_KEY is not set (check your .env file).");
  process.exit(1);
}

const llm = createChatModel({
  apiKey: process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL,
  maxOutputTokens: 4096, // a week-by-week roadmap is long
});

// maxResults / topic / searchDepth control search behaviour, not the truth of any result.
const searchTool = new TavilySearch({ maxResults: 6, topic: "general", searchDepth: "basic" });

const port = Number(process.env.PORT) || 3003;
createApp({ agent: createCareerAgent({ llm, searchTool }) }).listen(port, () =>
  console.log(`Career research assistant on http://localhost:${port}`),
);
