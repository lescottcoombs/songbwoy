#!/usr/bin/env tsx
/**
 * Upserts scripts/osm-routing-data/businesses.osm.json (produced by
 * fetch-businesses.mjs) into the `businesses` table as source="osm" rows.
 *
 * Safe to re-run: matches existing rows by externalId (the OSM element id)
 * and updates them in place, so it never duplicates OSM-sourced rows and
 * never touches merchant_registered/google_places rows.
 *
 * Run with: pnpm --filter @workspace/scripts exec tsx src/osm-routing-data/seed-businesses.ts
 */

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { eq, and } from "drizzle-orm";
import { db, businessesTable, pool } from "@workspace/db";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IN_FILE = path.join(__dirname, "../../osm-routing-data/businesses.osm.json");

interface OsmBusiness {
  name: string;
  category: string;
  lat: number;
  lng: number;
  address: string | null;
  phone: string | null;
  website: string | null;
  openingHours: string | null;
  externalId: string;
}

async function main() {
  const businesses: OsmBusiness[] = JSON.parse(await readFile(IN_FILE, "utf-8"));
  console.log(`Loaded ${businesses.length} businesses from ${IN_FILE}`);

  let inserted = 0;
  let updated = 0;

  for (const b of businesses) {
    const [existing] = await db
      .select({ id: businessesTable.id })
      .from(businessesTable)
      .where(and(eq(businessesTable.externalId, b.externalId), eq(businessesTable.source, "osm")))
      .limit(1);

    if (existing) {
      await db
        .update(businessesTable)
        .set({
          name: b.name,
          category: b.category,
          lat: b.lat,
          lng: b.lng,
          address: b.address,
          phone: b.phone,
          website: b.website,
          openingHours: b.openingHours,
          updatedAt: new Date(),
        })
        .where(eq(businessesTable.id, existing.id));
      updated++;
    } else {
      await db.insert(businessesTable).values({
        name: b.name,
        category: b.category,
        lat: b.lat,
        lng: b.lng,
        address: b.address,
        phone: b.phone,
        website: b.website,
        openingHours: b.openingHours,
        source: "osm",
        externalId: b.externalId,
        verified: false,
        isActive: true,
      });
      inserted++;
    }
  }

  console.log(`Done. Inserted ${inserted}, updated ${updated}.`);
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  process.exitCode = 1;
  await pool.end();
});
