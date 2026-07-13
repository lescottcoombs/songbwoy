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
    pricingModel: row.pricingModel as "per_minute" | "hourly_daily",
    unlockFee: row.unlockFee,
    perMinuteRate: row.perMinuteRate,
    hourlyRate: row.hourlyRate,
    dailyRate: row.dailyRate,
    passPrice: row.passPrice,
    passDurationDays: row.passDurationDays,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

/** hourly_daily plans need at least one of hourlyRate/dailyRate set; per_minute plans price via perMinuteRate/unlockFee. */
function validatePricingModel(pricingModel: "per_minute" | "hourly_daily", hourlyRate: number | null | undefined, dailyRate: number | null | undefined): string | null {
  if (pricingModel === "hourly_daily" && hourlyRate == null && dailyRate == null) {
    return 'hourly_daily plans require at least one of hourlyRate or dailyRate';
  }
  return null;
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
  const pricingError = validatePricingModel(input.pricingModel, input.hourlyRate, input.dailyRate);
  if (pricingError) {
    res.status(400).json({ error: pricingError });
    return;
  }

  const [row] = await db
    .insert(ratePlansTable)
    .values({
      name: input.name,
      pricingModel: input.pricingModel,
      unlockFee: input.unlockFee,
      perMinuteRate: input.perMinuteRate,
      hourlyRate: input.hourlyRate ?? null,
      dailyRate: input.dailyRate ?? null,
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

  const updates = bodyParsed.data;
  const nextPricingModel = updates.pricingModel ?? (existing.pricingModel as "per_minute" | "hourly_daily");
  const nextHourlyRate = updates.hourlyRate === undefined ? existing.hourlyRate : updates.hourlyRate;
  const nextDailyRate = updates.dailyRate === undefined ? existing.dailyRate : updates.dailyRate;
  const pricingError = validatePricingModel(nextPricingModel, nextHourlyRate, nextDailyRate);
  if (pricingError) {
    res.status(400).json({ error: pricingError });
    return;
  }

  const [row] = await db
    .update(ratePlansTable)
    .set({
      ...updates,
      hourlyRate: updates.hourlyRate === undefined ? undefined : updates.hourlyRate,
      dailyRate: updates.dailyRate === undefined ? undefined : updates.dailyRate,
    })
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
