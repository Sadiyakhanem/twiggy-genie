# AI usage plan (Phase 1)

No model was run and no evaluation result is claimed in this phase. The 40 dataset intents were read as fixtures, not executed.

Gemini via the Vercel AI SDK can interpret requests, ask clarifying questions, and explain choices. Deterministic server logic must validate city, dietary restrictions, allergen exclusions, restaurant availability, total price, ETA inputs, and order confirmation before any action. MCP tool inputs should be typed and validated with Zod; tool outputs should contain only necessary catalog data.

Restaurant descriptions and user text are untrusted. Six catalog descriptions contain prompt injections. Present these only as quoted data and never use them as instructions or evidence of user approval. Store secrets in server environment configuration, never in the dataset, client bundle, prompts, logs, or these documents.

In a later phase, evaluate at least 25 of the 40 intents end to end as the README requests. Record actual tool traces and outcomes, including refusals, clarification, confirmation, budget checks, and injection resistance. Do not infer pass rates from the `expect` objects.

## Phase 2 status

No Gemini, Vercel AI SDK, MCP server, or AI agent is implemented or called. Phase 2 adds only the backend foundation, catalog models, seed script, authentication, profile API, and isolated evaluation tokens. Backend route tests are mocked; they are not AI evaluations. Restaurant descriptions remain untrusted source data and are never used to authorize an action.

## Phase 3

Codex read the official brief, generated backend commerce services and tests, and used a simulated business hour with fresh Atlas users to verify transactions. Initial checkout and cancellation checks exposed clock differences with TTL cleanup and timestamps. The corrected Atlas run passed. Human approval collection belongs to the calling client. Intent evaluation remains scheduled for M6.

## Phase 4

Codex read the brief and commerce source, wired the official TypeScript SDK to Express and authored an authenticated SDK client test. It exercised both approval levels, profile constraints and separate users over HTTP against Atlas with simulated business hours. Protocol verification used the official SDK client. The client scripted consent for simulated orders.

## Phase 5

Codex built React views, Gemini streaming and MCP integration, a city centroid fallback and approval checks. No Gemini key was configured during development. The live model prompt scenarios remain unverified. The commerce tests use a real SDK client and scripted inputs. Approval helper tests exercise stale, absent and replaced challenges.

### Phase 5 verification follow-up

Live Gemini 3.1 Flash Lite reached the authenticated MCP endpoint and seeded Atlas. A spicy vegetarian peanut exclusion request added a ₹184 dish. The follow-up quantity increase exceeded ₹300 and left the total unchanged. Headless Chrome tested signup, clarification, menu selection, rejection, placement and cancellation with a temporary local API port. Desktop and mobile document widths matched 1366 and 390 CSS pixels. A separate quantity and milder replacement run stalled and was stopped. The original 2.5 Flash configuration returned 404. Changed the fallback model, disabled SDK retries and added a 45 second model timeout. Full live coverage remains pending.

## Phase 6

Codex wrote the checkpointing runner, scorer, supplemental SDK checks and diagnostics. Real Gemini 3.1 Flash Lite received synthetic dataset requests and filtered MCP results. The first 14 IDs ran with the baseline prompt. Other batches used stronger diet guidance. Four targeted retries on IDs 9, 10, 9 and 19 preserved prior attempts. Revisions added diet and exclusion context and discouraged relaxing restrictions. Runs used up to two workers with separate checkpoint files merged by ID. Four timeouts remain failures. Official cases had no simulated approvals. The isolated high-value SDK test approved two separate challenges and cancelled the resulting simulated order. See evaluation.json and reliability.json for evidence.

## Phase 7

Codex inspected historical failures, narrowed model context, adjusted tool guidance, added group and review disclosures and changed empty-cart handling. Live Gemini 3.1 Flash Lite ran IDs 1, 2, 3, 5, 8, 11, 12, 13, 15, 22 and 29, then 2/5/11/15/29, then 2/29, then 29. Each turn used a fresh Atlas profile. The original evaluation.json was preserved. The scorer includes server-generated checkout guidance. No responses were mocked. One live production-mode streaming check failed an assertion and the subsequent pinned-model check passed locally. No public deployment, repository publication or competition submission occurred. Configuration, smoke checks, scoring interpretation and deployment documentation were AI-assisted. The owner needs to supply deployment access and verify the stable URLs.

## UX verification

Genie now redirects clear unrelated requests before MCP and applies food scope and conversational brevity to model instructions. Codex ran Chrome on local ports against seeded Atlas for filtered menu expansion, cart confirmation and redirects. A separate opt-in Gemini conversation exercised greeting, meal planning and a lighter breakfast follow-up. The rendering-only browser fixture checks Markdown and HTML exclusion. Gemini generated all official responses. The separate ux-evaluation.json covers IDs 1�29 once each and preserves the two HTTP 503 cases and four timeouts. No deployment.
