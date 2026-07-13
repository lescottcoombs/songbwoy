import { pgTable, serial, text, integer, doublePrecision, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import type { Pool } from "pg";
import { vehiclesTable } from "./vehicles";
import { organizationsTable } from "./organizations";

/**
 * Postgres error code raised when an INSERT/UPDATE violates an EXCLUDE
 * constraint (e.g. our overlap guard below). Use this to recognize a
 * double-booking race at the DB layer and turn it into a clean 4xx instead
 * of a raw 500.
 */
export const EXCLUSION_VIOLATION_ERROR_CODE = "23P01";

export const FLEET_BOOKINGS_NO_OVERLAP_CONSTRAINT = "fleet_bookings_no_overlap";

/**
 * Application-level overlap checks in the API routes are a UX nicety (fast,
 * friendly error message) but are NOT sufficient on their own: two
 * concurrent requests for the same vehicle/window can both pass a
 * read-then-write check and both commit, double-booking the vehicle. This
 * exclusion constraint is the actual source of truth -- Postgres guarantees
 * no two reserved/active bookings for the same vehicle can ever have
 * overlapping [startAt, plannedEndAt) ranges, regardless of concurrency.
 *
 * drizzle-kit push (used in this project instead of migration files) has no
 * first-class support for EXCLUDE constraints, so this is applied
 * out-of-band, idempotently, once per process, by whichever process holds
 * the `db` client (see `ensureBookingOverlapConstraint` call in
 * `src/index.ts`).
 */
export async function ensureBookingOverlapConstraint(pool: Pool): Promise<void> {
  const { rows } = await pool.query(
    "SELECT 1 FROM pg_constraint WHERE conname = $1",
    [FLEET_BOOKINGS_NO_OVERLAP_CONSTRAINT],
  );
  if (rows.length > 0) return;

  await pool.query("CREATE EXTENSION IF NOT EXISTS btree_gist");
  try {
    await pool.query(`
      ALTER TABLE fleet_bookings
        ADD CONSTRAINT ${FLEET_BOOKINGS_NO_OVERLAP_CONSTRAINT}
        EXCLUDE USING gist (
          vehicle_id WITH =,
          tstzrange(start_at, planned_end_at, '[)') WITH &&
        )
        WHERE (status IN ('reserved', 'active'))
    `);
  } catch (err: unknown) {
    // Another process may have created it concurrently between our
    // existence check and this ALTER TABLE; that's fine.
    const code = (err as { code?: string } | undefined)?.code;
    if (code !== "42710" /* duplicate_object */) throw err;
  }
}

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
