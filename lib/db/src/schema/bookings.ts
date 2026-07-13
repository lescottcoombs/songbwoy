import { pgTable, serial, text, integer, doublePrecision, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { vehiclesTable } from "./vehicles";
import { organizationsTable } from "./organizations";

// A longer-duration hourly/daily rental of a car, truck, or piece of
// equipment -- tracked separately from the short scooter/e-bike ride flow
// (fleet_rides), which has no planned end time and bills per-minute instead.
export const bookingsTable = pgTable("fleet_bookings", {
  id: serial("id").primaryKey(),
  vehicleId: integer("vehicle_id")
    .notNull()
    .references(() => vehiclesTable.id),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  customerName: text("customer_name").notNull(),
  status: text("status").notNull().default("reserved"), // reserved | active | completed | cancelled
  rateType: text("rate_type").notNull(), // hourly | daily
  rate: doublePrecision("rate").notNull(), // snapshot of the hourly/daily rate at booking time
  startAt: timestamp("start_at", { withTimezone: true }).notNull(),
  plannedEndAt: timestamp("planned_end_at", { withTimezone: true }).notNull(),
  actualReturnAt: timestamp("actual_return_at", { withTimezone: true }),
  totalCost: doublePrecision("total_cost"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertBookingSchema = createInsertSchema(bookingsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertBooking = z.infer<typeof insertBookingSchema>;
export type Booking = typeof bookingsTable.$inferSelect;
