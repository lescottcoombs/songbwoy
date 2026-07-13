---
name: Adding a required column to a populated table with drizzle-kit push
description: How to add a NOT NULL foreign key (or any required column) to a table that already has rows, using drizzle-kit push against a live dev DB.
---

`drizzle-kit push` cannot add a `NOT NULL` column to a table that already has rows unless the column has a default — it will either fail or prompt destructively. This comes up whenever you introduce a new required relationship (e.g. scoping existing tables to a new parent entity like an organization/tenant) after the table already has data.

**Pattern that works cleanly:**
1. Add the column to the Drizzle schema *without* `.notNull()` and push. This is a no-op-safe, additive migration.
2. Run a one-off backfill script (in a package that can import the DB client, e.g. `scripts/`, via `tsx`) that computes/assigns the right value for every existing row.
3. Restore `.notNull()` in the schema and push again (may need `push --force` since drizzle-kit will want to add a constraint over now-fully-populated data).

**Why:** avoids hand-writing raw SQL migrations or a destructive drop/recreate, and lets the backfill logic be arbitrary application code (e.g. deriving the single legacy tenant, or splitting rows by an existing signal) rather than a fixed SQL default.

**How to apply:** whenever a schema change requires a new required FK/column on tables with existing rows in a project using `drizzle-kit push` (not migration files) against a real dev database.
