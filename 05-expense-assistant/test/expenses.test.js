import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { createExpenseAgent } from "../src/agent.js";
import { budgetStatus, categoryExpenses, expenseBreakdown, totalExpenses } from "../src/calculations.js";
import { createExpenseStore, monthlyBudget, starterExpenses } from "../src/data.js";
import { createAddExpenseTool, createReadTools } from "../src/tools.js";
import { toolCalls } from "../../shared/toolLog.js";
import { ScriptedChatModel, startApp } from "../../shared/testing.js";

beforeEach(() => { toolCalls.length = 0; });

// ---- Business logic against the brief's reference table ----
test("reference values: total, categories, highest, remaining", () => {
  assert.equal(totalExpenses(starterExpenses), 13500);
  const expected = { food: 2200, travel: 1800, shopping: 5500, entertainment: 2200, utilities: 1800 };
  for (const [cat, amount] of Object.entries(expected)) assert.equal(categoryExpenses(starterExpenses, cat).total, amount, cat);
  const b = expenseBreakdown(starterExpenses);
  assert.deepEqual(b.highest, { category: "shopping", total: 5500 });
  assert.equal(b.breakdown.length, 5);
  assert.equal(b.total, 13500);
  assert.equal(budgetStatus(starterExpenses, monthlyBudget).remaining, 6500);
});

test("category lookup is case/space-insensitive; unknown category is a not-found result", () => {
  assert.equal(categoryExpenses(starterExpenses, "  Food ").total, 2200);
  const rent = categoryExpenses(starterExpenses, "rent");
  assert.equal(rent.found, false);
  assert.ok(rent.message.includes("rent"));
});

test("'Can I spend another INR 8,000?' -> exceeds the budget by exactly INR 1,500", () => {
  const s = budgetStatus(starterExpenses, monthlyBudget, 8000);
  assert.deepEqual(s.proposed, { amount: 8000, withinBudget: false, remainingAfter: -1500, exceedsBudgetBy: 1500 });
  assert.equal(budgetStatus(starterExpenses, monthlyBudget, 6500).proposed.withinBudget, true);
});

test("edge cases: empty data, budget already exceeded", () => {
  assert.equal(totalExpenses([]), 0);
  assert.equal(expenseBreakdown([]).highest, null);
  const over = budgetStatus([{ id: 1, category: "x", amount: 25000 }], 20000);
  assert.equal(over.remaining, -5000);
  assert.equal(over.overBudget, true);
});

test("read-only logic never mutates the (frozen) starter data", () => {
  assert.ok(Object.isFrozen(starterExpenses) && Object.isFrozen(starterExpenses[0]));
  totalExpenses(starterExpenses); expenseBreakdown(starterExpenses); categoryExpenses(starterExpenses, "food");
  assert.equal(starterExpenses.length, 10);
});

// ---- The four tools on their own ----
test("tool.invoke: each of the four tools returns the reference numbers and logs its call", async () => {
  const [total, category, breakdown, budget] = createReadTools(createExpenseStore());
  assert.deepEqual([total.name, category.name, breakdown.name, budget.name],
    ["get_total_expenses", "get_category_expenses", "get_expense_breakdown", "get_budget_status"]);
  assert.equal(JSON.parse(await total.invoke({})).total, 13500);
  assert.equal(JSON.parse(await category.invoke({ category: "food" })).total, 2200);
  assert.equal(JSON.parse(await breakdown.invoke({})).highest.category, "shopping");
  assert.equal(JSON.parse(await budget.invoke({})).remaining, 6500);
  assert.equal(JSON.parse(await budget.invoke({ proposedAmount: 8000 })).proposed.exceedsBudgetBy, 1500);
  assert.equal(toolCalls.length, 5);
  await assert.rejects(() => category.invoke({ category: 7 }));
  await assert.rejects(() => budget.invoke({ proposedAmount: -5 }));
});

// ---- Real createAgent runtime + scripted model, behind Express ----
function boot(steps) {
  const llm = new ScriptedChatModel(steps);
  const store = createExpenseStore();
  const agents = { ro: createExpenseAgent({ llm, store }), rw: createExpenseAgent({ llm, store, authorizeWrites: true }) };
  const app = createApp({ getAgent: ({ authorizeWrites }) => (authorizeWrites ? agents.rw : agents.ro) });
  return startApp(app, "/expenses/chat").then((s) => ({ ...s, llm, store }));
}
const outputs = (msgs) => msgs.filter((m) => m._getType() === "tool").map((m) => JSON.parse(m.content));

test("combined question: spending AND remaining budget -> two different tools are executed", async () => {
  const { post, close } = await boot([
    { tool_calls: [
      { name: "get_expense_breakdown", args: {}, id: "a" },
      { name: "get_budget_status", args: {}, id: "b" },
    ] },
    (msgs) => {
      const [bd, bs] = outputs(msgs);
      return { content: `${bd.highest.category} is highest at INR ${bd.highest.total}. INR ${bs.remaining} of INR ${bs.budget} is left.` };
    },
  ]);
  const { response } = await (await post({ prompt: "Where am I spending the most money and how much budget is left?" })).json();
  assert.equal(response, "shopping is highest at INR 5500. INR 6500 of INR 20000 is left.");
  assert.deepEqual(toolCalls.map((c) => c.name).sort(), ["get_budget_status", "get_expense_breakdown"]);
  close();
});

test("'Can I spend another INR 8,000?' uses proposedAmount and reports the tool's exact overspend", async () => {
  const { post, close } = await boot([
    { tool_calls: [{ name: "get_budget_status", args: { proposedAmount: 8000 }, id: "a" }] },
    (msgs) => ({ content: `No, that exceeds your budget by INR ${outputs(msgs)[0].proposed.exceedsBudgetBy}.` }),
  ]);
  const { response } = await (await post({ prompt: "Can I spend another INR 8000?" })).json();
  assert.equal(response, "No, that exceeds your budget by INR 1500.");
  close();
});

test("unknown category (rent) -> found=false reaches the answer; nothing invented", async () => {
  const { post, close } = await boot([
    { tool_calls: [{ name: "get_category_expenses", args: { category: "rent" }, id: "a" }] },
    (msgs) => ({ content: outputs(msgs)[0].found === false ? "No expenses are recorded for rent." : "WRONG" }),
  ]);
  const { response } = await (await post({ prompt: "How much did I spend on rent?" })).json();
  assert.equal(response, "No expenses are recorded for rent.");
  close();
});

test("the system prompt requires verified data and has no hard-coded expense figures", async () => {
  const { SYSTEM_PROMPT } = await import("../src/agent.js");
  assert.ok(SYSTEM_PROMPT.includes("MUST come from a tool result"));
  for (const n of ["13,500", "13500", "6,500", "5,500", "20,000", "20000"]) assert.ok(!SYSTEM_PROMPT.includes(n), n);
});

// ---- BONUS: add_expense, gated in application logic ----
test("bonus: without authorizeWrites the agent has no add_expense tool and the data cannot change", async () => {
  const { post, close, store } = await boot([
    { tool_calls: [{ name: "add_expense", args: { category: "food", amount: 100 }, id: "a" }] },
    { content: "done" },
  ]);
  const res = await post({ prompt: "add 100 for food" }); // model tries anyway; the tool is not registered
  assert.equal(store.list().length, 10, "data must not change");
  assert.deepEqual(toolCalls, [], "add_expense must never execute: it is not registered without authorizeWrites");
  assert.ok([200, 502].includes(res.status)); // how the agent reports the bad tool call is up to the runtime
  close();
});

test("bonus: with authorizeWrites:true a valid expense is stored in memory", async () => {
  const { post, close, store } = await boot([
    { tool_calls: [{ name: "add_expense", args: { category: "Food", amount: 300 }, id: "a" }] },
    (msgs) => ({ content: `Added: ${outputs(msgs)[0].expense.category} INR ${outputs(msgs)[0].expense.amount}` }),
  ]);
  const { response } = await (await post({ prompt: "Add a INR 300 food expense", authorizeWrites: true })).json();
  assert.equal(response, "Added: food INR 300");
  assert.equal(store.list().length, 11);
  assert.equal(totalExpenses(store.list()), 13800);
  close();
});

test("bonus: the tool itself refuses when not authorised, and rejects non-positive / non-finite amounts", async () => {
  const store = createExpenseStore();
  const denied = createAddExpenseTool(store, { authorized: false });
  assert.equal(JSON.parse(await denied.invoke({ category: "food", amount: 50 })).error, "NOT_AUTHORIZED");
  assert.equal(store.list().length, 10);
  const allowed = createAddExpenseTool(store, { authorized: true });
  for (const bad of [0, -20, Infinity, NaN, "50"]) await assert.rejects(() => allowed.invoke({ category: "food", amount: bad }), String(bad));
  await assert.rejects(() => allowed.invoke({ category: "", amount: 50 }));
  assert.equal(store.list().length, 10);
});

for (const [name, body] of Object.entries({
  "missing prompt": {}, "blank prompt": { prompt: " " }, "non-string prompt": { prompt: 3 },
  "authorizeWrites not boolean": { prompt: "hi", authorizeWrites: "yes" },
})) {
  test(`400 and agent never invoked: ${name}`, async () => {
    const { post, close, llm } = await boot([{ content: "unused" }]);
    assert.equal((await post(body)).status, 400);
    assert.equal(llm.seen.length, 0);
    close();
  });
}

test("502 generic on failure / empty answer", async () => {
  let { post, close } = await boot([() => { throw new Error("secret=abc123"); }]);
  let res = await post({ prompt: "how much did I spend?" });
  assert.equal(res.status, 502);
  assert.ok(!JSON.stringify(await res.json()).includes("abc123"));
  close();
  ({ post, close } = await boot([{ content: "" }]));
  assert.equal((await post({ prompt: "x" })).status, 502);
  close();
});
