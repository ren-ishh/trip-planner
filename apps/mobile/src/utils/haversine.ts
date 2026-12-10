import type { LatLng } from '@trip/shared';

const EARTH_RADIUS_KM = 6371;
const DEFAULT_AVG_SPEED_KMH = 30;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance in kilometres between two coordinates. */
export function haversineKm(from: LatLng, to: LatLng): number {
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2);

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Estimated driving minutes between two coordinates. */
export function travelMinutes(
  from: LatLng,
  to: LatLng,
  avgSpeedKmh: number = DEFAULT_AVG_SPEED_KMH
): number {
  if (avgSpeedKmh <= 0) return 0;
  return Math.round((haversineKm(from, to) / avgSpeedKmh) * 60);
}

/** Total travel time for a route that visits the points in order. */
export function totalTravelMinutes(
  points: LatLng[],
  avgSpeedKmh: number = DEFAULT_AVG_SPEED_KMH
): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += travelMinutes(points[i - 1], points[i], avgSpeedKmh);
  }
  return total;
}
