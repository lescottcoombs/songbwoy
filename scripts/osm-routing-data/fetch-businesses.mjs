#!/usr/bin/env node
/**
 * Fetches business/merchant POIs (shops, restaurants, pharmacies, banks,
 * offices, lodging, etc.) for Saint Vincent & the Grenadines from Overpass
 * and writes them to scripts/osm-routing-data/businesses.osm.json.
 *
 * This is a one-time/periodic *extract* step, separate from seeding: review
 * the output, then run `node scripts/osm-routing-data/seed-businesses.mjs`
 * to upsert it into the `businesses` table (source="osm").
 *
 * IMPORTANT: use this script's own fetch (Node's global fetch), not `curl`
 * from the shell -- overpass-api.de returns HTTP 406 to curl in this
 * sandbox (TLS/UA fingerprint issue). Node's fetch and `wget` both work.
 *
 * Run with: node scripts/osm-routing-data/fetch-businesses.mjs
 */

import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(__dirname, "businesses.osm.json");

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const REGION_NAME = "Saint Vincent and the Grenadines";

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
  const res = await fetch(url, { headers: { "User-Agent": "svg-routing-data-fetch/1.0" } });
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
      "User-Agent": "svg-routing-data-fetch/1.0",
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
      externalId: key,
    });
  }
  return businesses;
}

async function main() {
  console.log(`Looking up bounding box for "${REGION_NAME}"...`);
  const bbox = await fetchBoundingBox(REGION_NAME);
  console.log("Bounding box:", bbox);

  const businesses = await buildBusinesses(bbox);
  console.log(`Businesses: ${businesses.length}`);

  const byCategory = {};
  for (const b of businesses) byCategory[b.category] = (byCategory[b.category] || 0) + 1;
  console.log("By category:", Object.entries(byCategory).sort((a, b) => b[1] - a[1]));

  await writeFile(OUT_FILE, JSON.stringify(businesses, null, 2));
  console.log(`Wrote ${OUT_FILE}`);
  console.log("Review the file, then run: node scripts/osm-routing-data/seed-businesses.mjs");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
