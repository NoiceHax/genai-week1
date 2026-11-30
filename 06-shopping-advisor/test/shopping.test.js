import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { createApp } from "../src/app.js";
import { createShoppingAgent, SYSTEM_PROMPT } from "../src/agent.js";
import { products } from "../src/data.js";
import { calculateBundle, checkStock, filterProducts, parseRamGB, searchProduct } from "../src/logic.js";
import { calculateBundleTool, checkStockTool, filterProductsTool, searchProductTool } from "../src/tools.js";
import { toolCalls } from "../../shared/toolLog.js";
import { ScriptedChatModel, startApp } from "../../shared/testing.js";

beforeEach(() => { toolCalls.length = 0; });
const names = (r) => r.products.map((p) => p.name);

// ---- Business rules, tested directly before any LLM ----
test("parseRamGB: '16GB' -> 16, missing/odd -> null", () => {
  assert.equal(parseRamGB("16GB"), 16);
  assert.equal(parseRamGB("8 gb"), 8);
  assert.equal(parseRamGB(undefined), null);
  assert.equal(parseRamGB("n/a"), null);
});

test("search_product: exact, case/space-insensitive, partial, unknown, ambiguous", () => {
  assert.equal(searchProduct("MacBook Air").product.price, 90000);
  assert.equal(searchProduct("  macbook   air ").product.name, "MacBook Air");
  assert.equal(searchProduct("vivobook").product.name, "ASUS Vivobook");
  assert.equal(searchProduct("iPhone").found, false);
  // A LONGER name than a catalogue entry is a different product: do not silently map it to ours.
  assert.equal(searchProduct("Mechanical Keyboard K2").found, false);
  assert.equal(searchProduct("ASUS Vivobook 14 OLED").found, false);
  const many = searchProduct("l"); // matches several names by substring
  assert.equal(many.ambiguous, true);
  assert.ok(many.matches.length > 1);
});

test("filter: laptops <= 60000 is inclusive (Dell at exactly 60000 is included) and discloses stock", () => {
  const r = filterProducts({ category: "laptop", maxPrice: 60000 });
  assert.deepEqual(names(r).sort(), ["ASUS Vivobook", "Dell Inspiron", "Lenovo IdeaPad"]);
  const dell = r.products.find((p) => p.name === "Dell Inspiron");
  assert.equal(dell.price, 60000);
  assert.equal(dell.inStock, false);
  assert.equal(dell.stock, 0);
});

test("filter: >=16GB RAM within 60000 -> ASUS (in stock) and Dell (out of stock)", () => {
  const r = filterProducts({ category: "laptop", maxPrice: 60000, minRamGB: 16 });
  assert.deepEqual(names(r).sort(), ["ASUS Vivobook", "Dell Inspiron"]);
  assert.deepEqual(r.products.filter((p) => p.inStock).map((p) => p.name), ["ASUS Vivobook"]);
});

test("filter: price equal to the budget, impossible RAM, accessories without a RAM field, plural/case category", () => {
  assert.equal(filterProducts({ category: "laptop", maxPrice: 45000 }).products[0].name, "Lenovo IdeaPad");
  assert.equal(filterProducts({ category: "laptop", maxPrice: 44999 }).count, 0);
  assert.equal(filterProducts({ category: "laptop", minRamGB: 64 }).count, 0);
  assert.equal(filterProducts({ category: "accessories", minRamGB: 8 }).count, 0, "no RAM field -> cannot satisfy a RAM requirement");
  assert.equal(filterProducts({ category: "accessories" }).count, 2);
  assert.equal(filterProducts({ category: "Laptops" }).count, 4);
  assert.ok(filterProducts({ category: "tablet" }).message);
});

test("check_stock: Dell out of stock, ASUS in stock, unknown not found", () => {
  assert.equal(checkStock("Dell Inspiron").inStock, false);
  assert.equal(checkStock("Dell Inspiron").availability, "Out of stock");
  assert.equal(checkStock("ASUS Vivobook").stock, 5);
  assert.equal(checkStock("Surface Pro").found, false);
});

test("data is frozen and the logic never mutates it", () => {
  assert.ok(Object.isFrozen(products) && Object.isFrozen(products[0]));
  filterProducts({ category: "laptop" }); searchProduct("MacBook Air"); checkStock("Logitech Mouse");
  assert.equal(products.length, 6);
});

test("bonus calculate_bundle: laptop + accessories within 60000, quantities, stock and unknown handling", () => {
  const ok = calculateBundle([{ productName: "ASUS Vivobook" }, { productName: "Logitech Mouse" }], 60000);
  assert.equal(ok.total, 56500);
  assert.equal(ok.withinBudget, true);
  assert.equal(ok.remaining, 3500);
  assert.equal(ok.purchasable, true);
  const over = calculateBundle([{ productName: "MacBook Air" }, { productName: "Mechanical Keyboard", quantity: 2 }], 60000);
  assert.equal(over.total, 97000);
  assert.equal(over.withinBudget, false);
  assert.equal(calculateBundle([{ productName: "Dell Inspiron" }], 70000).purchasable, false);
  assert.equal(calculateBundle([{ productName: "Logitech Mouse", quantity: 21 }]).purchasable, false);
  assert.equal(calculateBundle([{ productName: "Nonexistent" }]).ok, false);
});

// ---- Tool wrappers: names, Zod validation ----
test("tool.invoke: valid calls work and invalid arguments fail Zod validation", async () => {
  assert.equal(JSON.parse(await searchProductTool.invoke({ productName: "MacBook Air" })).product.price, 90000);
  assert.equal(JSON.parse(await filterProductsTool.invoke({ category: "laptop", maxPrice: 60000, minRamGB: 16 })).count, 2);
  assert.equal(JSON.parse(await checkStockTool.invoke({ productName: "Dell Inspiron" })).inStock, false);
  assert.equal(JSON.parse(await calculateBundleTool.invoke({ items: [{ productName: "Logitech Mouse" }], budget: 2000 })).withinBudget, true);
  assert.equal(toolCalls.length, 4);
  for (const bad of [{ category: "laptop", maxPrice: -1 }, { category: "laptop", maxPrice: "60000" }, { category: "laptop", minRamGB: 0 }, { maxPrice: 5 }]) {
    await assert.rejects(() => filterProductsTool.invoke(bad), JSON.stringify(bad));
  }
  await assert.rejects(() => searchProductTool.invoke({ productName: 5 }));
  await assert.rejects(() => calculateBundleTool.invoke({ items: [] }));
  await assert.rejects(() => calculateBundleTool.invoke({ items: [{ productName: "x", quantity: 0 }] }));
});

test("system prompt separates evidence sources and contains no catalogue data", () => {
  for (const s of ["STORE facts", "EXTERNAL facts", "GENERAL knowledge", "STOCK RULES", "like-for-like"]) assert.ok(SYSTEM_PROMPT.includes(s), s);
  for (const leak of ["Vivobook", "Inspiron", "MacBook", "90000", "55000", "Logitech"]) assert.ok(!SYSTEM_PROMPT.includes(leak), leak);
});

// ---- Real createAgent runtime: 3 custom tools + (fake) Tavily, scripted model, behind Express ----
const fakeTavily = (impl) => tool(impl, { name: "tavily_search", description: "web search", schema: z.object({ query: z.string() }) });
const TAVILY_OK = async () => JSON.stringify({ results: [{ title: "ASUS Vivobook 16GB price", url: "https://shop.example.com/asus-vivobook", content: "Around INR 52,000 online" }] });
async function boot(steps, search = TAVILY_OK) {
  const llm = new ScriptedChatModel(steps);
  const agent = createShoppingAgent({ llm, searchTool: fakeTavily(search) });
  return { llm, ...(await startApp(createApp({ agent }), "/shopping/chat")) };
}
const outputs = (msgs) => msgs.filter((m) => m._getType() === "tool").map((m) => JSON.parse(m.content));
const used = () => toolCalls.map((c) => c.name);

test("internal-only question: only store tools run, Tavily is NOT used", async () => {
  const { post, close } = await boot([
    { tool_calls: [{ name: "search_product", args: { productName: "MacBook Air" }, id: "a" }] },
    (m) => ({ content: `The MacBook Air costs INR ${outputs(m)[0].product.price}.` }),
  ]);
  const { response } = await (await post({ prompt: "Price of MacBook Air?" })).json();
  assert.equal(response, "The MacBook Air costs INR 90000.");
  assert.deepEqual(used(), ["search_product"]);
  close();
});

test("budget + RAM + stock: filter_products receives the constraints and its stock data reaches the answer", async () => {
  const { post, close } = await boot([
    { tool_calls: [{ name: "filter_products", args: { category: "laptop", maxPrice: 60000, minRamGB: 16 }, id: "a" }] },
    (m) => {
      const inStock = outputs(m)[0].products.filter((p) => p.inStock).map((p) => p.name);
      return { content: `Buy: ${inStock.join(", ")}.` };
    },
  ]);
  const { response } = await (await post({ prompt: "Recommend an available 16GB laptop within INR 60,000" })).json();
  assert.equal(response, "Buy: ASUS Vivobook.");
  assert.deepEqual(toolCalls[0].input, { category: "laptop", maxPrice: 60000, minRamGB: 16 });
  close();
});

test("external comparison: internal lookup AND Tavily both run; a retrieved link is kept, an invented one is removed", async () => {
  const { post, close } = await boot([
    { tool_calls: [
      { name: "search_product", args: { productName: "ASUS Vivobook" }, id: "a" },
      { name: "tavily_search", args: { query: "ASUS Vivobook 16GB price India" }, id: "b" },
    ] },
    { content: "Our store: INR 55,000. Online (source: https://shop.example.com/asus-vivobook): about INR 52,000, model may differ. Also see https://invented.example/deal." },
  ]);
  const { response } = await (await post({ prompt: "Compare ASUS Vivobook with online prices" })).json();
  assert.ok(response.includes("https://shop.example.com/asus-vivobook"));
  assert.ok(!response.includes("invented.example"));
  assert.ok(response.includes("1 link(s) were removed"));
  assert.deepEqual(used(), ["search_product"]); // custom tool logged; tavily is external
  close();
});

test("external search failure is surfaced as SEARCH_FAILED to the agent, not thrown", async () => {
  const { post, close } = await boot(
    [
      { tool_calls: [{ name: "tavily_search", args: { query: "x" }, id: "a" }] },
      (m) => ({ content: m.at(-1).content.includes("SEARCH_FAILED") ? "I could not retrieve online prices right now." : "WRONG" }),
    ],
    async () => { throw new Error("tavily down secret=abc123"); },
  );
  const res = await post({ prompt: "Compare ASUS Vivobook with online prices" });
  assert.equal(res.status, 200);
  const { response } = await res.json();
  assert.equal(response, "I could not retrieve online prices right now.");
  close();
});

test("general question ('What is an operating system?') is answered directly with no tool calls", async () => {
  const { post, close } = await boot([{ content: "An operating system manages hardware and software." }]);
  const { response } = await (await post({ prompt: "What is an operating system?" })).json();
  assert.ok(response.includes("manages hardware"));
  assert.deepEqual(used(), []);
  close();
});

test("only the final text is returned; the body has just a response field", async () => {
  const { post, close } = await boot([
    { tool_calls: [{ name: "check_stock", args: { productName: "Dell Inspiron" }, id: "a" }] },
    (m) => ({ content: outputs(m)[0].inStock ? "In stock" : "Dell Inspiron is out of stock." }),
  ]);
  const body = await (await post({ prompt: "Is Dell Inspiron available?" })).json();
  assert.deepEqual(body, { response: "Dell Inspiron is out of stock." });
  close();
});

for (const [name, body] of Object.entries({
  "missing prompt": {}, "blank prompt": { prompt: "   " }, "non-string prompt": { prompt: ["x"] }, "oversized prompt": { prompt: "x".repeat(2001) },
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
  let res = await post({ prompt: "price?" });
  assert.equal(res.status, 502);
  assert.ok(!JSON.stringify(await res.json()).includes("abc123"));
  close();
  ({ post, close } = await boot([{ content: "" }]));
  assert.equal((await post({ prompt: "x" })).status, 502);
  close();
});
