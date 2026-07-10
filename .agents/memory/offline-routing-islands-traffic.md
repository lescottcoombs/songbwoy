---
name: Offline OSM routing - island connectivity and traffic modeling
description: How to handle island chains (no road link between landmasses) and how to blend live-ish traffic correction into an offline routing engine without hurting request latency.
---

**Island chains need virtual ferry edges, not just more road data.** OSM road graphs for an island nation come out as disconnected components (each island is its own connected component). Any two points on different islands will be `no_route` unless you explicitly add virtual edges connecting them.

**How to apply:** After building the per-mode adjacency graph, snap a small hardcoded list of known ferry terminal coordinates to the nearest real road node on each island (same brute-force haversine nearest-node search used for query snapping), then add a fixed-duration bidirectional edge between them (duration is schedule-based, not distance/speed-based — a ferry's crossing time doesn't scale with a road speed table). Tag these edges (e.g. `isFerry`) so responses can disclose "this route includes a water crossing" rather than presenting it as a normal drive.

**Country bounding boxes can overshoot into a neighboring country.** Nominatim's bbox for a small island nation may include a neighboring country's islands if they're geographically close (e.g. Grenada's Carriacou/Petite Martinique fall inside "Saint Vincent and the Grenadines"'s bbox). Don't assume every component in the fetched data belongs to the target country — cross-check island names/positions before wiring them into things like a ferry network.

**Traffic correction from real trip data should be a periodically-refreshed in-memory cache, not a per-request DB query.** Query completed-trip history (grouped by mode / weekday-vs-weekend / hour bucket / urban-vs-rural) on a timer (e.g. every 10 min) and blend the learned actual/estimated ratio into a static time-of-day heuristic, weighted by how many samples exist in that bucket (e.g. 0% weight below ~5 samples, 100% weight at ~50+). This lets an offline router improve over time from a platform's own completed trips without ever needing a live traffic feed or per-request database latency.
