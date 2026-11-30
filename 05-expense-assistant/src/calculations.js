// Deterministic business logic. All numbers come from here, never from the LLM.
// Every function only READS the array it is given (filter / reduce / map).

const round2 = (n) => Math.round(n * 100) / 100;
const normaliseCategory = (c) => String(c).trim().toLowerCase();

export function totalExpenses(expenses) {
  return round2(expenses.reduce((sum, e) => sum + e.amount, 0));
}

// Unknown category -> a not-found result (not a silent zero), consistently.
export function categoryExpenses(expenses, category) {
  const wanted = normaliseCategory(category);
  const rows = expenses.filter((e) => e.category === wanted);
  if (!rows.length) {
    return { found: false, category: wanted, message: `No expenses are recorded in the category "${wanted}".` };
  }
  return { found: true, category: wanted, total: totalExpenses(rows), count: rows.length };
}

// Grouping = accumulating amounts per category (not counting records), sorted highest first.
export function expenseBreakdown(expenses) {
  const totals = new Map();
  for (const e of expenses) totals.set(e.category, round2((totals.get(e.category) ?? 0) + e.amount));
  const breakdown = [...totals.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
  return { breakdown, highest: breakdown[0] ?? null, total: totalExpenses(expenses) };
}

// Optional proposedAmount answers "can I spend another X?" with exact arithmetic.
export function budgetStatus(expenses, budget, proposedAmount) {
  const spent = totalExpenses(expenses);
  const remaining = round2(budget - spent);
  const status = { currency: "INR", budget, spent, remaining, overBudget: remaining < 0 };
  if (proposedAmount !== undefined) {
    const remainingAfter = round2(remaining - proposedAmount);
    status.proposed = {
      amount: proposedAmount,
      withinBudget: remainingAfter >= 0,
      remainingAfter,
      exceedsBudgetBy: remainingAfter < 0 ? round2(-remainingAfter) : 0,
    };
  }
  return status;
}
