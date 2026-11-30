// Starter data (INR, one simulated month). Frozen so the read-only tools provably never mutate it.
const deepFreeze = (rows) => Object.freeze(rows.map((r) => Object.freeze({ ...r })));

export const starterExpenses = deepFreeze([
  { id: 1, category: "food", amount: 450 },
  { id: 2, category: "travel", amount: 1200 },
  { id: 3, category: "shopping", amount: 2500 },
  { id: 4, category: "food", amount: 800 },
  { id: 5, category: "entertainment", amount: 1500 },
  { id: 6, category: "travel", amount: 600 },
  { id: 7, category: "food", amount: 950 },
  { id: 8, category: "shopping", amount: 3000 },
  { id: 9, category: "utilities", amount: 1800 },
  { id: 10, category: "entertainment", amount: 700 },
]);

export const monthlyBudget = 20000;

// The only mutable thing: an in-memory store (a copy of the starter data) used by the optional
// add_expense bonus. It resets whenever the server restarts.
export function createExpenseStore({ expenses = starterExpenses, budget = monthlyBudget } = {}) {
  const rows = expenses.map((e) => ({ ...e }));
  return {
    budget,
    list: () => rows,
    add(category, amount) {
      const id = rows.reduce((max, e) => Math.max(max, e.id), 0) + 1;
      const row = { id, category: category.trim().toLowerCase(), amount };
      rows.push(row);
      return row;
    },
  };
}
