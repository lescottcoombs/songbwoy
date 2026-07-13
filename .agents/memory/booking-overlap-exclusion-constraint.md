---
name: Preventing double-booking with a DB exclusion constraint
description: drizzle-kit push has no EXCLUDE constraint support; app-level overlap checks alone are race-prone under concurrency.
---

An application-level "check for overlap, then insert" query is not atomic with the write: two concurrent requests for the same resource/window can both pass the check before either commits, producing exactly the double-booking bug the check was meant to prevent. Automated tests must include a real concurrent-write scenario (e.g. `Promise.allSettled` firing two inserts at once) to catch this — a sequential test suite won't.

**Why:** A code review rejected a booking-overlap fix that only had a read-then-write app-level check with no DB-level guarantee.

**How to apply:** For "no two X can overlap in time" invariants (bookings, reservations, scheduling), add a Postgres EXCLUDE constraint as the source of truth: `CREATE EXTENSION IF NOT EXISTS btree_gist;` then `ALTER TABLE ... ADD CONSTRAINT ... EXCLUDE USING gist (resource_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&) WHERE (status IN (...))`. drizzle-orm/drizzle-kit has no schema-level support for EXCLUDE constraints, so apply it out-of-band and idempotently (check `pg_constraint` first) — e.g. on `@workspace/db` module load — since this project uses `drizzle-kit push` with no migration files. Catch the resulting Postgres error (`code === '23P01'`, exclusion_violation) in the route handler and map it to a clean 409, so the DB backstop and the fast app-level check produce the same user-facing error.
