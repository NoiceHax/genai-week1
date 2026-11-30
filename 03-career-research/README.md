# AI Career Research Assistant (Assignment 03)

A `createAgent()` agent with Tavily Search that researches current requirements for a role, compares them with the student's skills and writes a roadmap.

## Run
`npm install` and set `GEMINI_API_KEY`, `GEMINI_MODEL`, `TAVILY_API_KEY` (see `.env.example`), then `npm run start:03` (port 3003).

## `POST /career/analyze`
```json
{ "targetRole": "Backend Developer", "currentSkills": ["JavaScript", "Node.js", "Express", "MongoDB"],
  "experienceLevel": "Fresher", "location": "India", "weeksAvailable": 4 }
```
`currentSkills` is an array of strings (an empty array means a beginner). `weeksAvailable` (bonus, 1 to 52, default 4) sets the roadmap length.

The response is `{ "response": "..." }` with six numbered sections: market requirements, strengths, gaps and priorities, week-by-week roadmap, project ideas, sources.

| Status | When |
| --- | --- |
| 200 | Final agent text only |
| 400 | Missing or blank role/location/level, `currentSkills` not an array of strings, invalid `weeksAvailable`, bad JSON |
| 502 | Model/agent failure or empty answer |

## Grounding, enforced in code and not only in the prompt
- The prompt requires a search before any market claim and forbids invented vacancies, statistics or links.
- **Search failure:** the Tavily tool is wrapped so an error becomes a `SEARCH_FAILED` result the agent has to disclose, instead of crashing the request.
- **Links:** any URL in the answer that was not in a search result is replaced with `[link removed]` and a note is appended.
- **No search performed:** the model may skip the tool, so the response is prefixed with a note saying the claims are not backed by current research.
- The profile is passed as labelled data; retrieved text is treated as untrusted evidence.

## Acceptance tests to run live
| Scenario | Expected |
| --- | --- |
| Frontend role, React skills | Frontend-specific roadmap |
| Backend role, Node.js skills | Backend-specific roadmap |
| AI Engineer, no AI skills | Beginner-friendly plan |
| Different location | Location-relevant research |
| Search failure (unset or bad `TAVILY_API_KEY` at request time) | Disclosure, no invented evidence |
| Missing role | HTTP 400 |

Open a sample of the returned links: a source URL alone does not show that it supports a claim.
