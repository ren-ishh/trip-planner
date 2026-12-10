import { OptimizeInput, type OptimizeResult } from "@trip/shared";
import { haversineKm, pathTravelMinutes } from "./geo";
import { balancedKMeans, centroidOf } from "./kmeans";
import { nearestNeighbor, simulate, twoOpt, type DayContext, type DayPlace } from "./sequence";

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Smart Route Optimizer.
 * 1. balanced K-Means splits places into one cluster per day
 * 2. clusters are ordered nearest-first from the anchor (hub or hotel)
 * 3. each day: nearest-neighbor with opening-hour checks, then 2-Opt
 * 4. places that do not fit are retried on other days, else reported as unscheduled
 * Travel time is an open path (anchor -> stops, no return leg), same rule for the baseline.
 */
export function optimize(raw: OptimizeInput): OptimizeResult {
  const input = OptimizeInput.parse(raw);
  const ids = new Set<string>();
  for (const p of input.places) {
    if (ids.has(p.id)) throw new Error(`duplicate place id: ${p.id}`);
    ids.add(p.id);
  }

  const dayLen = input.dayEndMin - input.dayStartMin;
  const all: DayPlace[] = input.places.map((p) => ({
    id: p.id,
    location: p.location,
    durationMin: p.durationMin,
    hours: p.openingHours,
  }));
  const inputIndex = new Map(all.map((p, i) => [p.id, i]));

  const ctxFor = (dayIndex: number): DayContext => ({
    anchor: input.anchor,
    weekday: (input.firstDayOfWeek + dayIndex) % 7,
    dayStartMin: input.dayStartMin,
    dayEndMin: input.dayEndMin,
    speedKmh: input.avgSpeedKmh,
  });

  // Places that can never fit in any day.
  const unscheduled = new Set<string>();
  const candidates = all.filter((p) => {
    if (p.durationMin > dayLen) { unscheduled.add(p.id); return false; }
    return true;
  });

  // 1. cluster
  const clusters = balancedKMeans(candidates.map((p) => p.location), input.days, input.anchor);
  const groups: DayPlace[][] = clusters.map((c) => c.map((i) => candidates[i]!));

  // 2. order clusters nearest-first by chaining centroids from the anchor
  const remaining = groups.map((g, i) => ({ g, i }));
  const ordered: DayPlace[][] = [];
  let cursor = input.anchor;
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestD = Infinity;
    remaining.forEach(({ g }, idx) => {
      const c = centroidOf(g.map((p) => p.location))!;
      const d = haversineKm(cursor, c);
      if (d < bestD) { bestD = d; bestIdx = idx; }
    });
    const [picked] = remaining.splice(bestIdx, 1);
    ordered.push(picked!.g);
    cursor = centroidOf(picked!.g.map((p) => p.location))!;
  }
  while (ordered.length < input.days) ordered.push([]); // more days than places

  // 3. sequence each day
  const dayOrders: DayPlace[][] = [];
  const pool: DayPlace[] = [];
  ordered.forEach((g, d) => {
    const { order, dropped } = nearestNeighbor(g, ctxFor(d));
    dayOrders.push(order);
    pool.push(...dropped);
  });

  // 4. retry dropped places on other days
  pool.sort((a, b) => inputIndex.get(a.id)! - inputIndex.get(b.id)!);
  for (const place of pool) {
    const dayRank = dayOrders
      .map((o, d) => {
        const c = centroidOf(o.map((p) => p.location)) ?? input.anchor;
        return { d, dist: haversineKm(c, place.location) };
      })
      .sort((a, b) => a.dist - b.dist || a.d - b.d);
    let placed = false;
    for (const { d } of dayRank) {
      const trial = nearestNeighbor([...dayOrders[d]!, place], ctxFor(d));
      if (trial.dropped.length === 0) {
        dayOrders[d] = trial.order;
        placed = true;
        break;
      }
    }
    if (!placed) unscheduled.add(place.id);
  }

  // 5. 2-Opt polish + result
  const days = dayOrders.map((order, d) => {
    const polished = twoOpt(order, ctxFor(d));
    dayOrders[d] = polished;
    return { dayIndex: d, placeIds: polished.map((p) => p.id), travelMin: round1(simulate(polished, ctxFor(d)).travelMin) };
  });

  // Baseline: same scheduled places, input order, chopped evenly across the days.
  const scheduled = all.filter((p) => !unscheduled.has(p.id));
  const per = Math.max(1, Math.ceil(scheduled.length / input.days));
  let baseline = 0;
  for (let d = 0; d < input.days; d++) {
    const chunk = scheduled.slice(d * per, (d + 1) * per);
    baseline += pathTravelMinutes(input.anchor, chunk.map((p) => p.location), input.avgSpeedKmh);
  }
  const optimized = days.reduce((s, d) => s + d.travelMin, 0);

  return {
    days,
    unscheduled: all.filter((p) => unscheduled.has(p.id)).map((p) => p.id),
    unoptimizedTravelMin: round1(baseline),
    optimizedTravelMin: round1(optimized),
    savedMin: Math.max(0, round1(baseline - optimized)),
  };
}
