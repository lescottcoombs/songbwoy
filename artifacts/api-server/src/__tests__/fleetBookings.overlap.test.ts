import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, eq, gt, inArray, lt } from "drizzle-orm";
import {
  db,
  pool,
  bookingsTable,
  organizationsTable,
  vehiclesTable,
  EXCLUSION_VIOLATION_ERROR_CODE,
} from "@workspace/db";

// Regression coverage for the double-booking guard on fleet_bookings:
// - the application-level overlap check used by the API routes rejects
//   overlapping windows and allows adjacent ones
// - the underlying Postgres EXCLUDE constraint is the real source of truth
//   and holds even when two writers race past the application check at the
//   same time (this is what a plain read-then-write check cannot guarantee)

let orgId: number;
let vehicleId: number;

/** Mirrors the overlap query used in the POST/PATCH /fleet/bookings routes. */
async function findOverlap(vehicleId: number, startAt: Date, plannedEndAt: Date) {
  return db
    .select()
    .from(bookingsTable)
    .where(
      and(
        eq(bookingsTable.vehicleId, vehicleId),
        inArray(bookingsTable.status, ["reserved", "active"]),
        lt(bookingsTable.startAt, plannedEndAt),
        gt(bookingsTable.plannedEndAt, startAt),
      ),
    );
}

async function insertBooking(startAt: Date, plannedEndAt: Date, customerName: string) {
  const [row] = await db
    .insert(bookingsTable)
    .values({
      vehicleId,
      orgId,
      customerName,
      status: "reserved",
      rateType: "daily",
      rate: 50,
      startAt,
      plannedEndAt,
    })
    .returning();
  return row!;
}

beforeAll(async () => {
  const [org] = await db
    .insert(organizationsTable)
    .values({ name: "Overlap Test Org", slug: `overlap-test-org-${Date.now()}` })
    .returning();
  orgId = org!.id;

  const [vehicle] = await db
    .insert(vehiclesTable)
    .values({
      code: `OVERLAP-TEST-${Date.now()}`,
      category: "truck",
      status: "available",
      lat: 0,
      lng: 0,
      orgId,
    })
    .returning();
  vehicleId = vehicle!.id;
});

afterAll(async () => {
  await db.delete(bookingsTable).where(eq(bookingsTable.vehicleId, vehicleId));
  await db.delete(vehiclesTable).where(eq(vehiclesTable.id, vehicleId));
  await db.delete(organizationsTable).where(eq(organizationsTable.id, orgId));
  await pool.end();
});

describe("booking overlap detection query", () => {
  it("flags a genuinely overlapping window", async () => {
    const existing = await insertBooking(
      new Date("2027-01-01T00:00:00Z"),
      new Date("2027-01-05T00:00:00Z"),
      "Overlap Query A",
    );

    const conflicts = await findOverlap(
      vehicleId,
      new Date("2027-01-03T00:00:00Z"),
      new Date("2027-01-07T00:00:00Z"),
    );
    expect(conflicts.map((c) => c.id)).toContain(existing.id);
  });

  it("does not flag an adjacent (touching but non-overlapping) window", async () => {
    const conflicts = await findOverlap(
      vehicleId,
      new Date("2027-01-05T00:00:00Z"),
      new Date("2027-01-09T00:00:00Z"),
    );
    expect(conflicts).toHaveLength(0);
  });

  it("does not flag a cancelled booking's old window", async () => {
    const [existing] = await db
      .select()
      .from(bookingsTable)
      .where(eq(bookingsTable.vehicleId, vehicleId))
      .limit(1);
    await db.update(bookingsTable).set({ status: "cancelled" }).where(eq(bookingsTable.id, existing!.id));

    const conflicts = await findOverlap(
      vehicleId,
      new Date("2027-01-01T00:00:00Z"),
      new Date("2027-01-05T00:00:00Z"),
    );
    expect(conflicts).toHaveLength(0);

    await db.delete(bookingsTable).where(eq(bookingsTable.vehicleId, vehicleId));
  });
});

describe("fleet_bookings no-overlap DB constraint (concurrency backstop)", () => {
  it("rejects a second overlapping insert even when both bypass the app-level check simultaneously", async () => {
    const windowA = {
      startAt: new Date("2027-02-01T00:00:00Z"),
      plannedEndAt: new Date("2027-02-05T00:00:00Z"),
    };
    const windowB = {
      startAt: new Date("2027-02-03T00:00:00Z"),
      plannedEndAt: new Date("2027-02-07T00:00:00Z"),
    };

    // Simulate two concurrent requests that both passed the app-level
    // read-then-write overlap check (e.g. because they raced before either
    // committed) by inserting both windows at the same time with no
    // serialization between them. Only one should be allowed to land.
    const results = await Promise.allSettled([
      insertBooking(windowA.startAt, windowA.plannedEndAt, "Race A"),
      insertBooking(windowB.startAt, windowB.plannedEndAt, "Race B"),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const reason = (rejected[0] as PromiseRejectedResult).reason as { code?: string; cause?: { code?: string } };
    const code = reason?.code ?? reason?.cause?.code;
    expect(code).toBe(EXCLUSION_VIOLATION_ERROR_CODE);

    await db.delete(bookingsTable).where(eq(bookingsTable.vehicleId, vehicleId));
  });

  it("allows two concurrent inserts for non-overlapping windows", async () => {
    const results = await Promise.allSettled([
      insertBooking(new Date("2027-03-01T00:00:00Z"), new Date("2027-03-05T00:00:00Z"), "Parallel A"),
      insertBooking(new Date("2027-03-05T00:00:00Z"), new Date("2027-03-09T00:00:00Z"), "Parallel B"),
    ]);

    expect(results.every((r) => r.status === "fulfilled")).toBe(true);

    await db.delete(bookingsTable).where(eq(bookingsTable.vehicleId, vehicleId));
  });
});
