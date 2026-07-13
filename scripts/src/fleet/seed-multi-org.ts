#!/usr/bin/env tsx
/**
 * Comprehensive demo/test data for the multi-tenant, multi-vertical fleet
 * platform: a head office plus three regional organizations, staff, escooter
 * fleets, car/truck/equipment fleets (in-house + external partner), zones,
 * rate plans, maintenance logs, short rides, longer bookings, and platform
 * subscription billing (plans, subscriptions, lifecycle events).
 *
 * Safe to re-run -- skips seeding if any organization already exists.
 *
 * Run with: pnpm --filter @workspace/scripts exec tsx src/fleet/seed-multi-org.ts
 */
import { eq } from "drizzle-orm";
import {
  db,
  pool,
  organizationsTable,
  staffTable,
  ratePlansTable,
  zonesTable,
  vehiclesTable,
  maintenanceLogsTable,
  ridesTable,
  partnersTable,
  bookingsTable,
  billingPlansTable,
  orgSubscriptionsTable,
  billingEventsTable,
} from "@workspace/db";

const DAY = 24 * 60 * 60 * 1000;

async function main() {
  const [existingOrg] = await db.select().from(organizationsTable).limit(1);
  if (existingOrg) {
    console.log("Organizations already seeded, skipping. Delete rows first if you want to reseed.");
    return;
  }

  // --- Organizations: head office + one regional org per country ---
  const [headOffice] = await db
    .insert(organizationsTable)
    .values({ name: "IslandGlide Head Office", slug: "islandglide-hq", parentOrgId: null })
    .returning();

  const [stVincent, barbados, grenada] = await db
    .insert(organizationsTable)
    .values([
      { name: "St. Vincent Ops", slug: "st-vincent-ops", parentOrgId: headOffice!.id },
      { name: "Barbados Ops", slug: "barbados-ops", parentOrgId: headOffice!.id },
      { name: "Grenada Ops", slug: "grenada-ops", parentOrgId: headOffice!.id },
    ])
    .returning();
  const regions = [stVincent!, barbados!, grenada!];

  // --- Head office staff ---
  await db.insert(staffTable).values([
    { clerkUserId: "seed_hq_admin_1", name: "Camille Alexander", email: "camille@islandglide.example", role: "admin", orgId: headOffice!.id },
    { clerkUserId: "seed_hq_admin_2", name: "Rohan Da Silva", email: "rohan@islandglide.example", role: "admin", orgId: headOffice!.id },
  ]);

  // --- Billing catalog (global) ---
  const [starter, growth, enterprise] = await db
    .insert(billingPlansTable)
    .values([
      { code: "starter", name: "Starter", priceCents: 19900, billingInterval: "month", isActive: true },
      { code: "growth", name: "Growth", priceCents: 49900, billingInterval: "month", isActive: true },
      { code: "enterprise", name: "Enterprise", priceCents: 149900, billingInterval: "month", isActive: true },
    ])
    .returning();

  // Head office itself runs on the platform's top plan.
  const [hqSub] = await db
    .insert(orgSubscriptionsTable)
    .values({
      orgId: headOffice!.id,
      planId: enterprise!.id,
      status: "active",
      currentPeriodStart: new Date(Date.now() - 10 * DAY),
      currentPeriodEnd: new Date(Date.now() + 20 * DAY),
      lastPaymentStatus: "succeeded",
      lastPaymentAt: new Date(Date.now() - 10 * DAY),
      notes: "Platform operator account.",
    })
    .returning();
  await db.insert(billingEventsTable).values({
    orgId: headOffice!.id,
    eventType: "subscription_created",
    message: "Enterprise subscription started.",
    source: "manual",
    occurredAt: new Date(Date.now() - 10 * DAY),
  });

  // Per-region subscriptions in different states so billing screens have variety.
  const subSeeds = [
    { org: stVincent!, plan: growth!, status: "active", lastPaymentStatus: "succeeded" as const },
    { org: barbados!, plan: starter!, status: "trialing", lastPaymentStatus: null as string | null },
    { org: grenada!, plan: growth!, status: "past_due", lastPaymentStatus: "failed" as const },
  ];
  for (const s of subSeeds) {
    await db.insert(orgSubscriptionsTable).values({
      orgId: s.org.id,
      planId: s.plan.id,
      status: s.status,
      currentPeriodStart: new Date(Date.now() - 15 * DAY),
      currentPeriodEnd: new Date(Date.now() + 15 * DAY),
      lastPaymentStatus: s.lastPaymentStatus,
      lastPaymentAt: s.lastPaymentStatus ? new Date(Date.now() - 15 * DAY) : null,
      notes: s.status === "past_due" ? "Card declined -- head office notified." : null,
    });
    await db.insert(billingEventsTable).values([
      { orgId: s.org.id, eventType: "subscription_created", message: `${s.plan.name} subscription started.`, source: "manual", occurredAt: new Date(Date.now() - 15 * DAY) },
      ...(s.status === "past_due"
        ? [{ orgId: s.org.id, eventType: "payment_failed", message: "Recurring payment failed -- card declined.", source: "manual" as const, occurredAt: new Date(Date.now() - 2 * DAY) }]
        : []),
      ...(s.lastPaymentStatus === "succeeded"
        ? [{ orgId: s.org.id, eventType: "payment_succeeded", message: `Payment for ${s.plan.name} plan succeeded.`, source: "manual" as const, occurredAt: new Date(Date.now() - 15 * DAY) }]
        : []),
    ]);
  }

  // --- Per-region operational data ---
  const regionSeeds = [
    {
      org: stVincent!,
      city: "Kingstown",
      base: { lat: 13.1562, lng: -61.2234 },
      partnerName: "Island Auto Rentals Ltd",
      partnerContact: "Verna Alexander",
    },
    {
      org: barbados!,
      city: "Bridgetown",
      base: { lat: 13.0969, lng: -59.6145 },
      partnerName: "Bajan Fleet Partners",
      partnerContact: "Trevor Springer",
    },
    {
      org: grenada!,
      city: "St. George's",
      base: { lat: 12.0561, lng: -61.7488 },
      partnerName: "Spice Isle Auto Ltd",
      partnerContact: "Michelle Purcell",
    },
  ];

  let totalVehicles = 0;
  let totalBookings = 0;
  let totalRides = 0;

  for (const region of regionSeeds) {
    const orgId = region.org.id;

    const [opsAdmin] = await db
      .insert(staffTable)
      .values([
        { clerkUserId: `seed_${region.org.slug}_admin`, name: `${region.city} Ops Lead`, email: `ops.lead@${region.org.slug}.example`, role: "admin", orgId },
        { clerkUserId: `seed_${region.org.slug}_mechanic`, name: `${region.city} Mechanic`, email: `mechanic@${region.org.slug}.example`, role: "mechanic", orgId },
      ])
      .returning();

    const [perMinute, dayPass, carPlan, truckPlan] = await db
      .insert(ratePlansTable)
      .values([
        { name: "Standard Pay-As-You-Go", pricingModel: "per_minute", unlockFee: 1, perMinuteRate: 0.25, isActive: true, orgId },
        { name: "Day Pass", pricingModel: "per_minute", unlockFee: 0, perMinuteRate: 0.1, passPrice: 12, passDurationDays: 1, isActive: true, orgId },
        { name: "Compact Car -- Standard", pricingModel: "hourly_daily", hourlyRate: 12, dailyRate: 65, isActive: true, orgId },
        { name: "Pickup Truck -- Standard", pricingModel: "hourly_daily", hourlyRate: 18, dailyRate: 95, isActive: true, orgId },
      ])
      .returning();

    const [operatingArea, parkingHub] = await db
      .insert(zonesTable)
      .values([
        {
          name: `Downtown ${region.city} Operating Area`,
          type: "operating_area",
          boundary: [
            { lat: region.base.lat + 0.006, lng: region.base.lng - 0.005 },
            { lat: region.base.lat + 0.006, lng: region.base.lng + 0.005 },
            { lat: region.base.lat - 0.006, lng: region.base.lng + 0.005 },
            { lat: region.base.lat - 0.006, lng: region.base.lng - 0.005 },
          ],
          ratePlanId: perMinute!.id,
          orgId,
        },
        {
          name: `${region.city} Waterfront Parking Hub`,
          type: "parking_hub",
          boundary: [
            { lat: region.base.lat + 0.001, lng: region.base.lng - 0.001 },
            { lat: region.base.lat + 0.001, lng: region.base.lng + 0.001 },
            { lat: region.base.lat - 0.001, lng: region.base.lng + 0.001 },
            { lat: region.base.lat - 0.001, lng: region.base.lng - 0.001 },
          ],
          ratePlanId: null,
          orgId,
        },
      ])
      .returning();

    const [partner] = await db
      .insert(partnersTable)
      .values({
        name: region.partnerName,
        contactName: region.partnerContact,
        contactEmail: `${region.partnerContact.split(" ")[0]!.toLowerCase()}@${region.partnerName.split(" ")[0]!.toLowerCase()}.example`,
        contactPhone: null,
        isActive: true,
        orgId,
      })
      .returning();

    const jitter = (n: number) => (Math.random() - 0.5) * n;
    const vehicles = await db
      .insert(vehiclesTable)
      .values([
        { code: `${region.org.slug.slice(0, 2).toUpperCase()}-SCT-01`, category: "escooter", status: "available", batteryPercent: 91, lat: region.base.lat + jitter(0.004), lng: region.base.lng + jitter(0.004), locked: true, ratePlanId: perMinute!.id, orgId },
        { code: `${region.org.slug.slice(0, 2).toUpperCase()}-SCT-02`, category: "escooter", status: "available", batteryPercent: 76, lat: region.base.lat + jitter(0.004), lng: region.base.lng + jitter(0.004), locked: true, ratePlanId: perMinute!.id, orgId },
        { code: `${region.org.slug.slice(0, 2).toUpperCase()}-SCT-03`, category: "escooter", status: "low_battery", batteryPercent: 13, lat: region.base.lat + jitter(0.004), lng: region.base.lng + jitter(0.004), locked: true, ratePlanId: dayPass!.id, orgId },
        { code: `${region.org.slug.slice(0, 2).toUpperCase()}-EBK-01`, category: "ebike", status: "in_ride", batteryPercent: 58, lat: region.base.lat + jitter(0.004), lng: region.base.lng + jitter(0.004), locked: false, ratePlanId: perMinute!.id, orgId },
        { code: `${region.org.slug.slice(0, 2).toUpperCase()}-EBK-02`, category: "ebike", status: "out_of_service", batteryPercent: 4, lat: region.base.lat + jitter(0.004), lng: region.base.lng + jitter(0.004), locked: true, ratePlanId: null, orgId },
        {
          code: `${region.org.slug.slice(0, 2).toUpperCase()}-CAR-01`,
          category: "car",
          status: "available",
          batteryPercent: 100,
          lat: region.base.lat + jitter(0.004),
          lng: region.base.lng + jitter(0.004),
          locked: true,
          ownership: "in_house",
          attributes: { licensePlate: `${region.org.slug.slice(0, 2).toUpperCase()}-4${Math.floor(100 + Math.random() * 900)}` },
          ratePlanId: carPlan!.id,
          orgId,
        },
        {
          code: `${region.org.slug.slice(0, 2).toUpperCase()}-CAR-02`,
          category: "car",
          status: "maintenance",
          batteryPercent: 100,
          lat: region.base.lat + jitter(0.004),
          lng: region.base.lng + jitter(0.004),
          locked: true,
          ownership: "in_house",
          attributes: { licensePlate: `${region.org.slug.slice(0, 2).toUpperCase()}-4${Math.floor(100 + Math.random() * 900)}` },
          ratePlanId: carPlan!.id,
          orgId,
        },
        {
          code: `${region.org.slug.slice(0, 2).toUpperCase()}-TRK-01`,
          category: "truck",
          status: "available",
          batteryPercent: 100,
          lat: region.base.lat + jitter(0.004),
          lng: region.base.lng + jitter(0.004),
          locked: true,
          ownership: "partner",
          partnerId: partner!.id,
          attributes: { licensePlate: `${region.org.slug.slice(0, 2).toUpperCase()}-9${Math.floor(100 + Math.random() * 900)}` },
          ratePlanId: truckPlan!.id,
          orgId,
        },
        {
          code: `${region.org.slug.slice(0, 2).toUpperCase()}-EQP-01`,
          category: "equipment",
          status: "available",
          batteryPercent: 100,
          lat: region.base.lat + jitter(0.004),
          lng: region.base.lng + jitter(0.004),
          locked: true,
          ownership: "partner",
          partnerId: partner!.id,
          attributes: { dailyRate: 45 },
          ratePlanId: null,
          orgId,
        },
      ])
      .returning();
    totalVehicles += vehicles.length;

    await db.insert(maintenanceLogsTable).values([
      { vehicleId: vehicles[2]!.id, type: "battery_swap", notes: "Routine battery swap.", performedByStaffId: opsAdmin!.id, performedAt: new Date(Date.now() - 3 * DAY), orgId },
      { vehicleId: vehicles[4]!.id, type: "inspection", notes: "Failed inspection, battery swelling -- pulled from service.", performedAt: new Date(Date.now() - 90 * DAY), orgId },
      { vehicleId: vehicles[6]!.id, type: "repair", notes: "Windshield chip repair scheduled.", performedByStaffId: opsAdmin!.id, performedAt: new Date(Date.now() - 1 * DAY), orgId },
    ]);

    const now = Date.now();
    await db.insert(ridesTable).values([
      {
        vehicleId: vehicles[3]!.id,
        orgId,
        riderName: "Aaliyah Charles",
        status: "in_progress",
        startLat: vehicles[3]!.lat,
        startLng: vehicles[3]!.lng,
        startedAt: new Date(now - 8 * 60 * 1000),
      },
      {
        vehicleId: vehicles[1]!.id,
        orgId,
        riderName: "Marcus Providence",
        status: "completed",
        startLat: vehicles[1]!.lat,
        startLng: vehicles[1]!.lng,
        endLat: vehicles[1]!.lat + 0.002,
        endLng: vehicles[1]!.lng + 0.002,
        startedAt: new Date(now - 3 * 60 * 60 * 1000),
        endedAt: new Date(now - 3 * 60 * 60 * 1000 + 14 * 60 * 1000),
        distanceMeters: 950,
        durationSeconds: 14 * 60,
        fare: 4.5,
      },
    ]);
    totalRides += 2;

    await db.update(vehiclesTable).set({ status: "in_ride" }).where(eq(vehiclesTable.id, vehicles[6]!.id));
    await db.insert(bookingsTable).values([
      {
        vehicleId: vehicles[6]!.id,
        orgId,
        customerName: "Deshawn Roberts",
        status: "active",
        rateType: "daily",
        rate: truckPlan!.dailyRate!,
        startAt: new Date(now - 6 * 60 * 60 * 1000),
        plannedEndAt: new Date(now + 18 * 60 * 60 * 1000),
      },
      {
        vehicleId: vehicles[5]!.id,
        orgId,
        customerName: "Priya Ramnarine",
        status: "reserved",
        rateType: "hourly",
        rate: carPlan!.hourlyRate!,
        startAt: new Date(now + 2 * 60 * 60 * 1000),
        plannedEndAt: new Date(now + 6 * 60 * 60 * 1000),
      },
    ]);
    totalBookings += 2;

    console.log(`Seeded ${region.org.name}: ${vehicles.length} vehicles, 1 partner, 2 zones, 4 rate plans, 3 maintenance logs, 2 rides, 2 bookings.`);
  }

  console.log(
    `\nDone. Head office + ${regions.length} regional orgs, ${totalVehicles} vehicles total, ${totalRides} rides, ${totalBookings} bookings, 3 billing plans, ${1 + regions.length} subscriptions.`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
