/** Shared types for the uptime monitor. */

export type Monitor = {
  id: string;
  name: string;
  url: string;
  createdAt: string;
};

export type NewMonitor = Pick<Monitor, "name" | "url">;

/** The result of one HTTP check against one monitor. */
export type CheckResult = {
  ok: boolean;
  statusCode: number | null;
  responseMs: number;
  error: string | null;
};

export type Check = CheckResult & {
  id: string;
  monitorId: string;
  checkedAt: string;
};

/** An outage: starts when a site goes down, ends when it comes back. */
export type Incident = {
  id: string;
  monitorId: string;
  cause: string;
  startedAt: string;
  resolvedAt: string | null;
};

/** Checks grouped by UTC day, used for the 90-day uptime bars. */
export type DailyRollup = {
  day: string; // YYYY-MM-DD (UTC)
  total: number;
  up: number;
  avgMs: number | null;
};
