#!/usr/bin/env node
/**
 * Fetches business/merchant POIs (shops, restaurants, pharmacies, banks,
 * offices, lodging, etc.) for one territory from Overpass and writes them to
 * scripts/osm-routing-data/<slug>-businesses.osm.json.
 *
 * This is a one-time/periodic *extract* step, separate from seeding: review
 * the output, then run:
 *   pnpm --filter @workspace/scripts exec tsx src/osm-routing-data/seed-businesses.ts <slug>
 * to upsert it into the `businesses` table (source="osm").
 *
 * IMPORTANT: Overpass needs an explicit User-Agent and a form-encoded body
 * (`data=<query>`) -- a bare POST body intermittently gets HTTP 406 from
 * overpass-api.de in this sandbox, and curl fails outright regardless of
 * headers. Node's fetch with these headers has been reliable.
 *
 * Run with: node scripts/osm-routing-data/fetch-territory-businesses.mjs "<Region Name>" <slug>
 * e.g.:     node scripts/osm-routing-data/fetch-territory-businesses.mjs "Barbados" barbados
 */

import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const REGION_NAME = process.argv[2];
const SLUG = process.argv[3];

if (!REGION_NAME || !SLUG) {
  console.error(
    'Usage: node scripts/osm-routing-data/fetch-territory-businesses.mjs "<Region Name>" <slug>',
  );
  process.exitCode = 1;
  throw new Error("Missing required arguments");
}

const OUT_FILE = path.join(__dirname, `${SLUG}-businesses.osm.json`);

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

// Only lodging-type tourism tags count as a "business" here -- viewpoints,
// attractions, picnic sites etc. are not merchants.
const TOURISM_BUSINESS_TYPES = new Set([
  "hotel",
  "guest_house",
  "hostel",
  "apartment",
  "motel",
  "chalet",
  "resort",
  "camp_site",
]);

async function fetchBoundingBox(regionName) {
  const url = `${NOMINATIM_URL}?q=${encodeURIComponent(regionName)}&format=json&limit=1`;
  const res = await fetch(url, { headers: { "User-Agent": "caribbean-routing-data-fetch/1.0" } });
  if (!res.ok) throw new Error(`Nominatim request failed: ${res.status}`);
  const [result] = await res.json();
  if (!result) throw new Error(`No Nominatim result for "${regionName}"`);
  const [south, north, west, east] = result.boundingbox.map(Number);
  return { south, west, north, east };
}

async function overpassQuery(query) {
  const res = await fetch(OVERPASS_URL, {
    method: "POST",
    headers: {
      "User-Agent": "caribbean-routing-data-fetch/1.0",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: `data=${encodeURIComponent(query)}`,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Overpass request failed: ${res.status} ${text.slice(0, 300)}`);
  }
  return res.json();
}

function categoryFor(tags) {
  if (tags.shop) return `shop:${tags.shop}`;
  if (tags.amenity) return `amenity:${tags.amenity}`;
  if (tags.office) return `office:${tags.office}`;
  if (tags.craft) return `craft:${tags.craft}`;
  if (tags.tourism && TOURISM_BUSINESS_TYPES.has(tags.tourism)) return `tourism:${tags.tourism}`;
  return null;
}

function addressFor(tags) {
  const parts = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:place"],
    tags["addr:suburb"],
    tags["addr:city"] || tags["addr:town"] || tags["addr:village"],
  ].filter(Boolean);
  return parts.length ? parts.join(" ") : null;
}

async function buildBusinesses(bbox) {
  const bboxStr = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  console.log("Fetching business POIs from Overpass...");
  const data = await overpassQuery(
    `[out:json][timeout:180];` +
      `(node["shop"](${bboxStr});way["shop"](${bboxStr});` +
      `node["amenity"](${bboxStr});way["amenity"](${bboxStr});` +
      `node["office"](${bboxStr});way["office"](${bboxStr});` +
      `node["craft"](${bboxStr});way["craft"](${bboxStr});` +
      `node["tourism"](${bboxStr});way["tourism"](${bboxStr}););` +
      `out center tags;`,
  );

  // Amenity tags that are civic/community infra, not merchants a delivery
  // super-app would route rides/orders to.
  const NON_BUSINESS_AMENITY = new Set([
    "place_of_worship",
    "school",
    "kindergarten",
    "university",
    "college",
    "library",
    "police",
    "fire_station",
    "post_box",
    "post_office",
    "townhall",
    "community_centre",
    "grave_yard",
    "waste_basket",
    "waste_disposal",
    "bench",
    "parking",
    "parking_space",
    "shelter",
    "toilets",
    "drinking_water",
    "fountain",
    "bicycle_parking",
    "clock",
    "public_bookcase",
    "recycling",
  ]);

  const businesses = [];
  const seen = new Set();
  for (const el of data.elements) {
    const tags = el.tags || {};
    const name = tags.name;
    if (!name) continue;
    if (tags.amenity && NON_BUSINESS_AMENITY.has(tags.amenity)) continue;

    const category = categoryFor(tags);
    if (!category) continue;

    const lat = el.type === "node" ? el.lat : el.center?.lat;
    const lng = el.type === "node" ? el.lon : el.center?.lon;
    if (lat === undefined || lng === undefined) continue;

    const key = `${el.type}/${el.id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    businesses.push({
      name,
      category,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      address: addressFor(tags),
      phone: tags.phone || tags["contact:phone"] || null,
      website: tags.website || tags["contact:website"] || null,
      openingHours: tags.opening_hours || null,
      territory: SLUG,
      externalId: key,
    });
  }
  return businesses;
}

async function resolveBoundingBox() {
  if (process.env.TERRITORY_BBOX) {
    const [south, west, north, east] = process.env.TERRITORY_BBOX.split(",").map(Number);
    console.log("Using TERRITORY_BBOX override, skipping Nominatim lookup.");
    return { south, west, north, east };
  }
  console.log(`Looking up bounding box for "${REGION_NAME}"...`);
  return fetchBoundingBox(REGION_NAME);
}

async function main() {
  const bbox = await resolveBoundingBox();
  console.log("Bounding box:", bbox);

  const businesses = await buildBusinesses(bbox);
  console.log(`Businesses: ${businesses.length}`);

  const byCategory = {};
  for (const b of businesses) byCategory[b.category] = (byCategory[b.category] || 0) + 1;
  console.log("By category:", Object.entries(byCategory).sort((a, b) => b[1] - a[1]));

  await writeFile(OUT_FILE, JSON.stringify(businesses, null, 2));
  console.log(`Wrote ${OUT_FILE}`);
  console.log(
    `Review the file, then run: pnpm --filter @workspace/scripts exec tsx src/osm-routing-data/seed-businesses.ts ${SLUG}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
