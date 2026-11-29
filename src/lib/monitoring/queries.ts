/**
 * Data for pages. Every function waits for a real request (connection()), so
 * pages always show live numbers instead of a copy frozen at build time.
 */
import { connection } from "next/server";
import { db } from "@/plugins/database";
import { averageResponseMs, buildDayBars, percentileMs, uptimeFromRollups, uptimePercent } from "./stats";
import type { DayBar } from "./stats";
import type { Check, DailyRollup, Incident, Monitor } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
export const HISTORY_DAYS = 90;

export type MonitorSummary = {
  monitor: Monitor;
  latest: Check | null;
  bars: DayBar[];
  uptime90: number | null;
  /** Last 24 hours, for the sparkline: [time ms, response ms or null when down]. */
  spark: { t: number; ms: number | null; failed: boolean }[];
  avg24h: number | null;
};

export async function getStatusOverview(): Promise<{
  monitors: MonitorSummary[];
  incidents: (Incident & { monitorName: string })[];
  lastCheckedAt: string | null;
  totals: { uptime90: number | null; avgResponseMs: number | null; incidents30d: number; up: number; down: number };
}> {
  await connection();
  const now = new Date();
  const since = new Date(now.getTime() - HISTORY_DAYS * DAY_MS);
  const [monitors, latest, incidents] = await Promise.all([
    db.monitors.list(),
    db.checks.latest(),
    db.incidents.list({ limit: 50 }),
  ]);
  const dayAgo = new Date(now.getTime() - DAY_MS);
  const allRollups: DailyRollup[] = [];
  const summaries = await Promise.all(
    monitors.map(async (monitor) => {
      const [rollups, recent] = await Promise.all([db.checks.daily(monitor.id, since), db.checks.since(monitor.id, dayAgo)]);
      allRollups.push(...rollups);
      return {
        monitor,
        latest: latest.get(monitor.id) ?? null,
        bars: buildDayBars(rollups, HISTORY_DAYS, now),
        uptime90: uptimeFromRollups(rollups),
        spark: recent.map((c) => ({ t: new Date(c.checkedAt).getTime(), ms: c.ok ? c.responseMs : null, failed: !c.ok })),
        avg24h: averageResponseMs(recent),
      };
    }),
  );
  const names = new Map(monitors.map((m) => [m.id, m.name]));
  const lastCheckedAt =
    [...latest.values()].map((c) => c.checkedAt).sort().at(-1) ?? null;
  const latestChecks = summaries.map((m) => m.latest).filter((c): c is Check => c !== null);
  const monthAgo = new Date(now.getTime() - 30 * DAY_MS).toISOString();
  const known = incidents.filter((i) => names.has(i.monitorId));
  return {
    monitors: summaries,
    incidents: known.slice(0, 10).map((i) => ({ ...i, monitorName: names.get(i.monitorId)! })),
    lastCheckedAt,
    totals: {
      uptime90: uptimeFromRollups(allRollups),
      avgResponseMs: averageResponseMs(latestChecks),
      incidents30d: known.filter((i) => i.startedAt >= monthAgo).length,
      up: latestChecks.filter((c) => c.ok).length,
      down: latestChecks.filter((c) => !c.ok).length,
    },
  };
}

export const RANGES = { "24h": 1, "7d": 7, "30d": 30 } as const;
export type Range = keyof typeof RANGES;

export function parseRange(value: unknown): Range {
  return typeof value === "string" && value in RANGES ? (value as Range) : "24h";
}

export async function getMonitorDetail(id: string, range: Range) {
  await connection();
  const monitor = await db.monitors.get(id);
  if (!monitor) return null;
  const now = new Date();
  const ago = (days: number) => new Date(now.getTime() - days * DAY_MS);
  const [checks, rollups, incidents] = await Promise.all([
    db.checks.since(id, ago(RANGES[range])),
    db.checks.daily(id, ago(HISTORY_DAYS)),
    db.incidents.list({ monitorId: id, limit: 20 }),
  ]);
  const last24h = range === "24h" ? checks : await db.checks.since(id, ago(1));
  const bars = buildDayBars(rollups, HISTORY_DAYS, now);
  return {
    monitor,
    range,
    checks,
    latest: checks.at(-1) ?? last24h.at(-1) ?? null,
    recent: [...last24h].reverse().slice(0, 15),
    bars,
    incidents,
    stats: {
      uptime24h: uptimePercent(last24h),
      uptime7d: uptimeFromRollups(bars.slice(-7)),
      uptime30d: uptimeFromRollups(bars.slice(-30)),
      uptime90d: uptimeFromRollups(bars),
      avgMs: averageResponseMs(checks),
      p95Ms: percentileMs(checks, 95),
    },
  };
}
