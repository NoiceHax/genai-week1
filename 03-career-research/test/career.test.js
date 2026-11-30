import { test } from "node:test";
import assert from "node:assert/strict";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { createApp } from "../src/app.js";
import { createCareerAgent } from "../src/agent.js";
import { ScriptedChatModel, startApp } from "../../shared/testing.js";

const profile = {
  targetRole: "Backend Developer",
  currentSkills: ["JavaScript", "Node.js", "Express", "MongoDB"],
  experienceLevel: "Fresher",
  location: "India",
};
const SEARCH_RESULT = JSON.stringify({
  results: [{ title: "Backend roles", url: "https://example.com/jobs/backend", content: "Postgres, Docker, REST APIs" }],
});
const fakeSearch = (impl) =>
  tool(impl, { name: "tavily_search", description: "web search", schema: z.object({ query: z.string() }) });
const lastText = (msgs) => msgs.at(-1).content;

// Real createAgent runtime + scripted model + fake Tavily tool, behind the real Express app.
async function boot(steps, searchImpl = async () => SEARCH_RESULT) {
  const llm = new ScriptedChatModel(steps);
  const agent = createCareerAgent({ llm, searchTool: fakeSearch(searchImpl) });
  return { llm, ...(await startApp(createApp({ agent }), "/career/analyze")) };
}
const searchThenAnswer = (answer) => [
  { tool_calls: [{ name: "tavily_search", args: { query: "backend developer India requirements" }, id: "t1" }] },
  (msgs) => ({ content: typeof answer === "function" ? answer(msgs) : answer }),
];

test("200: agent really searches, response is only the final text (no tool messages)", async () => {
  const { post, close, llm } = await boot(searchThenAnswer("1. Requirements: Postgres. 6. Sources: https://example.com/jobs/backend"));
  const res = await post(profile);
  assert.equal(res.status, 200);
  const { response } = await res.json();
  assert.equal(response, "1. Requirements: Postgres. 6. Sources: https://example.com/jobs/backend");
  assert.ok(!response.includes("tavily_search") && !response.includes("SEARCH_FAILED"));
  assert.equal(llm.seen.length, 2, "model called once to request the search, once to answer");
  close();
});

test("the profile (role, location, skills, level, weeks) reaches the agent as clear context", async () => {
  const { post, close, llm } = await boot(searchThenAnswer("ok https://example.com/jobs/backend"));
  await post({ ...profile, weeksAvailable: 6 });
  const userMsg = llm.seen[0].find((m) => m._getType() === "human").content;
  for (const s of ["Backend Developer", "India", "Fresher", "JavaScript, Node.js, Express, MongoDB", "Weeks available for the roadmap: 6"]) {
    assert.ok(userMsg.includes(s), s);
  }
  close();
});

test("empty currentSkills is allowed and is described as a complete beginner", async () => {
  const { post, close, llm } = await boot(searchThenAnswer("plan"));
  const res = await post({ ...profile, targetRole: "AI Engineer", currentSkills: [] });
  assert.equal(res.status, 200);
  assert.ok(llm.seen[0].find((m) => m._getType() === "human").content.includes("complete beginner"));
  close();
});

test("a link the search never returned is removed and disclosed; a retrieved link is kept", async () => {
  const { post, close } = await boot(
    searchThenAnswer("Sources: https://example.com/jobs/backend and https://made-up.example/fake-report."),
  );
  const { response } = await (await post(profile)).json();
  assert.ok(response.includes("https://example.com/jobs/backend"));
  assert.ok(!response.includes("made-up.example"));
  assert.ok(response.includes("1 link(s) were removed"));
  close();
});

test("search failure is surfaced to the agent as SEARCH_FAILED and disclosed, not invented around", async () => {
  const { post, close } = await boot(
    [
      { tool_calls: [{ name: "tavily_search", args: { query: "x" }, id: "t1" }] },
      (msgs) => ({
        content: lastText(msgs).includes("SEARCH_FAILED")
          ? "Search failed, so this is general guidance only, not current research. No sources retrieved."
          : "WRONG: pretended search worked",
      }),
    ],
    async () => { throw new Error("tavily 500 secret=abc123"); },
  );
  const res = await post(profile);
  assert.equal(res.status, 200);
  const { response } = await res.json();
  assert.ok(response.includes("Search failed") && !response.includes("abc123"));
  close();
});

test("if the model skips the search tool, the response says no live search was performed", async () => {
  const { post, close } = await boot([{ content: "Backend developers need Node." }]);
  const { response } = await (await post(profile)).json();
  assert.ok(response.startsWith("Note: no live web search was performed"));
  close();
});

const bad = {
  "missing targetRole": { ...profile, targetRole: undefined },
  "blank targetRole": { ...profile, targetRole: "  " },
  "missing location": { ...profile, location: undefined },
  "missing experienceLevel": { ...profile, experienceLevel: undefined },
  "currentSkills not an array": { ...profile, currentSkills: "JavaScript" },
  "currentSkills missing": { ...profile, currentSkills: undefined },
  "currentSkills with a non-string": { ...profile, currentSkills: ["JS", 5] },
  "weeksAvailable zero": { ...profile, weeksAvailable: 0 },
  "weeksAvailable fractional": { ...profile, weeksAvailable: 2.5 },
  "weeksAvailable string": { ...profile, weeksAvailable: "4" },
  "weeksAvailable too large": { ...profile, weeksAvailable: 53 },
  "array body": [],
};
for (const [name, body] of Object.entries(bad)) {
  test(`400 and agent never invoked: ${name}`, async () => {
    const { post, close, llm } = await boot([{ content: "unused" }]);
    const res = await post(body);
    assert.equal(res.status, 400);
    assert.equal(llm.seen.length, 0);
    close();
  });
}

test("502 with a generic message when the agent/model fails or returns nothing", async () => {
  let { post, close } = await boot([() => { throw new Error("upstream secret=abc123"); }]);
  let res = await post(profile);
  assert.equal(res.status, 502);
  assert.ok(!JSON.stringify(await res.json()).includes("abc123"));
  close();
  ({ post, close } = await boot([{ content: "" }]));
  assert.equal((await post(profile)).status, 502);
  close();
});
