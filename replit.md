# Offline Distance Matrix (OSM)

An offline, Google-Maps-free distance/duration matrix API for a delivery platform, powered by locally cached OpenStreetMap road network data for Saint Vincent and the Grenadines.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — API contract, including the `routing` endpoints
- `artifacts/api-server/src/data/svg-road-network.json` — pre-fetched, compact OSM road network for Saint Vincent & the Grenadines (nodes/edges as flat arrays, ~3.5MB)
- `artifacts/api-server/src/lib/osm/graph.ts` — loads the network, builds a per-mode (driving/cycling/walking) adjacency graph with access rules and speed profiles
- `artifacts/api-server/src/lib/osm/dijkstra.ts` — multi-target shortest-path search used to build the matrix
- `artifacts/api-server/src/lib/osm/traffic.ts` — static time-of-day/day-of-week traffic heuristic (rush hour + urban vs rural), applied to driving/cycling durations
- `artifacts/api-server/src/lib/osm/learnedTraffic.ts` — blends real trip-sample data into the static heuristic once enough samples exist for a time/area bucket
- `artifacts/api-server/src/lib/osm/ferryRoutes.ts` — hardcoded inter-island ferry legs (approximate durations) wired into each mode's graph so island-hopping trips resolve instead of returning `no_route`
- `artifacts/api-server/src/lib/osm/geocode.ts` + `src/data/svg-places.json` — offline place-name search (~2,500 named OSM points) for turning a place name into coordinates
- `artifacts/api-server/src/routes/routing.ts` — `GET /api/routing/coverage`, `POST /api/routing/distance-matrix`, `POST /api/routing/directions`, `GET /api/routing/geocode`, `POST/GET /api/routing/trip-samples`
- `lib/db/src/schema/tripSamples.ts` — stores completed real-world trip times (rides/food/package deliveries), including the engine's original estimate, to train the learned traffic correction
- `scripts/osm-routing-data/fetch-svg-data.mjs` — committed pipeline to regenerate both data files from Overpass/Nominatim when the road network needs refreshing
- `lib/db/src/schema/businesses.ts` — merchant directory table (`businesses`): bulk-seeded from OSM (`source="osm"`) plus rows added directly by merchants signing up (`source="merchant_registered"`)
- `artifacts/api-server/src/routes/businesses.ts` — `GET/POST /api/businesses`, `PATCH /api/businesses/:id`: search (name/category/proximity), merchant self-registration, and edits/verification
- `scripts/osm-routing-data/fetch-businesses.mjs` + `scripts/src/osm-routing-data/seed-businesses.ts` — one-time/periodic pipeline: fetch business POIs (shops/amenities/offices/crafts/lodging) from Overpass, review the JSON, then upsert into `businesses` (matches by OSM id, never touches merchant-registered rows)

## Architecture decisions

- Road network data is fetched once (via the Overpass API against OpenStreetMap) and committed as a static JSON asset — the server never calls out to the network at request time, so the matrix is fully offline/self-hosted.
- Coordinates -> compact arrays (not objects) in `svg-road-network.json` to keep the file small; `highwayTypes`/`flagBits` are lookup tables referenced by index/bitmask.
- Each travel mode gets a separate adjacency graph (built once at server startup) because access rules (oneway, foot/bicycle/motor_vehicle tags) and speed profiles differ per mode.
- Coordinates are "snapped" to the nearest network node (brute-force haversine, capped at 3km) before routing; points outside that radius return `point_too_far_from_road` instead of a route.
- Traffic is modeled with a static time-of-day/day-of-week heuristic (rush-hour windows, urban core vs rural multipliers) instead of a live feed, to keep the service fully offline. `trip_samples` stores real completed trip times so this can later be replaced/corrected with a learned model without changing the API contract.
- The learned correction (`learnedTraffic.ts`) refreshes from the database on a timer (every 10 min), not per-request, and only overrides the static heuristic once a time/area bucket has enough samples (blends in gradually, fully trusted at 50+ samples in the last 90 days).
- Islands in the Grenadines have no road connection to each other in OSM, so a small hardcoded set of ferry legs (approximate real-world crossing times, not a live schedule) is layered onto the graph as virtual edges so island-hopping trips resolve instead of `no_route`.
- The Nominatim bounding box for "Saint Vincent and the Grenadines" also includes Grenada's Carriacou/Petite Martinique (they're geographically close); the road/ferry data for those isn't linked into the SVG ferry network on purpose, since they're a different country's territory.
- Geocoding is a simple offline substring/prefix search over ~2,500 named OSM points, not a structured address parser — good for place/landmark names, not house-number addresses.

## Product

- A REST API that computes driving, cycling, and walking distance/duration matrices between any origins and destinations within Saint Vincent and the Grenadines, without depending on Google Maps or any live internet connection.
- `GET /api/routing/coverage` reports the covered region, network size, and the inter-island ferry legs available.
- `POST /api/routing/distance-matrix` takes `origins`, `destinations`, a `mode`, and optional `departureTime`; returns a full matrix of `{status, distanceMeters, durationSeconds, durationSecondsNoTraffic, viaFerry}` per pair (mirrors the shape of Google's Distance Matrix API for easy swap-in).
- `POST /api/routing/directions` returns one full route (geometry + turn-by-turn steps) between an origin and destination, for showing a driver/courier the actual path instead of just totals.
- `GET /api/routing/geocode?query=...` does an offline place-name lookup (landmarks, named roads, businesses) to turn a typed place name into coordinates.
- `POST /api/routing/trip-samples` lets the platform report a completed ride/food/package trip's actual travel time; `GET /api/routing/trip-samples` lists them. These feed the learned traffic correction over time.
- `GET /api/businesses` (search by name/category/proximity), `POST /api/businesses` (merchant self-registration), `PATCH /api/businesses/:id` (edit/verify/deactivate) — a merchant directory for food/package delivery, seeded from ~990 OSM-tagged businesses and meant to be extended as real merchants sign up.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- To recover the raw OSM data if it ever needs to be regenerated: fetch Overpass with `wget`/Node `fetch`, not `curl` — this environment's `curl` gets a 406 from `overpass-api.de` (TLS fingerprint issue), while `wget` and Node work fine.
- The road network only covers Saint Vincent and the Grenadines (bounding box roughly 12.40–13.58°N, -61.66– -60.91°E). Requests for coordinates outside this box will return `point_too_far_from_road`.
- OSM business data is incomplete by nature (~990 named/tagged businesses found; not every real shop is mapped, and phone/address/hours are only populated for a minority). Treat it as a seed, not a source of truth — `verified` and `source="merchant_registered"` exist so real merchant-submitted data can supersede it.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
