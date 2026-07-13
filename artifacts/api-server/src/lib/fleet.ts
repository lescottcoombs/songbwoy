import type { ZonePoint } from "@workspace/db";

/** Ray-casting point-in-polygon check. boundary is a closed or open ring of {lat,lng}. */
export function isPointInPolygon(point: { lat: number; lng: number }, boundary: ZonePoint[]): boolean {
  let inside = false;
  for (let i = 0, j = boundary.length - 1; i < boundary.length; j = i++) {
    const pi = boundary[i]!;
    const pj = boundary[j]!;
    const intersects =
      pi.lng > point.lng !== pj.lng > point.lng &&
      point.lat < ((pj.lat - pi.lat) * (point.lng - pi.lng)) / (pj.lng - pi.lng) + pi.lat;
    if (intersects) inside = !inside;
  }
  return inside;
}

export const LOW_BATTERY_THRESHOLD = 20;
export const MAINTENANCE_OVERDUE_DAYS = 90;
