import { Router, type IRouter } from "express";
import { and, eq, desc, lt, gt, inArray } from "drizzle-orm";
import { db, bookingsTable, vehiclesTable, EXCLUSION_VIOLATION_ERROR_CODE } from "@workspace/db";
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

// The application-level overlap check above the insert/update calls below is
// a fast, friendly first line of defense, but it is not atomic with the
// write: two concurrent requests for the same vehicle/window can both pass
// the check before either commits. The real guarantee comes from a
// Postgres EXCLUDE constraint on fleet_bookings (see
// lib/db/src/schema/bookings.ts); this helper recognizes that constraint's
// violation and turns it into the same clean 409 a normal conflict gets,
// instead of surfacing a raw DB error to the client.
function isBookingOverlapViolation(err: unknown): boolean {
  return (err as { code?: string } | undefined)?.code === EXCLUSION_VIOLATION_ERROR_CODE;
}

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

  // Reject requests that overlap an existing reserved/active booking for the
  // same vehicle. Two half-open windows [startAt, plannedEndAt) overlap when
  // each one starts before the other ends.
  const conflicting = await db
    .select()
    .from(bookingsTable)
    .where(
      and(
        eq(bookingsTable.vehicleId, input.vehicleId),
        inArray(bookingsTable.status, ["reserved", "active"]),
        lt(bookingsTable.startAt, input.plannedEndAt),
        gt(bookingsTable.plannedEndAt, input.startAt),
      ),
    )
    .limit(1);
  if (conflicting.length > 0) {
    const conflict = conflicting[0]!;
    res.status(409).json({
      error: `Vehicle ${vehicle.code} is already booked from ${conflict.startAt.toISOString()} to ${conflict.plannedEndAt.toISOString()}`,
    });
    return;
  }

  let row: typeof bookingsTable.$inferSelect;
  try {
    [row] = await db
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
      .returning() as [typeof bookingsTable.$inferSelect];
  } catch (err) {
    if (isBookingOverlapViolation(err)) {
      res.status(409).json({ error: `Vehicle ${vehicle.code} was just booked for an overlapping window by another request` });
      return;
    }
    throw err;
  }

  req.log.info({ bookingId: row.id, vehicleId: input.vehicleId }, "Reserved booking");
  res.status(201).json(CreateBookingResponse.parse(serializeBooking(row, vehicle.code)));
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

  // Guard the same overlap rule on update: extending plannedEndAt, or
  // reactivating a booking back to reserved/active, must not collide with
  // another reserved/active booking on the same vehicle.
  if (input.status === "reserved" || input.status === "active") {
    const effectivePlannedEndAt = input.plannedEndAt ?? existing.plannedEndAt;
    const conflicting = await db
      .select()
      .from(bookingsTable)
      .where(
        and(
          eq(bookingsTable.vehicleId, existing.vehicleId),
          inArray(bookingsTable.status, ["reserved", "active"]),
          lt(bookingsTable.startAt, effectivePlannedEndAt),
          gt(bookingsTable.plannedEndAt, existing.startAt),
        ),
      );
    const conflict = conflicting.find((b) => b.id !== existing.id);
    if (conflict) {
      const [vehicle] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.id, existing.vehicleId)).limit(1);
      res.status(409).json({
        error: `Vehicle ${vehicle?.code ?? existing.vehicleId} is already booked from ${conflict.startAt.toISOString()} to ${conflict.plannedEndAt.toISOString()}`,
      });
      return;
    }
  }

  let row: typeof bookingsTable.$inferSelect;
  try {
    [row] = await db
      .update(bookingsTable)
      .set({
        status: input.status,
        plannedEndAt: input.plannedEndAt ?? existing.plannedEndAt,
        actualReturnAt: input.status === "completed" ? (input.actualReturnAt ?? new Date()) : existing.actualReturnAt,
        totalCost: input.totalCost ?? existing.totalCost,
      })
      .where(eq(bookingsTable.id, id))
      .returning() as [typeof bookingsTable.$inferSelect];
  } catch (err) {
    if (isBookingOverlapViolation(err)) {
      const [vehicle] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.id, existing.vehicleId)).limit(1);
      res.status(409).json({ error: `Vehicle ${vehicle?.code ?? existing.vehicleId} was just booked for an overlapping window by another request` });
      return;
    }
    throw err;
  }

  // Mirror ride semantics: an active booking occupies the vehicle; ending it frees it back up.
  if (input.status === "active") {
    await db.update(vehiclesTable).set({ status: "in_ride", locked: false, updatedAt: new Date() }).where(eq(vehiclesTable.id, row.vehicleId));
  } else if (input.status === "completed" || input.status === "cancelled") {
    await db
      .update(vehiclesTable)
      .set({ status: "available", locked: true, updatedAt: new Date() })
      .where(and(eq(vehiclesTable.id, row.vehicleId), eq(vehiclesTable.status, "in_ride")));
  }

  const [vehicle] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.id, row.vehicleId)).limit(1);
  res.json(UpdateBookingResponse.parse(serializeBooking(row, vehicle!.code)));
});

export default router;
