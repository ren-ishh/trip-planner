export interface StopInfo {
  /** number of attractions planned or known for this stop */
  attractions: number;
  /** travel hours needed to reach this stop from the previous one */
  transitHours: number;
}

/**
 * Smart Split Stay Estimator: split totalNights over stops.
 * Weight = max(1, attractions) + 0.5 * transitHours, so busy or far stops get more nights.
 * Largest-remainder rounding; every stop gets at least 1 night when there are enough nights.
 */
export function estimateNights(totalNights: number, stops: StopInfo[]): number[] {
  const n = stops.length;
  if (n === 0) return [];
  const total = Math.max(0, Math.floor(totalNights));
  const weights = stops.map((s) => Math.max(1, s.attractions) + 0.5 * Math.max(0, s.transitHours));
  const result = new Array(n).fill(0) as number[];
  if (total === 0) return result;

  if (total < n) {
    // not enough nights for everyone: heaviest stops first, ties go to earlier stops
    const rank = weights.map((w, i) => ({ w, i })).sort((a, b) => b.w - a.w || a.i - b.i);
    for (let k = 0; k < total; k++) result[rank[k]!.i] = 1;
    return result;
  }

  result.fill(1);
  const extra = total - n;
  if (extra === 0) return result;
  const sumW = weights.reduce((a, b) => a + b, 0);
  const quotas = weights.map((w) => (extra * w) / sumW);
  quotas.forEach((q, i) => { result[i]! += Math.floor(q); });
  let left = extra - quotas.reduce((s, q) => s + Math.floor(q), 0);
  const order = quotas
    .map((q, i) => ({ frac: q - Math.floor(q), i }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; left > 0; k++, left--) result[order[k % n]!.i]!++;
  return result;
}
