import { describe, expect, it } from "vitest";
import { OptimizeResult, type OptimizeInput } from "@trip/shared";
import { haversineKm, optimize, nearestNeighbor, twoOpt, simulate, windowsForDay, checkOpening } from "./index";
import type { DayContext, DayPlace } from "./sequence";

const base = {
  firstDayOfWeek: 1, // Monday
  dayStartMin: 540,
  dayEndMin: 1080,
  avgSpeedKmh: 30,
};

const pl = (id: string, lat: number, lng: number, durationMin = 60, openingHours: OptimizeInput["places"][number]["openingHours"] = null) => ({
  id, location: { lat, lng }, durationMin, openingHours,
});

// three clusters ~35 km apart, 4 places each
const clusterA = [0, 1, 2, 3].map((i) => pl(`a${i}`, 26.9 + i * 0.004, 75.8 + i * 0.003));
const clusterB = [0, 1, 2, 3].map((i) => pl(`b${i}`, 27.2 + i * 0.004, 75.8 + i * 0.003));
const clusterC = [0, 1, 2, 3].map((i) => pl(`c${i}`, 26.9 + i * 0.004, 76.2 + i * 0.003));
const anchor = { lat: 26.9, lng: 75.79 };

function ctx(weekday = 1): DayContext {
  return { anchor, weekday, dayStartMin: 540, dayEndMin: 1080, speedKmh: 30 };
}

describe("geo", () => {
  it("haversine Jaipur-Delhi is about 235 km", () => {
    const d = haversineKm({ lat: 26.9124, lng: 75.7873 }, { lat: 28.6139, lng: 77.209 });
    expect(d).toBeGreaterThan(230);
    expect(d).toBeLessThan(245);
  });
});

describe("opening hours", () => {
  const mon = [{ day: 1, open: "09:00", close: "17:00" }];
  it("null means always open", () => expect(windowsForDay(null, 3)).toBeNull());
  it("known hours but other day means closed", () => expect(windowsForDay(mon, 2)).toEqual([]));
  it("equal open/close means 24h", () => expect(windowsForDay([{ day: 1, open: "00:00", close: "00:00" }], 1)).toEqual([[0, 1440]]));
  it("past-midnight window spills into next day", () => {
    const bar = [{ day: 5, open: "20:00", close: "02:00" }];
    expect(windowsForDay(bar, 5)).toEqual([[1200, 1560]]);
    expect(windowsForDay(bar, 6)).toEqual([[0, 120]]);
  });
  it("checkOpening flags closed and outside hours", () => {
    expect(checkOpening(mon, 2, 600, 60)).toBe("closed");
    expect(checkOpening(mon, 1, 1000, 120)).toBe("outside_hours");
    expect(checkOpening(mon, 1, 600, 60)).toBe("ok");
  });
});

describe("optimize", () => {
  const places = [...clusterA, ...clusterB, ...clusterC];
  // shuffle deterministically so baseline is bad
  const shuffled = places.map((p, i) => ({ p, k: (i * 7) % 12 })).sort((x, y) => x.k - y.k).map((x) => x.p);
  const input: OptimizeInput = { ...base, places: shuffled, days: 3, anchor };

  it("splits three far-apart groups into three balanced days", () => {
    const r = optimize(input);
    expect(r.days).toHaveLength(3);
    expect(r.unscheduled).toEqual([]);
    for (const d of r.days) {
      expect(d.placeIds).toHaveLength(4);
      const prefixes = new Set(d.placeIds.map((id) => id[0]));
      expect(prefixes.size).toBe(1); // one cluster per day
    }
  });

  it("day 0 is the cluster nearest the anchor", () => {
    const r = optimize(input);
    expect(r.days[0]!.placeIds.every((id) => id.startsWith("a"))).toBe(true);
  });

  it("beats the unoptimized order and reports savings", () => {
    const r = optimize(input);
    expect(r.optimizedTravelMin).toBeLessThan(r.unoptimizedTravelMin);
    expect(r.savedMin).toBeGreaterThan(0);
  });

  it("is deterministic", () => {
    expect(optimize(input)).toEqual(optimize(input));
  });

  it("matches the shared result schema", () => {
    expect(() => OptimizeResult.parse(optimize(input))).not.toThrow();
  });

  it("every input place is either scheduled once or unscheduled", () => {
    const r = optimize(input);
    const seen = [...r.days.flatMap((d) => d.placeIds), ...r.unscheduled].sort();
    expect(seen).toEqual(shuffled.map((p) => p.id).sort());
  });

  it("puts a place closed on that weekday into unscheduled (1 day trip)", () => {
    const closed = pl("closed", 26.905, 75.8, 60, [{ day: 3, open: "09:00", close: "17:00" }]);
    const r = optimize({ ...base, firstDayOfWeek: 1, places: [pl("x", 26.9, 75.8), closed], days: 1, anchor });
    expect(r.unscheduled).toEqual(["closed"]);
    expect(r.days[0]!.placeIds).toEqual(["x"]);
  });

  it("moves a place to another day when its first day is closed", () => {
    // 2 days: Mon, Tue. Museum only opens Tuesday, sits in the cluster that lands on Monday.
    const museum = pl("museum", 26.902, 75.801, 60, [{ day: 2, open: "09:00", close: "17:00" }]);
    const r = optimize({ ...base, firstDayOfWeek: 1, places: [...clusterA, museum], days: 2, anchor });
    expect(r.unscheduled).toEqual([]);
    const museumDay = r.days.find((d) => d.placeIds.includes("museum"))!;
    expect(museumDay.dayIndex).toBe(1);
  });

  it("waits for a place that opens in the afternoon", () => {
    const late = pl("late", 26.9, 75.8, 60, [{ day: 1, open: "14:00", close: "18:00" }]);
    const r = optimize({ ...base, places: [late, pl("early", 26.901, 75.801)], days: 1, anchor });
    expect(r.unscheduled).toEqual([]);
    expect(r.days[0]!.placeIds).toEqual(["early", "late"]);
  });

  it("rejects visits longer than the day", () => {
    const r = optimize({ ...base, places: [pl("huge", 26.9, 75.8, 700), pl("ok", 26.9, 75.8)], days: 1, anchor });
    expect(r.unscheduled).toEqual(["huge"]);
  });

  it("keeps empty days when there are more days than places", () => {
    const r = optimize({ ...base, places: [pl("only", 26.9, 75.8)], days: 3, anchor });
    expect(r.days).toHaveLength(3);
    expect(r.days.filter((d) => d.placeIds.length === 0)).toHaveLength(2);
  });

  it("throws on duplicate ids", () => {
    expect(() => optimize({ ...base, places: [pl("d", 1, 1), pl("d", 2, 2)], days: 1, anchor })).toThrow(/duplicate/);
  });

  it("applies schema defaults when the caller omits them", () => {
    const raw = { places: [pl("p", 26.9, 75.8)], days: 1, anchor, firstDayOfWeek: 1 } as unknown as OptimizeInput;
    expect(optimize(raw).days[0]!.placeIds).toEqual(["p"]);
  });
});

describe("2-Opt", () => {
  it("never makes the route worse than nearest neighbor", () => {
    let seed = 42;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    for (let t = 0; t < 25; t++) {
      const places: DayPlace[] = Array.from({ length: 9 }, (_, i) => ({
        id: `p${i}`,
        location: { lat: 26.8 + rnd() * 0.3, lng: 75.7 + rnd() * 0.3 },
        durationMin: 30,
        hours: null,
      }));
      const nn = nearestNeighbor(places, ctx());
      const polished = twoOpt(nn.order, ctx());
      expect(simulate(polished, ctx()).travelMin).toBeLessThanOrEqual(simulate(nn.order, ctx()).travelMin + 1e-9);
      expect(polished.map((p) => p.id).sort()).toEqual(nn.order.map((p) => p.id).sort());
    }
  });
});
