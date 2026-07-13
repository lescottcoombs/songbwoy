---
name: Public rider-facing API alongside a staff-only backend
description: Pattern for adding an unauthenticated consumer API surface on top of an existing staff/partner-only Express + Zod backend, reusing the same tables.
---

When a staff-only backend (Clerk-gated `requireStaff`/`requirePartnerUser` middleware) needs a public,
unauthenticated consumer-facing surface (e.g. a rider/customer app) over the *same* data:

- Add a separate route file/tag (e.g. `/rider/*`) with **no auth middleware**, rather than trying to carve
  exceptions into the staff-scoped routes. Keep it in its own OpenAPI tag so codegen produces clearly-named
  hooks/schemas.
- Give the public list/browse endpoint an org-scoping query param (orgId) since browsing needs tenant
  isolation, but let create/update endpoints for the consumer (start ride, create booking, cancel) take only
  the entity's own globally-unique ID/serial and derive orgId server-side from the looked-up row. Consumers
  don't need to know or supply org context beyond the initial browse.
- Define a distinct public-facing response schema (e.g. `RiderVehicle`) rather than reusing the internal one,
  so internal-only fields (partnerId, ratePlanId, lock state, zone membership) aren't leaked and the internal
  contract can evolve independently. Compute rider-friendly derived fields (e.g. a price label string) in this
  schema instead of exposing raw rate-plan internals.
- Compute money-moving values (fares, rates) *server-side* from existing pricing config at completion/creation
  time; never trust a client-supplied fare/rate.
- Reuse existing DB tables/overlap constraints (e.g. a booking-overlap EXCLUDE constraint) as-is -- no schema
  changes needed just to add a public read/write surface over the same entities.

**Why:** keeps the trusted internal contract and auth boundary untouched while still giving a new client
(rider app) real, first-class CRUD against the same underlying data.

**How to apply:** when a task/prior conversation says "add a rider/customer-facing app" over an existing
internal fleet/ops backend, look first for whether a public route file already exists before assuming you
need per-route auth exceptions.
