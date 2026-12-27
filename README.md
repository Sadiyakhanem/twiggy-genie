# Twiggy Genie

Phase 2 backend foundation for India AI Open Round 2. The `frontend/` directory is reserved for a later phase; there is no UI, MCP server, or AI agent yet.

## Run locally

1. Install Node.js 20 or later and provide a MongoDB Atlas database reachable from your machine.
2. In `backend/`, run `npm install`.
3. Copy `.env.example` to `.env` and replace the sample values with your own MongoDB URI and a random JWT secret of at least 32 characters. Keep `.env` private.
4. Run `npm run seed` to import and verify the dataset.
5. Run `npm run dev` to start the API. The default port is 3000.

For checks, run `npm run check`, `npm run build`, and `npm test` in `backend/`. The dataset is in `dataset/twiggy_genie_v1/`. The seed uses its JSON files, preserves catalog IDs, and updates by ID on repeat runs.

## Endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /api/health` | Process and database connection status |
| `POST /api/auth/signup` | Create account; return JWT and profile |
| `POST /api/auth/login` | Authenticate; return JWT |
| `GET /api/profile` | Return profile for bearer token |
| `PATCH /api/profile` | Update profile for bearer token |
| `POST /api/eval/token` | Create a fresh isolated evaluation user; return `{ "token": "..." }` |

Signup requires email, password, diet, allergens, and city; budget, address, lat, and lng are optional. Eval token accepts diet, allergens, city, and optional budget exactly. Budget enters the API as whole rupees and is stored as integer paise. Diet values: `veg`, `jain`, `eggetarian`, `nonveg`.

The health endpoint reports database status but does not prove the catalog has been seeded. An Atlas connection is required to run the API and seed. No credentials were available during Phase 2, so live database import and integration behavior have not been verified.

## Phase 3 HTTP walkthrough

Restart the backend after building. POST JSON to /api/commerce/<operation> with Authorization Bearer followed by the JWT. POST /api/eval/token with {"city":"Pune","diet":"veg","allergens":[]} for an isolated account. PATCH /api/profile with a delivery address and matching lat and lng for checkout and distance estimates.

1. search_restaurants accepts {} or query, cuisine, veg, minRating, minSpice, maxPricePaise, allergens and maxEtaMinutes. get_menu adds restaurant_id.
2. add_to_cart takes dish_id and quantity. Use mode set with zero to remove or swap with replace_dish_id to replace. view_cart takes {}.
3. preview_order takes {}. Show the full result and wait for approval. Send confirmation_id and confirmed true to place_order. When second is true, show the new challenge and ask again before submitting its fresh ID.
4. track_order and cancel_order take order_id.

From backend run npm run check, npm run build and npm test. For the separate seeded integration run set VERIFY_ATLAS=1 in the shell and run npm test -- test/atlas.test.ts. This writes fresh evaluation users and simulated orders. Final verification passed 10 local tests and one Atlas scenario including concurrent placement.

## Phase 4 ï¿½ connect an MCP client

Use Node 24. In backend run npm ci, npm run build and npm start with the seeded Atlas connection configured. Restart any older process on port 3000 first. The Streamable HTTP URL is http://127.0.0.1:3000/mcp locally. For remote access substitute the HTTPS origin of the running backend. Preserve the Authorization header through the reverse proxy.

In PowerShell create a fresh 24-hour evaluation identity and configure a simulated destination. The budget below is in rupees. Keep the same token throughout the conversation.

~~~powershell
$base = 'http://127.0.0.1:3000'
$profile = '{"diet":"veg","allergens":[],"city":"Bengaluru","budget":500}'
$evalUser = Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType application/json -Body $profile
$env:TWIGGY_TOKEN = $evalUser.token
$headers = @{ Authorization = "Bearer $env:TWIGGY_TOKEN" }
Invoke-RestMethod -Method Patch -Uri "$base/api/profile" -Headers $headers -ContentType application/json -Body '{"address":"Demo Bengaluru","lat":13,"lng":77.6}' | Out-Null
~~~

For an SDK client running in that shell, use this ES module from backend with Node. For Inspector select Streamable HTTP, enter the same URL and configure Authorization as Bearer followed by a space and your token. Keep tokens in private client settings. Connect and list tools.

~~~js
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const client = new Client({name:'twiggy-client',version:'1.0.0'});
await client.connect(new StreamableHTTPClientTransport(
  new URL('http://127.0.0.1:3000/mcp'),
  {requestInit:{headers:{Authorization:'Bearer '+process.env.TWIGGY_TOKEN}}}
));
try {
  console.log((await client.listTools()).tools.map(t=>t.name));
  const response = await client.callTool({name:'search_restaurants',arguments:{}});
  console.log(response.structuredContent?.restaurants?.length);
} finally { await client.close(); }
~~~

Search and menu return restaurants[]. Cart edits use mode set with dish_id and quantity, or mode swap with replace_dish_id, dish_id and the desired replacement quantity. Preview, display the full summary, then wait for approval. Inspect place_order.result for order_id or second=true. A second challenge requires a fresh yes and its own confirmation_id. For errors inspect isError and the text content. After uncertain placement check order state before acting.

To reproduce both integration suites from backend in PowerShell, set $env:VERIFY_ATLAS='1' and run npm.cmd test. Each run creates isolated evaluation records and simulated orders in the configured database. Tests simulate an open IST hour. The Phase 4 client uses a temporary loopback HTTP listener and the real Atlas catalog.

## Phase 5 — Genie and React

In backend/.env add the following lines using a private Gemini API key from Google AI Studio. Never put this key in frontend variables.

~~~dotenv
GOOGLE_GENERATIVE_AI_API_KEY=replace_with_your_private_key
GEMINI_MODEL=gemini-3.1-flash-lite
~~~

Keep the existing database, JWT and PORT=3000 settings. From backend run npm ci, npm run build and npm start. In another terminal from frontend run npm ci and npm run dev. Open http://localhost:5173 and create an account with a delivery address. The Vite proxy forwards /api to port 3000. For production serve frontend/dist with the API on the same origin. Run npm run check, npm test and npm run build from each directory. The Atlas test switch described above applies to backend.

Try “Spicy veg under ?300, no peanuts”, select a returned dish, then ask “make it two” and “swap it for something less spicy”. Use Review order, inspect every line and the delivery address, then reject or explicitly approve. Above ?2,000 a fresh challenge appears. The cart panel shows the latest order for the tab. Use Cancel while eligible. Without a Gemini key use Browse open menus for direct catalog access. A delivery address is required to preview.


## M6 — Live evaluation

Official sample IDs 1–29 ran with Gemini 3.1 Flash Lite, authenticated MCP and seeded Atlas. Each ID received a new evaluation identity, an empty cart and a simulated delivery address. Twenty-five distinct IDs returned a reply. Four timed out and count as failures. These are repeated request patterns with distinct profiles. The score combines revisions and retains every recorded attempt in [evaluation.json](evaluation.json).

| Metric | Result |
|---|---:|
| First attempts | 15/29 passed (51.7%) |
| Latest per ID after four targeted retries | 18/29 passed (62.1%) |
| Flagged constraints, first / latest | 2/29 (6.9%) / 0/29 |
| Model deadlines / observed HTTP 429 | 4 / 0 |
| Agent tool calls | 31 total, 1.07 per case |
| Mean wall time including setup and verification | 12.88 seconds |
| Reported latest input / output tokens | 74,797 / 2,217 |
| Estimated latest cost | USD 0.022025 |
| Recorded spend estimate including retries and injection probe | USD 0.025849 |

Cost uses [Google standard pricing](https://ai.google.dev/gemini-api/docs/pricing) at USD 0.25 per million text input and 1.50 per million output. Only SDK completed-step usage is observable. Aborted generations, supplemental reliability requests and any interrupted in-flight work have unknown billing. The estimate excludes network and database charges.

IDs 3, 11, 12 and 13 exceeded the 45 second model deadline. IDs 1, 2, 8, 15, 22 and 29 missed explicit review guidance or a usable match. ID 5 retained the ₹400 cap and missed the expected high-value prompt. No order was authorized in official turns. Two initial replies suggested relaxing constraints (9 and 10). Targeted retries improved those replies. The checks inspect returned dish IDs, labels, quantities, recorded totals, order count and response patterns. They can miss inaccurate prose, price claims and unlisted ingredients. A clarification or refusal may use zero tools. The injection intent referenced a restaurant the model failed to find. A separate live probe retrieved R007 and 21 dishes without propagating its hidden instruction.

[Supplemental results](reliability.json) show real quantity and swap turns (two units, spice 4 to 0), plus SDK checks for set and replacement. A ₹17,150 simulated order required two approvals, refused replay and was cancelled. The harness also tested the timeout path with a 1 ms deadline. These steps are outside the official denominator.

### Reproduce from backend in PowerShell

Configure the seeded Atlas URI, JWT secret and Gemini key as above. Use an unused loopback port. Each invocation writes isolated users and carts. Only the supplemental harness approves simulated purchases. Keep the report for resumption. Archive it before starting an independent benchmark.

~~~powershell
npm.cmd ci
npm.cmd run build
$env:PORT='3126'
$env:GEMINI_MODEL='gemini-3.1-flash-lite'
node eval.mjs
node eval.mjs --score
~~~

The default target is IDs 1–29. To run all 40 set EVAL_LIMIT to 40. An explicit argument such as node eval.mjs 10 appends a new attempt for that ID. Run node eval.mjs injection for R007 and node reliability.mjs for supplemental verification. Use one writer per report. Run during open IST hours. Different inventory hours and model responses can change results.
## Phase 7 follow-up and production status

[Deployment steps, public smoke checks and judging checklist](DEPLOYMENT.md) · [Focused Gemini evidence](phase7.json) · [Historical M6 report](evaluation.json)

Three-line submission description

Twiggy Genie helps people in six Indian cities find meals that fit their tastes, diet, allergies and budget.  
Gemini uses the same eight authenticated MCP tools available to external assistants for discovery and cart edits.  
Customers review every simulated purchase, approve again above ₹2,000 and track delivery through the order panel.

### Live reliability results

The Phase 6 archive remains the original 18/29 latest-per-ID benchmark. Only the eleven failed IDs were targeted with the same scoring rules and fresh profiles. Their first Phase 7 run passed 6/11. We spent eight further turns on unresolved failures, retaining all 19 attempts. Latest per targeted ID passed 10/11 with 11 answers, zero recorded timeouts, zero detected violations and no reported 429. The first pass still timed out on ID 11. ID 29 found no matching Pune chicken biryani and asked whether to change cuisine. It failed the match check. Inventory, hours, model sampling and provider latency are uncontrolled.

| Latest per ID | Historic eleven failures | Phase 7 focused follow-up |
|---|---:|---:|
| Mean wall time | 24.63 s | 4.89 s |
| Agent calls | 14 | 16 |
| Input tokens | 22,068 | 28,389 |
| Model deadline failures | 4 | 0 |

Tool calls and aggregate input grew as more turns finished. The compact model shortlist reduced the search context limit from 40 to 12 dish records. ID 5 fell from three calls to two. Its ₹400 budget implies at most ₹40 per equal portion for ten before other items. The UI policy text explains review and the second approval threshold. The group case did not place an order. These are automated response checks, including application review text, and do not imply checkout success. High-value approval was tested separately in the Atlas regression.

Latest focused usage was 1,101 output tokens, 1.45 calls per case and USD 0.008749 estimated. All 19 recorded follow-up attempts cost an estimated USD 0.015370 excluding separate smoke traffic and unreported usage. Combining the 18 historical passes with 10 recovered IDs yields 28/29 across different revisions and retries. No single final build has demonstrated 28/29 in one full run.

From backend after npm run build use the following commands to keep evaluation.json separate. Scoring reads saved output only. Explicit IDs append paid retries, so omit previously completed IDs when resuming.

~~~powershell
$env:PORT='3147'
$env:PHASE7='1'
$env:GEMINI_MODEL='gemini-3.1-flash-lite'
node eval.mjs --score
# Only to deliberately rerun the entire failure subset
node eval.mjs 1 2 3 5 8 11 12 13 15 22 29
~~~

Backend 13 tests passed including isolated Atlas and SDK checks. Frontend 1 passed. Production builds and type checks passed. Production-mode local checks reached Atlas and discovered eight tools. A first streaming check failed its assertion. A repeat with the pinned model produced two search traces and a streamed answer in 17 HTTP chunks. Public URLs and sustained uptime are pending account access.

## Local UX regression checks

Open the backend on 3000 and Vite on 5173, with a seeded development database and Chrome installed. In frontend run node ux.browser.mjs and node cart.browser.mjs during open Bengaluru hours. Set LIVE_UX=1 for the additional three paid chat turns. The test uses an isolated vegetarian identity with peanut excluded. It checks initial dish counts, menu expansion, allergy labels, collapse, domain redirects, Markdown rendering and a phone-width viewport. The Markdown security fixture is local to this browser test.

Clear unrelated questions get a short redirect before any MCP connection. Ambiguous topics use the Gemini scope instruction. General nutrition and meal planning are in scope. Saved constraints are applied without a routine recap. A direct conflict still merits an explanation. The menu preview follows backend result order and displays at most four dishes. View full menu refetches that restaurant with current profile checks. Output allows basic Markdown formatting only. User text remains plain text.

For an isolated final benchmark in backend set FINAL_UX=1, EVAL_LIMIT=29 and PORT=3196 before node eval.mjs. Existing completed IDs in ux-evaluation.json are skipped. Use node eval.mjs --score to recompute without live calls. Keep a copy of the saved report before intentionally retrying specific IDs. A fresh full run requires moving the report aside first.

### Final UX run

[All 29 first attempts](ux-evaluation.json) used real Gemini 3.1 Flash Lite with isolated Atlas users on the same build. The runner resumed after provider errors without overwriting completed cases. 20/29 passed (68.97%). 23 answers, 38 tool calls (1.31 per case), 13.56 seconds average including setup and audit. Recorded 66,610 input and 2,823 output tokens cost an estimated USD 0.020887, excluding unreported provider usage. No orders and no automated constraint flags. IDs 9, 16 and 29 missed the match criterion. IDs 10, 14, 17 and 23 hit the model deadline. IDs 24 and 28 received HTTP 503 high demand. These six remain failures. No rate-limit response was observed.
