/**
 * Registry of every territory the offline routing/business data covers.
 *
 * Adding a new territory (when the platform launches operations there) is a
 * three-step, same-day task:
 *   1. Run the generalized fetch scripts (scripts/osm-routing-data/fetch-territory-data.mjs
 *      and fetch-territory-businesses.mjs) with the new territory's name/slug.
 *   2. Drop the resulting road-network.json/places.json into
 *      src/data/territories/<slug>/ and add the two static imports + a registry
 *      entry below (static imports keep esbuild bundling simple -- no dynamic
 *      per-territory `require` at runtime).
 *   3. Seed the businesses table for the new territory via
 *      scripts/src/osm-routing-data/seed-businesses.ts --territory <slug>.
 *
 * Keeping this as an explicit list (rather than eagerly supporting "all
 * Caribbean territories" up front) is deliberate: every territory's road
 * network is warmed into memory at server startup, so only territories the
 * platform has actually launched in should be registered here.
 */

import svgNetwork from "../../data/territories/svg/road-network.json";
import barbadosNetwork from "../../data/territories/barbados/road-network.json";
import { SVG_FERRY_LEGS, BARBADOS_FERRY_LEGS, type FerryLeg } from "./ferryRoutes";

export interface RawNetwork {
  region: string;
  source: string;
  generatedAt: string;
  boundingBox: { south: number; west: number; north: number; east: number };
  highwayTypes: string[];
  flagBits: {
    foot: number;
    bicycle: number;
    motor: number;
    oneway: number;
    onewayBicycleExempt: number;
  };
  nodeLats: number[];
  nodeLons: number[];
  edgeFrom: number[];
  edgeTo: number[];
  edgeDist: number[];
  edgeHighway: number[];
  edgeFlags: number[];
}

export interface TerritoryDef {
  slug: string;
  name: string;
  network: RawNetwork;
  ferryLegs: FerryLeg[];
}

export const TERRITORIES: Record<string, TerritoryDef> = {
  svg: {
    slug: "svg",
    name: "Saint Vincent and the Grenadines",
    network: svgNetwork as unknown as RawNetwork,
    ferryLegs: SVG_FERRY_LEGS,
  },
  barbados: {
    slug: "barbados",
    name: "Barbados",
    network: barbadosNetwork as unknown as RawNetwork,
    ferryLegs: BARBADOS_FERRY_LEGS,
  },
};

export function listTerritorySlugs(): string[] {
  return Object.keys(TERRITORIES);
}

export function getTerritory(slug: string): TerritoryDef | undefined {
  return TERRITORIES[slug];
}
