import { pgTable, serial, text, integer, timestamp, type AnyPgColumn } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Multi-tenant hierarchy: a head office (root org, parentOrgId null) oversees
// one or more child organizations -- typically one per country/region. Every
// fleet-scoped table (staff, vehicles, zones, rate plans, maintenance logs,
// rides) carries an orgId so data never crosses tenant boundaries. Staff
// belonging to an org that has descendants get "head office" rollup
// abilities (see resolveOrgContext in the api-server's fleetAuth middleware)
// -- there's no separate role flag, it's derived purely from the hierarchy.
export const organizationsTable = pgTable("organizations", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  parentOrgId: integer("parent_org_id").references((): AnyPgColumn => organizationsTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertOrganizationSchema = createInsertSchema(organizationsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;
export type Organization = typeof organizationsTable.$inferSelect;
