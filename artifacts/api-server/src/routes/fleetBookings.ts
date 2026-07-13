import { Router, type IRouter } from "express";
import { and, eq, desc } from "drizzle-orm";
import { db, bookingsTable, vehiclesTable } from "@workspace/db";
import {
  ListBookingsQueryParams,
  ListBookingsResponse,
  CreateBookingBody,
  CreateBookingResponse,
  UpdateBookingParams,
  UpdateBookingBody,
  UpdateBookingResponse,
} from "@workspace/api-zod";
import { requireStaff, requireRole } from "../middlewares/fleetAuth";

const router: IRouter = Router();

const BOOKABLE_CATEGORIES = ["car", "truck", "equipment"] as const;

function serializeBooking(row: typeof bookingsTable.$inferSelect, vehicleCode: string) {
  return {
    id: row.id,
    orgId: row.orgId,
    vehicleId: row.vehicleId,
    vehicleCode,
    customerName: row.customerName,
    status: row.status as "reserved" | "active" | "completed" | "cancelled",
    rateType: row.rateType as "hourly" | "daily",
    rate: row.rate,
    startAt: row.startAt.toISOString(),
    plannedEndAt: row.plannedEndAt.toISOString(),
    actualReturnAt: row.actualReturnAt ? row.actualReturnAt.toISOString() : null,
    totalCost: row.totalCost,
    createdAt: row.createdAt.toISOString(),
  };
}

router.get("/fleet/bookings", requireStaff, async (req, res): Promise<void> => {
  const parsed = ListBookingsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { vehicleId, status, limit } = parsed.data;

  const rows = await db
    .select({ booking: bookingsTable, vehicleCode: vehiclesTable.code })
    .from(bookingsTable)
    .innerJoin(vehiclesTable, eq(bookingsTable.vehicleId, vehiclesTable.id))
    .where(eq(bookingsTable.orgId, req.orgId!))
    .orderBy(desc(bookingsTable.startAt))
    .limit(limit);

  let data = rows.map(({ booking, vehicleCode }) => serializeBooking(booking, vehicleCode));
  if (vehicleId !== undefined) data = data.filter((b) => b.vehicleId === vehicleId);
  if (status) data = data.filter((b) => b.status === status);

  res.json(ListBookingsResponse.parse(data));
});

router.post("/fleet/bookings", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const parsed = CreateBookingBody.safeParse(req.body);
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
  if (!BOOKABLE_CATEGORIES.includes(vehicle.category as (typeof BOOKABLE_CATEGORIES)[number])) {
    res.status(400).json({ error: `Vehicle ${vehicle.code} is a ${vehicle.category}, not bookable for hourly/daily rental` });
    return;
  }
  if (vehicle.status !== "available") {
    res.status(400).json({ error: `Vehicle ${vehicle.code} is not currently available` });
    return;
  }
  if (input.plannedEndAt <= input.startAt) {
    res.status(400).json({ error: "plannedEndAt must be after startAt" });
    return;
  }

  const [row] = await db
    .insert(bookingsTable)
    .values({
      vehicleId: input.vehicleId,
      customerName: input.customerName,
      status: "reserved",
      rateType: input.rateType,
      rate: input.rate,
      startAt: input.startAt,
      plannedEndAt: input.plannedEndAt,
      orgId,
    })
    .returning();

  req.log.info({ bookingId: row!.id, vehicleId: input.vehicleId }, "Reserved booking");
  res.status(201).json(CreateBookingResponse.parse(serializeBooking(row!, vehicle.code)));
});

router.patch("/fleet/bookings/:id", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const paramsParsed = UpdateBookingParams.safeParse(req.params);
  if (!paramsParsed.success) {
    res.status(400).json({ error: paramsParsed.error.message });
    return;
  }
  const bodyParsed = UpdateBookingBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }

  const { id } = paramsParsed.data;
  const [existing] = await db
    .select()
    .from(bookingsTable)
    .where(and(eq(bookingsTable.id, id), eq(bookingsTable.orgId, req.orgId!)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: `Booking ${id} not found` });
    return;
  }

  const input = bodyParsed.data;

  const [row] = await db
    .update(bookingsTable)
    .set({
      status: input.status,
      plannedEndAt: input.plannedEndAt ?? existing.plannedEndAt,
      actualReturnAt: input.status === "completed" ? (input.actualReturnAt ?? new Date()) : existing.actualReturnAt,
      totalCost: input.totalCost ?? existing.totalCost,
    })
    .where(eq(bookingsTable.id, id))
    .returning();

  // Mirror ride semantics: an active booking occupies the vehicle; ending it frees it back up.
  if (input.status === "active") {
    await db.update(vehiclesTable).set({ status: "in_ride", locked: false, updatedAt: new Date() }).where(eq(vehiclesTable.id, row!.vehicleId));
  } else if (input.status === "completed" || input.status === "cancelled") {
    await db
      .update(vehiclesTable)
      .set({ status: "available", locked: true, updatedAt: new Date() })
      .where(and(eq(vehiclesTable.id, row!.vehicleId), eq(vehiclesTable.status, "in_ride")));
  }

  const [vehicle] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.id, row!.vehicleId)).limit(1);
  res.json(UpdateBookingResponse.parse(serializeBooking(row!, vehicle!.code)));
});

export default router;
