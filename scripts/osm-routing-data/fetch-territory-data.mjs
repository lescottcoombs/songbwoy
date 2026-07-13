#!/usr/bin/env node
/**
 * Regenerates the offline routing data for one territory, used by artifacts/api-server:
 *   - artifacts/api-server/src/data/territories/<slug>/road-network.json (road graph)
 *   - artifacts/api-server/src/data/territories/<slug>/places.json (geocoding place names)
 *
 * Run with: node scripts/osm-routing-data/fetch-territory-data.mjs "<Region Name>" <slug>
 * e.g.:     node scripts/osm-routing-data/fetch-territory-data.mjs "Barbados" barbados
 *
 * IMPORTANT: Overpass needs an explicit User-Agent and a form-encoded body
 * (`data=<query>`, Content-Type: application/x-www-form-urlencoded) -- a bare
 * POST body intermittently gets HTTP 406 from overpass-api.de in this
 * sandbox, and curl fails outright regardless of headers. Node's fetch with
 * these headers has been reliable.
 *
 * Re-run this whenever a territory's data needs updating, or to add a new
 * territory when the platform launches operations there. It makes network
 * calls to Nominatim + Overpass, so it is NOT part of the normal build --
 * it's a manual data-refresh tool.
 *
 * After running, wire the new territory into
 * artifacts/api-server/src/lib/osm/territories.ts (see the comment at the
 * top of that file for the exact steps).
 */

import { writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const REGION_NAME = process.argv[2];
const SLUG = process.argv[3];

if (!REGION_NAME || !SLUG) {
  console.error(
    'Usage: node scripts/osm-routing-data/fetch-territory-data.mjs "<Region Name>" <slug>',
  );
  process.exitCode = 1;
  throw new Error("Missing required arguments");
}

const OUT_DIR = path.join(
  __dirname,
  "../../artifacts/api-server/src/data/territories",
  SLUG,
);
const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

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
  if (!res.ok) throw new Error(`Overpass request failed: ${res.status}`);
  return res.json();
}

function highwayTypeIndex(highwayTypes, name) {
  let idx = highwayTypes.indexOf(name);
  if (idx === -1) {
    idx = highwayTypes.length;
    highwayTypes.push(name);
  }
  return idx;
}

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.asin(Math.sqrt(a));
}

const FLAG_BITS = { foot: 1, bicycle: 2, motor: 4, oneway: 8, onewayBicycleExempt: 16 };

// Highway types that pedestrians/cyclists/motor vehicles are assumed allowed
// on unless tags say otherwise. Mirrors the access logic in graph.ts.
function accessFlagsForHighway(tags) {
  const highway = tags.highway;
  let flags = 0;
  const footDenied = tags.foot === "no";
  const bicycleDenied = tags.bicycle === "no";
  const motorDenied = tags.motor_vehicle === "no" || tags.motorcar === "no";
  const footOnly = ["footway", "path", "steps", "pedestrian"].includes(highway);
  const noMotor = footOnly || highway === "cycleway" || highway === "track";

  if (!footDenied) flags |= FLAG_BITS.foot;
  if (!bicycleDenied && highway !== "steps" && highway !== "motorway") flags |= FLAG_BITS.bicycle;
  if (!motorDenied && !noMotor) flags |= FLAG_BITS.motor;

  if (tags.oneway === "yes" || tags.oneway === "1" || tags.junction === "roundabout") {
    flags |= FLAG_BITS.oneway;
    if (tags["oneway:bicycle"] === "no") flags |= FLAG_BITS.onewayBicycleExempt;
  }
  return flags;
}

async function buildRoadNetwork(bbox) {
  const bboxStr = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  console.log("Fetching highway ways from Overpass...");
  const data = await overpassQuery(
    `[out:json][timeout:180];way["highway"](${bboxStr});out geom;`,
  );

  const nodeIndex = new Map(); // "lat,lon" -> node id
  const nodeLats = [];
  const nodeLons = [];
  const highwayTypes = [];
  const edgeFrom = [];
  const edgeTo = [];
  const edgeDist = [];
  const edgeHighway = [];
  const edgeFlags = [];

  const nodeIdFor = (lat, lon) => {
    const key = `${lat.toFixed(7)},${lon.toFixed(7)}`;
    let id = nodeIndex.get(key);
    if (id === undefined) {
      id = nodeLats.length;
      nodeLats.push(lat);
      nodeLons.push(lon);
      nodeIndex.set(key, id);
    }
    return id;
  };

  for (const way of data.elements) {
    if (way.type !== "way" || !way.geometry) continue;
    const tags = way.tags || {};
    const highwayName = tags.highway || "other";
    const highwayIdx = highwayTypeIndex(highwayTypes, highwayName);
    const flags = accessFlagsForHighway(tags);
    if (flags === 0) continue;

    for (let i = 0; i < way.geometry.length - 1; i++) {
      const a = way.geometry[i];
      const b = way.geometry[i + 1];
      const fromId = nodeIdFor(a.lat, a.lon);
      const toId = nodeIdFor(b.lat, b.lon);
      const dist = haversine(a.lat, a.lon, b.lat, b.lon);
      edgeFrom.push(fromId);
      edgeTo.push(toId);
      edgeDist.push(dist);
      edgeHighway.push(highwayIdx);
      edgeFlags.push(flags);
    }
  }

  return {
    region: REGION_NAME,
    source: "OpenStreetMap contributors, ODbL 1.0 (via Overpass API)",
    generatedAt: new Date().toISOString(),
    boundingBox: bbox,
    highwayTypes,
    flagBits: FLAG_BITS,
    nodeLats,
    nodeLons,
    edgeFrom,
    edgeTo,
    edgeDist,
    edgeHighway,
    edgeFlags,
  };
}

async function buildPlaces(bbox) {
  const bboxStr = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  console.log("Fetching named places from Overpass...");
  const data = await overpassQuery(
    `[out:json][timeout:60];(node["name"](${bboxStr});way["name"]["building"](${bboxStr});` +
      `way["name"]["amenity"](${bboxStr});way["name"]["shop"](${bboxStr});node["place"](${bboxStr});` +
      `way["highway"]["name"](${bboxStr}););out center;`,
  );

  const places = [];
  const seen = new Set();
  for (const el of data.elements) {
    const tags = el.tags || {};
    const name = tags.name;
    if (!name) continue;
    const lat = el.type === "node" ? el.lat : el.center?.lat;
    const lon = el.type === "node" ? el.lon : el.center?.lon;
    if (lat === undefined || lon === undefined) continue;

    let type = "place";
    if (tags.amenity) type = `amenity:${tags.amenity}`;
    else if (tags.shop) type = `shop:${tags.shop}`;
    else if (tags.tourism) type = `tourism:${tags.tourism}`;
    else if (tags.place) type = `place:${tags.place}`;
    else if (tags.highway) type = "road";
    else if (tags.building) type = "building";

    const key = `${name.toLowerCase()}|${lat.toFixed(4)}|${lon.toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    places.push({ name, lat: Number(lat.toFixed(6)), lng: Number(lon.toFixed(6)), type });
  }
  return places;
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
  await mkdir(OUT_DIR, { recursive: true });

  const bbox = await resolveBoundingBox();
  console.log("Bounding box:", bbox);

  const network = await buildRoadNetwork(bbox);
  console.log(`Road network: ${network.nodeLats.length} nodes, ${network.edgeFrom.length} edges`);
  await writeFile(path.join(OUT_DIR, "road-network.json"), JSON.stringify(network));

  const places = await buildPlaces(bbox);
  console.log(`Places: ${places.length}`);
  await writeFile(path.join(OUT_DIR, "places.json"), JSON.stringify(places));

  console.log(`Done. Review ${OUT_DIR}, then wire "${SLUG}" into territories.ts and restart the API Server workflow.`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
