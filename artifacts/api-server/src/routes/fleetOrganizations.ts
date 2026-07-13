import { Router, type IRouter } from "express";
import { eq, inArray } from "drizzle-orm";
import { db, organizationsTable } from "@workspace/db";
import {
  ListOrganizationsResponse,
  CreateOrganizationBody,
  CreateOrganizationResponse,
  GetOrganizationsRollupSummaryResponse,
} from "@workspace/api-zod";
import { requireStaff, requireRole } from "../middlewares/fleetAuth";
import { computeOrgSummary } from "./fleetSummary";

const router: IRouter = Router();

function serializeOrg(row: typeof organizationsTable.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    parentOrgId: row.parentOrgId,
    createdAt: row.createdAt.toISOString(),
  };
}

router.get("/fleet/organizations", requireStaff, async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(organizationsTable)
    .where(inArray(organizationsTable.id, req.allowedOrgIds!))
    .orderBy(organizationsTable.createdAt);
  res.json(ListOrganizationsResponse.parse(rows.map(serializeOrg)));
});

router.post("/fleet/organizations", requireStaff, requireRole("admin"), async (req, res): Promise<void> => {
  const parsed = CreateOrganizationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = parsed.data;

  if (!req.allowedOrgIds!.includes(input.parentOrgId)) {
    res.status(403).json({ error: `Organization ${input.parentOrgId} is outside your reach` });
    return;
  }

  const [existingSlug] = await db.select().from(organizationsTable).where(eq(organizationsTable.slug, input.slug)).limit(1);
  if (existingSlug) {
    res.status(400).json({ error: `Slug "${input.slug}" is already in use` });
    return;
  }

  const [row] = await db
    .insert(organizationsTable)
    .values({ name: input.name, slug: input.slug, parentOrgId: input.parentOrgId })
    .returning();

  req.log.info({ orgId: row!.id, slug: row!.slug, parentOrgId: row!.parentOrgId }, "Created organization");
  res.status(201).json(CreateOrganizationResponse.parse(serializeOrg(row!)));
});

router.get("/fleet/organizations/summary", requireStaff, async (req, res): Promise<void> => {
  if (!req.isHeadOffice) {
    res.status(403).json({ error: "Your organization has no descendants to roll up" });
    return;
  }

  const orgs = await db
    .select()
    .from(organizationsTable)
    .where(inArray(organizationsTable.id, req.allowedOrgIds!));

  const byOrg = await Promise.all(
    orgs.map(async (org) => ({
      ...(await computeOrgSummary(org.id)),
      orgId: org.id,
      orgName: org.name,
    })),
  );

  const combined = byOrg.reduce(
    (acc, s) => ({
      totalVehicles: acc.totalVehicles + s.totalVehicles,
      vehiclesByStatus: acc.vehiclesByStatus.map((v, i) => ({
        status: v.status,
        count: v.count + s.vehiclesByStatus[i]!.count,
      })),
      vehiclesByCategory: acc.vehiclesByCategory.map((v, i) => ({
        category: v.category,
        count: v.count + s.vehiclesByCategory[i]!.count,
      })),
      activeRidesCount: acc.activeRidesCount + s.activeRidesCount,
      activeBookingsCount: acc.activeBookingsCount + s.activeBookingsCount,
      ridesTodayCount: acc.ridesTodayCount + s.ridesTodayCount,
      revenueTodayTotal: acc.revenueTodayTotal + s.revenueTodayTotal,
      openAlertsCount: acc.openAlertsCount + s.openAlertsCount,
      zonesCount: acc.zonesCount + s.zonesCount,
      staffCount: acc.staffCount + s.staffCount,
    }),
    {
      totalVehicles: 0,
      vehiclesByStatus: (["available", "in_ride", "low_battery", "maintenance", "out_of_service"] as const).map(
        (status) => ({ status, count: 0 }),
      ),
      vehiclesByCategory: (["escooter", "ebike", "car", "truck", "equipment"] as const).map((category) => ({
        category,
        count: 0,
      })),
      activeRidesCount: 0,
      activeBookingsCount: 0,
      ridesTodayCount: 0,
      revenueTodayTotal: 0,
      openAlertsCount: 0,
      zonesCount: 0,
      staffCount: 0,
    },
  );

  res.json(GetOrganizationsRollupSummaryResponse.parse({ combined, byOrg }));
});

export default router;
