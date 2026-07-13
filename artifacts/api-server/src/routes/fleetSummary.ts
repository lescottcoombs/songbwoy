import { Router, type IRouter } from "express";
import { and, eq, gte, count } from "drizzle-orm";
import { db, vehiclesTable, ridesTable, zonesTable, staffTable } from "@workspace/db";
import { GetFleetSummaryResponse, ListAlertsResponse } from "@workspace/api-zod";
import { requireStaff } from "../middlewares/fleetAuth";
import { LOW_BATTERY_THRESHOLD, MAINTENANCE_OVERDUE_DAYS } from "../lib/fleet";

const router: IRouter = Router();

const VEHICLE_STATUSES = ["available", "in_ride", "low_battery", "maintenance", "out_of_service"] as const;

router.get("/fleet/summary", requireStaff, async (_req, res): Promise<void> => {
  const vehicles = await db.select().from(vehiclesTable);
  const [{ value: zonesCount }] = await db.select({ value: count() }).from(zonesTable);
  const [{ value: staffCount }] = await db.select({ value: count() }).from(staffTable);

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const todaysRides = await db
    .select()
    .from(ridesTable)
    .where(gte(ridesTable.startedAt, startOfToday));

  const activeRidesCount = vehicles.filter((v) => v.status === "in_ride").length;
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

  res.json(
    GetFleetSummaryResponse.parse({
      totalVehicles: vehicles.length,
      vehiclesByStatus,
      activeRidesCount,
      ridesTodayCount,
      revenueTodayTotal,
      openAlertsCount,
      zonesCount,
      staffCount,
    }),
  );
});

export default router;
