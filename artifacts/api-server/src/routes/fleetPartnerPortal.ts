import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, vehiclesTable, zonesTable, partnersTable } from "@workspace/db";
import {
  GetPartnerPortalMeResponse,
  ListPartnerPortalVehiclesResponse,
  UpdatePartnerPortalVehicleParams,
  UpdatePartnerPortalVehicleBody,
  UpdatePartnerPortalVehicleResponse,
} from "@workspace/api-zod";
import { requirePartnerUser } from "../middlewares/fleetAuth";
import { isPointInPolygon } from "../lib/fleet";
import { validatePartnerVehicleAttributes, type VehicleCategory } from "../lib/vehicleAttributes";

const router: IRouter = Router();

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

  const [row] = await db
    .update(vehiclesTable)
    .set({ ...updates, attributes: nextAttributes, updatedAt: new Date() })
    .where(eq(vehiclesTable.id, id))
    .returning();

  const zones = await db.select().from(zonesTable).where(eq(zonesTable.orgId, orgId));
  const withinZoneIds = zones.filter((z) => isPointInPolygon(row!, z.boundary)).map((z) => z.id);
  req.log.info({ vehicleId: row!.id, partnerId }, "Partner updated their vehicle");
  res.json(UpdatePartnerPortalVehicleResponse.parse(serializeVehicle(row!, withinZoneIds)));
});

export default router;
