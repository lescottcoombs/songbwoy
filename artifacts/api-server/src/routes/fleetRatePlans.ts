import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, ratePlansTable } from "@workspace/db";
import {
  ListRatePlansResponse,
  CreateRatePlanBody,
  CreateRatePlanResponse,
  UpdateRatePlanParams,
  UpdateRatePlanBody,
  UpdateRatePlanResponse,
  DeleteRatePlanParams,
} from "@workspace/api-zod";
import { requireStaff, requireRole } from "../middlewares/fleetAuth";

const router: IRouter = Router();

function serializeRatePlan(row: typeof ratePlansTable.$inferSelect) {
  return {
    id: row.id,
    orgId: row.orgId,
    name: row.name,
    unlockFee: row.unlockFee,
    perMinuteRate: row.perMinuteRate,
    passPrice: row.passPrice,
    passDurationDays: row.passDurationDays,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

router.get("/fleet/rate-plans", requireStaff, async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(ratePlansTable)
    .where(eq(ratePlansTable.orgId, req.orgId!))
    .orderBy(ratePlansTable.createdAt);
  res.json(ListRatePlansResponse.parse(rows.map(serializeRatePlan)));
});

router.post("/fleet/rate-plans", requireStaff, requireRole("admin"), async (req, res): Promise<void> => {
  const parsed = CreateRatePlanBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = parsed.data;

  const [row] = await db
    .insert(ratePlansTable)
    .values({
      name: input.name,
      unlockFee: input.unlockFee,
      perMinuteRate: input.perMinuteRate,
      passPrice: input.passPrice ?? null,
      passDurationDays: input.passDurationDays ?? null,
      isActive: input.isActive,
      orgId: req.orgId!,
    })
    .returning();

  res.status(201).json(CreateRatePlanResponse.parse(serializeRatePlan(row!)));
});

router.patch("/fleet/rate-plans/:id", requireStaff, requireRole("admin"), async (req, res): Promise<void> => {
  const paramsParsed = UpdateRatePlanParams.safeParse(req.params);
  if (!paramsParsed.success) {
    res.status(400).json({ error: paramsParsed.error.message });
    return;
  }
  const bodyParsed = UpdateRatePlanBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }

  const { id } = paramsParsed.data;
  const [existing] = await db
    .select()
    .from(ratePlansTable)
    .where(and(eq(ratePlansTable.id, id), eq(ratePlansTable.orgId, req.orgId!)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: `Rate plan ${id} not found` });
    return;
  }

  const [row] = await db
    .update(ratePlansTable)
    .set(bodyParsed.data)
    .where(eq(ratePlansTable.id, id))
    .returning();
  res.json(UpdateRatePlanResponse.parse(serializeRatePlan(row!)));
});

router.delete("/fleet/rate-plans/:id", requireStaff, requireRole("admin"), async (req, res): Promise<void> => {
  const parsed = DeleteRatePlanParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { id } = parsed.data;

  const [existing] = await db
    .select()
    .from(ratePlansTable)
    .where(and(eq(ratePlansTable.id, id), eq(ratePlansTable.orgId, req.orgId!)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: `Rate plan ${id} not found` });
    return;
  }

  await db.delete(ratePlansTable).where(eq(ratePlansTable.id, id));
  res.status(204).end();
});

export default router;
