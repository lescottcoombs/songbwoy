#!/usr/bin/env tsx
/**
 * Upserts scripts/osm-routing-data/<territory>-businesses.osm.json (produced
 * by fetch-territory-businesses.mjs) into the `businesses` table as
 * source="osm" rows, tagged with the given territory slug.
 *
 * Safe to re-run: matches existing rows by externalId (the OSM element id)
 * and updates them in place, so it never duplicates OSM-sourced rows and
 * never touches merchant_registered/google_places rows.
 *
 * Run with: pnpm --filter @workspace/scripts exec tsx src/osm-routing-data/seed-businesses.ts <territory>
 * e.g.:     pnpm --filter @workspace/scripts exec tsx src/osm-routing-data/seed-businesses.ts barbados
 */

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { eq, and } from "drizzle-orm";
import { db, businessesTable, pool } from "@workspace/db";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const TERRITORY = process.argv[2];
if (!TERRITORY) {
  console.error(
    "Usage: pnpm --filter @workspace/scripts exec tsx src/osm-routing-data/seed-businesses.ts <territory>",
  );
  process.exitCode = 1;
  throw new Error("Missing required <territory> argument");
}

const IN_FILE = path.join(__dirname, `../../osm-routing-data/${TERRITORY}-businesses.osm.json`);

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
          territory: TERRITORY,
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
        territory: TERRITORY,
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
