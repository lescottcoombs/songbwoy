import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { organizationsTable } from "./organizations";
import { staffTable } from "./staff";

// The platform fee charged to an org for *using* the fleet-manager software,
// separate from any ride/rental fares the org's own operations collect from
// its customers. A handful of flat recurring plans, managed by head office --
// no self-service upgrade/downgrade and no metered/usage-based pricing yet.
export const billingPlansTable = pgTable("fleet_billing_plans", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(), // e.g. "starter", "growth", "enterprise"
  name: text("name").notNull(),
  priceCents: integer("price_cents").notNull(),
  billingInterval: text("billing_interval").notNull().default("month"), // "month" | "year"
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertBillingPlanSchema = createInsertSchema(billingPlansTable).omit({
  id: true,
  createdAt: true,
});
export type InsertBillingPlan = z.infer<typeof insertBillingPlanSchema>;
export type BillingPlan = typeof billingPlansTable.$inferSelect;

// One row per organization (any node in the hierarchy, not just head
// office) tracking its platform subscription. `externalCustomerId` /
// `externalSubscriptionId` are left null until this is wired to a real
// payment provider -- head office can otherwise manage status manually, and
// a future webhook handler can update the same columns without a schema
// change.
export const orgSubscriptionsTable = pgTable("fleet_org_subscriptions", {
  id: serial("id").primaryKey(),
  orgId: integer("org_id")
    .notNull()
    .unique()
    .references(() => organizationsTable.id),
  planId: integer("plan_id")
    .notNull()
    .references(() => billingPlansTable.id),
  // "trialing" | "active" | "past_due" | "suspended" | "canceled"
  status: text("status").notNull().default("trialing"),
  currentPeriodStart: timestamp("current_period_start", { withTimezone: true }).notNull().defaultNow(),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  externalCustomerId: text("external_customer_id"), // provider (e.g. Stripe) customer id, once connected
  externalSubscriptionId: text("external_subscription_id"), // provider subscription id, once connected
  lastPaymentStatus: text("last_payment_status"), // "succeeded" | "failed" | null (never billed yet)
  lastPaymentAt: timestamp("last_payment_at", { withTimezone: true }),
  notes: text("notes"), // free-form head-office note, e.g. why an org was manually suspended
  // Dunning bookkeeping -- lets the webhook handler and the periodic dunning sweep (see
  // fleetBilling.ts) drive status automatically instead of head office watching a badge.
  consecutiveFailedPayments: integer("consecutive_failed_payments").notNull().default(0),
  pastDueSince: timestamp("past_due_since", { withTimezone: true }), // set when status first becomes "past_due", cleared on recovery
  lastDunningNotifiedAt: timestamp("last_dunning_notified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertOrgSubscriptionSchema = createInsertSchema(orgSubscriptionsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertOrgSubscription = z.infer<typeof insertOrgSubscriptionSchema>;
export type OrgSubscription = typeof orgSubscriptionsTable.$inferSelect;

// Append-only ledger of subscription lifecycle events -- created manually by
// head-office actions today, and by a payment provider's webhooks once one
// is connected (kept generic on purpose: `source` distinguishes the two).
export const billingEventsTable = pgTable("fleet_billing_events", {
  id: serial("id").primaryKey(),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  // "subscription_created" | "payment_succeeded" | "payment_failed" | "subscription_cancelled" | "status_changed" | "plan_changed" | "note"
  eventType: text("event_type").notNull(),
  message: text("message").notNull(),
  source: text("source").notNull().default("manual"), // "manual" | "webhook"
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertBillingEventSchema = createInsertSchema(billingEventsTable).omit({
  id: true,
});
export type InsertBillingEvent = z.infer<typeof insertBillingEventSchema>;
export type BillingEvent = typeof billingEventsTable.$inferSelect;

// In-app dunning/status alerts for fleet staff -- the "real notification" half of automatic
// billing (the other half being the automatic status transitions in fleetBilling.ts). Fanned out
// per-staff at creation time (one row per admin recipient) so read state is per-person without a
// join table. No outbound email provider is connected yet; when one is, the same call site that
// inserts these rows is the place to also send an email.
export const billingNotificationsTable = pgTable("fleet_billing_notifications", {
  id: serial("id").primaryKey(),
  staffId: integer("staff_id")
    .notNull()
    .references(() => staffTable.id),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  // "payment_failed" | "payment_recovered" | "subscription_suspended" | "dunning_reminder"
  type: text("type").notNull(),
  severity: text("severity").notNull().default("info"), // "info" | "warning" | "critical"
  title: text("title").notNull(),
  message: text("message").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertBillingNotificationSchema = createInsertSchema(billingNotificationsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertBillingNotification = z.infer<typeof insertBillingNotificationSchema>;
export type BillingNotification = typeof billingNotificationsTable.$inferSelect;
