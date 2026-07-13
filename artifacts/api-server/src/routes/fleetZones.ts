import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, zonesTable, ratePlansTable } from "@workspace/db";
import {
  ListZonesResponse,
  CreateZoneBody,
  CreateZoneResponse,
  UpdateZoneParams,
  UpdateZoneBody,
  UpdateZoneResponse,
  DeleteZoneParams,
} from "@workspace/api-zod";
import { requireStaff, requireRole } from "../middlewares/fleetAuth";

const router: IRouter = Router();

async function ratePlanBelongsToOrg(ratePlanId: number, orgId: number): Promise<boolean> {
  const [plan] = await db.select().from(ratePlansTable).where(eq(ratePlansTable.id, ratePlanId)).limit(1);
  return !!plan && plan.orgId === orgId;
}

function serializeZone(row: typeof zonesTable.$inferSelect) {
  return {
    id: row.id,
    orgId: row.orgId,
    name: row.name,
    type: row.type as "operating_area" | "parking_hub" | "no_ride" | "no_parking",
    boundary: row.boundary,
    ratePlanId: row.ratePlanId,
    createdAt: row.createdAt.toISOString(),
  };
}

router.get("/fleet/zones", requireStaff, async (req, res): Promise<void> => {
  const rows = await db.select().from(zonesTable).where(eq(zonesTable.orgId, req.orgId!)).orderBy(zonesTable.createdAt);
  res.json(ListZonesResponse.parse(rows.map(serializeZone)));
});

router.post("/fleet/zones", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const parsed = CreateZoneBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = parsed.data;
  const orgId = req.orgId!;

  if (input.ratePlanId != null && !(await ratePlanBelongsToOrg(input.ratePlanId, orgId))) {
    res.status(400).json({ error: `Rate plan ${input.ratePlanId} not found` });
    return;
  }

  const [row] = await db
    .insert(zonesTable)
    .values({
      name: input.name,
      type: input.type,
      boundary: input.boundary,
      ratePlanId: input.ratePlanId ?? null,
      orgId,
    })
    .returning();

  req.log.info({ zoneId: row!.id, name: row!.name }, "Created zone");
  res.status(201).json(CreateZoneResponse.parse(serializeZone(row!)));
});

router.patch("/fleet/zones/:id", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const paramsParsed = UpdateZoneParams.safeParse(req.params);
  if (!paramsParsed.success) {
    res.status(400).json({ error: paramsParsed.error.message });
    return;
  }
  const bodyParsed = UpdateZoneBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }

  const { id } = paramsParsed.data;
  const orgId = req.orgId!;
  const [existing] = await db
    .select()
    .from(zonesTable)
    .where(and(eq(zonesTable.id, id), eq(zonesTable.orgId, orgId)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: `Zone ${id} not found` });
    return;
  }

  if (bodyParsed.data.ratePlanId != null && !(await ratePlanBelongsToOrg(bodyParsed.data.ratePlanId, orgId))) {
    res.status(400).json({ error: `Rate plan ${bodyParsed.data.ratePlanId} not found` });
    return;
  }

  const [row] = await db.update(zonesTable).set(bodyParsed.data).where(eq(zonesTable.id, id)).returning();
  res.json(UpdateZoneResponse.parse(serializeZone(row!)));
});

router.delete("/fleet/zones/:id", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const parsed = DeleteZoneParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { id } = parsed.data;

  const [existing] = await db
    .select()
    .from(zonesTable)
    .where(and(eq(zonesTable.id, id), eq(zonesTable.orgId, req.orgId!)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: `Zone ${id} not found` });
    return;
  }

  await db.delete(zonesTable).where(eq(zonesTable.id, id));
  res.status(204).end();
});

export default router;
