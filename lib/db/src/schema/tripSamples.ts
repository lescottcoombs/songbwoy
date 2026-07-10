import { pgTable, serial, doublePrecision, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Observed real-world trip times (rides, food deliveries, package deliveries).
// Feeds a future learned traffic/speed model; for now these are just stored
// so the time-of-day heuristic in the routing engine can eventually be
// replaced or corrected with real data.
export const tripSamplesTable = pgTable("trip_samples", {
  id: serial("id").primaryKey(),
  originLat: doublePrecision("origin_lat").notNull(),
  originLng: doublePrecision("origin_lng").notNull(),
  destinationLat: doublePrecision("destination_lat").notNull(),
  destinationLng: doublePrecision("destination_lng").notNull(),
  mode: text("mode").notNull(), // "driving" | "cycling" | "walking"
  tripType: text("trip_type").notNull(), // "ride" | "food_delivery" | "package_delivery"
  departureTime: timestamp("departure_time", { withTimezone: true }).notNull(),
  actualDurationSeconds: doublePrecision("actual_duration_seconds").notNull(),
  actualDistanceMeters: doublePrecision("actual_distance_meters"),
  estimatedDurationSecondsNoTraffic: doublePrecision("estimated_duration_seconds_no_traffic"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertTripSampleSchema = createInsertSchema(tripSamplesTable).omit({
  id: true,
  createdAt: true,
});
export type InsertTripSample = z.infer<typeof insertTripSampleSchema>;
export type TripSample = typeof tripSamplesTable.$inferSelect;
