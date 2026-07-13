import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { organizationsTable } from "./organizations";
import { partnersTable } from "./partners";

// A login for the self-service partner portal, keyed by Clerk user id --
// mirrors fleet_staff, but scoped to a single partner company instead of an
// org-wide role. Staff (admin/ops) invite a partner contact by email, which
// creates a "pending" row with clerkUserId left null; the invite is claimed
// (clerkUserId populated) the first time that email signs in via Clerk. This
// keeps partner accounts from being auto-provisioned the way staff are --
// only an email a staff member explicitly invited can ever become a partner
// user, and it can only ever see the one partner it was invited for.
export const partnerUsersTable = pgTable("fleet_partner_users", {
  id: serial("id").primaryKey(),
  clerkUserId: text("clerk_user_id").unique(), // null until the invite is claimed
  email: text("email").notNull(),
  name: text("name"),
  partnerId: integer("partner_id")
    .notNull()
    .references(() => partnersTable.id),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertPartnerUserSchema = createInsertSchema(partnerUsersTable).omit({
  id: true,
  createdAt: true,
});
export type InsertPartnerUser = z.infer<typeof insertPartnerUserSchema>;
export type PartnerUser = typeof partnerUsersTable.$inferSelect;
