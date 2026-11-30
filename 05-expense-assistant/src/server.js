import "dotenv/config";
import { createApp } from "./app.js";
import { createExpenseAgent } from "./agent.js";
import { createExpenseStore } from "./data.js";
import { createChatModel } from "../../shared/chatModel.js";

const llm = createChatModel({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL });
const store = createExpenseStore();
const readOnly = createExpenseAgent({ llm, store });
const withWrites = createExpenseAgent({ llm, store, authorizeWrites: true });

const port = Number(process.env.PORT) || 3005;
createApp({ getAgent: ({ authorizeWrites }) => (authorizeWrites ? withWrites : readOnly) }).listen(port, () =>
  console.log(`Expense assistant on http://localhost:${port}`),
);
