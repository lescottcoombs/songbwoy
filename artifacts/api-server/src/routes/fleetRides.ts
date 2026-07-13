import { Router, type IRouter } from "express";
import { and, eq, desc } from "drizzle-orm";
import { db, ridesTable, vehiclesTable } from "@workspace/db";
import {
  ListRidesQueryParams,
  ListRidesResponse,
  CreateRideBody,
  CreateRideResponse,
  UpdateRideParams,
  UpdateRideBody,
  UpdateRideResponse,
} from "@workspace/api-zod";
import { requireStaff } from "../middlewares/fleetAuth";

const router: IRouter = Router();

// Rides are the short, per-minute flow for escooters/e-bikes only. Cars,
// trucks, and equipment use the separate hourly/daily Bookings flow, so they
// must be rejected here even if called directly against the API.
const RIDE_CATEGORIES = ["escooter", "ebike"] as const;

function serializeRide(row: typeof ridesTable.$inferSelect, vehicleCode: string) {
  return {
    id: row.id,
    orgId: row.orgId,
    vehicleId: row.vehicleId,
    vehicleCode,
    riderName: row.riderName,
    status: row.status as "in_progress" | "completed" | "cancelled",
    startLat: row.startLat,
    startLng: row.startLng,
    endLat: row.endLat,
    endLng: row.endLng,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt ? row.endedAt.toISOString() : null,
    distanceMeters: row.distanceMeters,
    durationSeconds: row.durationSeconds,
    fare: row.fare,
  };
}

router.get("/fleet/rides", requireStaff, async (req, res): Promise<void> => {
  const parsed = ListRidesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { vehicleId, riderName, status, limit } = parsed.data;

  const rows = await db
    .select({ ride: ridesTable, vehicleCode: vehiclesTable.code })
    .from(ridesTable)
    .innerJoin(vehiclesTable, eq(ridesTable.vehicleId, vehiclesTable.id))
    .where(eq(ridesTable.orgId, req.orgId!))
    .orderBy(desc(ridesTable.startedAt))
    .limit(limit);

  let data = rows.map(({ ride, vehicleCode }) => serializeRide(ride, vehicleCode));
  if (vehicleId !== undefined) data = data.filter((r) => r.vehicleId === vehicleId);
  if (status) data = data.filter((r) => r.status === status);
  if (riderName) {
    const q = riderName.trim().toLowerCase();
    data = data.filter((r) => r.riderName.toLowerCase().includes(q));
  }

  res.json(ListRidesResponse.parse(data));
});

router.post("/fleet/rides", requireStaff, async (req, res): Promise<void> => {
  const parsed = CreateRideBody.safeParse(req.body);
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
  if (!RIDE_CATEGORIES.includes(vehicle.category as (typeof RIDE_CATEGORIES)[number])) {
    res.status(400).json({ error: `Vehicle ${vehicle.code} is a ${vehicle.category} and cannot be used for a ride; use a booking instead` });
    return;
  }
  if (vehicle.status === "in_ride") {
    res.status(400).json({ error: `Vehicle ${vehicle.code} is already in a ride` });
    return;
  }

  const [row] = await db
    .insert(ridesTable)
    .values({
      vehicleId: input.vehicleId,
      riderName: input.riderName,
      status: "in_progress",
      startLat: input.startLat,
      startLng: input.startLng,
      startedAt: input.startedAt ?? new Date(),
      orgId,
    })
    .returning();

  await db
    .update(vehiclesTable)
    .set({ status: "in_ride", locked: false, updatedAt: new Date() })
    .where(eq(vehiclesTable.id, input.vehicleId));

  req.log.info({ rideId: row!.id, vehicleId: input.vehicleId }, "Started ride");
  res.status(201).json(CreateRideResponse.parse(serializeRide(row!, vehicle.code)));
});

router.patch("/fleet/rides/:id", requireStaff, async (req, res): Promise<void> => {
  const paramsParsed = UpdateRideParams.safeParse(req.params);
  if (!paramsParsed.success) {
    res.status(400).json({ error: paramsParsed.error.message });
    return;
  }
  const bodyParsed = UpdateRideBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }

  const { id } = paramsParsed.data;
  const [existing] = await db
    .select()
    .from(ridesTable)
    .where(and(eq(ridesTable.id, id), eq(ridesTable.orgId, req.orgId!)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: `Ride ${id} not found` });
    return;
  }

  const input = bodyParsed.data;
  const [row] = await db
    .update(ridesTable)
    .set({
      status: input.status,
      endLat: input.endLat ?? existing.endLat,
      endLng: input.endLng ?? existing.endLng,
      endedAt: input.status !== "in_progress" ? (input.endedAt ?? new Date()) : existing.endedAt,
      distanceMeters: input.distanceMeters ?? existing.distanceMeters,
      fare: input.fare ?? existing.fare,
      durationSeconds:
        input.status !== "in_progress"
          ? ((input.endedAt ?? new Date()).getTime() - existing.startedAt.getTime()) / 1000
          : existing.durationSeconds,
    })
    .where(eq(ridesTable.id, id))
    .returning();

  if (input.status !== "in_progress") {
    await db
      .update(vehiclesTable)
      .set({ status: "available", locked: true, updatedAt: new Date() })
      .where(and(eq(vehiclesTable.id, row!.vehicleId), eq(vehiclesTable.status, "in_ride")));
  }

  const [vehicle] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.id, row!.vehicleId)).limit(1);
  res.json(UpdateRideResponse.parse(serializeRide(row!, vehicle!.code)));
});

export default router;
