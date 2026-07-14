import { and, desc, eq } from "drizzle-orm";
import { db, vehicleActivityTable, type Vehicle } from "@workspace/db";

export type VehicleChangeSet = Record<string, { from: unknown; to: unknown }>;

/**
 * Diffs the fields a PATCH request is about to apply against the vehicle's current row, so the
 * activity log only records what actually changed -- not every field a client resubmits
 * unchanged (e.g. an edit form round-tripping values it didn't touch). `attributes` (JSONB,
 * category-specific) is diffed key-by-key so e.g. only "attributes.dailyRate" shows up, not the
 * whole blob.
 */
export function diffVehicleChanges(
  existing: Vehicle,
  updates: Record<string, unknown>,
  nextAttributes: Record<string, unknown> | null | undefined,
): VehicleChangeSet {
  const changes: VehicleChangeSet = {};

  for (const [key, nextValue] of Object.entries(updates)) {
    if (key === "attributes" || nextValue === undefined) continue;
    const existingValue = (existing as Record<string, unknown>)[key];
    if (nextValue === existingValue) continue;
    if (nextValue == null && existingValue == null) continue;
    changes[key] = { from: existingValue, to: nextValue };
  }

  if (nextAttributes != null) {
    const existingAttrs = (existing.attributes ?? {}) as Record<string, unknown>;
    const keys = new Set([...Object.keys(existingAttrs), ...Object.keys(nextAttributes)]);
    for (const key of keys) {
      const from = existingAttrs[key] ?? null;
      const to = nextAttributes[key] ?? null;
      if (from !== to) {
        changes[`attributes.${key}`] = { from, to };
      }
    }
  }

  return changes;
}

/** Appends an activity entry for a vehicle edit. No-op when `changes` is empty (nothing actually changed). */
export async function insertVehicleActivity(params: {
  vehicleId: number;
  orgId: number;
  source: "staff" | "partner";
  actorLabel: string;
  changes: VehicleChangeSet;
}): Promise<void> {
  if (Object.keys(params.changes).length === 0) return;
  await db.insert(vehicleActivityTable).values({
    vehicleId: params.vehicleId,
    orgId: params.orgId,
    source: params.source,
    actorLabel: params.actorLabel,
    changes: params.changes,
  });
}

export async function listVehicleActivity(vehicleId: number, orgId: number, limit = 20) {
  return db
    .select()
    .from(vehicleActivityTable)
    .where(and(eq(vehicleActivityTable.vehicleId, vehicleId), eq(vehicleActivityTable.orgId, orgId)))
    .orderBy(desc(vehicleActivityTable.createdAt))
    .limit(limit);
}

export function serializeVehicleActivity(row: Awaited<ReturnType<typeof listVehicleActivity>>[number]) {
  return {
    id: row.id,
    vehicleId: row.vehicleId,
    orgId: row.orgId,
    source: row.source as "staff" | "partner",
    actorLabel: row.actorLabel,
    changes: row.changes,
    createdAt: row.createdAt.toISOString(),
  };
}
