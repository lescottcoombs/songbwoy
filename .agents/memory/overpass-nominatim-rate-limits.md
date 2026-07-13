---
name: Overpass/Nominatim rate limits
description: Handling Nominatim 429s and Overpass 504s when fetching OSM data for multiple regions in this sandbox.
---

Fetching bounding boxes from Nominatim and querying Overpass can both fail
transiently under load: Nominatim returns 429 (rate limited) and Overpass
returns 504 (gateway timeout) even for reasonable, correctly-formed queries.
Retrying after a short sleep (10-60s) often succeeds.

**Why:** observed repeatedly while fetching a second territory's road network
back-to-back with the first — Nominatim rate-limited for several minutes
straight in one session.

**How to apply:** data-fetch scripts should accept a `TERRITORY_BBOX="south,west,north,east"`
env var override that skips the Nominatim lookup entirely (use a known
bounding box), and callers should retry Overpass queries with backoff rather
than failing the whole fetch on the first 429/504.
