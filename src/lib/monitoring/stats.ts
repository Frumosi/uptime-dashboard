/**
 * Stats: turns raw checks into the numbers and bars shown on the dashboard.
 * Pure functions only, so they are fully unit tested.
 */
import type { Check, DailyRollup } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Percentage of successful checks, or null when there is no data yet. */
export function uptimePercent(checks: Pick<Check, "ok">[]): number | null {
  if (checks.length === 0) return null;
  const up = checks.filter((c) => c.ok).length;
  return (up / checks.length) * 100;
}

/** Same, from daily rollups (so we don't load 90 days of raw rows). */
export function uptimeFromRollups(days: DailyRollup[]): number | null {
  const total = days.reduce((n, d) => n + d.total, 0);
  if (total === 0) return null;
  return (days.reduce((n, d) => n + d.up, 0) / total) * 100;
}

/** Average response time of successful checks, rounded to whole ms. */
export function averageResponseMs(checks: Pick<Check, "ok" | "responseMs">[]): number | null {
  const ok = checks.filter((c) => c.ok);
  if (ok.length === 0) return null;
  return Math.round(ok.reduce((n, c) => n + c.responseMs, 0) / ok.length);
}

/** The value below which `p` percent of successful response times fall (e.g. p95). */
export function percentileMs(checks: Pick<Check, "ok" | "responseMs">[], p: number): number | null {
  const values = checks
    .filter((c) => c.ok)
    .map((c) => c.responseMs)
    .sort((a, b) => a - b);
  if (values.length === 0) return null;
  const rank = Math.ceil((p / 100) * values.length) - 1;
  return values[Math.min(values.length - 1, Math.max(0, rank))];
}

/** Formats an uptime percentage the way status pages do: 99.95%, 100%, or "No data". */
export function formatUptime(pct: number | null): string {
  if (pct === null) return "No data";
  if (pct === 100) return "100%";
  // Never round 99.996 up to "100%": that would hide an outage.
  const floored = Math.floor(pct * 100) / 100;
  return `${floored.toFixed(2)}%`;
}

export type DayStatus = "up" | "partial" | "down" | "none";

export type DayBar = DailyRollup & { status: DayStatus; uptime: number | null };

/** The colour bucket for one day. Any failed check makes the day "partial". */
export function dayStatus(day: Pick<DailyRollup, "total" | "up">): DayStatus {
  if (day.total === 0) return "none";
  if (day.up === day.total) return "up";
  if (day.up / day.total < 0.5) return "down";
  return "partial";
}

export function utcDay(date: Date | string | number): string {
  return new Date(date).toISOString().slice(0, 10);
}

/**
 * Builds exactly `days` bars ending today (UTC), filling days with no checks
 * as "none" so the bar row always has the same length.
 */
export function buildDayBars(rollups: DailyRollup[], days: number, now: Date = new Date()): DayBar[] {
  const byDay = new Map(rollups.map((r) => [r.day, r]));
  const bars: DayBar[] = [];
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (let i = days - 1; i >= 0; i--) {
    const day = utcDay(today - i * DAY_MS);
    const r = byDay.get(day) ?? { day, total: 0, up: 0, avgMs: null };
    bars.push({ ...r, status: dayStatus(r), uptime: r.total ? (r.up / r.total) * 100 : null });
  }
  return bars;
}

/** Groups raw checks into daily rollups (used by the in-memory store and tests). */
export function rollupByDay(checks: Pick<Check, "ok" | "responseMs" | "checkedAt">[]): DailyRollup[] {
  const map = new Map<string, { total: number; up: number; okMs: number }>();
  for (const c of checks) {
    const day = utcDay(c.checkedAt);
    const r = map.get(day) ?? { total: 0, up: 0, okMs: 0 };
    r.total += 1;
    if (c.ok) {
      r.up += 1;
      r.okMs += c.responseMs;
    }
    map.set(day, r);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, r]) => ({ day, total: r.total, up: r.up, avgMs: r.up ? Math.round(r.okMs / r.up) : null }));
}

/** "3h 12m", "45m", "20s": how long an outage lasted. */
export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d}d ${h % 24}h` : `${d}d`;
}

export type OverallStatus = "operational" | "degraded" | "outage" | "unknown";

/** The banner at the top of the status page. */
export function overallStatus(current: (boolean | null)[]): OverallStatus {
  const known = current.filter((c): c is boolean => c !== null);
  if (known.length === 0) return "unknown";
  const down = known.filter((c) => !c).length;
  if (down === 0) return "operational";
  if (down === known.length) return "outage";
  return "degraded";
}
