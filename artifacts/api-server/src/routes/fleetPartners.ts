import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, partnersTable, vehiclesTable } from "@workspace/db";
import {
  ListPartnersResponse,
  CreatePartnerBody,
  CreatePartnerResponse,
  UpdatePartnerParams,
  UpdatePartnerBody,
  UpdatePartnerResponse,
  DeletePartnerParams,
} from "@workspace/api-zod";
import { requireStaff, requireRole } from "../middlewares/fleetAuth";

const router: IRouter = Router();

function serializePartner(row: typeof partnersTable.$inferSelect) {
  return {
    id: row.id,
    orgId: row.orgId,
    name: row.name,
    contactName: row.contactName,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

router.get("/fleet/partners", requireStaff, async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(partnersTable)
    .where(eq(partnersTable.orgId, req.orgId!))
    .orderBy(partnersTable.createdAt);
  res.json(ListPartnersResponse.parse(rows.map(serializePartner)));
});

router.post("/fleet/partners", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const parsed = CreatePartnerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = parsed.data;

  const [row] = await db
    .insert(partnersTable)
    .values({
      name: input.name,
      contactName: input.contactName ?? null,
      contactEmail: input.contactEmail ?? null,
      contactPhone: input.contactPhone ?? null,
      isActive: input.isActive,
      orgId: req.orgId!,
    })
    .returning();

  res.status(201).json(CreatePartnerResponse.parse(serializePartner(row!)));
});

router.patch("/fleet/partners/:id", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const paramsParsed = UpdatePartnerParams.safeParse(req.params);
  if (!paramsParsed.success) {
    res.status(400).json({ error: paramsParsed.error.message });
    return;
  }
  const bodyParsed = UpdatePartnerBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }

  const { id } = paramsParsed.data;
  const [existing] = await db
    .select()
    .from(partnersTable)
    .where(and(eq(partnersTable.id, id), eq(partnersTable.orgId, req.orgId!)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: `Partner ${id} not found` });
    return;
  }

  const [row] = await db.update(partnersTable).set(bodyParsed.data).where(eq(partnersTable.id, id)).returning();
  res.json(UpdatePartnerResponse.parse(serializePartner(row!)));
});

router.delete("/fleet/partners/:id", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const parsed = DeletePartnerParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { id } = parsed.data;

  const [existing] = await db
    .select()
    .from(partnersTable)
    .where(and(eq(partnersTable.id, id), eq(partnersTable.orgId, req.orgId!)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: `Partner ${id} not found` });
    return;
  }

  const [vehicleUsingPartner] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.partnerId, id)).limit(1);
  if (vehicleUsingPartner) {
    res.status(400).json({ error: `Partner ${id} still has vehicles assigned to it` });
    return;
  }

  await db.delete(partnersTable).where(eq(partnersTable.id, id));
  res.status(204).end();
});

export default router;
