# AI Smart Expense Assistant (Assignment 05)

An agent with four independent tools over a fixed month of expenses. **All arithmetic is plain JavaScript**; the model only chooses tools and explains the results.

## Run
`npm install`, set `GEMINI_API_KEY` and `GEMINI_MODEL`, then `npm run start:05` (port 3005).

## `POST /expenses/chat`
```json
{ "prompt": "Where am I spending the most money and how much budget is left?" }
```
Returns `{ "response": "..." }`. Optional `"authorizeWrites": true` enables the bonus tool (below). 400 for an invalid prompt or non-boolean `authorizeWrites`; 502 on upstream failure.

## Tools (`src/tools.js`, logic in `src/calculations.js`)
| Tool | Input | Result |
| --- | --- | --- |
| `get_total_expenses` | `{}` | total |
| `get_category_expenses` | `{ category }` | total for the category, or `found:false` |
| `get_expense_breakdown` | `{}` | totals per category, highest first, grand total |
| `get_budget_status` | `{ proposedAmount? }` | budget, spent, remaining; with `proposedAmount`, exactly how much a purchase exceeds the budget by |

Unknown categories return a not-found result (never a silent zero). The starter data is frozen, so the read-only tools provably never mutate it. Reference values (verified by tests): total 13,500; shopping highest at 5,500; remaining 6,500; another 8,000 exceeds the budget by 1,500.

## Bonus: `add_expense`
Registered only when the request says `authorizeWrites: true`, a flag the **server** reads from the request body, not something the model can set. The tool also re-checks authorization in its callback and Zod rejects non-positive or non-finite amounts. Changes live in memory only and **reset when the server restarts**.

## Acceptance tests to run live
Total, food, highest category, remaining budget, "another INR 8,000" (exceeds by 1,500), "how can I reduce expenses" (suggestions should name the actual top categories), and "rent" (no recorded category). Confirm in the `[tool]` log that numbers came from tools.
