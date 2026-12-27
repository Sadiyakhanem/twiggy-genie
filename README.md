# Twiggy Genie

**Less scrolling. More conversation. Smarter food ordering.**

Built for India AI Open — Round 2
EXPLORE TWIGGY GENIE : https://twiggy-geniee-eight.vercel.app/
## Submission demo and public MCP

The [local browser walkthrough](./docs/demo/01-try-demo.png) uses **Try Demo** with a fresh isolated profile, the configured Gemini model and the seeded Atlas database. Food orders and delivery updates are simulated; no real payment is collected. The screenshots were captured on 27 December 2026 in Mumbai, where restaurants were open at capture time:

1. [Try Demo without personal credentials](./docs/demo/01-try-demo.png)
2. [Gemini food discovery and live menu cards](./docs/demo/02-gemini-discovery.png)
3. [Cart update](./docs/demo/03-cart-update.png)
4. [Explicit human order confirmation](./docs/demo/04-human-confirmation.png)
5. [Simulated order tracking after placement](./docs/demo/05-simulated-tracking.png)

![Gemini food discovery in the local browser](./docs/demo/02-gemini-discovery.png)

**Production MCP endpoint:** `https://twiggy-genie-backend-bay.vercel.app/mcp` (Streamable HTTP, authenticated with a per-user bearer token). Create a fresh evaluation user and token with:

```bash
curl -X POST https://twiggy-genie-backend-bay.vercel.app/api/eval/token \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":[],"city":"Mumbai","budget":500}'
```

Use the returned `token` as `Authorization: Bearer <token>` in your MCP client. The endpoint exposes `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order` and `cancel_order`. For checkout through an evaluation token, set a simulated address with authenticated `PATCH /api/profile`; Try Demo does this automatically. A fresh production MCP client independently completed discovery, search, cart, preview, confirmed placement, tracking and cancellation on 27 December 2026.

## 01. Problem Statement

Food-ordering platforms offer thousands of choices, but finding the right meal still requires significant manual effort.

Consider a customer who wants something spicy, vegetarian, under ₹300, and without peanuts.

They must navigate restaurants, apply filters, compare prices, check ingredients and manage their cart manually.

For customers with allergies, dietary restrictions or limited budgets, this process becomes even more challenging.

The problem is not the availability of food. It is the friction involved in finding food that meets multiple personal requirements.

## 02. Our Solution

Twiggy Genie transforms food ordering into a natural conversation.

Instead of navigating multiple menus, customers simply describe what they want.

> "Find me something spicy and vegetarian under ₹300, without peanuts."

Genie searches available restaurants, considers saved preferences, recommends suitable dishes and helps customers manage their orders.

The conversation can continue naturally:

- "Make it two."
- "Swap it for something less spicy."
- "Find a cheaper alternative."
- "Track my order."

From discovery to delivery tracking, Genie simplifies the ordering experience while keeping the customer in control.

## 03. Market Gap

Traditional food-ordering interfaces primarily rely on keyword searches, predefined filters and manual navigation.

Twiggy Genie addresses the gap between these structured interfaces and the way people naturally express their needs.

| Traditional ordering | Twiggy Genie |
|---|---|
| Manual restaurant discovery | Intent-based food discovery |
| Multiple predefined filters | Natural-language requirements |
| Repeated preference selection | Persistent food preferences |
| Manual budget management | Budget-aware recommendations |
| Screen-based navigation | Conversational order management |
| Platform-specific interface | MCP-enabled AI interoperability |

## 04. Unique Selling Proposition (USP)

**Conversational commerce that combines personalization, system-enforced safety and AI interoperability.**

Twiggy Genie differentiates itself through four core capabilities:

**Action-oriented AI**

Genie doesn't just recommend meals. It interacts with the commerce system to search menus, update carts, prepare orders and track deliveries.

**Personalization by default**

Dietary preferences, allergens, location and budget are remembered and applied automatically, reducing repetitive interactions.

**Safety beyond AI instructions**

Dietary restrictions, recorded allergens, pricing and budgets are validated by the backend rather than relying solely on the AI's judgment.

**Commerce beyond a single interface**

Through authenticated MCP tools, compatible external AI assistants can access the same commerce capabilities as the Genie web application.

Together, these capabilities make Twiggy Genie more than a recommendation chatbot — it is an AI-enabled commerce system.

## 05. System Architecture

Twiggy Genie separates conversational intelligence from commerce execution, ensuring that important ordering decisions remain governed by application-level rules.

```mermaid
flowchart TD
    U[Customer] --> F[React Web Application]
    F --> G[Genie AI Assistant]
    G <--> L[Gemini AI Model]
    G --> M[Authenticated MCP Server]
    E[External AI Assistants] --> M
    M --> C[Commerce Engine]
    C --> S[Safety and Validation Layer]
    S <--> D[(MongoDB Atlas)]
    C --> O[Order Lifecycle Simulator]
    O --> D
    G --> F
```

### Safe Ordering Workflow

The AI assists with decisions, but the customer authorizes every purchase.

```mermaid
flowchart TD
    A[Customer Request] --> B[Understand Intent]
    B --> C[Search and Filter Meals]
    C --> D[Recommend Suitable Dishes]
    D --> E[Manage Cart]
    E --> F[Preview Order]
    F --> G{Customer Approves?}
    G -->|No| H[Keep Order Unplaced]
    G -->|Yes| I{Above ₹2,000?}
    I -->|Yes| J[Additional Confirmation]
    J --> K{Approved?}
    K -->|No| H
    K -->|Yes| L[Place Order]
    I -->|No| L
    L --> M[Track Delivery]
```

Detailed architecture and design decisions are available in [ARCHITECTURE.md](./ARCHITECTURE.md).

## 06. Key Features

- Natural-language food discovery and ordering.
- Persistent dietary, allergen and budget preferences.
- Multi-turn conversations and contextual cart updates.
- Restaurant availability and estimated delivery times.
- Streaming AI responses and visible tool activity.
- Explicit checkout confirmation and high-value purchase protection.
- Simulated delivery tracking and cancellation.
- Authenticated MCP integration.
- Responsive web interface.
- Protection against malicious instructions embedded in restaurant data.

### Dataset Coverage

| Restaurants | Dishes | Cities | MCP Tools |
|---|---|---|---|
| 120 | 3,000 | 6 | 8 |

## 07. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Node.js, Express, TypeScript |
| Database | MongoDB Atlas |
| AI Model | Gemini 3.1 Flash Lite |
| AI Integration | Vercel AI SDK |
| Interoperability | Model Context Protocol |
| Authentication | JWT, bcrypt |
| Streaming | Server-Sent Events |
| Testing | Vitest, Supertest, Chrome |

## 08. MCP Integration

Twiggy Genie exposes eight authenticated commerce tools through Streamable HTTP.

Both Genie and compatible external MCP clients interact with the same commerce backend.

| MCP Tool | Purpose |
|---|---|
| `search_restaurants` | Discover restaurants and suitable dishes |
| `get_menu` | Retrieve restaurant menus |
| `add_to_cart` | Manage cart items |
| `view_cart` | Retrieve cart contents and pricing |
| `preview_order` | Review an order before purchase |
| `place_order` | Execute an authorized purchase |
| `track_order` | Retrieve delivery status |
| `cancel_order` | Cancel an eligible order |

**Local endpoint:** `http://localhost:3000/mcp`

**Transport:** Streamable HTTP

**Authentication:** Bearer token

Evaluation tokens can be generated using `POST /api/eval/token`.

```json
{
  "diet": "veg",
  "allergens": ["peanut"],
  "city": "Bengaluru",
  "budget": 500
}
```

Use the returned token in the MCP client's Authorization header.

Order placement requires a valid, single-use confirmation ID and explicit customer approval.

## 09. Getting Started

### Prerequisites

- Node.js 24
- MongoDB Atlas
- Google Gemini API key

### Clone the Repository

```bash
git clone https://github.com/Sadiyakhanem/twiggy-genie.git
cd twiggy-genie
```

### Start the Backend

```bash
cd backend
npm ci
```

Create a `.env` file using `.env.example` and configure the required credentials.

```bash
npm run seed
npm run dev
```

### Start the Frontend

In a separate terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`.

Create an account, configure your preferences and delivery address, and start ordering with Genie.

### Try These Prompts

- "Find spicy vegetarian food under ₹300 without peanuts."
- "Make it two."
- "Swap it for something less spicy."
- "Show my order summary."
- "Track my order."

## 10. Evaluation and Testing

The system was evaluated against 29 official sample intents using real Gemini responses, authenticated MCP tools and MongoDB Atlas.

### Latest Full Benchmark

| Metric | Result |
|---|---|
| Intents evaluated | 29 |
| Successful intents | 20/29 |
| Task success rate | 69.0% |
| Automated constraint violations detected | 0 |
| Average tool calls | 1.31 |
| Average latency | 13.56 seconds |
| Estimated reported AI usage cost | $0.0209 |

Earlier revisions and targeted retries demonstrated successful outcomes for 28 of the 29 intents. This is a combined historical result, not a single-run benchmark score.

Failures included model timeouts, provider unavailability and unsuccessful food matches. All recorded failures are retained for transparency.

### Engineering Verification

32 automated regression tests passed at the latest reported UX checkpoint, covering functionality such as:

- Dietary, allergen and budget enforcement.
- Concurrent and duplicate order protection.
- Expired confirmation rejection.
- User data isolation.
- Cart replacement and quantity updates.
- Prompt-injection resistance.

Browser-based testing also verified conversational ordering, menu browsing, checkout and mobile responsiveness.

Run the checks from the respective backend and frontend directories:

```bash
npm test
npm run check
npm run build
```

### Evaluation Reports

- [Final benchmark](./ux-evaluation.json)
- [Historical evaluation](./evaluation.json)
- [Reliability improvements](./phase7.json)
- [Deployment and verification guide](./DEPLOYMENT.md)

## Project Scope

Twiggy Genie operates on the supplied hackathon dataset. Orders and deliveries are simulated; no real payments are processed.

Each order belongs to one restaurant. Switching restaurants requires explicit cart replacement approval.

Allergen validation depends on recorded dataset information and cannot guarantee protection against unlisted ingredients or cross-contamination.

## AI Usage

AI-assisted development was used for implementation, debugging, testing and documentation. Implementations were reviewed through manual testing, automated regression checks and recorded evaluations.

## Developer

**Sadiya Khanem**

[GitHub](https://github.com/Sadiyakhanem)

Built for India AI Open — Round 2

---

**Twiggy Genie — Tell us what you're craving. We'll help you find it.**
