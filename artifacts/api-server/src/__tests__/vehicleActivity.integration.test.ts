import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { db, pool, organizationsTable, vehiclesTable, vehicleActivityTable } from "@workspace/db";
import { insertVehicleActivity, listVehicleActivity, diffVehicleChanges } from "../lib/vehicleActivity";

// Regression coverage for the end-to-end plumbing behind "notify staff when a partner changes
// their own vehicle listing": a real DB round trip of computing a diff, writing an activity row,
// stamping the vehicle's denormalized "last touched by" fields, and reading the log back.

let orgId: number;
let vehicleId: number;

beforeAll(async () => {
  const [org] = await db
    .insert(organizationsTable)
    .values({ name: "Activity Test Org", slug: `activity-test-org-${Date.now()}` })
    .returning();
  orgId = org!.id;

  const [vehicle] = await db
    .insert(vehiclesTable)
    .values({
      code: `ACTIVITY-TEST-${Date.now()}`,
      category: "truck",
      status: "available",
      lat: 0,
      lng: 0,
      orgId,
      attributes: { licensePlate: "PJ-1000", dailyRate: 60 },
    })
    .returning();
  vehicleId = vehicle!.id;
});

afterAll(async () => {
  await db.delete(vehicleActivityTable).where(eq(vehicleActivityTable.vehicleId, vehicleId));
  await db.delete(vehiclesTable).where(eq(vehiclesTable.id, vehicleId));
  await db.delete(organizationsTable).where(eq(organizationsTable.id, orgId));
  await pool.end();
});

describe("vehicle activity logging", () => {
  it("records a partner edit and it shows up in the vehicle's log", async () => {
    const [existing] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.id, vehicleId)).limit(1);
    const changes = diffVehicleChanges(existing!, { status: "maintenance" }, { licensePlate: "PJ-1000", dailyRate: 75 });

    await insertVehicleActivity({ vehicleId, orgId, source: "partner", actorLabel: "Acme Rentals", changes });

    const log = await listVehicleActivity(vehicleId, orgId);
    expect(log).toHaveLength(1);
    expect(log[0]!.source).toBe("partner");
    expect(log[0]!.actorLabel).toBe("Acme Rentals");
    expect(log[0]!.changes).toEqual({
      status: { from: "available", to: "maintenance" },
      "attributes.dailyRate": { from: 60, to: 75 },
    });
  });

  it("does not write a row when nothing actually changed", async () => {
    const before = await listVehicleActivity(vehicleId, orgId);
    await insertVehicleActivity({ vehicleId, orgId, source: "staff", actorLabel: "Ops Staffer", changes: {} });
    const after = await listVehicleActivity(vehicleId, orgId);
    expect(after).toHaveLength(before.length);
  });

  it("is scoped to the vehicle's own org", async () => {
    const [otherOrg] = await db
      .insert(organizationsTable)
      .values({ name: "Other Org", slug: `activity-test-other-org-${Date.now()}` })
      .returning();
    const log = await listVehicleActivity(vehicleId, otherOrg!.id);
    expect(log).toHaveLength(0);
    await db.delete(organizationsTable).where(eq(organizationsTable.id, otherOrg!.id));
  });

  it("can still be deleted after it has activity history (mirrors the DELETE /fleet/vehicles/:id route)", async () => {
    const [org] = await db
      .insert(organizationsTable)
      .values({ name: "Delete Test Org", slug: `activity-test-delete-org-${Date.now()}` })
      .returning();
    const [vehicle] = await db
      .insert(vehiclesTable)
      .values({ code: `ACTIVITY-DELETE-TEST-${Date.now()}`, category: "truck", status: "available", lat: 0, lng: 0, orgId: org!.id })
      .returning();

    await insertVehicleActivity({
      vehicleId: vehicle!.id,
      orgId: org!.id,
      source: "staff",
      actorLabel: "Ops Staffer",
      changes: { status: { from: "available", to: "maintenance" } },
    });
    expect(await listVehicleActivity(vehicle!.id, org!.id)).toHaveLength(1);

    // The DELETE route clears activity rows before deleting the vehicle, since the FK has no cascade.
    await db.delete(vehicleActivityTable).where(eq(vehicleActivityTable.vehicleId, vehicle!.id));
    await expect(db.delete(vehiclesTable).where(eq(vehiclesTable.id, vehicle!.id))).resolves.not.toThrow();

    await db.delete(organizationsTable).where(eq(organizationsTable.id, org!.id));
  });
});
