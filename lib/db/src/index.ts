import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";
import { ensureBookingOverlapConstraint } from "./schema/bookings";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle(pool, { schema });

// Best-effort, idempotent: makes sure the no-overlap exclusion constraint on
// fleet_bookings exists in this environment. Logged but non-fatal -- e.g. a
// brand new DB that hasn't been `drizzle-kit push`ed yet shouldn't crash
// module load; the API routes' own overlap check still applies, just
// without the DB-level backstop until this succeeds.
ensureBookingOverlapConstraint(pool).catch((err) => {
  console.error("Failed to ensure fleet_bookings overlap constraint:", err);
});

export * from "./schema";
