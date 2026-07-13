import { pgTable, serial, text, integer, doublePrecision, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { ratePlansTable } from "./ratePlans";
import { organizationsTable } from "./organizations";

// A single scooter in the fleet. Location/battery are updated by hardware
// pings (or manual ops corrections) via PATCH /fleet/vehicles/:id.
export const vehiclesTable = pgTable("fleet_vehicles", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(), // e.g. "SCT-014", printed on the unit
  status: text("status").notNull().default("available"), // available | in_ride | low_battery | maintenance | out_of_service
  batteryPercent: integer("battery_percent").notNull().default(100),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  locked: boolean("locked").notNull().default(true),
  ratePlanId: integer("rate_plan_id").references(() => ratePlansTable.id),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  lastPingAt: timestamp("last_ping_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertVehicleSchema = createInsertSchema(vehiclesTable).omit({
  id: true,
  lastPingAt: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertVehicle = z.infer<typeof insertVehicleSchema>;
export type Vehicle = typeof vehiclesTable.$inferSelect;
