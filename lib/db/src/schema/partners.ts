import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { organizationsTable } from "./organizations";

// An external company that supplies cars/trucks/equipment to the fleet
// alongside the org's own in-house assets. Staff manage the partner company
// record itself (name/contact/active), and can invite named contacts into a
// scoped self-service portal (see fleet_partner_users) where the partner can
// keep their own vehicles' plate/rate/status current without staff acting as
// a middleman.
export const partnersTable = pgTable("fleet_partners", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  contactName: text("contact_name"),
  contactEmail: text("contact_email"),
  contactPhone: text("contact_phone"),
  isActive: boolean("is_active").notNull().default(true),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertPartnerSchema = createInsertSchema(partnersTable).omit({
  id: true,
  createdAt: true,
});
export type InsertPartner = z.infer<typeof insertPartnerSchema>;
export type Partner = typeof partnersTable.$inferSelect;
