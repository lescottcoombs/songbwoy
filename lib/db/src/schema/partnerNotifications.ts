import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { organizationsTable } from "./organizations";
import { partnersTable } from "./partners";
import { vehiclesTable } from "./vehicles";
import { bookingsTable } from "./bookings";

// In-app alerts for a fleet partner's own portal -- mirrors the pattern in
// fleet_billing_notifications, but scoped per-partner (company-level, not
// per invited user, since a small partner team sharing one read state is
// fine for now) rather than per-staff. Some rows are inserted immediately
// at the relevant call site (a booking is made/cancelled, staff edits the
// listing); others come from a periodic sweep (return due soon/overdue,
// low battery) that dedupes against `vehicleId`/`bookingId` so it doesn't
// spam the same condition every tick. No outbound email provider is
// connected yet; when one is, the same call sites are where to also send
// an email.
export const partnerNotificationsTable = pgTable("fleet_partner_notifications", {
  id: serial("id").primaryKey(),
  partnerId: integer("partner_id")
    .notNull()
    .references(() => partnersTable.id),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  // "booking_created" | "booking_cancelled" | "return_due_soon" | "return_overdue" | "low_battery" | "listing_edited_by_staff"
  type: text("type").notNull(),
  severity: text("severity").notNull().default("info"), // "info" | "warning" | "critical"
  title: text("title").notNull(),
  message: text("message").notNull(),
  vehicleId: integer("vehicle_id").references(() => vehiclesTable.id),
  bookingId: integer("booking_id").references(() => bookingsTable.id),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertPartnerNotificationSchema = createInsertSchema(partnerNotificationsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertPartnerNotification = z.infer<typeof insertPartnerNotificationSchema>;
export type PartnerNotification = typeof partnerNotificationsTable.$inferSelect;
