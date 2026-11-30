import { ChatGoogle } from "@langchain/google";

// One reusable LangChain chat model per process. The model id always comes from the environment.
export function createChatModel({ apiKey, model, temperature = 0.2, maxOutputTokens = 2048 } = {}) {
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set (check your .env file).");
  if (!model) throw new Error("GEMINI_MODEL is not set (check your .env file).");
  return new ChatGoogle({ model, apiKey, temperature, maxOutputTokens });
}
