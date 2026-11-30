import "dotenv/config";
import { createApp } from "./app.js";
import { createChatModel } from "../../shared/chatModel.js";

// Low temperature reduces (but does not remove) variation in grading.
const llm = createChatModel({
  apiKey: process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL,
  temperature: 0.1,
});

const port = Number(process.env.PORT) || 3002;
createApp({ llm }).listen(port, () => console.log(`Interview evaluator on http://localhost:${port}`));
