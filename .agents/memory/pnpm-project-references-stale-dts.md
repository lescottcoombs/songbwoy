---
name: Cross-package .d.ts staleness in the pnpm TS project-reference graph
description: Why a downstream package's tsc --noEmit can fail to see a newly-added export from a sibling lib package even though the source file is correct.
---

Some `lib/*` packages in this monorepo are `composite: true` / `emitDeclarationOnly` TypeScript projects (e.g. `@workspace/api-client-react`), built via TS project references. Downstream packages (e.g. an artifact web app) typecheck against those packages' *emitted* `.d.ts` files under `dist/`, not their `.ts` source directly, even though the package's `exports` field points at `src/index.ts` for runtime resolution.

**Symptom:** you add a new export to a lib package's source, then a sibling package's `tsc --noEmit` reports `has no exported member '<newExport>'` even though the source clearly exports it.

**Fix:** run the workspace's `typecheck:libs` script (a `tsc --build` across the lib project references) after changing any `lib/*` package's public API, *before* typechecking or trusting errors in a package that depends on it.

**Why:** `tsc --build` is incremental and reuses stale `tsbuildinfo`/`.d.ts` output from before your edit; only a fresh build regenerates the declarations consumers see.

**How to apply:** whenever you add/rename an export in a `lib/*` composite package and then need to typecheck an `artifacts/*` or another `lib/*` package that imports it.
