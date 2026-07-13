#!/usr/bin/env tsx
/**
 * Seeds a small, realistic set of scooter-fleet demo data: rate plans, zones,
 * vehicles, a couple of maintenance logs, and a couple of rides. Safe to
 * re-run -- skips seeding if any rate plans already exist.
 *
 * Run with: pnpm --filter @workspace/scripts exec tsx src/fleet/seed-fleet.ts
 */
import { db, ratePlansTable, zonesTable, vehiclesTable, maintenanceLogsTable, ridesTable, pool } from "@workspace/db";

async function main() {
  const [existingPlan] = await db.select().from(ratePlansTable).limit(1);
  if (existingPlan) {
    console.log("Fleet data already seeded, skipping.");
    return;
  }

  const [standard, dayPass] = await db
    .insert(ratePlansTable)
    .values([
      { name: "Standard Pay-As-You-Go", unlockFee: 1, perMinuteRate: 0.25, passPrice: null, passDurationDays: null, isActive: true },
      { name: "Day Pass", unlockFee: 0, perMinuteRate: 0.1, passPrice: 12, passDurationDays: 1, isActive: true },
    ])
    .returning();

  // Kingstown, St. Vincent -- roughly matches the routing project's SVG territory.
  const [downtown, waterfront] = await db
    .insert(zonesTable)
    .values([
      {
        name: "Downtown Kingstown Operating Area",
        type: "operating_area",
        boundary: [
          { lat: 13.1620, lng: -61.2280 },
          { lat: 13.1620, lng: -61.2180 },
          { lat: 13.1520, lng: -61.2180 },
          { lat: 13.1520, lng: -61.2280 },
        ],
        ratePlanId: standard!.id,
      },
      {
        name: "Bay Street Parking Hub",
        type: "parking_hub",
        boundary: [
          { lat: 13.1570, lng: -61.2245 },
          { lat: 13.1570, lng: -61.2225 },
          { lat: 13.1555, lng: -61.2225 },
          { lat: 13.1555, lng: -61.2245 },
        ],
        ratePlanId: null,
      },
    ])
    .returning();

  const vehicles = await db
    .insert(vehiclesTable)
    .values([
      { code: "SCT-001", status: "available", batteryPercent: 92, lat: 13.1562, lng: -61.2234, locked: true, ratePlanId: standard!.id },
      { code: "SCT-002", status: "available", batteryPercent: 78, lat: 13.1578, lng: -61.2201, locked: true, ratePlanId: standard!.id },
      { code: "SCT-003", status: "low_battery", batteryPercent: 14, lat: 13.1601, lng: -61.2255, locked: true, ratePlanId: dayPass!.id },
      { code: "SCT-004", status: "maintenance", batteryPercent: 45, lat: 13.1550, lng: -61.2210, locked: true, ratePlanId: standard!.id },
      { code: "SCT-005", status: "out_of_service", batteryPercent: 3, lat: 13.1595, lng: -61.2190, locked: true, ratePlanId: null },
      { code: "SCT-006", status: "in_ride", batteryPercent: 61, lat: 13.1585, lng: -61.2265, locked: false, ratePlanId: standard!.id },
    ])
    .returning();

  await db.insert(maintenanceLogsTable).values([
    { vehicleId: vehicles[3]!.id, type: "repair", notes: "Brake lever loose, awaiting part.", performedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) },
    { vehicleId: vehicles[4]!.id, type: "inspection", notes: "Failed inspection, battery swelling.", performedAt: new Date(Date.now() - 120 * 24 * 60 * 60 * 1000) },
    { vehicleId: vehicles[0]!.id, type: "battery_swap", notes: "Routine battery swap.", performedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000) },
  ]);

  const now = Date.now();
  await db.insert(ridesTable).values([
    {
      vehicleId: vehicles[5]!.id,
      riderName: "Aaliyah Charles",
      status: "in_progress",
      startLat: 13.1585,
      startLng: -61.2265,
      startedAt: new Date(now - 8 * 60 * 1000),
    },
    {
      vehicleId: vehicles[1]!.id,
      riderName: "Marcus Providence",
      status: "completed",
      startLat: 13.1578,
      startLng: -61.2201,
      endLat: 13.1562,
      endLng: -61.2234,
      startedAt: new Date(now - 3 * 60 * 60 * 1000),
      endedAt: new Date(now - 3 * 60 * 60 * 1000 + 14 * 60 * 1000),
      distanceMeters: 950,
      durationSeconds: 14 * 60,
      fare: 4.5,
    },
  ]);

  console.log(`Seeded ${vehicles.length} vehicles, 2 zones, 2 rate plans, 3 maintenance logs, 2 rides.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
