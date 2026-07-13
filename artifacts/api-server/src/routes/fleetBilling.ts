import { Router, type IRouter } from "express";
import { eq, desc, inArray, and, count } from "drizzle-orm";
import {
  db,
  billingPlansTable,
  orgSubscriptionsTable,
  billingEventsTable,
  billingNotificationsTable,
  organizationsTable,
  staffTable,
  type BillingPlan,
  type OrgSubscription,
  type BillingNotification,
} from "@workspace/db";
import {
  ListBillingPlansResponse,
  ListOrgSubscriptionsResponse,
  UpdateOrgSubscriptionParams,
  UpdateOrgSubscriptionBody,
  UpdateOrgSubscriptionResponse,
  ListBillingEventsParams,
  ListBillingEventsResponse,
  ReceiveBillingWebhookBody,
  ReceiveBillingWebhookResponse,
  ListBillingNotificationsResponse,
  MarkBillingNotificationReadParams,
  MarkBillingNotificationReadResponse,
  MarkAllBillingNotificationsReadResponse,
} from "@workspace/api-zod";
import { requireStaff, requireRole } from "../middlewares/fleetAuth";

const router: IRouter = Router();

// After this many consecutive failed payments a subscription is auto-suspended rather than
// left past_due indefinitely -- head office no longer has to notice and flip the badge by hand.
const AUTO_SUSPEND_AFTER_FAILURES = 3;
// How often a still-past_due subscription gets a fresh reminder notification (see the dunning
// sweep in startBillingDunningSweep), so staff aren't pinged on every sweep tick.
const DUNNING_REMINDER_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000; // 3 days
// Grace period before an unresolved past_due subscription is auto-suspended by the sweep, for
// orgs that never generate a second webhook event (e.g. the provider only retries a few times).
const DUNNING_GRACE_PERIOD_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

function serializePlan(row: BillingPlan) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    priceCents: row.priceCents,
    billingInterval: row.billingInterval as "month" | "year",
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

function serializeSubscription(row: OrgSubscription, orgName: string, plan: BillingPlan) {
  return {
    id: row.id,
    orgId: row.orgId,
    orgName,
    plan: serializePlan(plan),
    status: row.status as "trialing" | "active" | "past_due" | "suspended" | "canceled",
    currentPeriodStart: row.currentPeriodStart.toISOString(),
    currentPeriodEnd: row.currentPeriodEnd?.toISOString() ?? null,
    cancelAtPeriodEnd: row.cancelAtPeriodEnd,
    externalCustomerId: row.externalCustomerId,
    externalSubscriptionId: row.externalSubscriptionId,
    lastPaymentStatus: row.lastPaymentStatus,
    lastPaymentAt: row.lastPaymentAt?.toISOString() ?? null,
    notes: row.notes,
    consecutiveFailedPayments: row.consecutiveFailedPayments,
    pastDueSince: row.pastDueSince?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeEvent(row: typeof billingEventsTable.$inferSelect) {
  return {
    id: row.id,
    orgId: row.orgId,
    eventType: row.eventType,
    message: row.message,
    source: row.source as "manual" | "webhook",
    occurredAt: row.occurredAt.toISOString(),
  };
}

function serializeNotification(row: BillingNotification) {
  return {
    id: row.id,
    orgId: row.orgId,
    type: row.type as "payment_failed" | "payment_recovered" | "subscription_suspended" | "dunning_reminder",
    severity: row.severity as "info" | "warning" | "critical",
    title: row.title,
    message: row.message,
    isRead: row.isRead,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * The real "notification" half of automatic dunning: fans a billing alert out to every admin in
 * the affected org (fresh per-recipient rows so read state is per-person). No outbound email
 * provider is connected yet -- this is the delivery channel available today; wiring a provider
 * later is a matter of also sending mail from this same call site, not restructuring anything.
 */
async function notifyOrgAdmins(
  orgId: number,
  notification: { type: string; severity: "info" | "warning" | "critical"; title: string; message: string },
): Promise<void> {
  const admins = await db
    .select({ id: staffTable.id })
    .from(staffTable)
    .where(and(eq(staffTable.orgId, orgId), eq(staffTable.role, "admin")));
  if (admins.length === 0) return;

  await db.insert(billingNotificationsTable).values(
    admins.map((a) => ({
      staffId: a.id,
      orgId,
      type: notification.type,
      severity: notification.severity,
      title: notification.title,
      message: notification.message,
    })),
  );
}

/**
 * The plan new subscriptions default to: the cheapest active plan. Self-heals a fresh environment
 * (no payment provider catalog synced yet) by creating one baseline plan instead of failing, so the
 * billing screen works out of the box without a manual DB seed step.
 */
async function getDefaultPlan(): Promise<BillingPlan> {
  const [cheapestActive] = await db
    .select()
    .from(billingPlansTable)
    .where(eq(billingPlansTable.isActive, true))
    .orderBy(billingPlansTable.priceCents)
    .limit(1);
  if (cheapestActive) return cheapestActive;

  const [any] = await db.select().from(billingPlansTable).orderBy(billingPlansTable.priceCents).limit(1);
  if (any) return any;

  const [created] = await db
    .insert(billingPlansTable)
    .values({ code: "standard", name: "Standard", priceCents: 9900, billingInterval: "month", isActive: true })
    .onConflictDoNothing()
    .returning();
  if (created) return created;

  // Lost a race with another request creating the same baseline plan -- re-read.
  const [row] = await db.select().from(billingPlansTable).orderBy(billingPlansTable.priceCents).limit(1);
  if (!row) throw new Error("Failed to bootstrap a default billing plan");
  return row;
}

/** Fetches an org's subscription, auto-provisioning a trialing one on the default plan if none exists yet. */
async function findOrCreateSubscription(orgId: number): Promise<OrgSubscription> {
  const [existing] = await db.select().from(orgSubscriptionsTable).where(eq(orgSubscriptionsTable.orgId, orgId)).limit(1);
  if (existing) return existing;

  const defaultPlan = await getDefaultPlan();
  const [created] = await db
    .insert(orgSubscriptionsTable)
    .values({ orgId, planId: defaultPlan.id, status: "trialing" })
    .onConflictDoNothing()
    .returning();
  if (created) {
    await db.insert(billingEventsTable).values({
      orgId,
      eventType: "subscription_created",
      message: `Started trialing "${defaultPlan.name}"`,
      source: "manual",
    });
    return created;
  }

  // Lost a race with another request provisioning the same org -- re-read.
  const [row] = await db.select().from(orgSubscriptionsTable).where(eq(orgSubscriptionsTable.orgId, orgId)).limit(1);
  return row!;
}

router.get("/fleet/billing/plans", requireStaff, async (_req, res): Promise<void> => {
  const rows = await db.select().from(billingPlansTable).where(eq(billingPlansTable.isActive, true)).orderBy(billingPlansTable.priceCents);
  res.json(ListBillingPlansResponse.parse(rows.map(serializePlan)));
});

router.get("/fleet/billing/subscriptions", requireStaff, async (req, res): Promise<void> => {
  const orgIds = req.allowedOrgIds!;
  const orgs = await db.select().from(organizationsTable).where(inArray(organizationsTable.id, orgIds));
  const orgById = new Map(orgs.map((o) => [o.id, o]));

  const subscriptions = await Promise.all(orgIds.map((orgId) => findOrCreateSubscription(orgId)));
  const planIds = [...new Set(subscriptions.map((s) => s.planId))];
  const plans = await db.select().from(billingPlansTable).where(inArray(billingPlansTable.id, planIds));
  const planById = new Map(plans.map((p) => [p.id, p]));

  const result = subscriptions.map((s) => serializeSubscription(s, orgById.get(s.orgId)?.name ?? `Org ${s.orgId}`, planById.get(s.planId)!));
  res.json(ListOrgSubscriptionsResponse.parse(result));
});

router.patch("/fleet/billing/subscriptions/:orgId", requireStaff, requireRole("admin"), async (req, res): Promise<void> => {
  const paramsParsed = UpdateOrgSubscriptionParams.safeParse(req.params);
  if (!paramsParsed.success) {
    res.status(400).json({ error: paramsParsed.error.message });
    return;
  }
  const bodyParsed = UpdateOrgSubscriptionBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }
  const { orgId } = paramsParsed.data;
  const input = bodyParsed.data;

  // Head-office admins may manage any org in their reach with the full set of fields. A regional
  // org's own admin may self-serve a plan change for their own org only -- status, cancellation,
  // and notes stay head-office territory (e.g. suspending for nonpayment shouldn't be something an
  // org can undo on itself).
  const isSelfServe = !req.isHeadOffice;
  if (isSelfServe) {
    if (orgId !== req.staff!.orgId) {
      res.status(403).json({ error: "You may only manage your own organization's subscription" });
      return;
    }
    if (input.status !== undefined || input.cancelAtPeriodEnd !== undefined || input.notes !== undefined) {
      res.status(403).json({
        error: "Regional admins may only change their plan -- status, cancellation, and notes are head-office only",
      });
      return;
    }
  }
  if (!req.allowedOrgIds!.includes(orgId)) {
    res.status(403).json({ error: `Organization ${orgId} is outside your reach` });
    return;
  }

  const [org] = await db.select().from(organizationsTable).where(eq(organizationsTable.id, orgId)).limit(1);
  if (!org) {
    res.status(404).json({ error: `Organization ${orgId} not found` });
    return;
  }

  if (input.planId === undefined && input.status === undefined && input.cancelAtPeriodEnd === undefined && input.notes === undefined) {
    res.status(400).json({ error: "At least one field must be provided" });
    return;
  }

  const existing = await findOrCreateSubscription(orgId);

  let newPlan: BillingPlan | undefined;
  if (input.planId !== undefined) {
    const [plan] = await db.select().from(billingPlansTable).where(eq(billingPlansTable.id, input.planId)).limit(1);
    if (!plan) {
      res.status(400).json({ error: `Billing plan ${input.planId} not found` });
      return;
    }
    newPlan = plan;
  }

  // A manual status change also resets the dunning bookkeeping, so a head-office override (e.g.
  // "mark active, they paid by wire") doesn't leave a stale failure streak that the next webhook
  // or sweep tick would otherwise act on.
  const clearsDunning = input.status !== undefined && input.status !== "past_due" && input.status !== "suspended";
  const entersPastDue = input.status === "past_due" && existing.status !== "past_due";

  const [updated] = await db
    .update(orgSubscriptionsTable)
    .set({
      ...(input.planId !== undefined ? { planId: input.planId } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.cancelAtPeriodEnd !== undefined ? { cancelAtPeriodEnd: input.cancelAtPeriodEnd } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(clearsDunning ? { consecutiveFailedPayments: 0, pastDueSince: null, lastDunningNotifiedAt: null } : {}),
      ...(entersPastDue ? { pastDueSince: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(orgSubscriptionsTable.id, existing.id))
    .returning();

  const events: string[] = [];
  if (newPlan && newPlan.id !== existing.planId) {
    events.push(`Plan changed to "${newPlan.name}"${isSelfServe ? " (self-service)" : ""}`);
  }
  if (input.status !== undefined && input.status !== existing.status) events.push(`Status changed to "${input.status}"`);
  if (input.notes !== undefined && input.notes !== existing.notes) events.push(input.notes ? `Note: ${input.notes}` : "Note cleared");
  if (events.length > 0) {
    await db.insert(billingEventsTable).values({
      orgId,
      eventType: newPlan && newPlan.id !== existing.planId ? "plan_changed" : "status_changed",
      message: events.join("; "),
      source: "manual",
    });
  }

  const plan = newPlan ?? (await db.select().from(billingPlansTable).where(eq(billingPlansTable.id, updated!.planId)).limit(1))[0]!;
  res.json(UpdateOrgSubscriptionResponse.parse(serializeSubscription(updated!, org.name, plan)));
});

router.get("/fleet/billing/subscriptions/:orgId/events", requireStaff, async (req, res): Promise<void> => {
  const parsed = ListBillingEventsParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { orgId } = parsed.data;

  if (!req.allowedOrgIds!.includes(orgId)) {
    res.status(403).json({ error: `Organization ${orgId} is outside your reach` });
    return;
  }

  const rows = await db
    .select()
    .from(billingEventsTable)
    .where(eq(billingEventsTable.orgId, orgId))
    .orderBy(desc(billingEventsTable.occurredAt))
    .limit(50);
  res.json(ListBillingEventsResponse.parse(rows.map(serializeEvent)));
});

// Provider-agnostic webhook placeholder -- no live payment provider is connected yet, so this is
// gated behind BILLING_WEBHOOK_SECRET rather than a real provider signature. Once a provider is
// wired up, its signature verification replaces the shared-secret check and its event shape gets
// adapted into ReceiveBillingWebhookBody before reaching this handler.
router.post("/fleet/billing/webhook", async (req, res): Promise<void> => {
  const configuredSecret = process.env.BILLING_WEBHOOK_SECRET;
  if (!configuredSecret) {
    res.status(503).json({ error: "Billing webhook not configured -- set BILLING_WEBHOOK_SECRET" });
    return;
  }
  if (req.header("x-webhook-secret") !== configuredSecret) {
    res.status(401).json({ error: "Missing or incorrect webhook secret" });
    return;
  }

  const parsed = ReceiveBillingWebhookBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = parsed.data;

  let orgId = input.orgId;
  if (orgId === undefined && input.externalSubscriptionId) {
    const [bySubId] = await db
      .select()
      .from(orgSubscriptionsTable)
      .where(eq(orgSubscriptionsTable.externalSubscriptionId, input.externalSubscriptionId))
      .limit(1);
    orgId = bySubId?.orgId;
  }
  if (orgId === undefined) {
    res.status(400).json({ error: "orgId or a known externalSubscriptionId is required" });
    return;
  }

  const [org] = await db.select().from(organizationsTable).where(eq(organizationsTable.id, orgId)).limit(1);
  if (!org) {
    res.status(404).json({ error: `Organization ${orgId} not found` });
    return;
  }

  const subscription = await findOrCreateSubscription(orgId);
  const paymentStatus =
    input.eventType === "payment_succeeded" ? "succeeded" : input.eventType === "payment_failed" ? "failed" : undefined;

  // Automatic status transitions -- the whole point of this endpoint over the manual admin
  // screen. An explicit `status` from the provider always wins; otherwise we derive one so head
  // office never has to notice a failed payment and flip the badge by hand.
  let nextStatus = input.status;
  let nextConsecutiveFailures = subscription.consecutiveFailedPayments;
  let nextPastDueSince = subscription.pastDueSince;
  let autoSuspended = false;

  if (input.eventType === "payment_failed") {
    nextConsecutiveFailures = subscription.consecutiveFailedPayments + 1;
    if (nextStatus === undefined && subscription.status !== "canceled") {
      nextStatus = nextConsecutiveFailures >= AUTO_SUSPEND_AFTER_FAILURES ? "suspended" : "past_due";
      autoSuspended = nextStatus === "suspended";
    }
    if (nextPastDueSince === null && (nextStatus === "past_due" || nextStatus === "suspended")) {
      nextPastDueSince = new Date();
    }
  } else if (input.eventType === "payment_succeeded") {
    nextConsecutiveFailures = 0;
    nextPastDueSince = null;
    if (nextStatus === undefined && (subscription.status === "past_due" || subscription.status === "suspended" || subscription.status === "trialing")) {
      nextStatus = "active";
    }
  } else if (input.eventType === "subscription_cancelled" && nextStatus === undefined) {
    nextStatus = "canceled";
  }

  const wasLapsed = subscription.status === "past_due" || subscription.status === "suspended";
  const isRecovering = nextStatus === "active" && wasLapsed;

  await db
    .update(orgSubscriptionsTable)
    .set({
      ...(nextStatus !== undefined ? { status: nextStatus } : {}),
      ...(input.externalCustomerId !== undefined ? { externalCustomerId: input.externalCustomerId } : {}),
      ...(input.externalSubscriptionId !== undefined ? { externalSubscriptionId: input.externalSubscriptionId } : {}),
      ...(paymentStatus !== undefined ? { lastPaymentStatus: paymentStatus, lastPaymentAt: new Date() } : {}),
      consecutiveFailedPayments: nextConsecutiveFailures,
      pastDueSince: nextPastDueSince,
      updatedAt: new Date(),
    })
    .where(eq(orgSubscriptionsTable.id, subscription.id));

  const [event] = await db
    .insert(billingEventsTable)
    .values({ orgId, eventType: input.eventType, message: input.message, source: "webhook" })
    .returning();

  // Real dunning: a failed payment (or the auto-suspension it triggers) alerts the org's admins
  // immediately, and a recovered payment closes the loop -- not just a color change on a table
  // row head office has to go looking at.
  if (input.eventType === "payment_failed") {
    if (autoSuspended) {
      await db.insert(billingEventsTable).values({
        orgId,
        eventType: "subscription_suspended",
        message: `Auto-suspended after ${nextConsecutiveFailures} consecutive failed payments`,
        source: "webhook",
      });
      await notifyOrgAdmins(orgId, {
        type: "subscription_suspended",
        severity: "critical",
        title: `${org.name}'s subscription was suspended`,
        message: `${nextConsecutiveFailures} consecutive failed payments -- ${input.message}. Update payment details to restore access.`,
      });
    } else {
      await notifyOrgAdmins(orgId, {
        type: "payment_failed",
        severity: "warning",
        title: `Payment failed for ${org.name}`,
        message: input.message,
      });
    }
  } else if (isRecovering) {
    await notifyOrgAdmins(orgId, {
      type: "payment_recovered",
      severity: "info",
      title: `${org.name}'s subscription is active again`,
      message: `Payment succeeded -- ${input.message}`,
    });
  }

  req.log.info({ orgId, eventType: input.eventType, nextStatus, autoSuspended }, "Processed billing webhook event");
  res.json(ReceiveBillingWebhookResponse.parse(serializeEvent(event!)));
});

router.get("/fleet/notifications", requireStaff, async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(billingNotificationsTable)
    .where(eq(billingNotificationsTable.staffId, req.staff!.id))
    .orderBy(desc(billingNotificationsTable.createdAt))
    .limit(50);
  const [{ value: unreadCount }] = await db
    .select({ value: count() })
    .from(billingNotificationsTable)
    .where(and(eq(billingNotificationsTable.staffId, req.staff!.id), eq(billingNotificationsTable.isRead, false)));

  res.json(
    ListBillingNotificationsResponse.parse({
      notifications: rows.map(serializeNotification),
      unreadCount,
    }),
  );
});

router.post("/fleet/notifications/:notificationId/read", requireStaff, async (req, res): Promise<void> => {
  const parsed = MarkBillingNotificationReadParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [updated] = await db
    .update(billingNotificationsTable)
    .set({ isRead: true })
    .where(and(eq(billingNotificationsTable.id, parsed.data.notificationId), eq(billingNotificationsTable.staffId, req.staff!.id)))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Notification not found" });
    return;
  }
  res.json(MarkBillingNotificationReadResponse.parse(serializeNotification(updated)));
});

router.post("/fleet/notifications/read-all", requireStaff, async (req, res): Promise<void> => {
  const updated = await db
    .update(billingNotificationsTable)
    .set({ isRead: true })
    .where(and(eq(billingNotificationsTable.staffId, req.staff!.id), eq(billingNotificationsTable.isRead, false)))
    .returning({ id: billingNotificationsTable.id });
  res.json(MarkAllBillingNotificationsReadResponse.parse({ updated: updated.length }));
});

/**
 * Periodic dunning sweep -- catches subscriptions that went past_due without a follow-up webhook
 * (e.g. a provider that only retries a payment a couple of times, then goes quiet). Re-notifies
 * admins periodically while past_due, and auto-suspends once the grace period lapses, so an org
 * can't sit unresolved forever just because no further webhook happened to arrive.
 */
export async function runBillingDunningSweep(): Promise<void> {
  const now = new Date();
  const pastDueSubs = await db.select().from(orgSubscriptionsTable).where(eq(orgSubscriptionsTable.status, "past_due"));

  for (const sub of pastDueSubs) {
    const pastDueSince = sub.pastDueSince ?? sub.updatedAt;
    const org = (await db.select().from(organizationsTable).where(eq(organizationsTable.id, sub.orgId)).limit(1))[0];
    if (!org) continue;

    if (now.getTime() - pastDueSince.getTime() >= DUNNING_GRACE_PERIOD_MS) {
      await db
        .update(orgSubscriptionsTable)
        .set({ status: "suspended", updatedAt: now })
        .where(eq(orgSubscriptionsTable.id, sub.id));
      await db.insert(billingEventsTable).values({
        orgId: sub.orgId,
        eventType: "subscription_suspended",
        message: `Auto-suspended after ${Math.round((now.getTime() - pastDueSince.getTime()) / (24 * 60 * 60 * 1000))} days past due with no resolution`,
        source: "webhook",
      });
      await notifyOrgAdmins(sub.orgId, {
        type: "subscription_suspended",
        severity: "critical",
        title: `${org.name}'s subscription was suspended`,
        message: "Payment has been unresolved past the grace period. Update payment details to restore access.",
      });
      continue;
    }

    const lastNotified = sub.lastDunningNotifiedAt ?? pastDueSince;
    if (now.getTime() - lastNotified.getTime() >= DUNNING_REMINDER_INTERVAL_MS) {
      await db
        .update(orgSubscriptionsTable)
        .set({ lastDunningNotifiedAt: now })
        .where(eq(orgSubscriptionsTable.id, sub.id));
      await notifyOrgAdmins(sub.orgId, {
        type: "dunning_reminder",
        severity: "warning",
        title: `${org.name}'s payment is still failing`,
        message: "This subscription remains past due. Update payment details to avoid suspension.",
      });
    }
  }
}

let dunningSweepTimer: NodeJS.Timeout | undefined;

/** Starts the periodic dunning sweep. Safe to call once at server startup. */
export function startBillingDunningSweep(intervalMs = 60 * 60 * 1000): void {
  if (dunningSweepTimer) return;
  dunningSweepTimer = setInterval(() => void runBillingDunningSweep(), intervalMs);
  // Keep this timer from ever blocking the event loop tests/scripts rely on to exit.
  dunningSweepTimer.unref?.();
}

export default router;
