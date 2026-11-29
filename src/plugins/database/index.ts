/**
 * Database plugin: stores monitors, check results and incidents.
 *
 * - No DATABASE_URL set  -> keeps data in memory (fine for trying things out,
 *   wiped whenever the server restarts). Set DEMO_MODE=true to fill it with
 *   sample history so the charts have something to show.
 * - DATABASE_URL set     -> uses Postgres (free: Neon via the Vercel Marketplace).
 *   Tables are created automatically on first use.
 *
 * The rest of the app only uses the `Store` interface, so either backend works.
 */
import postgres from "postgres";
import { seedDemoData } from "@/lib/monitoring/demo";
import { rollupByDay } from "@/lib/monitoring/stats";
import type { Check, CheckResult, DailyRollup, Incident, Monitor, NewMonitor } from "@/lib/monitoring/types";

export interface Store {
  monitors: {
    list(): Promise<Monitor[]>;
    get(id: string): Promise<Monitor | null>;
    create(input: NewMonitor): Promise<Monitor>;
    remove(id: string): Promise<boolean>;
  };
  checks: {
    add(monitorId: string, result: CheckResult, checkedAt?: Date): Promise<Check>;
    /** Checks for one monitor since a time, oldest first. */
    since(monitorId: string, since: Date): Promise<Check[]>;
    /** The most recent check of every monitor, keyed by monitor id. */
    latest(): Promise<Map<string, Check>>;
    /** Per-day totals for one monitor since a time. */
    daily(monitorId: string, since: Date): Promise<DailyRollup[]>;
    /** Deletes checks older than a time. Returns how many were deleted. */
    prune(before: Date): Promise<number>;
  };
  incidents: {
    open(monitorId: string, cause: string, startedAt?: Date): Promise<Incident>;
    openFor(monitorId: string): Promise<Incident | null>;
    resolve(id: string, resolvedAt?: Date): Promise<void>;
    list(opts?: { limit?: number; monitorId?: string }): Promise<Incident[]>;
  };
}

// ---------- In-memory store ----------

export type Memory = { monitors: Monitor[]; checks: Check[]; incidents: Incident[]; seq: number };

export function memoryStore(source: Memory | (() => Memory) = { monitors: [], checks: [], incidents: [], seq: 0 }): Store {
  // A function source lets the demo data be created on first use, not at import time.
  const get = typeof source === "function" ? source : () => source;
  const iso = (d?: Date) => (d ?? new Date()).toISOString();
  return {
    monitors: {
      async list() {
        return [...get().monitors].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      },
      async get(id) {
        return get().monitors.find((m) => m.id === id) ?? null;
      },
      async create({ name, url }) {
        const m = { id: crypto.randomUUID(), name, url, createdAt: iso() };
        get().monitors.push(m);
        return m;
      },
      async remove(id) {
        const before = get().monitors.length;
        get().monitors = get().monitors.filter((m) => m.id !== id);
        get().checks = get().checks.filter((c) => c.monitorId !== id);
        get().incidents = get().incidents.filter((i) => i.monitorId !== id);
        return get().monitors.length < before;
      },
    },
    checks: {
      async add(monitorId, result, checkedAt) {
        const c = { ...result, id: String(++get().seq), monitorId, checkedAt: iso(checkedAt) };
        get().checks.push(c);
        return c;
      },
      async since(monitorId, since) {
        const s = since.toISOString();
        return get().checks
          .filter((c) => c.monitorId === monitorId && c.checkedAt >= s)
          .sort((a, b) => a.checkedAt.localeCompare(b.checkedAt));
      },
      async latest() {
        const out = new Map<string, Check>();
        for (const c of get().checks) {
          const prev = out.get(c.monitorId);
          if (!prev || c.checkedAt > prev.checkedAt) out.set(c.monitorId, c);
        }
        return out;
      },
      async daily(monitorId, since) {
        return rollupByDay(await this.since(monitorId, since));
      },
      async prune(before) {
        const b = before.toISOString();
        const n = get().checks.length;
        get().checks = get().checks.filter((c) => c.checkedAt >= b);
        return n - get().checks.length;
      },
    },
    incidents: {
      async open(monitorId, cause, startedAt) {
        const i = { id: crypto.randomUUID(), monitorId, cause, startedAt: iso(startedAt), resolvedAt: null };
        get().incidents.push(i);
        return i;
      },
      async openFor(monitorId) {
        return get().incidents.find((i) => i.monitorId === monitorId && !i.resolvedAt) ?? null;
      },
      async resolve(id, resolvedAt) {
        const i = get().incidents.find((x) => x.id === id);
        if (i) i.resolvedAt = iso(resolvedAt);
      },
      async list({ limit = 20, monitorId } = {}) {
        return get().incidents
          .filter((i) => !monitorId || i.monitorId === monitorId)
          .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
          .slice(0, limit);
      },
    },
  };
}

// ---------- Postgres store ----------

function postgresStore(url: string): Store {
  const g = globalThis as unknown as { __uptimeSql?: postgres.Sql };
  const sql = (g.__uptimeSql ??= postgres(url, {
    ssl: url.includes("localhost") ? false : "require",
    max: 5,
    // Pooled connections (Neon, Supabase) don't support prepared statements.
    prepare: false,
  }));

  let ready: Promise<unknown> | undefined;
  const init = () =>
    (ready ??= (async () => {
      await sql`create table if not exists monitors (
        id uuid primary key default gen_random_uuid(),
        name text not null,
        url text not null,
        created_at timestamptz not null default now()
      )`;
      await sql`create table if not exists checks (
        id bigserial primary key,
        monitor_id uuid not null references monitors(id) on delete cascade,
        checked_at timestamptz not null default now(),
        ok boolean not null,
        status_code integer,
        response_ms integer not null,
        error text
      )`;
      await sql`create index if not exists checks_monitor_time on checks (monitor_id, checked_at desc)`;
      await sql`create table if not exists incidents (
        id uuid primary key default gen_random_uuid(),
        monitor_id uuid not null references monitors(id) on delete cascade,
        cause text not null,
        started_at timestamptz not null default now(),
        resolved_at timestamptz
      )`;
      await sql`create index if not exists incidents_monitor_time on incidents (monitor_id, started_at desc)`;
    })().catch((err) => {
      ready = undefined; // let the next request try again
      throw err;
    }));

  type MonitorRow = { id: string; name: string; url: string; created_at: Date };
  type CheckRow = {
    id: string;
    monitor_id: string;
    checked_at: Date;
    ok: boolean;
    status_code: number | null;
    response_ms: number;
    error: string | null;
  };
  type IncidentRow = { id: string; monitor_id: string; cause: string; started_at: Date; resolved_at: Date | null };

  const toMonitor = (r: MonitorRow): Monitor => ({
    id: r.id,
    name: r.name,
    url: r.url,
    createdAt: new Date(r.created_at).toISOString(),
  });
  const toCheck = (r: CheckRow): Check => ({
    id: String(r.id),
    monitorId: r.monitor_id,
    checkedAt: new Date(r.checked_at).toISOString(),
    ok: r.ok,
    statusCode: r.status_code,
    responseMs: r.response_ms,
    error: r.error,
  });
  const toIncident = (r: IncidentRow): Incident => ({
    id: r.id,
    monitorId: r.monitor_id,
    cause: r.cause,
    startedAt: new Date(r.started_at).toISOString(),
    resolvedAt: r.resolved_at ? new Date(r.resolved_at).toISOString() : null,
  });
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  return {
    monitors: {
      async list() {
        await init();
        return (await sql<MonitorRow[]>`select * from monitors order by created_at`).map(toMonitor);
      },
      async get(id) {
        if (!UUID.test(id)) return null;
        await init();
        const [row] = await sql<MonitorRow[]>`select * from monitors where id = ${id}`;
        return row ? toMonitor(row) : null;
      },
      async create({ name, url }) {
        await init();
        const [row] = await sql<MonitorRow[]>`insert into monitors (name, url) values (${name}, ${url}) returning *`;
        return toMonitor(row);
      },
      async remove(id) {
        if (!UUID.test(id)) return false;
        await init();
        const res = await sql`delete from monitors where id = ${id}`;
        return res.count > 0;
      },
    },
    checks: {
      async add(monitorId, r, checkedAt = new Date()) {
        await init();
        const [row] = await sql<CheckRow[]>`
          insert into checks (monitor_id, checked_at, ok, status_code, response_ms, error)
          values (${monitorId}, ${checkedAt}, ${r.ok}, ${r.statusCode}, ${r.responseMs}, ${r.error})
          returning *`;
        return toCheck(row);
      },
      async since(monitorId, since) {
        await init();
        const rows = await sql<CheckRow[]>`
          select * from checks where monitor_id = ${monitorId} and checked_at >= ${since}
          order by checked_at`;
        return rows.map(toCheck);
      },
      async latest() {
        await init();
        const rows = await sql<CheckRow[]>`
          select distinct on (monitor_id) * from checks order by monitor_id, checked_at desc`;
        return new Map(rows.map((r) => [r.monitor_id, toCheck(r)]));
      },
      async daily(monitorId, since) {
        await init();
        return sql<DailyRollup[]>`
          select to_char(checked_at at time zone 'UTC', 'YYYY-MM-DD') as day,
                 count(*)::int as total,
                 (count(*) filter (where ok))::int as up,
                 round(avg(response_ms) filter (where ok))::int as "avgMs"
          from checks
          where monitor_id = ${monitorId} and checked_at >= ${since}
          group by 1 order by 1`;
      },
      async prune(before) {
        await init();
        const res = await sql`delete from checks where checked_at < ${before}`;
        return res.count;
      },
    },
    incidents: {
      async open(monitorId, cause, startedAt = new Date()) {
        await init();
        const [row] = await sql<IncidentRow[]>`
          insert into incidents (monitor_id, cause, started_at) values (${monitorId}, ${cause}, ${startedAt})
          returning *`;
        return toIncident(row);
      },
      async openFor(monitorId) {
        await init();
        const [row] = await sql<IncidentRow[]>`
          select * from incidents where monitor_id = ${monitorId} and resolved_at is null
          order by started_at desc limit 1`;
        return row ? toIncident(row) : null;
      },
      async resolve(id, resolvedAt = new Date()) {
        await init();
        await sql`update incidents set resolved_at = ${resolvedAt} where id = ${id}`;
      },
      async list({ limit = 20, monitorId } = {}) {
        await init();
        const rows = monitorId
          ? await sql<IncidentRow[]>`
              select * from incidents where monitor_id = ${monitorId} order by started_at desc limit ${limit}`
          : await sql<IncidentRow[]>`select * from incidents order by started_at desc limit ${limit}`;
        return rows.map(toIncident);
      },
    },
  };
}

// Neon from the Vercel Marketplace sets DATABASE_URL; older Vercel Postgres set POSTGRES_URL.
const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;

function sharedMemoryStore(): Store {
  const g = globalThis as unknown as { __uptimeMemory?: Memory };
  return memoryStore(() => {
    if (!g.__uptimeMemory) {
      g.__uptimeMemory = { monitors: [], checks: [], incidents: [], seq: 0 };
      if (process.env.DEMO_MODE === "true") seedDemoData(g.__uptimeMemory);
    }
    return g.__uptimeMemory;
  });
}

export const db: Store = databaseUrl ? postgresStore(databaseUrl) : sharedMemoryStore();
export const usingRealDatabase = Boolean(databaseUrl);
export const demoMode = !databaseUrl && process.env.DEMO_MODE === "true";
