import { GoogleGenAI } from "@google/genai";

// One reusable client, created once at startup rather than on every request.
export function createModelClient({ apiKey, model }) {
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set (check your .env file).");
  if (!model) throw new Error("GEMINI_MODEL is not set (check your .env file).");

  const ai = new GoogleGenAI({ apiKey });

  // Returns just the generated text, never the whole SDK response object.
  return async function generate(prompt) {
    const response = await ai.models.generateContent({ model, contents: prompt });
    return response.text;
  };
}
