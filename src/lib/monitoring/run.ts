/**
 * Runner: checks every monitor once, records the results, opens and closes
 * incidents, and sends an alert when a site changes between up and down.
 *
 * Called by /api/cron/check, which GitHub Actions hits every 5 minutes.
 */
import type { Store } from "@/plugins/database";
import { checkWithRetry } from "./checker";
import { formatDuration } from "./stats";
import type { CheckResult, Incident, Monitor } from "./types";

export type AlertEvent =
  | { kind: "down"; monitor: Monitor; result: CheckResult; incident: Incident }
  | { kind: "recovered"; monitor: Monitor; result: CheckResult; incident: Incident; downtimeMs: number };

export type RunSummary = {
  checked: number;
  up: number;
  down: number;
  alerts: { monitor: string; kind: AlertEvent["kind"] }[];
  results: { id: string; name: string; ok: boolean; statusCode: number | null; responseMs: number; error: string | null }[];
  durationMs: number;
};

type Deps = {
  store: Store;
  check?: (url: string) => Promise<CheckResult>;
  notify?: (event: AlertEvent) => Promise<unknown>;
  now?: () => Date;
};

export async function runAllChecks({ store, check = checkWithRetry, notify = async () => {}, now = () => new Date() }: Deps): Promise<RunSummary> {
  const started = Date.now();
  const monitors = await store.monitors.list();
  const alerts: RunSummary["alerts"] = [];

  // Check all sites at the same time, so 20 sites take as long as the slowest one.
  const results = await Promise.all(
    monitors.map(async (monitor) => {
      const result = await check(monitor.url);
      const at = now();
      await store.checks.add(monitor.id, result, at);

      const open = await store.incidents.openFor(monitor.id);
      let event: AlertEvent | null = null;
      if (!result.ok && !open) {
        const incident = await store.incidents.open(monitor.id, result.error ?? "Down", at);
        event = { kind: "down", monitor, result, incident };
      } else if (result.ok && open) {
        await store.incidents.resolve(open.id, at);
        const downtimeMs = at.getTime() - new Date(open.startedAt).getTime();
        event = { kind: "recovered", monitor, result, incident: { ...open, resolvedAt: at.toISOString() }, downtimeMs };
      }
      if (event) {
        alerts.push({ monitor: monitor.name, kind: event.kind });
        // An email failure must never stop the other checks from being saved.
        await notify(event).catch((err) => console.error("[uptime] alert failed", err));
      }
      return { id: monitor.id, name: monitor.name, ...result };
    }),
  );

  const up = results.filter((r) => r.ok).length;
  return { checked: results.length, up, down: results.length - up, alerts, results, durationMs: Date.now() - started };
}

/** The subject and body of an alert email. */
export function alertEmail(event: AlertEvent, dashboardUrl: string) {
  const { monitor, result } = event;
  const link = `${dashboardUrl}/monitors/${monitor.id}`;
  if (event.kind === "down") {
    return {
      subject: `🔴 DOWN: ${monitor.name}`,
      text: [
        `${monitor.name} is down.`,
        ``,
        `URL:     ${monitor.url}`,
        `Cause:   ${result.error ?? "Unknown"}`,
        `Since:   ${new Date(event.incident.startedAt).toUTCString()}`,
        ``,
        `Details: ${link}`,
        ``,
        `You'll get another email when it's back up.`,
      ].join("\n"),
    };
  }
  return {
    subject: `✅ RECOVERED: ${monitor.name} (down ${formatDuration(event.downtimeMs)})`,
    text: [
      `${monitor.name} is back up.`,
      ``,
      `URL:       ${monitor.url}`,
      `Downtime:  ${formatDuration(event.downtimeMs)}`,
      `Cause was: ${event.incident.cause}`,
      `Response:  HTTP ${result.statusCode} in ${result.responseMs} ms`,
      ``,
      `Details: ${link}`,
    ].join("\n"),
  };
}
