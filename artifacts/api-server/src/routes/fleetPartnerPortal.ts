import { Router, type IRouter } from "express";
import { and, eq, desc, count, inArray } from "drizzle-orm";
import {
  db,
  vehiclesTable,
  zonesTable,
  partnersTable,
  bookingsTable,
  partnerNotificationsTable,
  type PartnerNotification,
} from "@workspace/db";
import {
  GetPartnerPortalMeResponse,
  ListPartnerPortalVehiclesResponse,
  UpdatePartnerPortalVehicleParams,
  UpdatePartnerPortalVehicleBody,
  UpdatePartnerPortalVehicleResponse,
  ListPartnerPortalNotificationsResponse,
  MarkPartnerNotificationReadParams,
  MarkPartnerNotificationReadResponse,
  MarkAllPartnerNotificationsReadResponse,
} from "@workspace/api-zod";
import { requirePartnerUser } from "../middlewares/fleetAuth";
import { isPointInPolygon } from "../lib/fleet";
import { validatePartnerVehicleAttributes, type VehicleCategory } from "../lib/vehicleAttributes";
import { diffVehicleChanges, insertVehicleActivity } from "../lib/vehicleActivity";

const router: IRouter = Router();

// How far ahead of a reserved booking's plannedEndAt (for active bookings) a
// "return due soon" alert fires, and how often a low-battery/overdue
// condition gets re-notified rather than spamming every sweep tick.
const RETURN_DUE_SOON_WINDOW_MS = 3 * 60 * 60 * 1000; // 3 hours
const LOW_BATTERY_THRESHOLD = 20;

function serializeNotification(row: PartnerNotification) {
  return {
    id: row.id,
    partnerId: row.partnerId,
    orgId: row.orgId,
    type: row.type as
      | "booking_created"
      | "booking_cancelled"
      | "return_due_soon"
      | "return_overdue"
      | "low_battery"
      | "listing_edited_by_staff",
    severity: row.severity as "info" | "warning" | "critical",
    title: row.title,
    message: row.message,
    vehicleId: row.vehicleId,
    bookingId: row.bookingId,
    isRead: row.isRead,
    createdAt: row.createdAt.toISOString(),
  };
}

function serializeVehicle(row: typeof vehiclesTable.$inferSelect, withinZoneIds: number[]) {
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    category: row.category as "escooter" | "ebike" | "car" | "truck" | "equipment",
    status: row.status as "available" | "in_ride" | "low_battery" | "maintenance" | "out_of_service",
    batteryPercent: row.batteryPercent,
    lat: row.lat,
    lng: row.lng,
    locked: row.locked,
    ownership: row.ownership as "in_house" | "partner",
    partnerId: row.partnerId,
    attributes: row.attributes,
    ratePlanId: row.ratePlanId,
    withinZoneIds,
    lastPingAt: row.lastPingAt.toISOString(),
    lastEditedBySource: row.lastEditedBySource as "staff" | "partner" | null,
    lastEditedByLabel: row.lastEditedByLabel,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

router.get("/fleet/partner-portal/me", requirePartnerUser, async (req, res): Promise<void> => {
  const partnerUser = req.partnerUser!;
  const [partner] = await db.select().from(partnersTable).where(eq(partnersTable.id, partnerUser.partnerId)).limit(1);
  res.json(
    GetPartnerPortalMeResponse.parse({
      partnerUserId: partnerUser.id,
      partnerId: partnerUser.partnerId,
      partnerName: partner?.name ?? "Unknown partner",
      orgId: partnerUser.orgId,
      name: partnerUser.name,
      email: partnerUser.email,
    }),
  );
});

// Read-only aside from the fields exposed by PATCH below -- a partner sees
// only the vehicles supplied by their own company, never another partner's
// or the org's in-house fleet.
router.get("/fleet/partner-portal/vehicles", requirePartnerUser, async (req, res): Promise<void> => {
  const partnerId = req.partnerUser!.partnerId;
  const orgId = req.orgId!;

  const rows = await db
    .select()
    .from(vehiclesTable)
    .where(and(eq(vehiclesTable.partnerId, partnerId), eq(vehiclesTable.orgId, orgId)));
  const zones = await db.select().from(zonesTable).where(eq(zonesTable.orgId, orgId));
  const data = rows.map((r) => {
    const withinZoneIds = zones.filter((z) => isPointInPolygon(r, z.boundary)).map((z) => z.id);
    return serializeVehicle(r, withinZoneIds);
  });

  res.json(ListPartnerPortalVehiclesResponse.parse(data));
});

// Partners may keep their own license plate, daily rate override, and a
// narrow set of operational statuses current. Everything else about the
// vehicle -- category, ownership/partner assignment, pricing plan, code,
// location/lock/battery telemetry -- stays staff-only (fleetVehicles.ts),
// which also gives staff full oversight of (and the ability to revert) any
// change a partner makes here.
router.patch("/fleet/partner-portal/vehicles/:id", requirePartnerUser, async (req, res): Promise<void> => {
  const paramsParsed = UpdatePartnerPortalVehicleParams.safeParse(req.params);
  if (!paramsParsed.success) {
    res.status(400).json({ error: paramsParsed.error.message });
    return;
  }
  const bodyParsed = UpdatePartnerPortalVehicleBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }

  const { id } = paramsParsed.data;
  const partnerId = req.partnerUser!.partnerId;
  const orgId = req.orgId!;

  const [existing] = await db
    .select()
    .from(vehiclesTable)
    .where(and(eq(vehiclesTable.id, id), eq(vehiclesTable.partnerId, partnerId), eq(vehiclesTable.orgId, orgId)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: `Vehicle ${id} not found` });
    return;
  }

  const updates = bodyParsed.data;
  let nextAttributes: (typeof existing)["attributes"] | undefined;
  if (updates.attributes !== undefined) {
    const attributesResult = validatePartnerVehicleAttributes(existing.category as VehicleCategory, updates.attributes);
    if (attributesResult.error) {
      res.status(400).json({ error: attributesResult.error });
      return;
    }
    nextAttributes = attributesResult.data;
  }

  const partnerUserName = req.partnerUser!.name ?? "Partner contact";
  const changes = diffVehicleChanges(existing, updates, nextAttributes);
  const touchedActivityFields = Object.keys(changes).length > 0;

  const [row] = await db
    .update(vehiclesTable)
    .set({
      ...updates,
      attributes: nextAttributes,
      updatedAt: new Date(),
      ...(touchedActivityFields ? { lastEditedBySource: "partner" as const, lastEditedByLabel: partnerUserName } : {}),
    })
    .where(eq(vehiclesTable.id, id))
    .returning();

  await insertVehicleActivity({
    vehicleId: id,
    orgId,
    source: "partner",
    actorLabel: partnerUserName,
    changes,
  });

  const zones = await db.select().from(zonesTable).where(eq(zonesTable.orgId, orgId));
  const withinZoneIds = zones.filter((z) => isPointInPolygon(row!, z.boundary)).map((z) => z.id);
  req.log.info({ vehicleId: row!.id, partnerId }, "Partner updated their vehicle");
  res.json(UpdatePartnerPortalVehicleResponse.parse(serializeVehicle(row!, withinZoneIds)));
});

// Most-recent-first alert inbox. Company-level, not per invited user -- a
// small partner team sharing one shared read state is an acceptable
// tradeoff for now (see partnerNotifications.ts).
router.get("/fleet/partner-portal/notifications", requirePartnerUser, async (req, res): Promise<void> => {
  const partnerId = req.partnerUser!.partnerId;

  const rows = await db
    .select()
    .from(partnerNotificationsTable)
    .where(eq(partnerNotificationsTable.partnerId, partnerId))
    .orderBy(desc(partnerNotificationsTable.createdAt))
    .limit(50);
  const [{ value: unreadCount }] = await db
    .select({ value: count() })
    .from(partnerNotificationsTable)
    .where(and(eq(partnerNotificationsTable.partnerId, partnerId), eq(partnerNotificationsTable.isRead, false)));

  res.json(
    ListPartnerPortalNotificationsResponse.parse({
      notifications: rows.map(serializeNotification),
      unreadCount,
    }),
  );
});

router.post("/fleet/partner-portal/notifications/:notificationId/read", requirePartnerUser, async (req, res): Promise<void> => {
  const parsed = MarkPartnerNotificationReadParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [updated] = await db
    .update(partnerNotificationsTable)
    .set({ isRead: true })
    .where(
      and(
        eq(partnerNotificationsTable.id, parsed.data.notificationId),
        eq(partnerNotificationsTable.partnerId, req.partnerUser!.partnerId),
      ),
    )
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Notification not found" });
    return;
  }
  res.json(MarkPartnerNotificationReadResponse.parse(serializeNotification(updated)));
});

router.post("/fleet/partner-portal/notifications/read-all", requirePartnerUser, async (req, res): Promise<void> => {
  const updated = await db
    .update(partnerNotificationsTable)
    .set({ isRead: true })
    .where(and(eq(partnerNotificationsTable.partnerId, req.partnerUser!.partnerId), eq(partnerNotificationsTable.isRead, false)))
    .returning({ id: partnerNotificationsTable.id });
  res.json(MarkAllPartnerNotificationsReadResponse.parse({ updated: updated.length }));
});

/**
 * Inserts a partner notification, but only for a partner-owned vehicle --
 * shared by both the immediate call sites (booking created/cancelled,
 * staff edits) and the periodic sweep below. Callers pass a partnerId they
 * already resolved from the vehicle/booking row.
 */
export async function notifyPartner(
  partnerId: number,
  orgId: number,
  notification: {
    type: string;
    severity: "info" | "warning" | "critical";
    title: string;
    message: string;
    vehicleId?: number | null;
    bookingId?: number | null;
  },
): Promise<void> {
  await db.insert(partnerNotificationsTable).values({
    partnerId,
    orgId,
    type: notification.type,
    severity: notification.severity,
    title: notification.title,
    message: notification.message,
    vehicleId: notification.vehicleId ?? null,
    bookingId: notification.bookingId ?? null,
  });
}

/**
 * Periodic sweep for the three alert types that aren't triggered by a single
 * request: a reserved/active booking approaching or past its plannedEndAt,
 * and a partner-owned ride vehicle sitting below the low-battery threshold.
 * Each condition is deduped against existing notification rows (per
 * vehicleId for low_battery, per bookingId for the booking-lifecycle alerts)
 * so a still-true condition doesn't re-notify on every tick.
 */
export async function runPartnerAlertSweep(): Promise<void> {
  const now = new Date();

  const activeBookings = await db
    .select({ booking: bookingsTable, partnerId: vehiclesTable.partnerId, orgId: vehiclesTable.orgId })
    .from(bookingsTable)
    .innerJoin(vehiclesTable, eq(bookingsTable.vehicleId, vehiclesTable.id))
    .where(and(inArray(bookingsTable.status, ["reserved", "active"]), eq(vehiclesTable.ownership, "partner")));

  const bookingIds = activeBookings.map((r) => r.booking.id);
  const alreadyNotifiedBookingIds = new Set(
    bookingIds.length > 0
      ? (
          await db
            .select({ bookingId: partnerNotificationsTable.bookingId, type: partnerNotificationsTable.type })
            .from(partnerNotificationsTable)
            .where(
              and(
                inArray(partnerNotificationsTable.bookingId, bookingIds),
                inArray(partnerNotificationsTable.type, ["return_due_soon", "return_overdue"]),
              ),
            )
        ).map((r) => `${r.bookingId}:${r.type}`)
      : [],
  );

  for (const { booking, partnerId, orgId } of activeBookings) {
    if (!partnerId) continue;
    const isOverdue = booking.plannedEndAt.getTime() < now.getTime();
    const isDueSoon = !isOverdue && booking.plannedEndAt.getTime() - now.getTime() <= RETURN_DUE_SOON_WINDOW_MS;

    if (isOverdue && !alreadyNotifiedBookingIds.has(`${booking.id}:return_overdue`)) {
      await notifyPartner(partnerId, orgId, {
        type: "return_overdue",
        severity: "critical",
        title: `Booking #${booking.id} is overdue for return`,
        message: `This booking was due back ${booking.plannedEndAt.toISOString()} and hasn't been marked returned.`,
        vehicleId: booking.vehicleId,
        bookingId: booking.id,
      });
    } else if (isDueSoon && !alreadyNotifiedBookingIds.has(`${booking.id}:return_due_soon`)) {
      await notifyPartner(partnerId, orgId, {
        type: "return_due_soon",
        severity: "warning",
        title: `Booking #${booking.id} is due back soon`,
        message: `This booking is due back ${booking.plannedEndAt.toISOString()}.`,
        vehicleId: booking.vehicleId,
        bookingId: booking.id,
      });
    }
  }

  // batteryPercent has no drizzle "lt a constant" filter imported here, so
  // fetch partner-owned ride vehicles and filter in JS -- this table is
  // small enough per org that this isn't a real cost.
  const partnerRideVehicles = (
    await db
      .select()
      .from(vehiclesTable)
      .where(and(eq(vehiclesTable.ownership, "partner"), inArray(vehiclesTable.category, ["escooter", "ebike"])))
  ).filter((v) => v.batteryPercent < LOW_BATTERY_THRESHOLD);

  const vehicleIds = partnerRideVehicles.map((v) => v.id);
  const alreadyNotifiedVehicleIds = new Set(
    vehicleIds.length > 0
      ? (
          await db
            .select({ vehicleId: partnerNotificationsTable.vehicleId })
            .from(partnerNotificationsTable)
            .where(and(inArray(partnerNotificationsTable.vehicleId, vehicleIds), eq(partnerNotificationsTable.type, "low_battery")))
        ).map((r) => r.vehicleId)
      : [],
  );

  for (const vehicle of partnerRideVehicles) {
    if (!vehicle.partnerId || alreadyNotifiedVehicleIds.has(vehicle.id)) continue;
    await notifyPartner(vehicle.partnerId, vehicle.orgId, {
      type: "low_battery",
      severity: "warning",
      title: `${vehicle.code} is low on battery`,
      message: `${vehicle.code} is at ${vehicle.batteryPercent}% battery -- consider swapping or charging it soon.`,
      vehicleId: vehicle.id,
    });
  }
}

let partnerAlertSweepTimer: NodeJS.Timeout | undefined;

/** Starts the periodic partner alert sweep. Safe to call once at server startup. */
export function startPartnerAlertSweep(intervalMs = 15 * 60 * 1000): void {
  if (partnerAlertSweepTimer) return;
  partnerAlertSweepTimer = setInterval(() => void runPartnerAlertSweep(), intervalMs);
  partnerAlertSweepTimer.unref?.();
}

export default router;
