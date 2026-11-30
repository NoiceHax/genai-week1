import { products as catalogue } from "./data.js";

// Deterministic store logic. Filtering is business logic; recommending and explaining are the model's job.
const norm = (s) => String(s).trim().toLowerCase().replace(/\s+/g, " ");

// RAM is stored as a string ("16GB"). Parse the number safely; null when there is no RAM field.
export function parseRamGB(ram) {
  if (typeof ram !== "string") return null;
  const m = ram.match(/(\d+(?:\.\d+)?)\s*gb/i);
  return m ? Number(m[1]) : null;
}

const view = (p) => ({
  id: p.id,
  name: p.name,
  category: p.category,
  price: p.price,
  stock: p.stock,
  inStock: p.stock > 0,
  ...(p.ram ? { ram: p.ram } : {}),
});

// Normalised exact name wins; otherwise the query may be a SHORTER form of a catalogue name ("vivobook").
// A query that is LONGER than a catalogue name ("Mechanical Keyboard K2") is a different product, so it
// is not matched. More than one partial match = ambiguous.
function resolve(name, data) {
  const wanted = norm(name);
  if (!wanted) return { kind: "none" };
  const exact = data.find((p) => norm(p.name) === wanted);
  if (exact) return { kind: "one", product: exact };
  const partial = data.filter((p) => norm(p.name).includes(wanted));
  if (partial.length === 1) return { kind: "one", product: partial[0] };
  if (partial.length > 1) return { kind: "many", matches: partial };
  return { kind: "none" };
}

export function searchProduct(productName, data = catalogue) {
  const r = resolve(productName, data);
  if (r.kind === "one") return { found: true, product: view(r.product) };
  if (r.kind === "many") {
    return { found: false, ambiguous: true, message: "More than one product matches. Ask which one is meant.", matches: r.matches.map(view) };
  }
  return { found: false, message: `No product named "${norm(productName)}" is in the store catalogue.` };
}

export function checkStock(productName, data = catalogue) {
  const r = searchProduct(productName, data);
  if (!r.found) return r;
  const { name, stock, inStock } = r.product;
  return { found: true, name, stock, inStock, availability: inStock ? `In stock (${stock} units)` : "Out of stock" };
}

// maxPrice is INCLUSIVE. With a RAM requirement, products that have no RAM field (accessories) are excluded.
// Out-of-stock products ARE returned, with stock metadata, so the answer can disclose them honestly.
export function filterProducts({ category, maxPrice, minRamGB } = {}, data = catalogue) {
  let wanted = category === undefined ? undefined : norm(category);
  if (wanted && !data.some((p) => p.category === wanted) && wanted.endsWith("s")) wanted = wanted.slice(0, -1); // laptops -> laptop
  const matches = data.filter((p) => {
    if (wanted !== undefined && p.category !== wanted) return false;
    if (maxPrice !== undefined && !(p.price <= maxPrice)) return false;
    if (minRamGB !== undefined) {
      const ram = parseRamGB(p.ram);
      if (ram === null || ram < minRamGB) return false;
    }
    return true;
  });
  return {
    count: matches.length,
    products: matches.map(view),
    ...(matches.length === 0 ? { message: "No products match these filters." } : {}),
  };
}

// BONUS: combined price of selected products (with quantities) and a budget check.
export function calculateBundle(items, budget, data = catalogue) {
  const lines = [];
  const problems = [];
  for (const { productName, quantity = 1 } of items) {
    const r = resolve(productName, data);
    if (r.kind !== "one") {
      problems.push(r.kind === "many" ? `"${productName}" is ambiguous` : `"${productName}" is not in the catalogue`);
      continue;
    }
    const p = r.product;
    lines.push({
      name: p.name, quantity, unitPrice: p.price, lineTotal: p.price * quantity,
      inStock: p.stock >= quantity, availableStock: p.stock,
    });
  }
  if (problems.length) return { ok: false, problems };
  const total = lines.reduce((s, l) => s + l.lineTotal, 0);
  return {
    ok: true,
    lines,
    total,
    currency: "INR",
    purchasable: lines.every((l) => l.inStock),
    ...(budget !== undefined ? { budget, withinBudget: total <= budget, remaining: budget - total } : {}),
  };
}
