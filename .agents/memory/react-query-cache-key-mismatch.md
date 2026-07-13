---
name: React Query cache invalidation silently no-ops on key mismatch
description: A mutation succeeds server-side but the UI never refreshes because invalidateQueries used a hand-typed key instead of the generated queryKey helper.
---

Symptom: an action (e.g. "Cancel booking") clearly succeeds against the backend (verified via logs/curl), but
the UI keeps showing the stale pre-mutation state until a manual reload.

Root cause pattern: `queryClient.invalidateQueries({ queryKey: ['/some/hand-typed/key'] })` where the actual
query was registered with a different key -- typically the codegen'd `getXQueryKey(params)` helper, which
often includes the params object and doesn't match a guessed literal array. `invalidateQueries` with a
non-matching key silently does nothing (no error), which makes this bug easy to miss in review and only
show up in real end-to-end testing.

**Why:** generated API clients (react-query + openapi codegen) expose a `getXQueryKey(params)` export
specifically so call sites invalidate the exact same key the query was registered under; hand-writing the
key breaks that contract without any type or runtime error.

**How to apply:** whenever a mutation's success handler calls `invalidateQueries`, use the matching generated
`getXQueryKey(...)` helper (with the same params object passed to the `useX` hook) instead of a literal
string/array. This class of bug is why end-to-end testing (not just curl/backend checks) matters for any
mutate-then-refetch UI flow.
