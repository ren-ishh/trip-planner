import type { LatLng } from "@trip/shared";
import type { OpeningPeriod } from "./types";
import { travelMinutes } from "./geo";
import { earliestStart, windowsForDay } from "./hours";

export interface DayPlace {
  id: string;
  location: LatLng;
  durationMin: number;
  hours: OpeningPeriod[] | null;
}

export interface DayContext {
  anchor: LatLng;
  weekday: number; // 0 = Sunday
  dayStartMin: number;
  dayEndMin: number;
  speedKmh: number;
}

export interface ScheduleStep {
  id: string;
  travelMin: number;
  startMin: number;
  endMin: number;
  waitMin: number;
}

export interface Simulation {
  feasible: boolean;
  travelMin: number;
  endMin: number;
  steps: ScheduleStep[];
}

/** Walk the order from the anchor, respecting opening hours and day end. */
export function simulate(order: DayPlace[], ctx: DayContext): Simulation {
  let time = ctx.dayStartMin;
  let pos = ctx.anchor;
  let travel = 0;
  const steps: ScheduleStep[] = [];
  for (const p of order) {
    const t = travelMinutes(pos, p.location, ctx.speedKmh);
    const arrival = time + t;
    const start = earliestStart(windowsForDay(p.hours, ctx.weekday), arrival, p.durationMin);
    if (start === null || start + p.durationMin > ctx.dayEndMin) {
      return { feasible: false, travelMin: travel, endMin: time, steps };
    }
    travel += t;
    steps.push({ id: p.id, travelMin: t, startMin: start, endMin: start + p.durationMin, waitMin: start - arrival });
    time = start + p.durationMin;
    pos = p.location;
  }
  return { feasible: true, travelMin: travel, endMin: time, steps };
}

/** Times for a fixed order (used by the timeline UI). Stops at the first place that cannot fit. */
export function scheduleDay(order: DayPlace[], ctx: DayContext): ScheduleStep[] {
  return simulate(order, ctx).steps;
}

/**
 * Nearest-neighbor with time windows. Picks the place that can start earliest
 * (travel + waiting). Places that can never fit are returned as `dropped`.
 */
export function nearestNeighbor(places: DayPlace[], ctx: DayContext): { order: DayPlace[]; dropped: DayPlace[] } {
  const remaining = [...places];
  const order: DayPlace[] = [];
  let time = ctx.dayStartMin;
  let pos = ctx.anchor;
  while (remaining.length > 0) {
    let bestIdx = -1;
    let bestCost = Infinity;
    let bestEnd = 0;
    remaining.forEach((p, idx) => {
      const arrival = time + travelMinutes(pos, p.location, ctx.speedKmh);
      const start = earliestStart(windowsForDay(p.hours, ctx.weekday), arrival, p.durationMin);
      if (start === null || start + p.durationMin > ctx.dayEndMin) return;
      const cost = start - time;
      if (cost < bestCost - 1e-9 || (Math.abs(cost - bestCost) <= 1e-9 && p.id < remaining[bestIdx]!.id)) {
        bestCost = cost;
        bestIdx = idx;
        bestEnd = start + p.durationMin;
      }
    });
    if (bestIdx < 0) break;
    const [chosen] = remaining.splice(bestIdx, 1);
    order.push(chosen!);
    time = bestEnd;
    pos = chosen!.location;
  }
  return { order, dropped: remaining };
}

/** 2-Opt on an open path. Keeps only changes that stay feasible and cut travel time. */
export function twoOpt(order: DayPlace[], ctx: DayContext, maxPasses = 50): DayPlace[] {
  if (order.length < 3) return order;
  let best = order;
  let bestTravel = simulate(best, ctx).travelMin;
  let improved = true;
  let passes = 0;
  while (improved && passes < maxPasses) {
    improved = false;
    passes++;
    for (let i = 0; i < best.length - 1; i++) {
      for (let j = i + 1; j < best.length; j++) {
        const cand = [...best.slice(0, i), ...best.slice(i, j + 1).reverse(), ...best.slice(j + 1)];
        const sim = simulate(cand, ctx);
        if (sim.feasible && sim.travelMin < bestTravel - 1e-9) {
          best = cand;
          bestTravel = sim.travelMin;
          improved = true;
        }
      }
    }
  }
  return best;
}
