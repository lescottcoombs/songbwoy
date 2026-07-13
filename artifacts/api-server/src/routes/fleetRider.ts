import { Router, type IRouter } from "express";
import { and, eq, ilike, desc, lt, gt, inArray } from "drizzle-orm";
import {
  db,
  organizationsTable,
  vehiclesTable,
  ratePlansTable,
  ridesTable,
  bookingsTable,
  EXCLUSION_VIOLATION_ERROR_CODE,
} from "@workspace/db";
import { notifyPartner } from "./fleetPartnerPortal";
import {
  ListRiderOrgsResponse,
  ListRiderVehiclesQueryParams,
  ListRiderVehiclesResponse,
  StartRiderRideBody,
  StartRiderRideResponse,
  EndRiderRideParams,
  EndRiderRideBody,
  EndRiderRideResponse,
  CreateRiderBookingBody,
  CreateRiderBookingResponse,
  CancelRiderBookingParams,
  CancelRiderBookingResponse,
  GetMyRentalsQueryParams,
  GetMyRentalsResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

type Category = "escooter" | "ebike" | "car" | "truck" | "equipment";
const RIDE_CATEGORIES: Category[] = ["escooter", "ebike"];
const BOOKABLE_CATEGORIES: Category[] = ["car", "truck", "equipment"];

function isBookingOverlapViolation(err: unknown): boolean {
  return (err as { code?: string } | undefined)?.code === EXCLUSION_VIOLATION_ERROR_CODE;
}

/** Rider-friendly price string derived from a vehicle's assigned rate plan. */
function priceLabel(category: Category, plan: typeof ratePlansTable.$inferSelect | undefined): string {
  if (!plan) return "Contact staff";
  if (RIDE_CATEGORIES.includes(category)) {
    return `$${plan.perMinuteRate.toFixed(2)}/min`;
  }
  if (plan.dailyRate != null) return `$${plan.dailyRate.toFixed(2)}/day`;
  if (plan.hourlyRate != null) return `$${plan.hourlyRate.toFixed(2)}/hr`;
  return "Contact staff";
}

function serializeRiderVehicle(row: typeof vehiclesTable.$inferSelect, plan: typeof ratePlansTable.$inferSelect | undefined) {
  const category = row.category as Category;
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    category,
    status: row.status as "available" | "in_ride" | "low_battery" | "maintenance" | "out_of_service",
    batteryPercent: row.batteryPercent,
    lat: row.lat,
    lng: row.lng,
    ownership: row.ownership as "in_house" | "partner",
    attributes: row.attributes,
    bookingType: RIDE_CATEGORIES.includes(category) ? ("instant" as const) : ("reserve" as const),
    priceLabel: priceLabel(category, plan),
  };
}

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

/** Public. Leaf organizations (no children) are the regions a rider can browse. */
router.get("/rider/orgs", async (_req, res): Promise<void> => {
  const orgs = await db.select().from(organizationsTable);
  const parentIds = new Set(orgs.map((o) => o.parentOrgId).filter((id): id is number => id != null));
  const leafOrgs = orgs.filter((o) => !parentIds.has(o.id));
  res.json(ListRiderOrgsResponse.parse(leafOrgs.map((o) => ({ id: o.id, name: o.name, slug: o.slug }))));
});

router.get("/rider/vehicles", async (req, res): Promise<void> => {
  const parsed = ListRiderVehiclesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { orgId, category, status } = parsed.data;

  let rows = await db.select().from(vehiclesTable).where(eq(vehiclesTable.orgId, orgId));
  rows = rows.filter((r) => r.status === (status ?? "available"));
  if (category) rows = rows.filter((r) => r.category === category);

  const planIds = [...new Set(rows.map((r) => r.ratePlanId).filter((id): id is number => id != null))];
  const plans = planIds.length > 0 ? await db.select().from(ratePlansTable).where(inArray(ratePlansTable.id, planIds)) : [];
  const planById = new Map(plans.map((p) => [p.id, p]));

  const data = rows.map((r) => serializeRiderVehicle(r, r.ratePlanId != null ? planById.get(r.ratePlanId) : undefined));
  res.json(ListRiderVehiclesResponse.parse(data));
});

router.post("/rider/rides", async (req, res): Promise<void> => {
  const parsed = StartRiderRideBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = parsed.data;

  const [vehicle] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.id, input.vehicleId)).limit(1);
  if (!vehicle) {
    res.status(400).json({ error: `Vehicle ${input.vehicleId} not found` });
    return;
  }
  if (!RIDE_CATEGORIES.includes(vehicle.category as Category)) {
    res.status(400).json({ error: `Vehicle ${vehicle.code} is a ${vehicle.category}, not available for instant rides -- reserve it instead` });
    return;
  }
  if (vehicle.status !== "available") {
    res.status(400).json({ error: `Vehicle ${vehicle.code} is not currently available` });
    return;
  }

  const [row] = await db
    .insert(ridesTable)
    .values({
      vehicleId: input.vehicleId,
      orgId: vehicle.orgId,
      riderName: input.riderName,
      status: "in_progress",
      startLat: input.startLat,
      startLng: input.startLng,
    })
    .returning();

  await db.update(vehiclesTable).set({ status: "in_ride", locked: false, updatedAt: new Date() }).where(eq(vehiclesTable.id, vehicle.id));

  req.log.info({ rideId: row!.id, vehicleId: vehicle.id }, "Rider started a ride");
  res.status(201).json(StartRiderRideResponse.parse(serializeRide(row!, vehicle.code)));
});

router.patch("/rider/rides/:id/end", async (req, res): Promise<void> => {
  const paramsParsed = EndRiderRideParams.safeParse(req.params);
  if (!paramsParsed.success) {
    res.status(400).json({ error: paramsParsed.error.message });
    return;
  }
  const bodyParsed = EndRiderRideBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }
  const { id } = paramsParsed.data;

  const [existing] = await db.select().from(ridesTable).where(eq(ridesTable.id, id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: `Ride ${id} not found` });
    return;
  }
  if (existing.status !== "in_progress") {
    res.status(400).json({ error: `Ride ${id} has already ended` });
    return;
  }

  const [vehicle] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.id, existing.vehicleId)).limit(1);
  const plan = vehicle?.ratePlanId != null ? (await db.select().from(ratePlansTable).where(eq(ratePlansTable.id, vehicle.ratePlanId)).limit(1))[0] : undefined;

  const endedAt = new Date();
  const durationSeconds = Math.max(0, (endedAt.getTime() - existing.startedAt.getTime()) / 1000);
  const durationMinutes = durationSeconds / 60;
  const fare = plan ? Math.round((plan.unlockFee + plan.perMinuteRate * durationMinutes) * 100) / 100 : 0;

  const input = bodyParsed.data;
  const [row] = await db
    .update(ridesTable)
    .set({
      status: "completed",
      endLat: input.endLat ?? existing.startLat,
      endLng: input.endLng ?? existing.startLng,
      endedAt,
      durationSeconds,
      fare,
    })
    .where(eq(ridesTable.id, id))
    .returning();

  if (vehicle && vehicle.status === "in_ride") {
    await db.update(vehiclesTable).set({ status: "available", locked: true, updatedAt: new Date() }).where(eq(vehiclesTable.id, vehicle.id));
  }

  req.log.info({ rideId: id, fare }, "Rider ended a ride");
  res.json(EndRiderRideResponse.parse(serializeRide(row!, vehicle?.code ?? "")));
});

router.post("/rider/bookings", async (req, res): Promise<void> => {
  const parsed = CreateRiderBookingBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = parsed.data;

  const [vehicle] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.id, input.vehicleId)).limit(1);
  if (!vehicle) {
    res.status(400).json({ error: `Vehicle ${input.vehicleId} not found` });
    return;
  }
  if (!BOOKABLE_CATEGORIES.includes(vehicle.category as Category)) {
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

  const plan = vehicle.ratePlanId != null ? (await db.select().from(ratePlansTable).where(eq(ratePlansTable.id, vehicle.ratePlanId)).limit(1))[0] : undefined;
  if (!plan) {
    res.status(400).json({ error: `Vehicle ${vehicle.code} has no rate plan assigned yet -- contact staff` });
    return;
  }
  const durationHours = (input.plannedEndAt.getTime() - input.startAt.getTime()) / (1000 * 60 * 60);
  let rateType: "hourly" | "daily";
  let rate: number;
  if (plan.dailyRate != null && durationHours >= 24) {
    rateType = "daily";
    rate = plan.dailyRate;
  } else if (plan.hourlyRate != null) {
    rateType = "hourly";
    rate = plan.hourlyRate;
  } else if (plan.dailyRate != null) {
    rateType = "daily";
    rate = plan.dailyRate;
  } else {
    res.status(400).json({ error: `Vehicle ${vehicle.code}'s rate plan has no hourly or daily rate configured -- contact staff` });
    return;
  }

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
        orgId: vehicle.orgId,
        customerName: input.riderName,
        status: "reserved",
        rateType,
        rate,
        startAt: input.startAt,
        plannedEndAt: input.plannedEndAt,
      })
      .returning() as [typeof bookingsTable.$inferSelect];
  } catch (err) {
    if (isBookingOverlapViolation(err)) {
      res.status(409).json({ error: `Vehicle ${vehicle.code} was just booked for an overlapping window by another request` });
      return;
    }
    throw err;
  }

  if (vehicle.ownership === "partner" && vehicle.partnerId) {
    await notifyPartner(vehicle.partnerId, vehicle.orgId, {
      type: "booking_created",
      severity: "info",
      title: `${vehicle.code} was booked`,
      message: `Prepare ${vehicle.code} for pickup -- booked by ${input.riderName} from ${input.startAt.toISOString()} to ${input.plannedEndAt.toISOString()}.`,
      vehicleId: vehicle.id,
      bookingId: row.id,
    });
  }

  req.log.info({ bookingId: row.id, vehicleId: input.vehicleId }, "Rider reserved a booking");
  res.status(201).json(CreateRiderBookingResponse.parse(serializeBooking(row, vehicle.code)));
});

router.patch("/rider/bookings/:id/cancel", async (req, res): Promise<void> => {
  const parsed = CancelRiderBookingParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { id } = parsed.data;

  const [existing] = await db.select().from(bookingsTable).where(eq(bookingsTable.id, id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: `Booking ${id} not found` });
    return;
  }
  if (existing.status === "completed" || existing.status === "cancelled") {
    res.status(400).json({ error: `Booking ${id} is already ${existing.status}` });
    return;
  }

  const [row] = await db.update(bookingsTable).set({ status: "cancelled" }).where(eq(bookingsTable.id, id)).returning();

  if (existing.status === "active") {
    await db
      .update(vehiclesTable)
      .set({ status: "available", locked: true, updatedAt: new Date() })
      .where(and(eq(vehiclesTable.id, existing.vehicleId), eq(vehiclesTable.status, "in_ride")));
  }

  const [vehicle] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.id, existing.vehicleId)).limit(1);
  if (vehicle?.ownership === "partner" && vehicle.partnerId) {
    await notifyPartner(vehicle.partnerId, vehicle.orgId, {
      type: "booking_cancelled",
      severity: "info",
      title: `Booking on ${vehicle.code} was cancelled`,
      message: `The booking scheduled from ${existing.startAt.toISOString()} to ${existing.plannedEndAt.toISOString()} was cancelled.`,
      vehicleId: vehicle.id,
      bookingId: id,
    });
  }
  req.log.info({ bookingId: id }, "Rider cancelled a booking");
  res.json(CancelRiderBookingResponse.parse(serializeBooking(row!, vehicle?.code ?? "")));
});

router.get("/rider/my-rentals", async (req, res): Promise<void> => {
  const parsed = GetMyRentalsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { riderName } = parsed.data;

  const rideRows = await db
    .select({ ride: ridesTable, vehicleCode: vehiclesTable.code })
    .from(ridesTable)
    .innerJoin(vehiclesTable, eq(ridesTable.vehicleId, vehiclesTable.id))
    .where(ilike(ridesTable.riderName, riderName))
    .orderBy(desc(ridesTable.startedAt));

  const bookingRows = await db
    .select({ booking: bookingsTable, vehicleCode: vehiclesTable.code })
    .from(bookingsTable)
    .innerJoin(vehiclesTable, eq(bookingsTable.vehicleId, vehiclesTable.id))
    .where(ilike(bookingsTable.customerName, riderName))
    .orderBy(desc(bookingsTable.startAt));

  res.json(
    GetMyRentalsResponse.parse({
      rides: rideRows.map(({ ride, vehicleCode }) => serializeRide(ride, vehicleCode)),
      bookings: bookingRows.map(({ booking, vehicleCode }) => serializeBooking(booking, vehicleCode)),
    }),
  );
});

export default router;
