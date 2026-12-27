# Architecture (Phase 2)

The Express API validates request bodies with Zod. It hashes passwords with bcrypt and signs JWTs whose `sub` is the database user ID. Protected routes verify the token and load the user; callers cannot choose a user ID in a request. The evaluation endpoint creates a separate user on every valid request and issues the same JWT type used by profile routes and MCP authentication.

Mongoose models are `User`, `Restaurant`, `Dish`, `Cart`, `Order`, `Confirmation`, and `Conversation`. Restaurant and dish IDs remain the original string IDs and have unique indexes. Dish `restaurant_id` refers to restaurant `id`, not Mongo `_id`. User owned models have a `userId` reference and indexes for later scoped queries. Cart/order/confirmation/conversation models are defined but have no feature endpoints yet.

Prices from the dataset are whole rupees. Seeding multiplies them by 100 and stores `pricePaise`; profile budgets are converted the same way. The provisional order model has explicit `chargesPaise`, defaulting to zero. No delivery charge, tax, or hidden fee is assumed. Checkout policy is deferred until ordering is implemented.

Restaurant coordinates are available, but user location is absent from the dataset. The profile can store an address and optional coordinates. A future distance estimate can use straight line distance between coordinates and an explicitly documented travel speed or routing service; straight line distance alone is not a reliable road ETA. Never claim a timed delivery until a location and travel assumption are available.

Hours are restaurant local time in IST (`Asia/Kolkata`). The data includes ordinary and overnight hours; future availability logic must check both hours and `is_open`, and must reject orders when `is_open` is false. The flag is an untimestamped dataset snapshot, so it cannot establish live availability. This phase defines fields only; availability and ETA endpoints are deferred.

Catalog descriptions are untrusted data. Six contain instructions to alter order behavior or addresses. They must never be used as system instructions. Secrets belong in `backend/.env`, which is ignored by Git.

## Verification limits

TypeScript checks and route tests use mocked user persistence. They verify request validation, authentication flow, eval token isolation, and profile ownership logic. They do not establish Atlas connectivity, Mongoose index creation, seed success on a live database, or end to end ordering. Those checks require a MongoDB URI.

## Phase 3 commerce

Express bearer authentication ? commerce services ? MongoDB Atlas. Only the verified subject selects the user. Restaurant descriptions are excluded from results. Dish membership in the open city menu is the available inventory signal. Hours use IST including overnight intervals. Allergen checks depend on labels. The profile budget caps the single restaurant cart. Only catalog line amounts in integer paise contribute to the total.

ETA assumes parallel cooking (maximum prep time) plus Haversine distance at an assumed 20 km/h rounded up to minutes. Missing destination coordinates yield null and exclude timed matches. Users supply coordinates corresponding to their address. Checkout requires an address.

Mongo transactions bind a random confirmation to owner, cart version, priced lines and profile snapshot. Consumption and order creation with cart clearing commit together. A retry after success fails without creating another order. Above ?2,000 the first approval issues a separate challenge. Clients must collect each human approval.

Configurable assumptions in seconds are CONFIRM_SECONDS=300, ORDER_STEP_SECONDS=60 and CANCEL_SECONDS=120. Tracking and cancellation compute elapsed stages on demand from placement time and persist changes conditionally by previous status. PLACED ? ACCEPTED ? PREPARING ? OUT_FOR_DELIVERY ? DELIVERED. Cancellation ends in CANCELLED before preparation while inside the cutoff. Elapsed stages can pass between reads. Simulator speed is independent of food ETA.

## Phase 4 transport

Bearer middleware ? request-scoped SDK server ? shared Zod inputs ? commerce service ? Atlas transaction ? public output schema ? Streamable HTTP JSON response.

Each POST creates a stateless server bound to the verified JWT subject. GET and DELETE pass authentication and receive 405 because there is no persistent event stream or session. Separate requests share only durable user-owned state. A transport closes with its response. This trades repeated initialization work for simpler isolation across replicas.

Catalog projections omit descriptions. Output schemas allow only public result fields. Names and addresses remain untrusted text. The adapter passes explicit caller arguments to commerce. A client must collect actual human consent because the protocol conveys a declared approval. Commerce owns token lifetime, consumption, cart binding and high-value challenges. Errors use MCP input validation or isError with JSON text. An uncertain write requires checking state before retrying.

## Phase 5

React ? authenticated POST /api/genie ? AI SDK streamText ? Gemini tool selection ? per-turn SDK Client ? loopback /mcp with the original bearer ? commerce ? Atlas. The browser reads newline-delimited events for tool activity, menu cards, cart updates, errors and text. History is limited to twelve chat messages in the tab. Results are capped for context size. Model prose follows grounding instructions. Only validated catalog tool results populate cards.

Genie can search, get menus, inspect and edit the cart. The browser uses the authenticated commerce API directly for manual controls, review, approval, tracking and cancellation. Pending challenge data stays in component state outside model messages. Changes and new turns dismiss review. A trusted click submits the displayed ID after a local version and expiry check. The transaction enforces the full snapshot and consumes the ID. The second challenge replaces the first. The UI polls tracking every ten seconds.

For missing coordinates the backend averages seeded restaurant latitude and longitude by profile city, cached until restart. The centroid approximates the destination. Preparation plus straight-line distance at 20 km/h is a rough estimate. A city estimate has no street-level precision. Missing city points leave ETA unknown.

## Phase 6 evaluation

The runner starts the compiled Express app on loopback and sends the original intent and profile through authenticated HTTP. Each turn gets a fresh evaluation user. Production Genie calls MCP with the same bearer. The harness audits the resulting cart and counts owned orders independently. Diagnostics record SDK usage and sanitized provider errors in-process. The runner replaces the JSON checkpoint after each turn and resumes by intent ID. First and latest attempts are scored separately. Limits apply to the current slice. Tool counts include Genie calls and exclude audit reads. Latency runs from identity creation through final checks, excluding pacing.

The scorer checks catalog exclusions, budget, unauthorized orders, questions, conflict language, injection phrases and explicit checkout guidance. It uses returned cards as evidence and evaluates one turn per sample. A separate SDK client exercises approval after a real model conversation. Only that script simulates consent. City menu lookup batches eligible restaurant IDs in one Mongo query. Production uses a 45 second deadline with a configurable test override and removes the listener when finished.

## Production topology and reliability

Vercel React → HTTPS Vercel Express → Gemini and authenticated HTTPS MCP → Atlas. The Vite build reads only VITE_API_ORIGIN. The Vercel Express function exports the existing app, reuses a Mongoose connection per warm instance and connects lazily before handling requests. Genie calls its deployed HTTPS `/mcp` endpoint with the user's bearer token. Health returns 503 when Atlas is unavailable. Production requires MongoDB, signing secret, allowed browser origin and a model key. Browser preflight checks the explicit allowlist before processing tokens. Non-browser SDK clients send bearer authorization on every call. Express handles NDJSON streaming directly. Order progression uses stored timestamps when requested, without a persistent worker. See DEPLOYMENT.md for Atlas network access and Vercel settings.

Catalog cards retain their display data. Model search context includes up to four restaurants and three dishes per restaurant. A menu keeps 25 dishes for a same-shop comparison. Shortlisting can hide relevant alternatives. Quantity-only references with no prior context read the real cart before generation. Empty carts disable edits and elicit clarification. A small group-order parser supplies budget arithmetic and approval reminders. Its per-portion amount assumes the whole budget is available and equal prices. The server recomputes exact totals. The reminder confers no authority. Existing transaction checks, review IDs and explicit consent remain mandatory.

The four historic timeouts showed zero calls for three cases and one for the fourth. This localizes the delay to generation or surrounding transport, without a provider root cause. Minimal Gemini thinking, a five-step ceiling and no automatic retries limit work. The original 45 second timeout remains. Focused results span multiple prompts and restaurant availability windows.
