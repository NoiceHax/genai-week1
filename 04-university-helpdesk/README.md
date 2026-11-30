# AI University Helpdesk Agent (Assignment 04)

An agent whose only source of university facts is one custom tool, `get_university_information` (Zod schema). No web search.

## Run
`npm install`, set `GEMINI_API_KEY` and `GEMINI_MODEL`, then `npm run start:04` (port 3004). No Tavily key is needed.

## `POST /helpdesk/chat`
```json
{ "prompt": "What happens if my attendance is 70%?" }
```
Returns `{ "response": "..." }`. 400 for a missing/blank/non-string/oversized prompt, 502 for upstream failure.

## How it works
1. `src/data.js`: the fictional data and a plain `lookupUniversityInformation(topic)` (case and spacing ignored, loose phrasing like "library hours" works, unknown topics return `found:false`). Tested before any AI.
2. `src/tool.js`: the lookup wrapped with LangChain's `tool()` and `z.object({ topic: z.string().min(1) })`. Every real execution is logged: `[tool] get_university_information {"topic":"fees"}`.
3. `src/agent.js`: the system prompt names the **topics** but contains **none of the policy text**, so the agent cannot answer facts without calling the tool. A test checks this. It tells the agent not to invent consequences or guarantees (a scholarship means "eligible to apply", not "guaranteed").

Changing a value in `src/data.js` changes the answers, with no retraining.

## Acceptance tests to run live
| Prompt | Expected |
| --- | --- |
| Can I enter the library at 9 PM? | Yes, within 8 AM to 10 PM |
| When must I pay fees? | December 5 |
| Is 70% attendance enough? | Below the required 75% |
| When are exams and fees due? | Both topics retrieved (check the log shows two calls) |
| What is the hostel Wi-Fi password? | Information unavailable |
| Am I guaranteed a scholarship with 9.2 CGPA? | Eligible to apply, not guaranteed |
