import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { createHelpdeskAgent, SYSTEM_PROMPT } from "../src/agent.js";
import { lookupUniversityInformation, universityInformation } from "../src/data.js";
import { universityTool } from "../src/tool.js";
import { toolCalls } from "../../shared/toolLog.js";
import { ScriptedChatModel, startApp } from "../../shared/testing.js";

beforeEach(() => { toolCalls.length = 0; });

// ---- 1. The plain JavaScript lookup, before any AI ----
test("lookup: exact, case/space-insensitive, loose phrasing", () => {
  assert.equal(lookupUniversityInformation("fees").information, "The semester fee payment deadline is December 5.");
  assert.equal(lookupUniversityInformation("  LIBRARY  ").topic, "library");
  assert.equal(lookupUniversityInformation("library   hours").topic, "library");
  assert.equal(lookupUniversityInformation("Attendance").information, "Students must maintain a minimum attendance of 75%.");
});

test("lookup: unknown topic returns a not-found result (does not throw or guess)", () => {
  for (const t of ["hostel wifi password", "", "   "]) {
    const r = lookupUniversityInformation(t);
    assert.equal(r.found, false, t);
  }
  assert.ok(lookupUniversityInformation("parking").availableTopics.includes("fees"));
});

// ---- 2. The tool on its own ----
test("tool.invoke: valid topic returns the policy and is logged", async () => {
  const out = JSON.parse(await universityTool.invoke({ topic: "examination" }));
  assert.deepEqual(out, { found: true, topic: "examination", information: "End-term examinations begin on December 15." });
  assert.deepEqual(toolCalls, [{ name: "get_university_information", input: { topic: "examination" } }]);
});

test("tool.invoke: unknown topic -> not-found result; wrong argument types -> Zod validation error", async () => {
  assert.equal(JSON.parse(await universityTool.invoke({ topic: "parking" })).found, false);
  await assert.rejects(() => universityTool.invoke({ topic: 42 }));
  await assert.rejects(() => universityTool.invoke({}));
  await assert.rejects(() => universityTool.invoke({ topic: "" }));
});

test("tool metadata: clear name and description naming the topics; the policies are NOT in the system prompt", () => {
  assert.equal(universityTool.name, "get_university_information");
  for (const t of ["attendance", "examination", "fees", "library"]) assert.ok(universityTool.description.includes(t));
  for (const e of universityInformation) assert.ok(!SYSTEM_PROMPT.includes(e.information), `leaked: ${e.information}`);
  for (const fact of ["December 5", "December 15", "75%", "10% per day", "8 AM"]) assert.ok(!SYSTEM_PROMPT.includes(fact), fact);
});

// ---- 3. Real createAgent runtime with a scripted model, behind Express ----
async function boot(steps) {
  const llm = new ScriptedChatModel(steps);
  return { llm, ...(await startApp(createApp({ agent: createHelpdeskAgent({ llm }) }), "/helpdesk/chat")) };
}
const toolOutputs = (msgs) => msgs.filter((m) => m._getType() === "tool").map((m) => JSON.parse(m.content));

test("library at 9 PM: tool is really executed and the answer is built from its result", async () => {
  const { post, close } = await boot([
    { tool_calls: [{ name: "get_university_information", args: { topic: "library" }, id: "a" }] },
    (msgs) => ({ content: `Yes. ${toolOutputs(msgs)[0].information} 9 PM is within those hours.` }),
  ]);
  const res = await post({ prompt: "Can I enter the library at 9 PM?" });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { response: "Yes. The library is open from 8 AM to 10 PM. 9 PM is within those hours." });
  assert.deepEqual(toolCalls.map((c) => c.input.topic), ["library"]);
  close();
});

test("fees AND exams: two tool calls in one turn, both executed and logged", async () => {
  const { post, close } = await boot([
    {
      tool_calls: [
        { name: "get_university_information", args: { topic: "fees" }, id: "a" },
        { name: "get_university_information", args: { topic: "examination" }, id: "b" },
      ],
    },
    (msgs) => ({ content: toolOutputs(msgs).map((o) => o.information).join(" ") }),
  ]);
  const { response } = await (await post({ prompt: "When are exams and fees due?" })).json();
  assert.ok(response.includes("December 5") && response.includes("December 15"));
  assert.deepEqual(toolCalls.map((c) => c.input.topic).sort(), ["examination", "fees"]);
  close();
});

test("missing information: the tool reports found=false and the answer says it is unavailable", async () => {
  const { post, close } = await boot([
    { tool_calls: [{ name: "get_university_information", args: { topic: "hostel wifi password" }, id: "a" }] },
    (msgs) => ({
      content: toolOutputs(msgs)[0].found === false
        ? "I don't have that information. Please contact the university office."
        : "WRONG",
    }),
  ]);
  const { response } = await (await post({ prompt: "What is the hostel Wi-Fi password?" })).json();
  assert.ok(response.includes("don't have that information"));
  close();
});

test("only the final text is returned (no tool calls or messages leak to the client)", async () => {
  const { post, close } = await boot([
    { tool_calls: [{ name: "get_university_information", args: { topic: "fees" }, id: "a" }] },
    { content: "Fees are due December 5." },
  ]);
  const body = await (await post({ prompt: "When must I pay fees?" })).json();
  assert.deepEqual(Object.keys(body), ["response"]);
  assert.equal(body.response, "Fees are due December 5.");
  close();
});

test("the agent's only capability is the custom tool (no web search)", async () => {
  const { post, close, llm } = await boot([{ content: "hi" }]);
  await post({ prompt: "hello" });
  // The system prompt tells the agent facts come from the tool, and no Tavily/search tool is registered.
  assert.ok(!/tavily/i.test(SYSTEM_PROMPT));
  assert.ok(llm.seen.length === 1);
  close();
});

for (const [name, body] of Object.entries({
  "missing prompt": {}, "empty prompt": { prompt: "" }, "blank prompt": { prompt: "  " }, "non-string prompt": { prompt: 5 },
  "oversized prompt": { prompt: "x".repeat(2001) },
})) {
  test(`400 and agent never invoked: ${name}`, async () => {
    const { post, close, llm } = await boot([{ content: "unused" }]);
    assert.equal((await post(body)).status, 400);
    assert.equal(llm.seen.length, 0);
    close();
  });
}

test("502 generic on agent failure or empty answer", async () => {
  let { post, close } = await boot([() => { throw new Error("secret=abc123"); }]);
  let res = await post({ prompt: "fees?" });
  assert.equal(res.status, 502);
  assert.ok(!JSON.stringify(await res.json()).includes("abc123"));
  close();
  ({ post, close } = await boot([{ content: "" }]));
  assert.equal((await post({ prompt: "fees?" })).status, 502);
  close();
});
