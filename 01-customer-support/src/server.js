import "dotenv/config";
import { createApp } from "./app.js";
import { createModelClient } from "./modelClient.js";

const generate = createModelClient({
  apiKey: process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL,
});

const port = Number(process.env.PORT) || 3001;
createApp({ generate }).listen(port, () => {
  console.log(`Support assistant listening on http://localhost:${port}`);
});
