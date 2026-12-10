import type { LatLng } from "@trip/shared";
import { haversineKm } from "./geo";

/**
 * Capacity-balanced K-Means. Every cluster gets at most ceil(n/k) points, so days stay even.
 * Deterministic: farthest-first init starting at the point nearest the anchor, no randomness.
 * Returns clusters as arrays of indices into `points`.
 */
export function balancedKMeans(points: LatLng[], k: number, anchor: LatLng, maxIter = 50): number[][] {
  const n = points.length;
  if (n === 0) return [];
  const kk = Math.max(1, Math.min(k, n));
  const cap = Math.ceil(n / kk);

  // --- init: farthest-first traversal ---
  let first = 0;
  let firstD = Infinity;
  points.forEach((p, i) => {
    const d = haversineKm(anchor, p);
    if (d < firstD) { firstD = d; first = i; }
  });
  const centroids: LatLng[] = [points[first]!];
  while (centroids.length < kk) {
    let bestI = 0;
    let bestD = -1;
    points.forEach((p, i) => {
      const d = Math.min(...centroids.map((c) => haversineKm(c, p)));
      if (d > bestD) { bestD = d; bestI = i; }
    });
    centroids.push(points[bestI]!);
  }

  let assign: number[] = new Array(n).fill(-1);
  for (let iter = 0; iter < maxIter; iter++) {
    const dist = points.map((p) => centroids.map((c) => haversineKm(p, c)));
    // Assign points with the highest "regret" first (biggest loss if denied their best cluster).
    const order = points
      .map((_, i) => {
        const sorted = [...dist[i]!].sort((a, b) => a - b);
        return { i, regret: (sorted[1] ?? sorted[0]!) - sorted[0]! };
      })
      .sort((a, b) => b.regret - a.regret || a.i - b.i)
      .map((x) => x.i);

    const counts = new Array(kk).fill(0) as number[];
    const next: number[] = new Array(n).fill(-1);
    for (const i of order) {
      let bestC = -1;
      let bestD = Infinity;
      for (let c = 0; c < kk; c++) {
        if (counts[c]! >= cap) continue;
        const d = dist[i]![c]!;
        if (d < bestD) { bestD = d; bestC = c; }
      }
      next[i] = bestC;
      counts[bestC]!++;
    }

    const changed = next.some((v, i) => v !== assign[i]);
    assign = next;
    if (!changed) break;

    for (let c = 0; c < kk; c++) {
      const members = points.filter((_, i) => assign[i] === c);
      if (members.length === 0) continue;
      centroids[c] = {
        lat: members.reduce((s, p) => s + p.lat, 0) / members.length,
        lng: members.reduce((s, p) => s + p.lng, 0) / members.length,
      };
    }
  }

  const clusters: number[][] = Array.from({ length: kk }, () => []);
  assign.forEach((c, i) => clusters[c]!.push(i));
  return clusters;
}

export function centroidOf(points: LatLng[]): LatLng | null {
  if (points.length === 0) return null;
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
  };
}
