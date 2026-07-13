import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, partnersTable, partnerUsersTable } from "@workspace/db";
import {
  ListPartnerUsersParams,
  ListPartnerUsersResponse,
  InvitePartnerUserParams,
  InvitePartnerUserBody,
  InvitePartnerUserResponse,
  RevokePartnerUserParams,
} from "@workspace/api-zod";
import { requireStaff, requireRole } from "../middlewares/fleetAuth";

const router: IRouter = Router();

function serializePartnerUser(row: typeof partnerUsersTable.$inferSelect) {
  return {
    id: row.id,
    partnerId: row.partnerId,
    orgId: row.orgId,
    email: row.email,
    name: row.name,
    status: row.clerkUserId ? ("active" as const) : ("pending" as const),
    createdAt: row.createdAt.toISOString(),
  };
}

async function fetchPartnerInOrg(partnerId: number, orgId: number) {
  const [partner] = await db
    .select()
    .from(partnersTable)
    .where(and(eq(partnersTable.id, partnerId), eq(partnersTable.orgId, orgId)))
    .limit(1);
  return partner ?? null;
}

router.get("/fleet/partners/:partnerId/users", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const parsed = ListPartnerUsersParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { partnerId } = parsed.data;
  const orgId = req.orgId!;

  if (!(await fetchPartnerInOrg(partnerId, orgId))) {
    res.status(404).json({ error: `Partner ${partnerId} not found` });
    return;
  }

  const rows = await db
    .select()
    .from(partnerUsersTable)
    .where(eq(partnerUsersTable.partnerId, partnerId))
    .orderBy(partnerUsersTable.createdAt);
  res.json(ListPartnerUsersResponse.parse(rows.map(serializePartnerUser)));
});

router.post("/fleet/partners/:partnerId/users", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const paramsParsed = InvitePartnerUserParams.safeParse(req.params);
  if (!paramsParsed.success) {
    res.status(400).json({ error: paramsParsed.error.message });
    return;
  }
  const bodyParsed = InvitePartnerUserBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }
  const { partnerId } = paramsParsed.data;
  const orgId = req.orgId!;

  const partner = await fetchPartnerInOrg(partnerId, orgId);
  if (!partner) {
    res.status(404).json({ error: `Partner ${partnerId} not found` });
    return;
  }

  const email = bodyParsed.data.email.trim().toLowerCase();
  const [existing] = await db
    .select()
    .from(partnerUsersTable)
    .where(and(eq(partnerUsersTable.partnerId, partnerId), eq(partnerUsersTable.email, email)))
    .limit(1);
  if (existing) {
    res.status(400).json({ error: `${email} is already invited to this partner's portal` });
    return;
  }

  const [row] = await db
    .insert(partnerUsersTable)
    .values({
      email,
      name: bodyParsed.data.name ?? null,
      partnerId,
      orgId,
    })
    .returning();

  req.log.info({ partnerId, email }, "Invited partner portal user");
  res.status(201).json(InvitePartnerUserResponse.parse(serializePartnerUser(row!)));
});

router.delete(
  "/fleet/partners/:partnerId/users/:userId",
  requireStaff,
  requireRole("admin", "ops"),
  async (req, res): Promise<void> => {
    const parsed = RevokePartnerUserParams.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const { partnerId, userId } = parsed.data;
    const orgId = req.orgId!;

    if (!(await fetchPartnerInOrg(partnerId, orgId))) {
      res.status(404).json({ error: `Partner ${partnerId} not found` });
      return;
    }

    const [existing] = await db
      .select()
      .from(partnerUsersTable)
      .where(and(eq(partnerUsersTable.id, userId), eq(partnerUsersTable.partnerId, partnerId)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: `Partner portal user ${userId} not found` });
      return;
    }

    await db.delete(partnerUsersTable).where(eq(partnerUsersTable.id, userId));
    res.status(204).end();
  },
);

export default router;
