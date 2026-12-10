import type { LatLng } from "@trip/shared";

const EARTH_RADIUS_KM = 6371.0088;
/** Straight-line distance understates real roads; scale it. */
export const ROAD_FACTOR = 1.3;

const rad = (d: number) => (d * Math.PI) / 180;

export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Estimated driving minutes between two points (no API, works offline). */
export function travelMinutes(a: LatLng, b: LatLng, speedKmh: number): number {
  return ((haversineKm(a, b) * ROAD_FACTOR) / speedKmh) * 60;
}

/** Open path: start -> points[0] -> points[1] ... (no return leg). */
export function pathTravelMinutes(start: LatLng, points: LatLng[], speedKmh: number): number {
  let total = 0;
  let prev = start;
  for (const p of points) {
    total += travelMinutes(prev, p, speedKmh);
    prev = p;
  }
  return total;
}
