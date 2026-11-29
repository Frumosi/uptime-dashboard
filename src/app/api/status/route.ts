/** GET /api/status — public JSON summary of every monitor (handy for other tools). */
import { ok } from "@/plugins/api";
import { getStatusOverview } from "@/lib/monitoring/queries";
import { overallStatus } from "@/lib/monitoring/stats";

export async function GET() {
  const { monitors, lastCheckedAt } = await getStatusOverview();
  return ok({
    status: overallStatus(monitors.map((m) => (m.latest ? m.latest.ok : null))),
    lastCheckedAt,
    monitors: monitors.map(({ monitor, latest, uptime90 }) => ({
      id: monitor.id,
      name: monitor.name,
      url: monitor.url,
      up: latest ? latest.ok : null,
      responseMs: latest?.responseMs ?? null,
      lastCheckedAt: latest?.checkedAt ?? null,
      uptime90d: uptime90 === null ? null : Math.round(uptime90 * 1000) / 1000,
    })),
  });
}
