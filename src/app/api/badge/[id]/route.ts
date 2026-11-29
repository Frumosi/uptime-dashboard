/**
 * GET /api/badge/<monitor id>        -> [uptime | 99.98%] SVG badge (90 days)
 * GET /api/badge/<monitor id>?type=status -> [status | up] badge
 * Paste into any README: ![uptime](https://your-site/api/badge/<id>)
 */
import { connection } from "next/server";
import { badgeColor, renderBadge } from "@/lib/monitoring/badge";
import { formatUptime, uptimeFromRollups } from "@/lib/monitoring/stats";
import { db } from "@/plugins/database";

export async function GET(req: Request, { params }: RouteContext<"/api/badge/[id]">) {
  await connection();
  const { id } = await params;
  const type = new URL(req.url).searchParams.get("type");
  const monitor = await db.monitors.get(id);
  let svg: string;
  if (!monitor) {
    svg = renderBadge("uptime", "unknown", badgeColor(null));
  } else if (type === "status") {
    const latest = (await db.checks.latest()).get(id);
    svg = renderBadge("status", latest ? (latest.ok ? "up" : "down") : "pending", latest ? (latest.ok ? "#0aac23" : "#dc3c3d") : "#9f9f9f");
  } else {
    const pct = uptimeFromRollups(await db.checks.daily(id, new Date(Date.now() - 90 * 24 * 3600e3)));
    svg = renderBadge("uptime", formatUptime(pct), badgeColor(pct));
  }
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=300" },
  });
}
