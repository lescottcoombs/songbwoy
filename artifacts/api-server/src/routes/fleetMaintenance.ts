import { Router, type IRouter } from "express";
import { and, eq, desc, sql } from "drizzle-orm";
import { db, maintenanceLogsTable, staffTable, vehiclesTable } from "@workspace/db";
import {
  ListMaintenanceLogsQueryParams,
  ListMaintenanceLogsResponse,
  CreateMaintenanceLogBody,
  CreateMaintenanceLogResponse,
  ListAlertsResponse,
} from "@workspace/api-zod";
import { requireStaff } from "../middlewares/fleetAuth";
import { LOW_BATTERY_THRESHOLD, MAINTENANCE_OVERDUE_DAYS } from "../lib/fleet";

const router: IRouter = Router();

router.get("/fleet/maintenance-logs", requireStaff, async (req, res): Promise<void> => {
  const parsed = ListMaintenanceLogsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { vehicleId, limit } = parsed.data;
  const orgId = req.orgId!;

  const rows = await db
    .select({ log: maintenanceLogsTable, staffName: staffTable.name })
    .from(maintenanceLogsTable)
    .leftJoin(staffTable, eq(maintenanceLogsTable.performedByStaffId, staffTable.id))
    .where(
      and(
        eq(maintenanceLogsTable.orgId, orgId),
        vehicleId !== undefined ? eq(maintenanceLogsTable.vehicleId, vehicleId) : undefined,
      ),
    )
    .orderBy(desc(maintenanceLogsTable.performedAt))
    .limit(limit);

  const data = rows.map(({ log, staffName }) => ({
    id: log.id,
    orgId: log.orgId,
    vehicleId: log.vehicleId,
    type: log.type as "battery_swap" | "repair" | "inspection" | "other",
    notes: log.notes,
    performedByStaffId: log.performedByStaffId,
    performedByStaffName: staffName ?? null,
    performedAt: log.performedAt.toISOString(),
    createdAt: log.createdAt.toISOString(),
  }));

  res.json(ListMaintenanceLogsResponse.parse(data));
});

router.post("/fleet/maintenance-logs", requireStaff, async (req, res): Promise<void> => {
  const parsed = CreateMaintenanceLogBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = parsed.data;
  const orgId = req.orgId!;

  const [vehicle] = await db
    .select()
    .from(vehiclesTable)
    .where(and(eq(vehiclesTable.id, input.vehicleId), eq(vehiclesTable.orgId, orgId)))
    .limit(1);
  if (!vehicle) {
    res.status(400).json({ error: `Vehicle ${input.vehicleId} not found` });
    return;
  }

  const [row] = await db
    .insert(maintenanceLogsTable)
    .values({
      vehicleId: input.vehicleId,
      type: input.type,
      notes: input.notes ?? null,
      performedByStaffId: req.staff!.id,
      orgId,
      performedAt: input.performedAt ?? new Date(),
    })
    .returning();

  if ((input.type === "battery_swap" || input.type === "repair") && vehicle.status === "maintenance") {
    await db
      .update(vehiclesTable)
      .set({ status: "available", updatedAt: new Date() })
      .where(eq(vehiclesTable.id, input.vehicleId));
  }

  req.log.info({ maintenanceLogId: row!.id, vehicleId: input.vehicleId }, "Logged maintenance event");
  res.status(201).json(
    CreateMaintenanceLogResponse.parse({
      id: row!.id,
      orgId: row!.orgId,
      vehicleId: row!.vehicleId,
      type: row!.type,
      notes: row!.notes,
      performedByStaffId: row!.performedByStaffId,
      performedByStaffName: req.staff!.name,
      performedAt: row!.performedAt.toISOString(),
      createdAt: row!.createdAt.toISOString(),
    }),
  );
});

router.get("/fleet/alerts", requireStaff, async (req, res): Promise<void> => {
  const vehicles = await db.select().from(vehiclesTable).where(eq(vehiclesTable.orgId, req.orgId!));
  const lastServiced = await db
    .select({
      vehicleId: maintenanceLogsTable.vehicleId,
      lastAt: sql<string>`max(${maintenanceLogsTable.performedAt})`,
    })
    .from(maintenanceLogsTable)
    .where(eq(maintenanceLogsTable.orgId, req.orgId!))
    .groupBy(maintenanceLogsTable.vehicleId);
  const lastServicedMap = new Map(lastServiced.map((r) => [r.vehicleId, new Date(r.lastAt)]));

  const overdueCutoff = Date.now() - MAINTENANCE_OVERDUE_DAYS * 24 * 60 * 60 * 1000;

  const alerts: Array<{
    vehicleId: number;
    vehicleCode: string;
    kind: "low_battery" | "maintenance_flagged" | "out_of_service" | "maintenance_overdue";
    severity: "warning" | "critical";
    message: string;
  }> = [];

  for (const v of vehicles) {
    if (v.batteryPercent <= LOW_BATTERY_THRESHOLD) {
      alerts.push({
        vehicleId: v.id,
        vehicleCode: v.code,
        kind: "low_battery",
        severity: v.batteryPercent <= 10 ? "critical" : "warning",
        message: `${v.code} is at ${v.batteryPercent}% battery`,
      });
    }
    if (v.status === "maintenance") {
      alerts.push({
        vehicleId: v.id,
        vehicleCode: v.code,
        kind: "maintenance_flagged",
        severity: "warning",
        message: `${v.code} is flagged for maintenance`,
      });
    }
    if (v.status === "out_of_service") {
      alerts.push({
        vehicleId: v.id,
        vehicleCode: v.code,
        kind: "out_of_service",
        severity: "critical",
        message: `${v.code} is out of service`,
      });
    }
    const lastAt = lastServicedMap.get(v.id) ?? v.createdAt;
    if (lastAt.getTime() < overdueCutoff) {
      alerts.push({
        vehicleId: v.id,
        vehicleCode: v.code,
        kind: "maintenance_overdue",
        severity: "warning",
        message: `${v.code} has not been serviced in over ${MAINTENANCE_OVERDUE_DAYS} days`,
      });
    }
  }

  res.json(ListAlertsResponse.parse(alerts));
});

export default router;
