---
name: drizzle-kit push interactive prompt in non-TTY sandbox
description: drizzle-kit push can hang on a data-loss confirmation prompt in this non-TTY sandbox; when push-force is an acceptable substitute.
---

`drizzle-kit push` sometimes asks an interactive confirmation before applying
a change it considers risky. This sandbox's shell is non-TTY, so the prompt
never resolves and the push just hangs/fails instead of applying.

**Why:** a non-interactive shell can't answer an interactive y/n prompt, and
silently-never-applied pushes can leave schema drift that isn't obvious until
something downstream breaks (e.g. a required column reported as missing).

**How to apply:** don't treat the failed prompt as "unsafe, must not push."
Confirm the affected data is actually safe (e.g. table/rows empty, or the
change is additive) before falling back to a non-interactive push-force
variant. Also treat a stuck prompt as a cue to check for older, similarly
stuck pushes elsewhere in the schema.
