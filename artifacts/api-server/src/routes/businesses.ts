import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, businessesTable } from "@workspace/db";
import {
  ListBusinessesQueryParams,
  ListBusinessesResponse,
  RegisterBusinessBody,
  RegisterBusinessResponse,
  UpdateBusinessParams,
  UpdateBusinessBody,
  UpdateBusinessResponse,
} from "@workspace/api-zod";
import { haversineMeters, parseNear } from "../lib/business";
import { resolveTerritoryForCoordinate } from "../lib/osm/graph";

const router: IRouter = Router();

function serializeBusiness(row: typeof businessesTable.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    lat: row.lat,
    lng: row.lng,
    address: row.address,
    phone: row.phone,
    website: row.website,
    openingHours: row.openingHours,
    territory: row.territory,
    source: row.source as "osm" | "merchant_registered" | "google_places",
    externalId: row.externalId,
    verified: row.verified,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

router.get("/businesses", async (req, res): Promise<void> => {
  const parsed = ListBusinessesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { query, category, territory, near, radiusMeters, verifiedOnly, limit } = parsed.data;

  const nearPoint = parseNear(near);
  if (near && !nearPoint) {
    res.status(400).json({ error: `Invalid "near" value, expected "lat,lng"` });
    return;
  }

  let rows = await db.select().from(businessesTable).where(eq(businessesTable.isActive, true));

  if (query) {
    const q = query.trim().toLowerCase();
    rows = rows.filter((r) => r.name.toLowerCase().includes(q));
  }
  if (category) {
    rows = rows.filter((r) => r.category === category);
  }
  if (territory) {
    rows = rows.filter((r) => r.territory === territory);
  }
  if (verifiedOnly) {
    rows = rows.filter((r) => r.verified);
  }

  let scored = rows.map((r) => ({ row: r, distance: nearPoint ? haversineMeters(nearPoint, r) : 0 }));
  if (nearPoint) {
    const radius = radiusMeters ?? 5000;
    scored = scored.filter((s) => s.distance <= radius);
    scored.sort((a, b) => a.distance - b.distance);
  } else {
    scored.sort((a, b) => a.row.name.localeCompare(b.row.name));
  }

  const data = scored.slice(0, limit).map((s) => serializeBusiness(s.row));
  res.json(ListBusinessesResponse.parse(data));
});

router.post("/businesses", async (req, res): Promise<void> => {
  const parsed = RegisterBusinessBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = parsed.data;

  const territory = resolveTerritoryForCoordinate(input.lat, input.lng);
  if (!territory) {
    res.status(400).json({
      error: `Coordinates (${input.lat}, ${input.lng}) are outside all covered territories`,
    });
    return;
  }

  const [row] = await db
    .insert(businessesTable)
    .values({
      name: input.name,
      category: input.category,
      lat: input.lat,
      lng: input.lng,
      address: input.address ?? null,
      phone: input.phone ?? null,
      website: input.website ?? null,
      openingHours: input.openingHours ?? null,
      territory,
      source: "merchant_registered",
      externalId: null,
      verified: false,
      isActive: true,
    })
    .returning();

  req.log.info({ businessId: row.id, name: row.name }, "Registered new business");
  res.status(201).json(RegisterBusinessResponse.parse(serializeBusiness(row)));
});

router.patch("/businesses/:id", async (req, res): Promise<void> => {
  const paramsParsed = UpdateBusinessParams.safeParse(req.params);
  if (!paramsParsed.success) {
    res.status(400).json({ error: paramsParsed.error.message });
    return;
  }
  const bodyParsed = UpdateBusinessBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }

  const { id } = paramsParsed.data;
  const updates = bodyParsed.data;

  const [existing] = await db.select().from(businessesTable).where(eq(businessesTable.id, id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: `Business ${id} not found` });
    return;
  }

  const [row] = await db
    .update(businessesTable)
    .set({ ...updates, updatedAt: new Date() })
    .where(eq(businessesTable.id, id))
    .returning();

  res.json(UpdateBusinessResponse.parse(serializeBusiness(row)));
});

export default router;
