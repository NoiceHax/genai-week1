import { tool } from "@langchain/core/tools";
import { contentToText } from "./text.js";

const msgType = (m) => (typeof m._getType === "function" ? m._getType() : m.type ?? m.role);

// Names of the tools the agent actually called during a run (from the message trace).
export function toolNamesUsed(messages = []) {
  const names = [];
  for (const m of messages) {
    if (msgType(m) === "ai") for (const call of m.tool_calls ?? []) names.push(call.name);
  }
  return names;
}

const URL_RE = /https?:\/\/[^\s)\]>"'<]+/g;
const normalise = (u) => u.replace(/[.,;:!?]+$/, "").replace(/\/+$/, "").toLowerCase();

// All URLs that appear in tool results, i.e. that were really retrieved.
export function retrievedUrls(messages = []) {
  const urls = new Set();
  for (const m of messages) {
    if (msgType(m) !== "tool") continue;
    for (const u of contentToText(m.content).match(URL_RE) ?? []) urls.add(normalise(u));
  }
  return urls;
}

// Remove any URL in the answer that was NOT returned by a tool, and say so. Links must be real.
export function stripUnretrievedUrls(text, messages) {
  const allowed = retrievedUrls(messages);
  let removed = 0;
  const cleaned = text.replace(URL_RE, (url) => {
    if (allowed.has(normalise(url))) return url;
    removed += 1;
    return "[link removed]";
  });
  if (!removed) return { text: cleaned, removed };
  return {
    text: `${cleaned}\n\nNote: ${removed} link(s) were removed because they did not come from the retrieved search results.`,
    removed,
  };
}

// Wrap a search tool so a failing search becomes a normal tool result the agent must disclose,
// instead of an exception. Keeps the original name, description and schema.
export function withSafeFailure(inner) {
  return tool(
    async (input) => {
      try {
        return await inner.invoke(input);
      } catch (err) {
        console.error(`[tool] ${inner.name} failed:`, err?.message ?? err);
        return JSON.stringify({
          error: "SEARCH_FAILED",
          message: "The web search service failed or is unavailable. No search results are available.",
        });
      }
    },
    { name: inner.name, description: inner.description, schema: inner.schema },
  );
}
