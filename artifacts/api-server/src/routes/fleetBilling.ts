import { Router, type IRouter } from "express";
import { eq, desc, inArray } from "drizzle-orm";
import {
  db,
  billingPlansTable,
  orgSubscriptionsTable,
  billingEventsTable,
  organizationsTable,
  type BillingPlan,
  type OrgSubscription,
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
} from "@workspace/api-zod";
import { requireStaff, requireRole } from "../middlewares/fleetAuth";

const router: IRouter = Router();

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

  if (!req.isHeadOffice) {
    res.status(403).json({ error: "Only head-office staff manage subscription billing" });
    return;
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

  const [updated] = await db
    .update(orgSubscriptionsTable)
    .set({
      ...(input.planId !== undefined ? { planId: input.planId } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.cancelAtPeriodEnd !== undefined ? { cancelAtPeriodEnd: input.cancelAtPeriodEnd } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      updatedAt: new Date(),
    })
    .where(eq(orgSubscriptionsTable.id, existing.id))
    .returning();

  const events: string[] = [];
  if (newPlan && newPlan.id !== existing.planId) events.push(`Plan changed to "${newPlan.name}"`);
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

  await db
    .update(orgSubscriptionsTable)
    .set({
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.externalCustomerId !== undefined ? { externalCustomerId: input.externalCustomerId } : {}),
      ...(input.externalSubscriptionId !== undefined ? { externalSubscriptionId: input.externalSubscriptionId } : {}),
      ...(paymentStatus !== undefined ? { lastPaymentStatus: paymentStatus, lastPaymentAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(orgSubscriptionsTable.id, subscription.id));

  const [event] = await db
    .insert(billingEventsTable)
    .values({ orgId, eventType: input.eventType, message: input.message, source: "webhook" })
    .returning();

  req.log.info({ orgId, eventType: input.eventType }, "Processed billing webhook event");
  res.json(ReceiveBillingWebhookResponse.parse(serializeEvent(event!)));
});

export default router;
