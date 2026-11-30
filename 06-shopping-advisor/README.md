# AI Shopping Advisor and Market Comparison Agent (Assignment 06)

An agent combining store tools (internal catalogue) with Tavily web search (external prices), one agent, several calls per question.

## Run
`npm install`, set `GEMINI_API_KEY`, `GEMINI_MODEL`, `TAVILY_API_KEY`, then `npm run start:06` (port 3006).

## `POST /shopping/chat`
```json
{ "prompt": "I am a software engineering student looking for a laptop within 60000 with at least 16GB RAM. What should I buy from your store?" }
```
Returns `{ "response": "..." }`. 400 for an invalid prompt, 502 on upstream failure.

## Tools
| Tool | Type | Purpose |
| --- | --- | --- |
| `search_product` | custom | one product by name (exact, or a shorter form like "vivobook") |
| `filter_products` | custom | `category`, optional `maxPrice` (inclusive), optional `minRamGB`; includes out-of-stock items marked `inStock:false` |
| `check_stock` | custom | availability of one product |
| `calculate_bundle` | custom (bonus) | exact combined price, quantities, stock and budget check |
| `tavily_search` | external | market research and explicit price comparisons only |

## Business rules (plain JavaScript, tested before any LLM)
- RAM is stored as `"16GB"`; `parseRamGB` extracts the number. Accessories have no RAM field, so they can never satisfy a RAM requirement.
- `maxPrice` is inclusive (Dell at exactly 60,000 matches "within 60,000").
- Product lookup does not match a *longer* name than the catalogue's ("Mechanical Keyboard K2" is not our "Mechanical Keyboard"); several partial matches are reported as ambiguous.

## Evidence rules
The system prompt separates store facts, external findings and general knowledge, forbids recommending out-of-stock products as buyable, forbids claiming exact like-for-like comparisons when models differ, and contains **no catalogue data** (tested). In code, links not present in search results are removed, and a failing search becomes a `SEARCH_FAILED` result the agent must disclose.

## Acceptance tests to run live
Price of MacBook Air (internal only: the `[trace]` line must show no `tavily_search`), laptops at or under 60,000 (Lenovo, ASUS, Dell with stock disclosed), is the Dell available (out of stock), recommend an available 16GB laptop within 60,000 (ASUS Vivobook), compare ASUS Vivobook with online prices (store tool plus Tavily, model uncertainty disclosed), laptop plus accessories within 60,000, and "What is an operating system?" (answered directly, no tools). Open the returned links to check they support the claims.
