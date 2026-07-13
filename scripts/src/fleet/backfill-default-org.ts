#!/usr/bin/env tsx
/**
 * One-time migration for the multi-tenant organization hierarchy: creates a
 * single root ("head office") organization and assigns every existing
 * fleet-scoped row (staff, vehicles, zones, rate plans, maintenance logs,
 * rides) to it, so nothing breaks once orgId becomes required. Safe to
 * re-run -- skips rows that already have an orgId.
 *
 * Run with: pnpm --filter @workspace/scripts exec tsx src/fleet/backfill-default-org.ts
 */
import { eq, isNull } from "drizzle-orm";
import {
  db,
  pool,
  organizationsTable,
  staffTable,
  vehiclesTable,
  zonesTable,
  ratePlansTable,
  maintenanceLogsTable,
  ridesTable,
} from "@workspace/db";

async function main() {
  let [org] = await db.select().from(organizationsTable).where(eq(organizationsTable.slug, "kingstown-ops")).limit(1);
  if (!org) {
    [org] = await db
      .insert(organizationsTable)
      .values({ name: "Kingstown Ops", slug: "kingstown-ops", parentOrgId: null })
      .returning();
    console.log(`Created default organization "${org!.name}" (id=${org!.id}).`);
  } else {
    console.log(`Default organization "${org.name}" (id=${org.id}) already exists.`);
  }

  const orgId = org!.id;

  const results = await Promise.all([
    db.update(staffTable).set({ orgId }).where(isNull(staffTable.orgId)).returning({ id: staffTable.id }),
    db.update(vehiclesTable).set({ orgId }).where(isNull(vehiclesTable.orgId)).returning({ id: vehiclesTable.id }),
    db.update(zonesTable).set({ orgId }).where(isNull(zonesTable.orgId)).returning({ id: zonesTable.id }),
    db.update(ratePlansTable).set({ orgId }).where(isNull(ratePlansTable.orgId)).returning({ id: ratePlansTable.id }),
    db
      .update(maintenanceLogsTable)
      .set({ orgId })
      .where(isNull(maintenanceLogsTable.orgId))
      .returning({ id: maintenanceLogsTable.id }),
    db.update(ridesTable).set({ orgId }).where(isNull(ridesTable.orgId)).returning({ id: ridesTable.id }),
  ]);

  const [staff, vehicles, zones, ratePlans, maintenanceLogs, rides] = results;
  console.log(
    `Backfilled orgId=${orgId} onto ${staff!.length} staff, ${vehicles!.length} vehicles, ` +
      `${zones!.length} zones, ${ratePlans!.length} rate plans, ${maintenanceLogs!.length} maintenance logs, ` +
      `${rides!.length} rides.`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
