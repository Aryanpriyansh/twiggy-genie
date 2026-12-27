# Architecture

```text
React/Vite client
  ├─ POST /api/eval/token → per-user JWT
  └─ POST /api/genie/chat (Bearer JWT, SSE)
       └─ Vercel AI SDK → Gemini → authenticated Streamable HTTP MCP client
                                      └─ POST /mcp → eight commerce tools
                                                       └─ Express controllers → Mongoose → MongoDB
```

The client holds the current conversation and bearer token. The server validates chat input, derives user profile and recent-order context from MongoDB, and invokes the same MCP endpoint exposed to external clients. The model never receives a direct database interface.

Cart writes validate ownership, dietary category, normalized allergen aliases, restaurant open state, quantity and profile budget. Order preview snapshots cart revision and prices. Placement revalidates that snapshot, checks ownership, expiry, use and high-value approval, then locks the cart revision and relies on unique order indexes to prevent duplicate placement. Genie separately gates the MCP `place_order` tool on a client approval bound to the exact confirmation ID.

The order simulator advances one lifecycle stage per interval and writes an `OrderStatusEvent`. Owners can receive status updates through an authenticated polling-backed SSE stream.

Restaurant search filters dataset-backed cuisine, rating, dietary suitability, allergens and price. ETA combines dish preparation time with a distance estimate at 30 km/h. User coordinates are preferred; city-center coordinates provide a documented estimate when a delivery point was not provided.
