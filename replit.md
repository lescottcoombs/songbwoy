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
- `artifacts/api-server/src/routes/routing.ts` — `GET /api/routing/coverage`, `POST /api/routing/distance-matrix`, `POST/GET /api/routing/trip-samples`
- `lib/db/src/schema/tripSamples.ts` — stores completed real-world trip times (rides/food/package deliveries) for a future learned traffic model

## Architecture decisions

- Road network data is fetched once (via the Overpass API against OpenStreetMap) and committed as a static JSON asset — the server never calls out to the network at request time, so the matrix is fully offline/self-hosted.
- Coordinates -> compact arrays (not objects) in `svg-road-network.json` to keep the file small; `highwayTypes`/`flagBits` are lookup tables referenced by index/bitmask.
- Each travel mode gets a separate adjacency graph (built once at server startup) because access rules (oneway, foot/bicycle/motor_vehicle tags) and speed profiles differ per mode.
- Coordinates are "snapped" to the nearest network node (brute-force haversine, capped at 3km) before routing; points outside that radius return `point_too_far_from_road` instead of a route.
- Traffic is modeled with a static time-of-day/day-of-week heuristic (rush-hour windows, urban core vs rural multipliers) instead of a live feed, to keep the service fully offline. `trip_samples` stores real completed trip times so this can later be replaced/corrected with a learned model without changing the API contract.

## Product

- A REST API that computes driving, cycling, and walking distance/duration matrices between any origins and destinations within Saint Vincent and the Grenadines, without depending on Google Maps or any live internet connection.
- `GET /api/routing/coverage` reports the covered region and network size.
- `POST /api/routing/distance-matrix` takes `origins`, `destinations`, and a `mode`, and returns a full matrix of `{status, distanceMeters, durationSeconds}` per origin/destination pair (mirrors the shape of Google's Distance Matrix API for easy swap-in).

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- To recover the raw OSM data if it ever needs to be regenerated: fetch Overpass with `wget`/Node `fetch`, not `curl` — this environment's `curl` gets a 406 from `overpass-api.de` (TLS fingerprint issue), while `wget` and Node work fine.
- The road network only covers Saint Vincent and the Grenadines (bounding box roughly 12.40–13.58°N, -61.66– -60.91°E). Requests for coordinates outside this box will return `point_too_far_from_road`.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
