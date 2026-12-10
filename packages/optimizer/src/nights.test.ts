import { describe, expect, it } from "vitest";
import { estimateNights } from "./nights";

describe("estimateNights", () => {
  it("always sums to the total when nights >= stops", () => {
    const r = estimateNights(7, [
      { attractions: 8, transitHours: 0 },
      { attractions: 3, transitHours: 4 },
      { attractions: 5, transitHours: 2 },
    ]);
    expect(r.reduce((a, b) => a + b, 0)).toBe(7);
    expect(Math.min(...r)).toBeGreaterThanOrEqual(1);
  });
  it("gives busier stops more nights", () => {
    const r = estimateNights(6, [
      { attractions: 12, transitHours: 0 },
      { attractions: 2, transitHours: 0 },
    ]);
    expect(r[0]!).toBeGreaterThan(r[1]!);
  });
  it("far stops get a bit more", () => {
    const r = estimateNights(5, [
      { attractions: 4, transitHours: 0 },
      { attractions: 4, transitHours: 8 },
    ]);
    expect(r[1]!).toBeGreaterThanOrEqual(r[0]!);
  });
  it("fewer nights than stops: heaviest stops first, rest zero", () => {
    expect(estimateNights(1, [{ attractions: 2, transitHours: 0 }, { attractions: 9, transitHours: 0 }])).toEqual([0, 1]);
  });
  it("handles zero and empty", () => {
    expect(estimateNights(0, [{ attractions: 1, transitHours: 0 }])).toEqual([0]);
    expect(estimateNights(5, [])).toEqual([]);
  });
});
