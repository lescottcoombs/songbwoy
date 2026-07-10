import type { TravelMode } from "./graph";

/**
 * Time-of-day traffic heuristic.
 *
 * There is no live traffic feed here by design (that would reintroduce a
 * network dependency). Instead, driving speeds are scaled down during
 * predictable rush-hour windows, and slightly more in the dense Kingstown
 * urban core than on rural/outer-island roads. Cycling gets a small
 * congestion penalty in town during rush hour; walking is unaffected.
 *
 * This is intentionally a static, explainable model -- swap in a learned
 * model later using data collected via the trip-samples endpoint without
 * changing the distance-matrix contract.
 */

// Rough urban core for Kingstown, the only town dense enough for congestion
// to matter on this network. Everything else is treated as rural/open road.
const KINGSTOWN_CENTER = { lat: 13.1587, lng: -61.2248 };
const KINGSTOWN_URBAN_RADIUS_METERS = 3000;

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

export function isUrbanCore(lat: number, lng: number): boolean {
  return (
    haversine(lat, lng, KINGSTOWN_CENTER.lat, KINGSTOWN_CENTER.lng) <=
    KINGSTOWN_URBAN_RADIUS_METERS
  );
}

interface TrafficWindow {
  /** Local hour range, inclusive start, exclusive end (0-23). */
  startHour: number;
  endHour: number;
  /** Multiplier applied to travel duration (>1 = slower). */
  urbanMultiplier: number;
  ruralMultiplier: number;
}

// Weekday commute + midday market/lunch bump. Weekends are lighter.
const WEEKDAY_WINDOWS: TrafficWindow[] = [
  { startHour: 6, endHour: 9, urbanMultiplier: 1.5, ruralMultiplier: 1.15 },
  { startHour: 11, endHour: 13, urbanMultiplier: 1.25, ruralMultiplier: 1.05 },
  { startHour: 15, endHour: 18, urbanMultiplier: 1.55, ruralMultiplier: 1.15 },
];
const WEEKEND_WINDOWS: TrafficWindow[] = [
  { startHour: 9, endHour: 13, urbanMultiplier: 1.2, ruralMultiplier: 1.0 },
  { startHour: 17, endHour: 20, urbanMultiplier: 1.3, ruralMultiplier: 1.05 },
];

function multiplierForHour(windows: TrafficWindow[], hour: number, urban: boolean): number {
  for (const w of windows) {
    if (hour >= w.startHour && hour < w.endHour) {
      return urban ? w.urbanMultiplier : w.ruralMultiplier;
    }
  }
  return 1.0;
}

export interface TrafficContext {
  /** ISO string echoed back so callers can see what time was assumed. */
  departureTime: string;
  multiplier: number;
  isRushHour: boolean;
}

/**
 * Returns a duration multiplier for a trip. `originIsUrban`/`destinationIsUrban`
 * let the caller weight based on either endpoint; here we use the max of the
 * two so a trip touching the town center picks up congestion even if it ends
 * in the countryside.
 */
export function getTrafficContext(
  mode: TravelMode,
  departureTime: Date,
  originUrban: boolean,
  destinationUrban: boolean,
): TrafficContext {
  const iso = departureTime.toISOString();

  if (mode === "walking") {
    return { departureTime: iso, multiplier: 1.0, isRushHour: false };
  }

  const day = departureTime.getDay(); // 0 = Sunday
  const hour = departureTime.getHours();
  const isWeekend = day === 0 || day === 6;
  const windows = isWeekend ? WEEKEND_WINDOWS : WEEKDAY_WINDOWS;
  const urban = originUrban || destinationUrban;

  let multiplier = multiplierForHour(windows, hour, urban);

  if (mode === "cycling") {
    // Cyclists feel congestion less than drivers -- halve the excess over 1.0.
    multiplier = 1 + (multiplier - 1) / 2;
  }

  return { departureTime: iso, multiplier, isRushHour: multiplier > 1.0 };
}

export { applyLearnedCorrection, startLearnedTrafficRefresh } from "./learnedTraffic";
