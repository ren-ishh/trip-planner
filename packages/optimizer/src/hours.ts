import type { OpeningPeriod } from "./types";

/** [openMin, closeMin] in minutes since midnight. close may exceed 1440 (past midnight). */
export type Window = [number, number];

export function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
}

export function fmtMin(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${String(h).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/**
 * Opening windows for one weekday (0 = Sunday).
 * null  -> hours unknown, treat as always open.
 * []    -> known hours but closed that day.
 * open == close means open 24h. close < open means open past midnight.
 */
export function windowsForDay(hours: OpeningPeriod[] | null, weekday: number): Window[] | null {
  if (!hours || hours.length === 0) return null;
  const out: Window[] = [];
  const prevDay = (weekday + 6) % 7;
  for (const p of hours) {
    const o = toMin(p.open);
    const c = toMin(p.close);
    if (p.day === weekday) {
      if (c === o) out.push([0, 1440]);
      else if (c > o) out.push([o, c]);
      else out.push([o, 1440 + c]);
    } else if (p.day === prevDay && c < o && c !== 0) {
      out.push([0, c]); // spill-over from yesterday's late opening
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** Earliest start >= arrival such that the whole visit ends before closing. null = impossible. */
export function earliestStart(windows: Window[] | null, arrival: number, durationMin: number): number | null {
  if (windows === null) return arrival;
  for (const [o, c] of windows) {
    const start = Math.max(arrival, o);
    if (start + durationMin <= c) return start;
  }
  return null;
}

export type OpeningStatus = "ok" | "closed" | "outside_hours";

/** For UI badges: is a visit starting at startMin fully inside opening hours? */
export function checkOpening(
  hours: OpeningPeriod[] | null,
  weekday: number,
  startMin: number,
  durationMin: number,
): OpeningStatus {
  const w = windowsForDay(hours, weekday);
  if (w === null) return "ok";
  if (w.length === 0) return "closed";
  return w.some(([o, c]) => startMin >= o && startMin + durationMin <= c) ? "ok" : "outside_hours";
}
