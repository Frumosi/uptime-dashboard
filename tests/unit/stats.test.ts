import { describe, expect, it } from "vitest";
import {
  averageResponseMs,
  buildDayBars,
  dayStatus,
  formatDuration,
  formatUptime,
  overallStatus,
  percentileMs,
  rollupByDay,
  uptimeFromRollups,
  uptimePercent,
} from "@/lib/monitoring/stats";

const check = (ok: boolean, responseMs = 100, checkedAt = "2026-11-28T10:00:00Z") => ({ ok, responseMs, checkedAt });

describe("uptime", () => {
  it("is null with no data", () => {
    expect(uptimePercent([])).toBeNull();
    expect(uptimeFromRollups([])).toBeNull();
  });
  it("is the share of passing checks", () => {
    expect(uptimePercent([check(true), check(true), check(true), check(false)])).toBe(75);
  });
  it("weights rollups by check count, not by day", () => {
    expect(
      uptimeFromRollups([
        { day: "a", total: 100, up: 100, avgMs: 1 },
        { day: "b", total: 300, up: 0, avgMs: null },
      ]),
    ).toBe(25);
  });
});

describe("formatUptime", () => {
  it("never rounds an outage up to 100%", () => {
    expect(formatUptime(99.999)).toBe("99.99%");
    expect(formatUptime(100)).toBe("100%");
    expect(formatUptime(97.5)).toBe("97.50%");
    expect(formatUptime(null)).toBe("No data");
  });
});

describe("response times", () => {
  const checks = [check(true, 100), check(true, 200), check(true, 300), check(false, 10_000)];
  it("averages only successful checks", () => expect(averageResponseMs(checks)).toBe(200));
  it("computes percentiles", () => {
    expect(percentileMs(checks, 50)).toBe(200);
    expect(percentileMs(checks, 95)).toBe(300);
    expect(percentileMs([], 95)).toBeNull();
  });
});

describe("daily bars", () => {
  it("classifies days", () => {
    expect(dayStatus({ total: 0, up: 0 })).toBe("none");
    expect(dayStatus({ total: 288, up: 288 })).toBe("up");
    expect(dayStatus({ total: 288, up: 287 })).toBe("partial");
    expect(dayStatus({ total: 288, up: 100 })).toBe("down");
  });

  it("groups checks by UTC day", () => {
    const rollups = rollupByDay([
      check(true, 100, "2026-11-27T23:59:00Z"),
      check(true, 300, "2026-11-28T00:01:00Z"),
      check(false, 9000, "2026-11-28T00:06:00Z"),
    ]);
    expect(rollups).toEqual([
      { day: "2026-11-27", total: 1, up: 1, avgMs: 100 },
      { day: "2026-11-28", total: 2, up: 1, avgMs: 300 },
    ]);
  });

  it("always returns the requested number of days, ending today, with gaps filled", () => {
    const now = new Date("2026-11-29T15:00:00Z");
    const bars = buildDayBars([{ day: "2026-11-28", total: 10, up: 9, avgMs: 120 }], 90, now);
    expect(bars).toHaveLength(90);
    expect(bars.at(-1)!.day).toBe("2026-11-29");
    expect(bars.at(-1)!.status).toBe("none");
    expect(bars.at(-2)).toMatchObject({ day: "2026-11-28", status: "partial", uptime: 90 });
    expect(bars[0].day).toBe("2026-09-01");
  });
});

describe("formatDuration", () => {
  it.each([
    [5_000, "5s"],
    [90_000, "1m"],
    [3_600_000, "1h"],
    [3_600_000 + 12 * 60_000, "1h 12m"],
    [26 * 3_600_000, "1d 2h"],
  ])("%i ms -> %s", (ms, text) => expect(formatDuration(ms)).toBe(text));
});

describe("overallStatus", () => {
  it("summarises all monitors", () => {
    expect(overallStatus([])).toBe("unknown");
    expect(overallStatus([null])).toBe("unknown");
    expect(overallStatus([true, true, null])).toBe("operational");
    expect(overallStatus([true, false])).toBe("degraded");
    expect(overallStatus([false, false])).toBe("outage");
  });
});
