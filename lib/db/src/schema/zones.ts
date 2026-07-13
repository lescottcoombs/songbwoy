import { pgTable, serial, text, integer, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { ratePlansTable } from "./ratePlans";
import { organizationsTable } from "./organizations";

export type ZonePoint = { lat: number; lng: number };

// Geofence polygon (operating area, parking hub, no-ride, or no-parking zone).
// boundary is a jsonb array of {lat,lng} ring points; vehicles compute
// membership on read via a simple point-in-polygon check.
export const zonesTable = pgTable("fleet_zones", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull(), // operating_area | parking_hub | no_ride | no_parking
  boundary: jsonb("boundary").$type<ZonePoint[]>().notNull(),
  ratePlanId: integer("rate_plan_id").references(() => ratePlansTable.id),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertZoneSchema = createInsertSchema(zonesTable).omit({
  id: true,
  createdAt: true,
});
export type InsertZone = z.infer<typeof insertZoneSchema>;
export type Zone = typeof zonesTable.$inferSelect;
