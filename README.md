# AI Engineering: Week 1 Assignments

Six independent Express backends built on the Gemini SDK and LangChain, one folder each.

| # | Folder | Concept | Port | Endpoint |
| --- | --- | --- | --- | --- |
| 01 | `01-customer-support` | Native Gemini SDK | 3001 | `POST /support/reply` |
| 02 | `02-interview-evaluator` | LangChain `llm.invoke()` | 3002 | `POST /interview/evaluate` |
| 03 | `03-career-research` | `createAgent` + Tavily search | 3003 | `POST /career/analyze` |
| 04 | `04-university-helpdesk` | One custom tool (Zod) | 3004 | `POST /helpdesk/chat` |
| 05 | `05-expense-assistant` | Four custom tools, deterministic maths | 3005 | `POST /expenses/chat` |
| 06 | `06-shopping-advisor` | Custom tools + Tavily | 3006 | `POST /shopping/chat` |

## Setup
```bash
npm install
cp 0X-name/.env.example .env      # GEMINI_API_KEY, GEMINI_MODEL, and TAVILY_API_KEY for 03 and 06
npm run start:01                  # ... start:06
npm test                          # every assignment's tests
```
`GEMINI_MODEL` is always read from the environment (use a free Flash model id from Google AI Studio). Real keys are never committed: `.env` is in `.gitignore`.

## Common rules followed
- Input is validated **before** any model call: 400 for invalid input, 502 for upstream failures or empty answers, 200 with `{ "response": "<non-empty string>" }` on success.
- Error messages to clients are generic; details go to the server log only.
- Agent endpoints return only the final assistant text, never tool calls or tool results, and log which tools really ran (`[tool] ...` and `[trace] tools used: ...`).
- User text and search results are treated as data, not instructions.
- `shared/` holds the pieces every assignment reuses (model factory, content-to-text, validation and error handling, search-failure wrapper, URL guard).

## How it is tested
`npm test` runs offline with no API keys. Gemini and Tavily are replaced by stand-ins:
- Assignments 01 and 02 use a stubbed model.
- Assignments 03 to 06 run through the **real** LangChain `createAgent` tool-calling loop with a scripted model (`shared/testing.js`), so tool registration, Zod validation, tool execution, message extraction and the HTTP layer are all exercised for real.

That proves the plumbing and the business rules. It does **not** prove what Gemini will choose to say or which tools it will choose to call. For that, run the acceptance tables in each README against the live model, check the `[trace]` lines and take the screenshots the checklist asks for.

## Bonus challenges implemented
02 `referenceAnswer` · 03 `weeksAvailable` · 05 `add_expense` with server-side authorization · 06 `calculate_bundle`.
