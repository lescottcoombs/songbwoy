---
name: In-app notifications for billing dunning (no email provider connected)
description: How automatic dunning is delivered to staff when no email/notification integration is set up, and how to extend it later.
---

When a task requires "real" dunning/alerting but the user has declined adding an email connector (e.g. Resend), an in-app notification system is an acceptable substitute for "not just a status badge": fan a row out per admin recipient at the moment of the triggering event (payment failed, auto-suspend, recovered, periodic reminder), store `isRead` per recipient, and surface it via a polling bell/list in the app shell.

**Why:** The user was asked about connecting a real email provider and declined; the task still required the dunning signal to be more than a color change on an existing status field. Per-recipient rows (rather than a shared notification + join table) keep read-state trivial and avoid a new integration decision the user already deferred.

**How to apply:** If a later task wires up a real email/SMS provider, send from the same call sites that already create the in-app notification rows (don't restructure the fan-out) -- just add outbound sending alongside the insert. Also keep a periodic sweep job (not just the webhook handler) for time-based escalation (e.g. grace-period auto-suspend), since a payment provider may not send a follow-up webhook once it stops retrying.
