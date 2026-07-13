import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, staffTable } from "@workspace/db";
import { UpdateStaffParams, UpdateStaffBody, UpdateStaffResponse, ListStaffResponse, GetCurrentStaffResponse } from "@workspace/api-zod";
import { requireStaff, requireRole } from "../middlewares/fleetAuth";

const router: IRouter = Router();

function serializeStaff(row: typeof staffTable.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role as "admin" | "ops" | "mechanic",
    createdAt: row.createdAt.toISOString(),
  };
}

router.get("/fleet/staff/me", requireStaff, async (req, res): Promise<void> => {
  res.json(GetCurrentStaffResponse.parse(serializeStaff(req.staff!)));
});

router.get("/fleet/staff", requireStaff, requireRole("admin"), async (_req, res): Promise<void> => {
  const rows = await db.select().from(staffTable).orderBy(staffTable.createdAt);
  res.json(ListStaffResponse.parse(rows.map(serializeStaff)));
});

router.patch("/fleet/staff/:id", requireStaff, requireRole("admin"), async (req, res): Promise<void> => {
  const paramsParsed = UpdateStaffParams.safeParse(req.params);
  if (!paramsParsed.success) {
    res.status(400).json({ error: paramsParsed.error.message });
    return;
  }
  const bodyParsed = UpdateStaffBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }

  const { id } = paramsParsed.data;
  const [existing] = await db.select().from(staffTable).where(eq(staffTable.id, id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: `Staff ${id} not found` });
    return;
  }

  const [row] = await db
    .update(staffTable)
    .set({ role: bodyParsed.data.role })
    .where(eq(staffTable.id, id))
    .returning();

  res.json(UpdateStaffResponse.parse(serializeStaff(row!)));
});

export default router;
