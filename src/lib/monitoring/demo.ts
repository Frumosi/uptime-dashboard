/**
 * Demo data for local development and screenshots (DEMO_MODE=true, no database).
 * Generates 90 days of believable history with a few outages. Never used with Postgres.
 */
import type { Check, Incident, Monitor } from "./types";

type Memory = { monitors: Monitor[]; checks: Check[]; incidents: Incident[]; seq: number };

const MIN = 60_000;

/** Small seeded random generator so the demo looks the same every time. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEMO_SITES = [
  { name: "Portfolio site", url: "https://example.com", baseMs: 180, outages: [{ daysAgo: 23, hours: 1.5, cause: "HTTP 503" }] },
  { name: "API", url: "https://api.example.com/health", baseMs: 95, outages: [{ daysAgo: 61, hours: 0.5, cause: "Timed out after 10s" }, { daysAgo: 4, hours: 0.25, cause: "HTTP 502" }] },
  { name: "Docs", url: "https://docs.example.com", baseMs: 240, outages: [] },
  { name: "Blog", url: "https://blog.example.com", baseMs: 320, outages: [{ daysAgo: 40, hours: 6, cause: "DNS lookup failed" }] },
];

export function seedDemoData(mem: Memory, now = Date.now()) {
  const rand = mulberry32(42);
  DEMO_SITES.forEach((site, idx) => {
    const id = `00000000-0000-4000-8000-00000000000${idx + 1}`;
    mem.monitors.push({ id, name: site.name, url: site.url, createdAt: new Date(now - 91 * 24 * 60 * MIN + idx).toISOString() });

    const windows = site.outages.map((o) => {
      const start = now - o.daysAgo * 24 * 60 * MIN;
      return { start, end: start + o.hours * 60 * MIN, cause: o.cause };
    });
    for (const w of windows) {
      mem.incidents.push({
        id: crypto.randomUUID(),
        monitorId: id,
        cause: w.cause,
        startedAt: new Date(w.start).toISOString(),
        resolvedAt: new Date(w.end).toISOString(),
      });
    }

    // Every 30 minutes for older history, every 5 minutes for the last day.
    for (let t = now - 90 * 24 * 60 * MIN; t <= now; ) {
      const down = windows.find((w) => t >= w.start && t < w.end);
      const hour = new Date(t).getUTCHours();
      const load = 1 + 0.35 * Math.sin(((hour - 8) / 24) * 2 * Math.PI); // busier in the day
      const spike = rand() < 0.02 ? 2 + rand() * 3 : 1;
      const responseMs = Math.round(site.baseMs * load * spike * (0.85 + rand() * 0.3));
      mem.checks.push({
        id: String(++mem.seq),
        monitorId: id,
        checkedAt: new Date(t).toISOString(),
        ok: !down,
        statusCode: down ? (down.cause.startsWith("HTTP") ? Number(down.cause.slice(5)) : null) : 200,
        responseMs: down && !down.cause.startsWith("HTTP") ? 10_000 : responseMs,
        error: down ? down.cause : null,
      });
      t += now - t > 24 * 60 * MIN ? 30 * MIN : 5 * MIN;
    }
  });
}
