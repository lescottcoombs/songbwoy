import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, vehiclesTable, vehicleActivityTable, zonesTable, ratePlansTable, partnersTable } from "@workspace/db";
import {
  ListVehiclesQueryParams,
  ListVehiclesResponse,
  CreateVehicleBody,
  CreateVehicleResponse,
  UpdateVehicleParams,
  UpdateVehicleBody,
  UpdateVehicleResponse,
  DeleteVehicleParams,
  BulkCreateVehiclesBody,
  BulkCreateVehiclesResponse,
  ListVehicleActivityParams,
  ListVehicleActivityResponse,
} from "@workspace/api-zod";
import { requireStaff, requireRole } from "../middlewares/fleetAuth";
import { isPointInPolygon } from "../lib/fleet";
import { validateVehicleAttributes } from "../lib/vehicleAttributes";
import { notifyPartner } from "./fleetPartnerPortal";
import { diffVehicleChanges, insertVehicleActivity, listVehicleActivity, serializeVehicleActivity } from "../lib/vehicleActivity";

const router: IRouter = Router();

async function computeWithinZoneIds(orgId: number, lat: number, lng: number): Promise<number[]> {
  const zones = await db.select().from(zonesTable).where(eq(zonesTable.orgId, orgId));
  return zones.filter((z) => isPointInPolygon({ lat, lng }, z.boundary)).map((z) => z.id);
}

/** Fetches a rate plan scoped to the caller's org, so vehicles never reference another tenant's pricing. */
async function fetchRatePlanInOrg(ratePlanId: number, orgId: number) {
  const [plan] = await db.select().from(ratePlansTable).where(eq(ratePlansTable.id, ratePlanId)).limit(1);
  if (!plan || plan.orgId !== orgId) return null;
  return plan;
}

const RIDE_CATEGORIES: Category[] = ["escooter", "ebike"];
const BOOKABLE_CATEGORIES: Category[] = ["car", "truck", "equipment"];

/** A per-minute plan only makes sense for escooter/e-bike rides; an hourly/daily plan only for car/truck/equipment bookings. */
function validateRatePlanCategoryFit(category: Category, pricingModel: "per_minute" | "hourly_daily"): string | null {
  if (pricingModel === "per_minute" && !RIDE_CATEGORIES.includes(category)) {
    return `A per-minute rate plan cannot be assigned to a ${category} vehicle; use an hourly/daily plan instead`;
  }
  if (pricingModel === "hourly_daily" && !BOOKABLE_CATEGORIES.includes(category)) {
    return `An hourly/daily rate plan cannot be assigned to a ${category} vehicle; use a per-minute plan instead`;
  }
  return null;
}

async function partnerBelongsToOrg(partnerId: number, orgId: number): Promise<boolean> {
  const [partner] = await db.select().from(partnersTable).where(eq(partnersTable.id, partnerId)).limit(1);
  return !!partner && partner.orgId === orgId;
}

const CATEGORIES = ["escooter", "ebike", "car", "truck", "equipment"] as const;
type Category = (typeof CATEGORIES)[number];

/** A named partner is only valid alongside ownership "partner", and required in that case. */
function validateOwnership(ownership: "in_house" | "partner", partnerId: number | null | undefined): string | null {
  if (ownership === "partner" && !partnerId) return 'partnerId is required when ownership is "partner"';
  if (ownership === "in_house" && partnerId) return 'partnerId must be omitted when ownership is "in_house"';
  return null;
}

function serializeVehicle(row: typeof vehiclesTable.$inferSelect, withinZoneIds: number[]) {
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    category: row.category as Category,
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

router.get("/fleet/vehicles", requireStaff, async (req, res): Promise<void> => {
  const parsed = ListVehiclesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { status, zoneId } = parsed.data;
  const orgId = req.orgId!;

  let rows = await db.select().from(vehiclesTable).where(eq(vehiclesTable.orgId, orgId));
  if (status) rows = rows.filter((r) => r.status === status);

  const zones = await db.select().from(zonesTable).where(eq(zonesTable.orgId, orgId));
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
  const orgId = req.orgId!;

  if (input.ratePlanId != null) {
    const plan = await fetchRatePlanInOrg(input.ratePlanId, orgId);
    if (!plan) {
      res.status(400).json({ error: `Rate plan ${input.ratePlanId} not found` });
      return;
    }
    const fitError = validateRatePlanCategoryFit(input.category, plan.pricingModel as "per_minute" | "hourly_daily");
    if (fitError) {
      res.status(400).json({ error: fitError });
      return;
    }
  }
  const ownershipError = validateOwnership(input.ownership, input.partnerId);
  if (ownershipError) {
    res.status(400).json({ error: ownershipError });
    return;
  }
  if (input.partnerId != null && !(await partnerBelongsToOrg(input.partnerId, orgId))) {
    res.status(400).json({ error: `Partner ${input.partnerId} not found` });
    return;
  }
  const attributesResult = validateVehicleAttributes(input.category, input.attributes);
  if (attributesResult.error) {
    res.status(400).json({ error: attributesResult.error });
    return;
  }

  const [row] = await db
    .insert(vehiclesTable)
    .values({
      code: input.code,
      category: input.category,
      status: input.status,
      batteryPercent: input.batteryPercent,
      lat: input.lat,
      lng: input.lng,
      locked: input.locked,
      ownership: input.ownership,
      partnerId: input.partnerId ?? null,
      attributes: attributesResult.data,
      ratePlanId: input.ratePlanId ?? null,
      orgId,
    })
    .returning();

  const withinZoneIds = await computeWithinZoneIds(orgId, row!.lat, row!.lng);
  req.log.info({ vehicleId: row!.id, code: row!.code }, "Added vehicle to fleet");
  res.status(201).json(CreateVehicleResponse.parse(serializeVehicle(row!, withinZoneIds)));
});

/** Fleet-wide centroid for an org, used as a stand-in location for bulk-imported rows that don't carry GPS coordinates. */
async function computeOrgCentroid(orgId: number): Promise<{ lat: number; lng: number } | null> {
  const rows = await db.select({ lat: vehiclesTable.lat, lng: vehiclesTable.lng }).from(vehiclesTable).where(eq(vehiclesTable.orgId, orgId));
  if (rows.length === 0) return null;
  const lat = rows.reduce((sum, r) => sum + r.lat, 0) / rows.length;
  const lng = rows.reduce((sum, r) => sum + r.lng, 0) / rows.length;
  return { lat, lng };
}

router.post("/fleet/vehicles/bulk", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const parsed = BulkCreateVehiclesBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { partnerId, vehicles: rows } = parsed.data;
  const orgId = req.orgId!;

  if (!(await partnerBelongsToOrg(partnerId, orgId))) {
    res.status(400).json({ error: `Partner ${partnerId} not found` });
    return;
  }

  const centroid = await computeOrgCentroid(orgId);
  const existingCodes = new Set(
    (await db.select({ code: vehiclesTable.code }).from(vehiclesTable).where(eq(vehiclesTable.orgId, orgId))).map((r) => r.code),
  );

  const errors: { index: number; code: string | null; error: string }[] = [];
  const toInsert: (typeof vehiclesTable.$inferInsert)[] = [];
  const seenCodes = new Set<string>();

  for (let index = 0; index < rows.length; index++) {
    const row = rows[index]!;
    const code = row.code?.trim() || null;

    if (!code) {
      errors.push({ index, code: null, error: "Unit code is required" });
      continue;
    }
    if (existingCodes.has(code) || seenCodes.has(code)) {
      errors.push({ index, code, error: `Unit code "${code}" already exists` });
      continue;
    }
    if (!CATEGORIES.includes(row.category)) {
      errors.push({ index, code, error: `Unknown category "${row.category}"` });
      continue;
    }
    if (row.lat != null && row.lng == null) {
      errors.push({ index, code, error: "lng is required when lat is provided" });
      continue;
    }
    if (row.lng != null && row.lat == null) {
      errors.push({ index, code, error: "lat is required when lng is provided" });
      continue;
    }
    const lat = row.lat ?? centroid?.lat;
    const lng = row.lng ?? centroid?.lng;
    if (lat == null || lng == null) {
      errors.push({ index, code, error: "lat/lng is required -- this org has no existing vehicles to default a location from" });
      continue;
    }
    if (row.ratePlanId != null) {
      const plan = await fetchRatePlanInOrg(row.ratePlanId, orgId);
      if (!plan) {
        errors.push({ index, code, error: `Rate plan ${row.ratePlanId} not found` });
        continue;
      }
      const fitError = validateRatePlanCategoryFit(row.category, plan.pricingModel as "per_minute" | "hourly_daily");
      if (fitError) {
        errors.push({ index, code, error: fitError });
        continue;
      }
    }
    const attributesResult = validateVehicleAttributes(row.category, row.attributes);
    if (attributesResult.error) {
      errors.push({ index, code, error: attributesResult.error });
      continue;
    }

    seenCodes.add(code);
    toInsert.push({
      code,
      category: row.category,
      status: "available",
      batteryPercent: row.batteryPercent ?? 100,
      lat,
      lng,
      locked: true,
      ownership: "partner",
      partnerId,
      attributes: attributesResult.data,
      ratePlanId: row.ratePlanId ?? null,
      orgId,
    });
  }

  const created = toInsert.length > 0 ? await db.insert(vehiclesTable).values(toInsert).returning() : [];
  const withZoneCache = new Map<string, number[]>();
  const serialized = await Promise.all(
    created.map(async (row) => {
      const key = `${row.lat},${row.lng}`;
      let withinZoneIds = withZoneCache.get(key);
      if (!withinZoneIds) {
        withinZoneIds = await computeWithinZoneIds(orgId, row.lat, row.lng);
        withZoneCache.set(key, withinZoneIds);
      }
      return serializeVehicle(row, withinZoneIds);
    }),
  );

  req.log.info({ partnerId, requested: rows.length, created: serialized.length, failed: errors.length }, "Bulk-imported partner fleet");
  res.json(BulkCreateVehiclesResponse.parse({ created: serialized, errors }));
});

// Mechanics only need to report live vehicle state (status/battery/location/lock);
// everything else -- category, ownership/partner, pricing, plate -- is fleet
// configuration and restricted to admin/ops, mirroring vehicle create/delete.
const MECHANIC_EDITABLE_FIELDS = new Set(["status", "batteryPercent", "lat", "lng", "locked"]);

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
  const orgId = req.orgId!;
  const [existing] = await db
    .select()
    .from(vehiclesTable)
    .where(and(eq(vehiclesTable.id, id), eq(vehiclesTable.orgId, orgId)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: `Vehicle ${id} not found` });
    return;
  }

  const updates = bodyParsed.data;
  // Clients (e.g. an edit form) may resubmit the vehicle's current values for
  // fields they didn't mean to touch, so only treat a restricted field as
  // "changed" -- and gate it to admin/ops -- when its value actually differs
  // from what's stored. This keeps mechanics able to update status/battery/
  // location/lock without being rejected for round-tripping unrelated fields.
  const restrictedFieldsTouched = (Object.keys(updates) as Array<keyof typeof updates>).filter((key) => {
    if (MECHANIC_EDITABLE_FIELDS.has(key)) return false;
    const existingValue = (existing as Record<string, unknown>)[key];
    const nextValue = updates[key];
    return nextValue !== existingValue && !(nextValue == null && existingValue == null);
  });
  if (restrictedFieldsTouched.length > 0 && !["admin", "ops"].includes(req.staff!.role)) {
    res.status(403).json({ error: `Only admin/ops can change: ${restrictedFieldsTouched.join(", ")}` });
    return;
  }

  const nextCategory = (updates.category ?? existing.category) as Category;
  const categoryOrPlanChanging = updates.category !== undefined || updates.ratePlanId !== undefined;
  const effectiveRatePlanId = updates.ratePlanId === undefined ? existing.ratePlanId : updates.ratePlanId;
  if (updates.ratePlanId != null && !(await fetchRatePlanInOrg(updates.ratePlanId, orgId))) {
    res.status(400).json({ error: `Rate plan ${updates.ratePlanId} not found` });
    return;
  }
  if (categoryOrPlanChanging && effectiveRatePlanId != null) {
    const plan = await fetchRatePlanInOrg(effectiveRatePlanId, orgId);
    if (plan) {
      const fitError = validateRatePlanCategoryFit(nextCategory, plan.pricingModel as "per_minute" | "hourly_daily");
      if (fitError) {
        res.status(400).json({ error: fitError });
        return;
      }
    }
  }
  const nextOwnership = updates.ownership ?? (existing.ownership as "in_house" | "partner");
  const nextPartnerId = updates.partnerId === undefined ? existing.partnerId : updates.partnerId;
  const ownershipError = validateOwnership(nextOwnership, nextPartnerId);
  if (ownershipError) {
    res.status(400).json({ error: ownershipError });
    return;
  }
  if (updates.partnerId != null && !(await partnerBelongsToOrg(updates.partnerId, orgId))) {
    res.status(400).json({ error: `Partner ${updates.partnerId} not found` });
    return;
  }
  // Re-validate the full attributes object (not just the patch) whenever either changes,
  // since a category change can invalidate attributes that were valid for the old category.
  let nextAttributes: (typeof existing)["attributes"] | undefined;
  if (updates.attributes !== undefined || updates.category !== undefined) {
    const effectiveAttributes = updates.attributes ?? existing.attributes;
    const attributesResult = validateVehicleAttributes(nextCategory, effectiveAttributes);
    if (attributesResult.error) {
      res.status(400).json({ error: attributesResult.error });
      return;
    }
    nextAttributes = attributesResult.data;
  }

  const actorLabel = req.staff!.name;
  const changes = diffVehicleChanges(existing, updates, nextAttributes);
  const touchedActivityFields = Object.keys(changes).length > 0;

  const [row] = await db
    .update(vehiclesTable)
    .set({
      ...updates,
      attributes: nextAttributes,
      ratePlanId: updates.ratePlanId === undefined ? undefined : updates.ratePlanId,
      partnerId: updates.partnerId === undefined ? undefined : updates.partnerId,
      updatedAt: new Date(),
      ...(touchedActivityFields ? { lastEditedBySource: "staff" as const, lastEditedByLabel: actorLabel } : {}),
    })
    .where(eq(vehiclesTable.id, id))
    .returning();

  if (existing.ownership === "partner" && existing.partnerId) {
    const changedFields = (Object.keys(updates) as Array<keyof typeof updates>).filter((key) => {
      const nextValue = updates[key];
      const existingValue = (existing as Record<string, unknown>)[key];
      return nextValue !== existingValue && !(nextValue == null && existingValue == null);
    });
    if (changedFields.length > 0) {
      await notifyPartner(existing.partnerId, orgId, {
        type: "listing_edited_by_staff",
        severity: "info",
        title: `Staff updated ${existing.code}'s listing`,
        message: `Staff changed: ${changedFields.join(", ")}.`,
        vehicleId: existing.id,
      });
    }
  }
  await insertVehicleActivity({ vehicleId: id, orgId, source: "staff", actorLabel, changes });

  const withinZoneIds = await computeWithinZoneIds(orgId, row!.lat, row!.lng);
  res.json(UpdateVehicleResponse.parse(serializeVehicle(row!, withinZoneIds)));
});

router.get("/fleet/vehicles/:id/activity", requireStaff, async (req, res): Promise<void> => {
  const parsed = ListVehicleActivityParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { id } = parsed.data;
  const orgId = req.orgId!;

  const [existing] = await db
    .select({ id: vehiclesTable.id })
    .from(vehiclesTable)
    .where(and(eq(vehiclesTable.id, id), eq(vehiclesTable.orgId, orgId)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: `Vehicle ${id} not found` });
    return;
  }

  const rows = await listVehicleActivity(id, orgId);
  res.json(ListVehicleActivityResponse.parse({ activity: rows.map(serializeVehicleActivity) }));
});

router.delete("/fleet/vehicles/:id", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const parsed = DeleteVehicleParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { id } = parsed.data;

  const [existing] = await db
    .select()
    .from(vehiclesTable)
    .where(and(eq(vehiclesTable.id, id), eq(vehiclesTable.orgId, req.orgId!)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: `Vehicle ${id} not found` });
    return;
  }

  // Clear this vehicle's activity log first -- it references vehicleId with no cascade, so a
  // vehicle that's ever been edited (by staff or a partner) would otherwise fail to delete with
  // a foreign key violation.
  await db.delete(vehicleActivityTable).where(eq(vehicleActivityTable.vehicleId, id));
  await db.delete(vehiclesTable).where(eq(vehiclesTable.id, id));
  res.status(204).end();
});

export default router;
