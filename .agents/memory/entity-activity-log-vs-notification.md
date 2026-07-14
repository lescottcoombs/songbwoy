---
name: Per-entity audit log vs per-user notification
description: When "staff should know when X changes" is ambiguous between an audit trail and a push alert, and how the two patterns coexist in this codebase.
---

The fleet-manager codebase has two distinct "someone should know about this" patterns already:

1. **Per-entity append-only activity log** (e.g. `fleet_vehicle_activity`, modeled after `fleet_billing_events`): one row per change, keyed by the entity (vehicle, subscription, etc.), tagged with who made it and a field-level diff. No read state. Good for "let staff check at a glance / drill into history when they look at this specific thing."

2. **Per-recipient notification** (e.g. `fleet_billing_notifications`, fanned out via `notifyOrgAdmins`-style helpers to every admin in an org, surfaced in a `NotificationBell`): one row per (recipient, event), with `isRead` state. Good for "staff should be proactively alerted without visiting the entity's page."

**Why:** These solve different problems and aren't interchangeable. A task that says "staff should be able to tell X changed" is usually satisfied by pattern 1 alone. A task that says "staff should be notified/alerted" needs pattern 2 (or both).

**How to apply:** Read the task's "done looks like" carefully — "staff can tell at a glance" (pattern 1, e.g. a badge + history dialog on the entity's own page) is cheaper and often sufficient; don't reach for a push-notification fan-out unless the ask is explicitly about proactive alerting. Diff JSONB/free-form fields key-by-key (e.g. `attributes.dailyRate`) rather than as one opaque blob, so the log stays useful.
