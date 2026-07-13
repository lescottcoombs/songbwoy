import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, partnerApplicationsTable, partnersTable, partnerUsersTable, organizationsTable, type PartnerApplication } from "@workspace/db";
import {
  SubmitPartnerApplicationBody,
  SubmitPartnerApplicationResponse,
  ListPartnerApplicationsQueryParams,
  ListPartnerApplicationsResponse,
  ApprovePartnerApplicationParams,
  ApprovePartnerApplicationResponse,
  RejectPartnerApplicationParams,
  RejectPartnerApplicationBody,
  RejectPartnerApplicationResponse,
} from "@workspace/api-zod";
import { requireStaff, requireRole } from "../middlewares/fleetAuth";

const router: IRouter = Router();

function serializeApplication(row: PartnerApplication) {
  return {
    id: row.id,
    orgId: row.orgId,
    companyName: row.companyName,
    contactName: row.contactName,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    categoriesInterested: row.categoriesInterested,
    message: row.message,
    status: row.status as "pending" | "approved" | "rejected",
    reviewNote: row.reviewNote,
    reviewedByStaffId: row.reviewedByStaffId,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    partnerId: row.partnerId,
    createdAt: row.createdAt.toISOString(),
  };
}

// Public -- anyone can apply from the partner-portal marketing site, no auth.
router.post("/partner-applications", async (req, res): Promise<void> => {
  const parsed = SubmitPartnerApplicationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = parsed.data;

  const [org] = await db.select().from(organizationsTable).where(eq(organizationsTable.id, input.orgId)).limit(1);
  if (!org) {
    res.status(400).json({ error: `Organization ${input.orgId} not found` });
    return;
  }

  const [row] = await db
    .insert(partnerApplicationsTable)
    .values({
      orgId: input.orgId,
      companyName: input.companyName,
      contactName: input.contactName,
      contactEmail: input.contactEmail.trim().toLowerCase(),
      contactPhone: input.contactPhone ?? null,
      categoriesInterested: input.categoriesInterested,
      message: input.message ?? null,
    })
    .returning();

  req.log.info({ applicationId: row!.id, companyName: row!.companyName }, "Received partner application");
  res.status(201).json(SubmitPartnerApplicationResponse.parse(serializeApplication(row!)));
});

router.get("/fleet/partner-applications", requireStaff, requireRole("admin", "ops"), async (req, res): Promise<void> => {
  const parsed = ListPartnerApplicationsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { status } = parsed.data;
  const orgIds = req.allowedOrgIds!;

  let rows = await db.select().from(partnerApplicationsTable);
  rows = rows.filter((r) => orgIds.includes(r.orgId));
  if (status) rows = rows.filter((r) => r.status === status);
  rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  res.json(ListPartnerApplicationsResponse.parse(rows.map(serializeApplication)));
});

router.post(
  "/fleet/partner-applications/:id/approve",
  requireStaff,
  requireRole("admin", "ops"),
  async (req, res): Promise<void> => {
    const parsed = ApprovePartnerApplicationParams.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const { id } = parsed.data;
    const orgIds = req.allowedOrgIds!;

    const [existing] = await db.select().from(partnerApplicationsTable).where(eq(partnerApplicationsTable.id, id)).limit(1);
    if (!existing || !orgIds.includes(existing.orgId)) {
      res.status(404).json({ error: `Application ${id} not found` });
      return;
    }
    if (existing.status !== "pending") {
      res.status(400).json({ error: `Application ${id} has already been ${existing.status}` });
      return;
    }

    // Approval creates the real fleet_partners company row, plus the first
    // fleet_partner_users invite for the applicant's contact email -- the same
    // invite/claim mechanism a staff member would use to add a partner user
    // by hand, not a new auth path.
    const [partner] = await db
      .insert(partnersTable)
      .values({
        name: existing.companyName,
        contactName: existing.contactName,
        contactEmail: existing.contactEmail,
        contactPhone: existing.contactPhone,
        isActive: true,
        orgId: existing.orgId,
      })
      .returning();

    await db.insert(partnerUsersTable).values({
      email: existing.contactEmail,
      name: existing.contactName,
      partnerId: partner!.id,
      orgId: existing.orgId,
    });

    const [row] = await db
      .update(partnerApplicationsTable)
      .set({
        status: "approved",
        partnerId: partner!.id,
        reviewedByStaffId: req.staff!.id,
        reviewedAt: new Date(),
      })
      .where(eq(partnerApplicationsTable.id, id))
      .returning();

    req.log.info({ applicationId: id, partnerId: partner!.id }, "Approved partner application");
    res.json(ApprovePartnerApplicationResponse.parse(serializeApplication(row!)));
  },
);

router.post(
  "/fleet/partner-applications/:id/reject",
  requireStaff,
  requireRole("admin", "ops"),
  async (req, res): Promise<void> => {
    const paramsParsed = RejectPartnerApplicationParams.safeParse(req.params);
    if (!paramsParsed.success) {
      res.status(400).json({ error: paramsParsed.error.message });
      return;
    }
    const bodyParsed = RejectPartnerApplicationBody.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({ error: bodyParsed.error.message });
      return;
    }
    const { id } = paramsParsed.data;
    const orgIds = req.allowedOrgIds!;

    const [existing] = await db.select().from(partnerApplicationsTable).where(eq(partnerApplicationsTable.id, id)).limit(1);
    if (!existing || !orgIds.includes(existing.orgId)) {
      res.status(404).json({ error: `Application ${id} not found` });
      return;
    }
    if (existing.status !== "pending") {
      res.status(400).json({ error: `Application ${id} has already been ${existing.status}` });
      return;
    }

    const [row] = await db
      .update(partnerApplicationsTable)
      .set({
        status: "rejected",
        reviewNote: bodyParsed.data.reviewNote ?? null,
        reviewedByStaffId: req.staff!.id,
        reviewedAt: new Date(),
      })
      .where(eq(partnerApplicationsTable.id, id))
      .returning();

    req.log.info({ applicationId: id }, "Rejected partner application");
    res.json(RejectPartnerApplicationResponse.parse(serializeApplication(row!)));
  },
);

export default router;
