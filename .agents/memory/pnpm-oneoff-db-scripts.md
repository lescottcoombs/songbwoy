---
name: One-off DB scripts in the pnpm monorepo
description: A standalone .mjs/.ts script can't import a workspace package (e.g. @workspace/db) unless it lives inside a package that declares it as a dependency.
---

pnpm's strict (non-hoisted) node_modules layout means a script run from an arbitrary path (e.g. `scripts/osm-routing-data/seed-x.mjs`) cannot resolve `@workspace/db` or its transitive deps (`drizzle-orm`, etc.) even with a relative import into `lib/db/src` — Node's resolver looks for `node_modules` starting at the importing file's own location, and that location has no symlinks unless it's inside a declared package.

**Why:** attempted `npx tsx scripts/x.mjs` importing `../../lib/db/src/index.ts` and hit `ERR_MODULE_NOT_FOUND: drizzle-orm` even though `lib/db` itself resolves fine when run via `pnpm --filter`.

**How to apply:** put one-off data/seed scripts inside an existing workspace package that already depends on what they need (or add the needed workspace/npm deps to that package's `package.json`, e.g. `scripts/package.json`), then run them with `pnpm --filter <pkg> exec tsx path/to/script.ts` — never as a bare path from the repo root.
