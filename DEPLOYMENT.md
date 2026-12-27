# Vercel deployment

The repository contains two Vercel projects. Import the same GitHub repository twice. Do not select Render.

## 1. Atlas network access

Vercel's ordinary function egress addresses are dynamic. Atlas must allow the backend's outbound traffic. On Vercel Pro or Enterprise, enable Static IPs for the backend project and allowlist every displayed outbound address in Atlas. On Hobby, Vercel provides no fixed outbound range. A temporary Atlas `0.0.0.0/0` access entry allows connectivity but exposes the database port to the internet; use a strong database user credential with only the required database privileges and remove the broad entry when a fixed egress solution is available. This choice must be made in the Atlas and Vercel accounts. Keep the existing seeded database and its URI.

## 2. Backend project

In Vercel, **Add New → Project → Import** `Sadiyakhanem/twiggy-genie`. Set Root Directory to `backend`. Use the detected Express framework and Node.js runtime. `src/app.ts` exports the Express app; `backend/vercel.json` gives its function a 120-second ceiling. Enable Fluid Compute and access to System Environment Variables. Keep deployment protection off for the public production URL so external judges can connect to `/mcp`.

Add these Vercel **Production** environment variables (copy secret values securely from the local backend configuration; never commit them):

| Variable | Value |
|---|---|
| `MONGODB_URI` | Existing Atlas URI |
| `JWT_SECRET` | Strong random value, at least 32 characters |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Gemini API key |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` |
| `GENIE_TIMEOUT_MS` | `45000` |
| `FRONTEND_ORIGIN` | Production frontend URL, exact HTTPS origin |
| `BACKEND_ORIGIN` | Production backend URL, exact HTTPS origin |
| `NODE_ENV` | `production` |

Vercel supplies `VERCEL=1` and `VERCEL_URL` when System Environment Variables are enabled. Genie connects to the deployed `/mcp` endpoint with the user's bearer token. The same per-user tools and confirmation rules apply. If the final project URLs are unknown at first deploy, deploy once, set `BACKEND_ORIGIN` and `FRONTEND_ORIGIN`, then redeploy the backend. Keep the JWT secret stable across redeploys.

Check `https://BACKEND.vercel.app/api/health` for HTTP 200 and `database: connected`. A 503 means Atlas is inaccessible. Check the actual production domain because deployment preview URLs can differ. Generate a token using `POST /api/eval/token`; an authenticated MCP client connects to `https://BACKEND.vercel.app/mcp` with `Authorization: Bearer TOKEN`.

## 3. Frontend project

Import the same GitHub repository into a second Vercel project. Set Root Directory to `frontend`, Framework Preset to Vite, Build Command to `npm run build`, and Output Directory to `dist`. Set `VITE_API_ORIGIN` to the exact production backend HTTPS origin. Redeploy after setting it because Vite embeds this value at build time.

Set `FRONTEND_ORIGIN` on the backend to the final frontend HTTPS origin and redeploy the backend. Open the frontend in a fresh browser session and check signup, login, menu, Genie streaming, cart, preview, both approval steps when required, order tracking, and cancellation. Run `node smoke.mjs --chat` from `backend` with `API_ORIGIN` and `FRONTEND_ORIGIN` pointing to the public URLs.

## Serverless behavior and limits

- The Express app creates one shared Mongoose connection promise per warm function instance. It reconnects after a failed attempt. Atlas transactions require the existing replica set.
- MCP is stateless Streamable HTTP. Every request validates the bearer token; no process-local MCP session is required. The Genie client invokes the public backend URL because loopback does not reach another Vercel invocation.
- Genie sends newline-delimited JSON as it streams. Vercel supports streamed function responses; verify actual chunk arrival at the public URL. The application turn deadline is 45 seconds, below the configured 120-second function ceiling.
- Order lifecycle advances from stored creation time when an order is tracked or cancelled. It does not depend on an always-running worker.
- Vercel function instances are temporary. No request may depend on local files, process memory, or timers surviving after the response. Current cart, confirmation and order state are in Atlas.
- Production CORS requires the exact `FRONTEND_ORIGIN`. Direct server-to-server MCP calls without an Origin header remain authenticated by bearer token.

Do not report public deployment or live MCP verification as successful until those URLs have been tested.
