import { describe, expect, it } from "vitest";
import { areaPath, downsample, linePath, nearestIndex, niceTicks, type Point } from "@/lib/monitoring/chart";

const pts = (values: (number | null)[]): Point[] => values.map((ms, i) => ({ t: i * 1000, ms, failed: ms === null }));
const id = (v: number) => v;

describe("niceTicks", () => {
  it("produces round steps that cover the max", () => {
    expect(niceTicks(380)).toEqual([0, 100, 200, 300, 400]);
    expect(niceTicks(1000)).toEqual([0, 250, 500, 750, 1000]);
    expect(niceTicks(0)).toEqual([0]);
  });
});

describe("linePath", () => {
  it("breaks the line at failed checks instead of dropping to zero", () => {
    expect(linePath(pts([10, 20, null, 30]), id, id)).toBe("M0.0,10.0L1000.0,20.0M3000.0,30.0");
  });
});

describe("areaPath", () => {
  it("closes each segment to the baseline", () => {
    expect(areaPath(pts([10, 20]), id, id, 100)).toBe("M0.0,10.0L1000.0,20.0L1000.0,100L0.0,100Z");
  });
});

describe("downsample", () => {
  it("leaves short series alone", () => {
    const p = pts([1, 2, 3]);
    expect(downsample(p, 10)).toBe(p);
  });
  it("averages buckets and keeps failures visible", () => {
    const p = pts(Array.from({ length: 1000 }, (_, i) => (i === 500 ? null : 100)));
    const out = downsample(p, 50);
    expect(out.length).toBeLessThanOrEqual(50);
    expect(out.filter((b) => b.failed)).toHaveLength(1);
    expect(out.every((b) => b.ms === 100)).toBe(true);
  });
});

describe("nearestIndex", () => {
  it("finds the closest point in time", () => {
    const p = pts([1, 2, 3, 4]);
    expect(nearestIndex(p, -50)).toBe(0);
    expect(nearestIndex(p, 1400)).toBe(1);
    expect(nearestIndex(p, 1600)).toBe(2);
    expect(nearestIndex(p, 99_999)).toBe(3);
  });
});
