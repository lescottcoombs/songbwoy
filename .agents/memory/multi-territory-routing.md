---
name: Multi-territory offline routing
description: Lessons from generalizing a single-region offline OSM routing/business service to support multiple Caribbean territories, added one at a time.
---

## Node IDs are per-territory, not global
Each territory's road network JSON assigns its own 0-based node IDs. Once
there are 2+ territories in memory, never assume a node ID from one
territory's graph is meaningful in another's. Any handler that resolves
multiple points (e.g. a distance matrix with many origins/destinations) must
resolve each point's territory *first*, then only pass same-territory node
IDs into that territory's graph. Cross-territory pairs have no real
road/ferry connection, so they should reuse the existing `no_route` status
rather than inventing a new one.

**Why:** mixing node IDs across territories silently produces wrong (or
crashing) shortest-path results — there's no type-level guard against it,
since both are just integers.

**How to apply:** keep graphs cached by a composite key like
`${territory}:${mode}`, and add a "resolve territory for this point" step
(trying every registered territory's graph, keeping the closest snap) before
any per-node-ID logic.

## Roll out territories one at a time, not "all of them"
When asked to expand geographic coverage, resist loading every possible
region upfront. Each territory's full road network gets warmed into memory
at server startup — doing this for many regions bloats memory and startup
time for territories the business hasn't actually launched in yet, and their
POI/business data goes stale sitting unused.

**Why:** user explicitly redirected from "cover all English-speaking
Caribbean territories" to "generalize the pipeline, then add one new
territory to prove it, and add more only as launches happen" after this
tradeoff was surfaced.

**How to apply:** keep a small explicit territory registry (slug -> network
+ metadata) as static imports, not a dynamic "load whatever's on disk"
scheme. Adding a territory is a deliberate, three-step act (fetch data, wire
into the registry, seed businesses) done at actual launch time.
