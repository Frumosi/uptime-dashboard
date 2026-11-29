import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LocalTime } from "@/components/LocalTime";
import { StatusPill } from "@/components/StatusPill";
import styles from "@/components/status.module.css";
import { logout, SESSION_COOKIE, verifySessionToken } from "@/plugins/auth";
import { db, usingRealDatabase } from "@/plugins/database";
import { buildMetadata } from "@/plugins/seo";
import { Button, Section } from "@/plugins/ui";
import { siteConfig } from "@/site.config";
import { deleteMonitor } from "./actions";
import { AddMonitorForm, RunChecksButton } from "./AdminForms";

export const metadata = buildMetadata({ title: "Admin", path: "/admin", noIndex: true });

export default function AdminPage() {
  return (
    <Section>
      <div className={styles.detailHead}>
        <div>
          <p className={styles.eyebrow}>Admin</p>
          <h1 className={styles.pageTitle}>Manage monitors</h1>
        </div>
        <form action={logout}>
          <Button variant="secondary" type="submit">
            Log out
          </Button>
        </form>
      </div>
      <Suspense fallback={<p className={styles.muted}>Loading…</p>}>
        <AdminContent />
      </Suspense>
    </Section>
  );
}

async function AdminContent() {
  // proxy.ts already guards this page; checking again here is a safety net.
  await connection(); // always render per request: this page shows live data
  const jar = await cookies();
  if (!(await verifySessionToken(jar.get(SESSION_COOKIE)?.value))) redirect("/login");

  const [monitors, latest] = await Promise.all([db.monitors.list(), db.checks.latest()]);
  const warnings = [
    !usingRealDatabase && "No database is connected, so monitors and history are lost when the server restarts. Add DATABASE_URL.",
    !process.env.RESEND_API_KEY && "Email alerts are off. Add RESEND_API_KEY to get emailed when a site goes down.",
    !siteConfig.alertEmail && "No ALERT_EMAIL is set, so there's nowhere to send alerts.",
    !process.env.CRON_SECRET && "CRON_SECRET is not set, so the scheduled checks can't run.",
  ].filter(Boolean) as string[];

  return (
    <>
      {warnings.length > 0 && (
        <div className={styles.notice} style={{ marginTop: "1rem" }}>
          <strong>Setup checklist</strong>
          <ul style={{ margin: ".3rem 0 0", paddingLeft: "1.2rem" }}>
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Add a website</h2>
        </div>
        <AddMonitorForm />
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Monitored websites ({monitors.length})</h2>
          <RunChecksButton />
        </div>
        {monitors.length === 0 ? (
          <p className={styles.muted}>Nothing yet. Add your first website above.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Website</th>
                  <th>Last check</th>
                  <th>Badge</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {monitors.map((m) => {
                  const c = latest.get(m.id);
                  return (
                    <tr key={m.id}>
                      <td>
                        <StatusPill ok={c ? c.ok : null} />
                      </td>
                      <td>
                        <Link href={`/monitors/${m.id}`}>{m.name}</Link>
                        <div className={styles.url}>{m.url}</div>
                      </td>
                      <td>
                        {c ? (
                          <>
                            <LocalTime iso={c.checkedAt} relative />
                            <div className={styles.url}>{c.ok ? `${c.responseMs} ms` : c.error}</div>
                          </>
                        ) : (
                          "Not yet"
                        )}
                      </td>
                      <td>
                        {/* eslint-disable-next-line @next/next/no-img-element -- tiny dynamic SVG */}
                        <img src={`/api/badge/${m.id}`} alt={`Uptime badge for ${m.name}`} height={20} />
                      </td>
                      <td>
                        <form action={deleteMonitor}>
                          <input type="hidden" name="id" value={m.id} />
                          <Button variant="secondary" type="submit" aria-label={`Delete ${m.name}`}>
                            Delete
                          </Button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
