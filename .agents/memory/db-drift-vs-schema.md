---
name: DB drift vs checked-out schema in task environments
description: Task sandboxes can have a Postgres DB that lags behind the schema files already checked into the repo -- verify before assuming drizzle push will be a no-op.
---

Before running drizzle-kit push (or assuming a schema change is additive), check `\dt` / `\d <table>` against what the schema files already declare. A task environment's DB can be missing tables/columns that already exist in checked-in schema code (e.g. inherited from a previous task that changed schema but whose migration never ran here).

**Why:** Hit this pattern once where several tables (including a core multi-tenant `organizations` table) and NOT NULL `orgId` columns existed in code but not in the actual dev DB, causing `drizzle-kit push` to hang on a data-loss confirmation prompt in the non-TTY sandbox (see drizzle-push-nontty-prompt.md) instead of just adding a new column.

**How to apply:** When push looks like it should be trivial but hangs, or when a schema file references a column not seen in \d output, treat it as drift: temporarily relax the new constraint (nullable), push, backfill existing rows via SQL, then restore the constraint and push again. Don't assume "add one column" is safe without checking the DB state first.

Hit this again on 2026-07-13, worse: an entire multi-tenant layer (organizations, partners, bookings, billing tables, plus notNull org_id on several existing tables) existed in checked-in schema code but the actual DB only had the pre-multi-tenant tables -- a prior task's schema work had apparently never been pushed here. `drizzle-kit generate` is not a safe alternative in a push-only project (no migration folder/history existed, so it tried to CREATE TABLE everything from scratch as if the DB were empty) -- stick to the relax-nullable / push / backfill / restore-notNull / push cycle via `drizzle-kit push`, and always introspect real table/column state with a direct SQL query first when a push shows unexpected data-loss warnings on tables you didn't intend to touch.
