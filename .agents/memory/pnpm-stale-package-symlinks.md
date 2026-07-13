---
name: Stale/missing package symlinks in a workspace member's node_modules
description: A workspace package's node_modules/<dep> symlink can go missing even though the dep is in package.json and pnpm-lock.yaml, breaking esbuild/tsc resolution for just that one package.
---

Symptom: `pnpm --filter <pkg> run build` (esbuild) or a bundler fails to resolve a dependency (e.g. `Could not resolve "zod/v4"`), but `pnpm list <dep>` at the repo root shows it installed for other packages, and the dependency is correctly declared in that package's `package.json`. `pnpm --filter <pkg> list <dep>` comes back empty, and `ls <pkg>/node_modules/<dep>` shows the symlink is simply absent (not broken -- missing).

**Why:** Seen in this sandbox after other work modified files but not `package.json`/lockfile -- the workspace's `node_modules` linking can drift out of sync with the lockfile without any dependency change. `pnpm install` is close to a no-op in this case (lockfile is already up to date) but it still repairs the missing per-package symlinks.

**How to apply:** Before assuming a real dependency/version problem (e.g. a genuinely unresolvable subpath export), run a plain `pnpm install` at the repo root and recheck. If the symlink appears afterward and the build/typecheck now passes, it was this drift, not a code or dependency issue -- don't go chasing esbuild `exports` field / conditions bugs first.
