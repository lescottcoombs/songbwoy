import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, staffTable, organizationsTable } from "@workspace/db";
import { UpdateStaffParams, UpdateStaffBody, UpdateStaffResponse, ListStaffResponse, GetCurrentStaffResponse } from "@workspace/api-zod";
import { requireStaff, requireRole } from "../middlewares/fleetAuth";

const router: IRouter = Router();

function serializeStaff(row: typeof staffTable.$inferSelect, orgName: string) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role as "admin" | "ops" | "mechanic",
    orgId: row.orgId,
    orgName,
    createdAt: row.createdAt.toISOString(),
  };
}

router.get("/fleet/staff/me", requireStaff, async (req, res): Promise<void> => {
  const [org] = await db.select().from(organizationsTable).where(eq(organizationsTable.id, req.staff!.orgId)).limit(1);
  res.json(GetCurrentStaffResponse.parse(serializeStaff(req.staff!, org!.name)));
});

// Lists staff within the currently selected organization (req.orgId) -- not across the whole
// reachable subtree, so a head-office admin switches org context (X-Org-Id) to manage a
// particular region's staff, same as they would for vehicles/zones/etc.
router.get("/fleet/staff", requireStaff, requireRole("admin"), async (req, res): Promise<void> => {
  const rows = await db.select().from(staffTable).where(eq(staffTable.orgId, req.orgId!)).orderBy(staffTable.createdAt);
  const [org] = await db.select().from(organizationsTable).where(eq(organizationsTable.id, req.orgId!)).limit(1);
  res.json(ListStaffResponse.parse(rows.map((row) => serializeStaff(row, org!.name))));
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
  const [existing] = await db
    .select()
    .from(staffTable)
    .where(eq(staffTable.id, id))
    .limit(1);
  if (!existing || !req.allowedOrgIds!.includes(existing.orgId)) {
    res.status(404).json({ error: `Staff ${id} not found` });
    return;
  }

  const { role, orgId } = bodyParsed.data;
  if (orgId !== undefined && !req.allowedOrgIds!.includes(orgId)) {
    res.status(403).json({ error: `Organization ${orgId} is outside your reach` });
    return;
  }

  const [row] = await db
    .update(staffTable)
    .set({ ...(role !== undefined ? { role } : {}), ...(orgId !== undefined ? { orgId } : {}) })
    .where(eq(staffTable.id, id))
    .returning();

  const [org] = await db.select().from(organizationsTable).where(eq(organizationsTable.id, row!.orgId)).limit(1);
  res.json(UpdateStaffResponse.parse(serializeStaff(row!, org!.name)));
});

export default router;
