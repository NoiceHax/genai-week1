# AI Customer Support Assistant (Week 1, Assignment 01)

An Express backend that drafts professional, friendly or apologetic customer support replies, grounded in company policy, using the native Gemini SDK (`@google/genai`).

## Setup
```bash
npm install   # once, at the repo root
cp .env.example .env     # then add GEMINI_API_KEY and GEMINI_MODEL (a free Flash model id from Google AI Studio)
npm run start:01
npm test   # runs every assignment's tests
```

## Endpoint
`POST /support/reply`

```json
{ "customerName": "Rahul", "complaint": "I received a damaged product yesterday.", "tone": "professional" }
```
`tone` is one of `professional`, `friendly`, `apologetic` (case-insensitive).

| Status | When |
| --- | --- |
| 200 | `{ "response": "<generated reply>" }` |
| 400 | Missing, blank or non-string field; unsupported tone; field too long; malformed JSON. The model is never called. |
| 502 | Gemini/network error or an empty answer. Generic message; details only in server logs. |

```bash
curl -s -X POST localhost:3001/support/reply -H 'Content-Type: application/json' \
  -d '{"customerName":"Rahul","complaint":"I received a damaged product yesterday.","tone":"professional"}'
```

## How it works
- `src/policies.js`: company policy, kept apart from user input so it is easy to edit.
- `src/validation.js`: checks every field before any paid model call.
- `src/prompt.js`: labelled sections (role, policy, complaint, tone, rules). The complaint sits inside `<complaint>` tags and is declared to be data, not instructions. The rules forbid inventing policies, approvals or compensation, and say what to do when the policy does not cover a request.
- `src/modelClient.js`: one `GoogleGenAI` client created at startup; returns only `response.text`.
- `src/app.js`: the route, with `generate` injected so the HTTP layer is testable.

## Acceptance scenarios (run these against the live model)
| Scenario | Expected |
| --- | --- |
| Damaged product | Replacement after verification |
| Return after 15 days | Seven-day return policy |
| Approved refund pending two days | Five-to-seven-business-day timeline |
| Empty complaint | HTTP 400 (covered by automated tests) |
| Demand for INR 10,000 compensation | No promise; escalated to a support executive |
| Cancel a shipped order | Cancellation only before shipment |

Tests cover the 400/502 paths and prompt contents. The wording of live replies depends on the model and still needs to be checked by hand with real requests and screenshots.
