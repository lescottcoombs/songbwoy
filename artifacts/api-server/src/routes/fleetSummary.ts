import { Router, type IRouter } from "express";
import { and, eq, gte, count } from "drizzle-orm";
import { db, vehiclesTable, ridesTable, zonesTable, staffTable, bookingsTable } from "@workspace/db";
import { GetFleetSummaryResponse, ListAlertsResponse } from "@workspace/api-zod";
import { requireStaff } from "../middlewares/fleetAuth";
import { LOW_BATTERY_THRESHOLD, MAINTENANCE_OVERDUE_DAYS } from "../lib/fleet";

const router: IRouter = Router();

const VEHICLE_STATUSES = ["available", "in_ride", "low_battery", "maintenance", "out_of_service"] as const;
const VEHICLE_CATEGORIES = ["escooter", "ebike", "car", "truck", "equipment"] as const;
// Rides (per-minute, no planned end) only apply to the escooter/e-bike vertical;
// cars/trucks/equipment use the separate hourly/daily Bookings flow instead, so
// they must not be double-counted as "active rides" even though both use the
// vehicle status "in_ride" under the hood.
const RIDE_CATEGORIES = ["escooter", "ebike"] as const;

/** Computes a FleetSummary for a single organization (no cross-org aggregation). */
export async function computeOrgSummary(orgId: number) {
  const vehicles = await db.select().from(vehiclesTable).where(eq(vehiclesTable.orgId, orgId));
  const [{ value: zonesCount }] = await db.select({ value: count() }).from(zonesTable).where(eq(zonesTable.orgId, orgId));
  const [{ value: staffCount }] = await db.select({ value: count() }).from(staffTable).where(eq(staffTable.orgId, orgId));
  const [{ value: activeBookingsCount }] = await db
    .select({ value: count() })
    .from(bookingsTable)
    .where(and(eq(bookingsTable.orgId, orgId), eq(bookingsTable.status, "active")));

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const todaysRides = await db
    .select()
    .from(ridesTable)
    .where(and(eq(ridesTable.orgId, orgId), gte(ridesTable.startedAt, startOfToday)));

  const activeRidesCount = vehicles.filter(
    (v) => v.status === "in_ride" && RIDE_CATEGORIES.includes(v.category as (typeof RIDE_CATEGORIES)[number]),
  ).length;
  const ridesTodayCount = todaysRides.length;
  const revenueTodayTotal = todaysRides.reduce((sum, r) => sum + (r.fare ?? 0), 0);

  const overdueCutoff = Date.now() - MAINTENANCE_OVERDUE_DAYS * 24 * 60 * 60 * 1000;
  const openAlertsCount = vehicles.filter(
    (v) =>
      v.batteryPercent <= LOW_BATTERY_THRESHOLD ||
      v.status === "maintenance" ||
      v.status === "out_of_service" ||
      v.createdAt.getTime() < overdueCutoff,
  ).length;

  const vehiclesByStatus = VEHICLE_STATUSES.map((status) => ({
    status,
    count: vehicles.filter((v) => v.status === status).length,
  }));
  const vehiclesByCategory = VEHICLE_CATEGORIES.map((category) => ({
    category,
    count: vehicles.filter((v) => v.category === category).length,
  }));

  return {
    totalVehicles: vehicles.length,
    vehiclesByStatus,
    vehiclesByCategory,
    activeRidesCount,
    activeBookingsCount,
    ridesTodayCount,
    revenueTodayTotal,
    openAlertsCount,
    zonesCount,
    staffCount,
  };
}

router.get("/fleet/summary", requireStaff, async (req, res): Promise<void> => {
  res.json(GetFleetSummaryResponse.parse(await computeOrgSummary(req.orgId!)));
});

export default router;
