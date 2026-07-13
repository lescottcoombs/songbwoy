#!/usr/bin/env tsx
/**
 * Seeds a small, realistic set of scooter-fleet demo data: rate plans, zones,
 * vehicles, a couple of maintenance logs, and a couple of rides. Safe to
 * re-run -- skips seeding if any rate plans already exist.
 *
 * Run with: pnpm --filter @workspace/scripts exec tsx src/fleet/seed-fleet.ts
 */
import { eq } from "drizzle-orm";
import {
  db,
  organizationsTable,
  ratePlansTable,
  zonesTable,
  vehiclesTable,
  maintenanceLogsTable,
  ridesTable,
  partnersTable,
  bookingsTable,
  pool,
} from "@workspace/db";

async function main() {
  const [existingPlan] = await db.select().from(ratePlansTable).limit(1);
  if (existingPlan) {
    console.log("Fleet data already seeded, skipping.");
    return;
  }

  // Every fleet-scoped row requires an orgId; reuse the same default/root org
  // that backfill-default-org.ts creates, so this script works standalone too.
  let [org] = await db.select().from(organizationsTable).where(eq(organizationsTable.slug, "kingstown-ops")).limit(1);
  if (!org) {
    [org] = await db
      .insert(organizationsTable)
      .values({ name: "Kingstown Ops", slug: "kingstown-ops", parentOrgId: null })
      .returning();
    console.log(`Created default organization "${org!.name}" (id=${org!.id}).`);
  }
  const orgId = org!.id;

  const [standard, dayPass] = await db
    .insert(ratePlansTable)
    .values([
      { name: "Standard Pay-As-You-Go", pricingModel: "per_minute", unlockFee: 1, perMinuteRate: 0.25, passPrice: null, passDurationDays: null, isActive: true, orgId },
      { name: "Day Pass", pricingModel: "per_minute", unlockFee: 0, perMinuteRate: 0.1, passPrice: 12, passDurationDays: 1, isActive: true, orgId },
      { name: "Truck Rental — Standard", pricingModel: "hourly_daily", hourlyRate: 15, dailyRate: 95, isActive: true, orgId },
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
        orgId,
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
        orgId,
      },
    ])
    .returning();

  const [partner] = await db
    .insert(partnersTable)
    .values([{ name: "Island Auto Rentals Ltd", contactName: "Verna Alexander", contactEmail: "verna@islandautorentals.example", contactPhone: null, isActive: true, orgId }])
    .returning();

  const vehicles = await db
    .insert(vehiclesTable)
    .values([
      { code: "SCT-001", category: "escooter", status: "available", batteryPercent: 92, lat: 13.1562, lng: -61.2234, locked: true, ratePlanId: standard!.id, orgId },
      { code: "SCT-002", category: "escooter", status: "available", batteryPercent: 78, lat: 13.1578, lng: -61.2201, locked: true, ratePlanId: standard!.id, orgId },
      { code: "SCT-003", category: "escooter", status: "low_battery", batteryPercent: 14, lat: 13.1601, lng: -61.2255, locked: true, ratePlanId: dayPass!.id, orgId },
      { code: "SCT-004", category: "escooter", status: "maintenance", batteryPercent: 45, lat: 13.1550, lng: -61.2210, locked: true, ratePlanId: standard!.id, orgId },
      { code: "SCT-005", category: "ebike", status: "out_of_service", batteryPercent: 3, lat: 13.1595, lng: -61.2190, locked: true, ratePlanId: null, orgId },
      { code: "SCT-006", category: "ebike", status: "in_ride", batteryPercent: 61, lat: 13.1585, lng: -61.2265, locked: false, ratePlanId: standard!.id, orgId },
      {
        code: "CAR-101",
        category: "car",
        status: "available",
        batteryPercent: 100,
        lat: 13.1600,
        lng: -61.2240,
        locked: true,
        ownership: "in_house",
        attributes: { licensePlate: "PJ-4521" },
        ratePlanId: null,
        orgId,
      },
      {
        code: "TRK-201",
        category: "truck",
        status: "available",
        batteryPercent: 100,
        lat: 13.1610,
        lng: -61.2250,
        locked: true,
        ownership: "partner",
        partnerId: partner!.id,
        attributes: { licensePlate: "PK-9902" },
        ratePlanId: null,
        orgId,
      },
    ])
    .returning();

  await db.insert(maintenanceLogsTable).values([
    { vehicleId: vehicles[3]!.id, type: "repair", notes: "Brake lever loose, awaiting part.", performedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), orgId },
    { vehicleId: vehicles[4]!.id, type: "inspection", notes: "Failed inspection, battery swelling.", performedAt: new Date(Date.now() - 120 * 24 * 60 * 60 * 1000), orgId },
    { vehicleId: vehicles[0]!.id, type: "battery_swap", notes: "Routine battery swap.", performedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), orgId },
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
      orgId,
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
      orgId,
    },
  ]);

  const truck = vehicles[7]!;
  await db.update(vehiclesTable).set({ status: "in_ride" }).where(eq(vehiclesTable.id, truck.id));
  await db.insert(bookingsTable).values([
    {
      vehicleId: truck.id,
      orgId,
      customerName: "Deshawn Roberts",
      status: "active",
      rateType: "daily",
      rate: 95,
      startAt: new Date(now - 6 * 60 * 60 * 1000),
      plannedEndAt: new Date(now + 18 * 60 * 60 * 1000),
    },
  ]);

  console.log(`Seeded ${vehicles.length} vehicles (incl. car/truck), 1 partner, 1 active booking, 2 zones, 3 rate plans, 3 maintenance logs, 2 rides.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
