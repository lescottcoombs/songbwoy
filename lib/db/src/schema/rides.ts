import { pgTable, serial, text, integer, doublePrecision, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { vehiclesTable } from "./vehicles";
import { organizationsTable } from "./organizations";

export const ridesTable = pgTable("fleet_rides", {
  id: serial("id").primaryKey(),
  vehicleId: integer("vehicle_id")
    .notNull()
    .references(() => vehiclesTable.id),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  riderName: text("rider_name").notNull(),
  status: text("status").notNull().default("in_progress"), // in_progress | completed | cancelled
  startLat: doublePrecision("start_lat").notNull(),
  startLng: doublePrecision("start_lng").notNull(),
  endLat: doublePrecision("end_lat"),
  endLng: doublePrecision("end_lng"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  distanceMeters: doublePrecision("distance_meters"),
  durationSeconds: doublePrecision("duration_seconds"),
  fare: doublePrecision("fare"),
});

export const insertRideSchema = createInsertSchema(ridesTable).omit({
  id: true,
});
export type InsertRide = z.infer<typeof insertRideSchema>;
export type Ride = typeof ridesTable.$inferSelect;
