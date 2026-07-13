import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, vehiclesTable, zonesTable } from "@workspace/db";
import {
  ListVehiclesQueryParams,
  ListVehiclesResponse,
  CreateVehicleBody,
  CreateVehicleResponse,
  UpdateVehicleParams,
  UpdateVehicleBody,
  UpdateVehicleResponse,
  DeleteVehicleParams,
} from "@workspace/api-zod";
import { requireStaff, requireRole } from "../middlewares/fleetAuth";
import { isPointInPolygon } from "../lib/fleet";

const router: IRouter = Router();

async function computeWithinZoneIds(lat: number, lng: number): Promise<number[]> {
  const zones = await db.select().from(zonesTable);
  return zones.filter((z) => isPointInPolygon({ lat, lng }, z.boundary)).map((z) => z.id);
}

function serializeVehicle(row: typeof vehiclesTable.$inferSelect, withinZoneIds: number[]) {
  return {
    id: row.id,
    code: row.code,
    status: row.status as "available" | "in_ride" | "low_battery" | "maintenance" | "out_of_service",
    batteryPercent: row.batteryPercent,
    lat: row.lat,
    lng: row.lng,
    locked: row.locked,
    ratePlanId: row.ratePlanId,
    withinZoneIds,
    lastPingAt: row.lastPingAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

router.get("/fleet/vehicles", requireStaff, async (req, res): Promise<void> => {
  const parsed = ListVehiclesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { status, zoneId } = parsed.data;

  let rows = await db.select().from(vehiclesTable);
  if (status) rows = rows.filter((r) => r.status === status);

  const zones = await db.select().from(zonesTable);
  let data = rows.map((r) => {
    const withinZoneIds = zones.filter((z) => isPointInPolygon(r, z.boundary)).map((z) => z.id);
    return serializeVehicle(r, withinZoneIds);
  });

  if (zoneId !== undefined) {
    data = data.filter((v) => v.withinZoneIds.includes(zoneId));
  }

  res.json(ListVehiclesResponse.parse(data));
});

router.post("/fleet/vehicles", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const parsed = CreateVehicleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = parsed.data;

  const [row] = await db
    .insert(vehiclesTable)
    .values({
      code: input.code,
      status: input.status,
      batteryPercent: input.batteryPercent,
      lat: input.lat,
      lng: input.lng,
      locked: input.locked,
      ratePlanId: input.ratePlanId ?? null,
    })
    .returning();

  const withinZoneIds = await computeWithinZoneIds(row!.lat, row!.lng);
  req.log.info({ vehicleId: row!.id, code: row!.code }, "Added vehicle to fleet");
  res.status(201).json(CreateVehicleResponse.parse(serializeVehicle(row!, withinZoneIds)));
});

router.patch("/fleet/vehicles/:id", requireStaff, async (req, res): Promise<void> => {
  const paramsParsed = UpdateVehicleParams.safeParse(req.params);
  if (!paramsParsed.success) {
    res.status(400).json({ error: paramsParsed.error.message });
    return;
  }
  const bodyParsed = UpdateVehicleBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }

  const { id } = paramsParsed.data;
  const [existing] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.id, id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: `Vehicle ${id} not found` });
    return;
  }

  const updates = bodyParsed.data;
  const [row] = await db
    .update(vehiclesTable)
    .set({
      ...updates,
      ratePlanId: updates.ratePlanId === undefined ? undefined : updates.ratePlanId,
      updatedAt: new Date(),
    })
    .where(eq(vehiclesTable.id, id))
    .returning();

  const withinZoneIds = await computeWithinZoneIds(row!.lat, row!.lng);
  res.json(UpdateVehicleResponse.parse(serializeVehicle(row!, withinZoneIds)));
});

router.delete("/fleet/vehicles/:id", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const parsed = DeleteVehicleParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { id } = parsed.data;

  const [existing] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.id, id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: `Vehicle ${id} not found` });
    return;
  }

  await db.delete(vehiclesTable).where(eq(vehiclesTable.id, id));
  res.status(204).end();
});

export default router;
