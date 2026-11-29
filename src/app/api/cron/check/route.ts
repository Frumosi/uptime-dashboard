/**
 * POST or GET /api/cron/check — runs every check once.
 *
 * Called every 5 minutes by .github/workflows/uptime-check.yml (and once a day
 * by Vercel Cron as a backup). Requires: Authorization: Bearer <CRON_SECRET>.
 */
import { ok, fail } from "@/plugins/api";
import { db } from "@/plugins/database";
import { runChecksNow } from "@/lib/monitoring/alerts";
import { isAuthorizedCron } from "@/lib/monitoring/cron-auth";

const RETENTION_DAYS = 90;

async function handle(req: Request) {
  if (!isAuthorizedCron(req.headers.get("authorization"), process.env.CRON_SECRET, process.env.NODE_ENV === "production")) {
    return fail("Unauthorized", 401);
  }
  const summary = await runChecksNow();
  // Keep the free database small: drop raw checks older than 90 days.
  const pruned = await db.checks.prune(new Date(Date.now() - (RETENTION_DAYS + 1) * 24 * 60 * 60 * 1000));
  return ok({ ...summary, pruned });
}

export const GET = handle;
export const POST = handle;
