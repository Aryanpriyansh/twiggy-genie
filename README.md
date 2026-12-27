# Twiggy Genie

Twiggy Genie is a React food assistant backed by an Express/MongoDB commerce API and an authenticated MCP server. The supplied dataset is kept under `data/twiggy_genie_v1` and seeded without replacing its restaurant or dish records.

## Local setup

Requirements: Node.js 20 or newer and a local MongoDB service.

1. Copy `server/.env.example` to `server/.env`. Set a random `JWT_SECRET` of at least 32 bytes and your own `GEMINI_API_KEY`. Copy `client/.env.example` to `client/.env` and set `VITE_API_BASE_URL` if the API is not at `http://localhost:3001`.
2. Seed the database: `cd server && npm install && npm run seed`.
3. Start the API: `cd server && npm start` (port 3001).
4. In a second terminal, start the web client: `cd client && npm install && npm run dev` (port 5173).

The `/genie` page supports account sign-up, login, and profile editing, plus an evaluation-token demo. Chat calls use the same MCP server as external clients.

For production, set `CORS_ORIGINS` in `server/.env` to a comma-separated list of exact trusted web origins, including scheme and port when applicable (for example, `https://genie.example.com`). Origins outside this list are rejected for both API and MCP browser requests. Local development permits localhost origins.

## API and MCP

- Health: `GET /health`
- Evaluation token: `POST /api/eval/token`
- Authenticated Genie stream: `POST /api/genie/chat`
- Authenticated preview approval and checkout: `POST /api/genie/approve` (calls MCP `place_order` directly after the user confirms)
- Authenticated order history: `GET /api/orders` (returns the signed-in user's latest 50 orders)
- MCP Streamable HTTP: `POST /mcp`

Example test token request:

```sh
curl -X POST http://localhost:3001/api/eval/token \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
```

Use the returned token as `Authorization: Bearer <token>` for the MCP endpoint. MCP tools are `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`. `place_order` requires the still-valid confirmation ID returned by `preview_order`; totals above ₹2,000 also require `additional_approval: true`. In Genie, approval is collected separately in the UI and scoped to that exact preview.

For MCP Inspector, run `npx @modelcontextprotocol/inspector`, set the transport URL to `http://localhost:3001/mcp`, and configure the bearer token in the Inspector's authorization headers. The server is stateless Streamable HTTP and accepts standard MCP clients without custom approval headers.

## Orders and safety

Orders progress automatically through `placed → accepted → preparing → out_for_delivery → delivered` using the local status simulator. `GET /api/orders` lists the authenticated user's recent orders, and `GET /api/orders/:orderId/stream` streams each order's status events. Genie follows every active order simultaneously and keeps delivered and cancelled orders in the history panel. Cart and order reads/writes are scoped to the authenticated user. Backend checks enforce dietary restrictions, normalized allergen aliases, closed-restaurant status, profile budget, preview expiry and single use, and high-value approval.

Restaurant search supports city, cuisine, text, open status, diet, allergens, price, rating, and maximum delivery ETA. ETA is preparation time plus estimated travel at 30 km/h. Results identify whether the estimate used profile coordinates or a city-center fallback; ETA and distance are null when either endpoint lacks coordinates. Maximum-ETA searches omit results without a verifiable estimate.

## Checks and evaluation

```sh
cd server
npm test
npm run evaluate -- --count 25
```

The evaluator uses the actual 40-record intent schema and calls the live Genie streaming endpoint. It records attempted and successful tool calls, latency, explicit checks, provider versus task failures, and persisted orders for each fresh test user. Missing evidence fails the relevant check. Token use and estimated cost are reported only when provider usage evidence exists; no zero-cost value is inferred.

Evaluation output files are generated locally and are not included in this runnable package. To create a fresh report, run `npm run evaluate -- --count 25` from the `server` folder after starting the API and configuring Gemini.

## Project map

- `client/src`: landing page and Genie chat UI.
- `server/src`: auth, commerce controllers, models, MCP server, chat agent, and order simulator.
- `server/tests`: guardrail and MCP contract tests plus MongoDB-backed auth, isolation, checkout, and lifecycle tests.
- `server/scripts`: dataset seeding and end-to-end intent evaluation.
- `data/twiggy_genie_v1`: challenge-provided JSON and CSV files.
- `ARCHITECTURE.md`: request and data flow.
- `ORIGINALITY.md`: implementation and dependency attribution.
