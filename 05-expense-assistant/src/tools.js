import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { budgetStatus, categoryExpenses, expenseBreakdown, totalExpenses } from "./calculations.js";
import { logToolCall } from "../../shared/toolLog.js";

const json = (v) => JSON.stringify(v);

// Four independent read-only tools. Tool inputs are validated by Zod; results are concise JSON.
export function createReadTools(store) {
  const getTotal = tool(
    async () => {
      logToolCall("get_total_expenses", {});
      return json({ currency: "INR", total: totalExpenses(store.list()) });
    },
    {
      name: "get_total_expenses",
      description: "Total amount spent this month across all categories, in INR.",
      schema: z.object({}),
    },
  );

  const getCategory = tool(
    async ({ category }) => {
      logToolCall("get_category_expenses", { category });
      return json({ currency: "INR", ...categoryExpenses(store.list(), category) });
    },
    {
      name: "get_category_expenses",
      description:
        "Amount spent in ONE category (for example food, travel, shopping, entertainment, utilities). " +
        "Returns found=false if nothing is recorded in that category.",
      schema: z.object({ category: z.string().min(1).describe("The spending category, e.g. 'food'.") }),
    },
  );

  const getBreakdown = tool(
    async () => {
      logToolCall("get_expense_breakdown", {});
      return json({ currency: "INR", ...expenseBreakdown(store.list()) });
    },
    {
      name: "get_expense_breakdown",
      description:
        "Spending grouped by category, sorted from highest to lowest, with the highest category and the grand total. " +
        "Use it to find where money goes or to ground budgeting suggestions.",
      schema: z.object({}),
    },
  );

  const getBudget = tool(
    async ({ proposedAmount } = {}) => {
      logToolCall("get_budget_status", proposedAmount === undefined ? {} : { proposedAmount });
      return json(budgetStatus(store.list(), store.budget, proposedAmount));
    },
    {
      name: "get_budget_status",
      description:
        "Monthly budget, total spent and remaining balance in INR. " +
        "Pass proposedAmount to check whether a new purchase fits; the tool then returns exactly how much it " +
        "would exceed the budget by, so do not do that arithmetic yourself.",
      schema: z.object({
        proposedAmount: z.number().positive().finite().optional().describe("A purchase to test against the remaining budget, in INR."),
      }),
    },
  );

  return [getTotal, getCategory, getBreakdown, getBudget];
}

// BONUS. Writing is gated in APPLICATION code: `authorized` is decided by the server from the request
// (never by the model), and the callback re-checks it. Prompt wording alone is not a permission check.
export function createAddExpenseTool(store, { authorized }) {
  return tool(
    async ({ category, amount }) => {
      logToolCall("add_expense", { category, amount });
      if (authorized !== true) {
        return json({ added: false, error: "NOT_AUTHORIZED", message: "The user has not authorised changes to the expense data." });
      }
      const row = store.add(category, amount);
      return json({
        added: true,
        expense: row,
        note: "Stored in memory only; it will be lost when the server restarts.",
      });
    },
    {
      name: "add_expense",
      description:
        "Record a NEW expense. Only use this when the user explicitly asked to add or record a specific expense. " +
        "amount must be a positive number in INR.",
      schema: z.object({
        category: z.string().min(1).describe("Spending category, e.g. 'food'."),
        amount: z.number().positive().finite().describe("Amount in INR, greater than zero."),
      }),
    },
  );
}
