import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { organizationsTable } from "./organizations";
import { staffTable } from "./staff";
import { partnersTable } from "./partners";

// A self-service application from a company that wants to become a fleet
// partner, submitted from the public partner-portal site with no auth.
// Staff (admin/ops) review it and either approve (which creates the real
// fleet_partners row + a first fleet_partner_users invite for the listed
// contact email) or reject it. This is the "brand new partner" onboarding
// path; adding more users to an already-approved partner still goes through
// the existing staff-invite flow (fleet_partner_users), unchanged.
export const partnerApplicationsTable = pgTable("fleet_partner_applications", {
  id: serial("id").primaryKey(),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  companyName: text("company_name").notNull(),
  contactName: text("contact_name").notNull(),
  contactEmail: text("contact_email").notNull(),
  contactPhone: text("contact_phone"),
  categoriesInterested: text("categories_interested").notNull(), // free-text summary, e.g. "car, truck"
  message: text("message"), // optional note from the applicant
  status: text("status").notNull().default("pending"), // pending | approved | rejected
  reviewNote: text("review_note"), // staff note, e.g. why rejected
  reviewedByStaffId: integer("reviewed_by_staff_id").references(() => staffTable.id),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  // Populated once approved -- points at the fleet_partners row this
  // application turned into.
  partnerId: integer("partner_id").references(() => partnersTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertPartnerApplicationSchema = createInsertSchema(partnerApplicationsTable).omit({
  id: true,
  status: true,
  reviewNote: true,
  reviewedByStaffId: true,
  reviewedAt: true,
  partnerId: true,
  createdAt: true,
});
export type InsertPartnerApplication = z.infer<typeof insertPartnerApplicationSchema>;
export type PartnerApplication = typeof partnerApplicationsTable.$inferSelect;
