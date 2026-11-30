import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { AIMessage } from "@langchain/core/messages";

// A scripted stand-in for Gemini so the REAL createAgent runtime (tool calling loop) can be tested offline.
// Each step is { content?, tool_calls?: [{ name, args, id }] } or a function(messages) returning one.
export class ScriptedChatModel extends BaseChatModel {
  constructor(steps) {
    super({});
    this.steps = [...steps];
    this.seen = [];
  }
  _llmType() {
    return "scripted";
  }
  bindTools() {
    return this;
  }
  async _generate(messages) {
    this.seen.push(messages);
    let step = this.steps.shift();
    if (step === undefined) throw new Error("ScriptedChatModel ran out of steps");
    if (typeof step === "function") step = step(messages);
    const message = new AIMessage({ content: step.content ?? "", tool_calls: step.tool_calls ?? [] });
    return { generations: [{ text: typeof message.content === "string" ? message.content : "", message }] };
  }
}

// Start an Express app on a random port and return { post, close }.
export async function startApp(app, path) {
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body, raw = false) =>
    fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: raw ? body : JSON.stringify(body),
    });
  return { post, close: () => server.close() };
}
