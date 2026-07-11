---
name: Overpass API fetch quirk in this sandbox
description: curl requests to overpass-api.de return 406 Not Acceptable here even for trivial queries; wget and Node fetch work fine.
---

When fetching OpenStreetMap data via the Overpass API (`https://overpass-api.de/api/interpreter`) from this environment's shell, `curl` consistently returns `HTTP 406 Not Acceptable` regardless of headers, method (GET/POST), or query content — even for a minimal `node(1);out;` query.

**Why:** Likely a TLS fingerprint / mod_security rule on the Overpass server rejecting this environment's curl build. Basic connectivity to the host works fine (`curl -I https://overpass-api.de/` returns 200), so it's specific to the `/api/interpreter` POST path.

**How to apply:** When you need to hit Overpass (or possibly other strict Apache/mod_security-fronted APIs) from a shell command, use `wget --post-data=... URL` or Node's `fetch`/`urllib` instead of `curl`. Both work without special headers.

**Update:** Node's raw `fetch(url, { method: "POST", body: query })` to overpass-api.de can *also* intermittently 406, even though it worked before. Fix: set `User-Agent` explicitly and send the query as `Content-Type: application/x-www-form-urlencoded` with body `data=<encoded query>` (matches what the Overpass web UI sends) rather than a raw POST body. This has been reliable; plain POST body without these headers has not.
