# Offline Distance Matrix (OSM)

An offline, Google-Maps-free distance/duration matrix API for a delivery platform, powered by locally cached OpenStreetMap road network data across multiple Caribbean territories (launched one at a time). Currently covers Saint Vincent & the Grenadines and Barbados.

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
- `artifacts/api-server/src/lib/osm/territories.ts` — registry of every covered territory (slug -> name/road network/ferry legs); the single place to wire in a newly launched territory
- `artifacts/api-server/src/data/territories/<slug>/road-network.json` — pre-fetched, compact OSM road network per territory (nodes/edges as flat arrays)
- `artifacts/api-server/src/data/territories/<slug>/places.json` — pre-fetched named OSM points per territory, for geocoding
- `artifacts/api-server/src/lib/osm/graph.ts` — loads each territory's network, builds a per-`(territory, mode)` adjacency graph with access rules and speed profiles; also resolves which territory a coordinate belongs to
- `artifacts/api-server/src/lib/osm/dijkstra.ts` — multi-target shortest-path search used to build the matrix
- `artifacts/api-server/src/lib/osm/traffic.ts` — static time-of-day/day-of-week traffic heuristic (rush hour + urban vs rural), applied to driving/cycling durations
- `artifacts/api-server/src/lib/osm/learnedTraffic.ts` — blends real trip-sample data into the static heuristic once enough samples exist for a time/area bucket
- `artifacts/api-server/src/lib/osm/ferryRoutes.ts` — hardcoded inter-island ferry legs per territory (approximate durations) wired into each mode's graph so island-hopping trips resolve instead of returning `no_route`; territories without inter-island crossings (e.g. Barbados) have an empty list
- `artifacts/api-server/src/lib/osm/geocode.ts` — offline place-name search merged across every registered territory's `places.json`, each result tagged with its `territory`
- `artifacts/api-server/src/routes/routing.ts` — `GET /api/routing/coverage`, `POST /api/routing/distance-matrix`, `POST /api/routing/directions`, `GET /api/routing/geocode`, `POST/GET /api/routing/trip-samples`
- `lib/db/src/schema/tripSamples.ts` — stores completed real-world trip times (rides/food/package deliveries), including the engine's original estimate, to train the learned traffic correction
- `scripts/osm-routing-data/fetch-territory-data.mjs "<Region Name>" <slug>` — committed pipeline to (re)generate a territory's road-network/places JSON from Overpass/Nominatim
- `lib/db/src/schema/businesses.ts` — merchant directory table (`businesses`), tagged with a `territory` column: bulk-seeded from OSM (`source="osm"`) plus rows added directly by merchants signing up (`source="merchant_registered"`)
- `artifacts/api-server/src/routes/businesses.ts` — `GET/POST /api/businesses`, `PATCH /api/businesses/:id`: search (name/category/proximity/territory), merchant self-registration (territory auto-derived from lat/lng, rejected if outside all covered territories), and edits/verification
- `scripts/osm-routing-data/fetch-territory-businesses.mjs "<Region Name>" <slug>` + `scripts/src/osm-routing-data/seed-businesses.ts <slug>` — one-time/periodic pipeline: fetch business POIs (shops/amenities/offices/crafts/lodging) from Overpass, review the JSON, then upsert into `businesses` (matches by OSM id, never touches merchant-registered rows)

## Architecture decisions

- Multi-territory is opt-in, not "all Caribbean territories up front": every registered territory's full road network is warmed into memory at server startup (per mode), so only territories the platform has actually launched in belong in `territories.ts`. Add one at a time as the business expands.
- Road network/places data per territory is fetched once (via the Overpass API against OpenStreetMap) and committed as static JSON assets under `src/data/territories/<slug>/`, imported statically into `territories.ts` (not loaded dynamically at runtime) — simple, typesafe, and bundles cleanly with esbuild.
- Coordinates -> compact arrays (not objects) in each `road-network.json` to keep the file small; `highwayTypes`/`flagBits` are lookup tables referenced by index/bitmask.
- Road-network node IDs are **not globally unique** — each territory has its own 0-based ID space. Any code juggling node IDs across territories (e.g. distance-matrix) must resolve each point's territory first and never mix node IDs from different territories' graphs.
- Each `(territory, mode)` pair gets a separate adjacency graph (built once at server startup, cached by `"territory:mode"` key) because access rules (oneway, foot/bicycle/motor_vehicle tags) and speed profiles differ per mode, and networks differ per territory.
- Coordinates are "snapped" to the nearest network node (brute-force haversine, capped at 3km) before routing; points outside that radius return `point_too_far_from_road`. A point that snaps into no territory's graph, or whose origin/destination snap into two *different* territories, returns `no_route` (there's no road/ferry connecting separate countries) rather than a new status.
- Business registration derives `territory` server-side from lat/lng via a bounding-box check (not supplied by the client); coordinates outside every registered territory's bounding box are rejected with 400.
- Traffic is modeled with a static time-of-day/day-of-week heuristic (rush-hour windows, urban core vs rural multipliers) instead of a live feed, to keep the service fully offline. `trip_samples` stores real completed trip times so this can later be replaced/corrected with a learned model without changing the API contract.
- The learned correction (`learnedTraffic.ts`) refreshes from the database on a timer (every 10 min), not per-request, and only overrides the static heuristic once a time/area bucket has enough samples (blends in gradually, fully trusted at 50+ samples in the last 90 days).
- Islands within a territory that have no road connection to each other in OSM get a small hardcoded set of ferry legs (approximate real-world crossing times, not a live schedule) layered onto that territory's graph as virtual edges, so island-hopping trips resolve instead of `no_route`. Single-island territories (e.g. Barbados) simply have an empty ferry-leg list.
- The Nominatim bounding box for "Saint Vincent and the Grenadines" also includes Grenada's Carriacou/Petite Martinique (they're geographically close); the road/ferry data for those isn't linked into the SVG ferry network on purpose, since they're a different country's territory.
- Geocoding is a simple offline substring/prefix search over named OSM points merged across every registered territory, not a structured address parser — good for place/landmark names, not house-number addresses.

## Product

- A REST API that computes driving, cycling, and walking distance/duration matrices between any origins and destinations, without depending on Google Maps or any live internet connection, across every launched territory (currently Saint Vincent & the Grenadines and Barbados).
- `GET /api/routing/coverage` reports every covered territory (region, network size, ferry legs) plus the travel modes supported everywhere.
- `POST /api/routing/distance-matrix` takes `origins`, `destinations`, a `mode`, and optional `departureTime`; returns a full matrix of `{status, distanceMeters, durationSeconds, durationSecondsNoTraffic, viaFerry}` per pair (mirrors the shape of Google's Distance Matrix API for easy swap-in). Cross-territory pairs return `no_route`.
- `POST /api/routing/directions` returns one full route (geometry + turn-by-turn steps) between an origin and destination, for showing a driver/courier the actual path instead of just totals.
- `GET /api/routing/geocode?query=...` does an offline place-name lookup (landmarks, named roads, businesses) across every covered territory, returning each result tagged with its `territory`.
- `POST /api/routing/trip-samples` lets the platform report a completed ride/food/package trip's actual travel time; `GET /api/routing/trip-samples` lists them. These feed the learned traffic correction over time.
- `GET /api/businesses` (search by name/category/proximity/territory), `POST /api/businesses` (merchant self-registration, territory auto-derived), `PATCH /api/businesses/:id` (edit/verify/deactivate) — a merchant directory for food/package delivery, seeded from OSM (~990 SVG + ~2,025 Barbados businesses) and meant to be extended as real merchants sign up.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- To recover the raw OSM data if it ever needs to be regenerated: fetch Overpass with `wget`/Node `fetch`, not `curl` — this environment's `curl` gets a 406 from `overpass-api.de` (TLS fingerprint issue), while `wget` and Node work fine. Use a form-encoded POST body (`data=<query>`) with an explicit `User-Agent`.
- Nominatim (bounding-box lookup) can rate-limit (429) or Overpass can time out (504) under load in this sandbox; the fetch scripts accept a `TERRITORY_BBOX="south,west,north,east"` env var to skip the Nominatim call entirely when that happens.
- Each territory's road network only covers its own bounding box (see `GET /api/routing/coverage`). Requests for coordinates outside every registered territory's box return `point_too_far_from_road`; requests spanning two different territories return `no_route`.
- OSM business data is incomplete by nature (not every real shop is mapped, and phone/address/hours are only populated for a minority). Treat it as a seed, not a source of truth — `verified` and `source="merchant_registered"` exist so real merchant-submitted data can supersede it.
- Adding a new territory: run `fetch-territory-data.mjs`/`fetch-territory-businesses.mjs` with the region name + slug, drop the output JSON into `src/data/territories/<slug>/`, add one entry to `territories.ts` (plus a ferry-leg list, even if empty), then seed businesses with `seed-businesses.ts <slug>`.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
