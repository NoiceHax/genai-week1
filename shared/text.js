// Gemini can return message content as a plain string OR as a list of content blocks.
// These helpers turn either shape into plain text and never leak tool messages to clients.

export function contentToText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : part?.type === "text" ? part.text ?? "" : ""))
      .join("");
  }
  return "";
}

// Last assistant message of an agent run, as trimmed text ("" if there is none).
export function finalAgentText(result) {
  const messages = result?.messages ?? [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    const type = typeof m._getType === "function" ? m._getType() : m.type ?? m.role;
    if (type === "ai" || type === "assistant") {
      const text = contentToText(m.content).trim();
      if (text) return text;
    }
  }
  return "";
}
