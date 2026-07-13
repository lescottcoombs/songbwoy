---
name: Design subagent generated-client import mistakes
description: Common TS errors a design subagent introduces when wiring generated API types/hooks; check for these right after its typecheck.
---

The design subagent sometimes imports generated types from the deep file path
(e.g. `@workspace/api-client-react/src/generated/api.schemas`) instead of the
package barrel export (`@workspace/api-client-react`). This typechecks in the
subagent's own pass if it happens to run before other errors surface, but
fails a clean `tsc --noEmit` because the deep path isn't part of the
package's public exports.

Also recurring: query hooks missing the `queryKey: getXQueryKey()` option
(required by this project's generated hook signatures even when other options
like `enabled` are set), and mutation hooks called with a bare scalar
(`mutate(id, ...)`) instead of the object shape the generated mutation
expects (e.g. `mutate({ notificationId: id }, ...)`).

**Why:** these three mistakes don't show up in the subagent's own build check
consistently, but do show up on a full workspace typecheck — so a clean
subagent report doesn't guarantee a clean typecheck.

**How to apply:** after any design subagent finishes fullstack frontend work,
run `pnpm --filter <artifact> run typecheck` before restarting its workflow,
and grep for `/src/generated/` imports and bare-scalar `.mutate(` calls if
errors mention missing properties or type mismatches on hook options/mutate args.
