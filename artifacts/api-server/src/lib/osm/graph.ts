import { logger } from "../logger";
import { TERRITORIES, listTerritorySlugs, type RawNetwork } from "./territories";
import type { FerryLeg } from "./ferryRoutes";

export type TravelMode = "driving" | "cycling" | "walking";

export interface AdjacencyEdge {
  to: number;
  distanceMeters: number;
  durationSeconds: number;
  isFerry?: boolean;
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.asin(Math.sqrt(a));
}

// km/h speed tables indexed by highway type name
const DRIVING_SPEED_KMH: Record<string, number> = {
  motorway: 80,
  trunk: 70,
  primary: 55,
  secondary: 45,
  tertiary: 35,
  unclassified: 30,
  residential: 25,
  living_street: 15,
  service: 15,
  track: 15,
  other: 25,
};

const CYCLING_SPEED_KMH: Record<string, number> = {
  motorway: 20,
  trunk: 20,
  primary: 16,
  secondary: 16,
  tertiary: 15,
  unclassified: 14,
  residential: 14,
  living_street: 12,
  service: 12,
  track: 9,
  footway: 8,
  path: 8,
  pedestrian: 8,
  cycleway: 18,
  other: 12,
};

const WALKING_SPEED_KMH: Record<string, number> = {
  steps: 1.8,
  footway: 4.8,
  path: 4.3,
  pedestrian: 4.8,
  living_street: 4.8,
  other: 4.5,
};
const DEFAULT_WALKING_SPEED_KMH = 4.8;

function speedForMode(mode: TravelMode, highwayName: string): number {
  if (mode === "driving") {
    return DRIVING_SPEED_KMH[highwayName] ?? DRIVING_SPEED_KMH.other;
  }
  if (mode === "cycling") {
    return CYCLING_SPEED_KMH[highwayName] ?? CYCLING_SPEED_KMH.other;
  }
  return WALKING_SPEED_KMH[highwayName] ?? DEFAULT_WALKING_SPEED_KMH;
}

function durationSeconds(distanceMeters: number, speedKmh: number): number {
  const speedMs = (speedKmh * 1000) / 3600;
  return distanceMeters / speedMs;
}

interface ModeGraph {
  adjacency: Map<number, AdjacencyEdge[]>;
  network: RawNetwork;
}

function buildGraph(territory: string, mode: TravelMode): ModeGraph {
  const def = TERRITORIES[territory];
  if (!def) {
    throw new Error(`Unknown territory: "${territory}"`);
  }
  const network = def.network;
  const { flagBits, highwayTypes } = network;
  const modeFlag =
    mode === "driving"
      ? flagBits.motor
      : mode === "cycling"
        ? flagBits.bicycle
        : flagBits.foot;

  const adjacency = new Map<number, AdjacencyEdge[]>();
  const pushEdge = (from: number, edge: AdjacencyEdge) => {
    let list = adjacency.get(from);
    if (!list) {
      list = [];
      adjacency.set(from, list);
    }
    list.push(edge);
  };
  const addEdge = (from: number, to: number, distanceMeters: number, highwayName: string) => {
    const speedKmh = speedForMode(mode, highwayName);
    pushEdge(from, { to, distanceMeters, durationSeconds: durationSeconds(distanceMeters, speedKmh) });
  };

  const edgeCount = network.edgeFrom.length;
  for (let i = 0; i < edgeCount; i++) {
    const flags = network.edgeFlags[i];
    if ((flags & modeFlag) === 0) continue;

    const from = network.edgeFrom[i];
    const to = network.edgeTo[i];
    const distanceMeters = network.edgeDist[i];
    const highwayName = highwayTypes[network.edgeHighway[i]] ?? "other";

    const isOneway = (flags & network.flagBits.oneway) !== 0;
    const onewayExempt = (flags & network.flagBits.onewayBicycleExempt) !== 0;
    // Oneway restrictions only apply to motorized driving. Cyclists can be
    // exempted via oneway:bicycle=no; pedestrians are never restricted by oneway.
    const forwardOnly = mode === "driving" ? isOneway : mode === "cycling" ? isOneway && !onewayExempt : false;

    addEdge(from, to, distanceMeters, highwayName);
    if (!forwardOnly) {
      addEdge(to, from, distanceMeters, highwayName);
    }
  }

  // Wire in this territory's inter-island ferry legs (if any) on top of the
  // road graph. All three modes get them -- foot passengers, cyclists (bikes
  // ride as luggage), and vehicles (mailboats generally carry cars) can all
  // use these crossings.
  const nearestInAdjacency = (lat: number, lng: number): number => {
    let bestId = -1;
    let bestDist = Infinity;
    for (const nodeId of adjacency.keys()) {
      const d = haversine(lat, lng, network.nodeLats[nodeId], network.nodeLons[nodeId]);
      if (d < bestDist) {
        bestDist = d;
        bestId = nodeId;
      }
    }
    return bestId;
  };

  const ferryLegs: FerryLeg[] = def.ferryLegs;
  for (const leg of ferryLegs) {
    const fromNode = nearestInAdjacency(leg.from.lat, leg.from.lng);
    const toNode = nearestInAdjacency(leg.to.lat, leg.to.lng);
    if (fromNode === -1 || toNode === -1 || fromNode === toNode) continue;
    const distanceMeters = haversine(leg.from.lat, leg.from.lng, leg.to.lat, leg.to.lng);
    pushEdge(fromNode, { to: toNode, distanceMeters, durationSeconds: leg.durationSeconds, isFerry: true });
    pushEdge(toNode, { to: fromNode, distanceMeters, durationSeconds: leg.durationSeconds, isFerry: true });
  }

  return { adjacency, network };
}

const graphCache = new Map<string, ModeGraph>();

function cacheKey(territory: string, mode: TravelMode): string {
  return `${territory}:${mode}`;
}

export function getGraph(territory: string, mode: TravelMode): ModeGraph {
  const key = cacheKey(territory, mode);
  let graph = graphCache.get(key);
  if (!graph) {
    const start = Date.now();
    graph = buildGraph(territory, mode);
    logger.info(
      { territory, mode, nodes: graph.adjacency.size, ms: Date.now() - start },
      "Built offline routing graph for territory/mode",
    );
    graphCache.set(key, graph);
  }
  return graph;
}

export function warmGraphs(): void {
  const modes: TravelMode[] = ["driving", "cycling", "walking"];
  for (const territory of listTerritorySlugs()) {
    for (const mode of modes) getGraph(territory, mode);
  }
}

export function nodeCount(territory: string): number {
  return TERRITORIES[territory].network.nodeLats.length;
}

export function edgeCount(territory: string): number {
  return TERRITORIES[territory].network.edgeFrom.length;
}

export function getCoverageInfo(territory: string) {
  const network = TERRITORIES[territory].network;
  return {
    territory,
    region: network.region,
    source: network.source,
    generatedAt: network.generatedAt,
    boundingBox: network.boundingBox,
    nodeCount: nodeCount(territory),
    edgeCount: edgeCount(territory),
  };
}

const MAX_SNAP_DISTANCE_METERS = 3000;

/**
 * Finds the nearest network node to a given coordinate within one territory
 * that has at least one outgoing edge for the given mode. Returns null if
 * nothing is within the snap radius (point is outside this territory's
 * covered region or unreachable).
 */
export function nearestNode(
  territory: string,
  mode: TravelMode,
  lat: number,
  lng: number,
): { nodeId: number; distanceMeters: number } | null {
  const graph = getGraph(territory, mode);
  const network = graph.network;
  let bestId = -1;
  let bestDist = Infinity;
  for (const nodeId of graph.adjacency.keys()) {
    const d = haversine(lat, lng, network.nodeLats[nodeId], network.nodeLons[nodeId]);
    if (d < bestDist) {
      bestDist = d;
      bestId = nodeId;
    }
  }
  if (bestId === -1 || bestDist > MAX_SNAP_DISTANCE_METERS) {
    return null;
  }
  return { nodeId: bestId, distanceMeters: bestDist };
}

/**
 * Finds which registered territory (if any) a coordinate snaps into for a
 * given travel mode, trying every territory and keeping the closest match.
 * Returns null if the point is outside the snap radius of every territory.
 */
export function resolveTerritoryForPoint(
  mode: TravelMode,
  lat: number,
  lng: number,
): { territory: string; nodeId: number; distanceMeters: number } | null {
  let best: { territory: string; nodeId: number; distanceMeters: number } | null = null;
  for (const territory of listTerritorySlugs()) {
    const snap = nearestNode(territory, mode, lat, lng);
    if (snap && (!best || snap.distanceMeters < best.distanceMeters)) {
      best = { territory, nodeId: snap.nodeId, distanceMeters: snap.distanceMeters };
    }
  }
  return best;
}

export function getNodeCoordinate(territory: string, nodeId: number): { lat: number; lng: number } {
  const network = TERRITORIES[territory].network;
  return { lat: network.nodeLats[nodeId], lng: network.nodeLons[nodeId] };
}

export function isWithinBoundingBox(territory: string, lat: number, lng: number): boolean {
  const { boundingBox } = TERRITORIES[territory].network;
  return (
    lat >= boundingBox.south &&
    lat <= boundingBox.north &&
    lng >= boundingBox.west &&
    lng <= boundingBox.east
  );
}

/**
 * Finds which registered territory's bounding box contains a coordinate, for
 * cases (like business registration) where we just need "which country is
 * this in" rather than a road-network snap. Returns null if the point falls
 * outside every registered territory's bounding box.
 */
export function resolveTerritoryForCoordinate(lat: number, lng: number): string | null {
  for (const territory of listTerritorySlugs()) {
    if (isWithinBoundingBox(territory, lat, lng)) return territory;
  }
  return null;
}
