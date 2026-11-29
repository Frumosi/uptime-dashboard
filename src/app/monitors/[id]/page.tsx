import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LocalTime } from "@/components/LocalTime";
import { ResponseChart } from "@/components/ResponseChart";
import { StatusPill } from "@/components/StatusPill";
import { UptimeBars } from "@/components/UptimeBars";
import styles from "@/components/status.module.css";
import { getMonitorDetail, parseRange, RANGES } from "@/lib/monitoring/queries";
import { formatDuration, formatUptime } from "@/lib/monitoring/stats";
import { buildMetadata } from "@/plugins/seo";
import { Section } from "@/plugins/ui";

export const metadata = buildMetadata({ title: "Monitor details" });

export default function MonitorPage({ params, searchParams }: PageProps<"/monitors/[id]">) {
  return (
    <Section>
      <Suspense fallback={<p className={styles.muted}>Loading monitor…</p>}>
        <MonitorDetail params={params} searchParams={searchParams} />
      </Suspense>
    </Section>
  );
}

async function MonitorDetail({ params, searchParams }: Pick<PageProps<"/monitors/[id]">, "params" | "searchParams">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const data = await getMonitorDetail(id, parseRange(sp.range));
  if (!data) notFound();
  const { monitor, latest, stats, checks, bars, incidents, recent, range } = data;
  const points = checks.map((c) => ({ t: new Date(c.checkedAt).getTime(), ms: c.ok ? c.responseMs : null, failed: !c.ok }));

  return (
    <>
      <div className={styles.monitorHead}>
        <h1 style={{ margin: 0 }}>{monitor.name}</h1>
        <StatusPill ok={latest ? latest.ok : null} />
      </div>
      <a href={monitor.url} className={styles.url} rel="noopener noreferrer" target="_blank">
        {monitor.url}
      </a>

      <div className={styles.stats}>
        <Stat label="Uptime, 24 hours" value={formatUptime(stats.uptime24h)} />
        <Stat label="Uptime, 30 days" value={formatUptime(stats.uptime30d)} />
        <Stat label="Uptime, 90 days" value={formatUptime(stats.uptime90d)} />
        <Stat label={`Avg response, ${range}`} value={stats.avgMs !== null ? `${stats.avgMs} ms` : "–"} />
        <Stat label={`p95 response, ${range}`} value={stats.p95Ms !== null ? `${stats.p95Ms} ms` : "–"} />
      </div>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Response time</h2>
          <nav className={styles.tabs} aria-label="Time range">
            {Object.keys(RANGES).map((r) => (
              <Link key={r} href={`/monitors/${monitor.id}?range=${r}`} aria-current={r === range ? "page" : undefined} scroll={false}>
                {r}
              </Link>
            ))}
          </nav>
        </div>
        <ResponseChart points={points} label={`Response time for ${monitor.name} over the last ${range}`} />
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Daily uptime</h2>
        </div>
        <UptimeBars bars={bars} name={monitor.name} />
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Incidents</h2>
        </div>
        {incidents.length === 0 ? (
          <p className={styles.muted}>No incidents recorded.</p>
        ) : (
          <ul className={styles.incidents}>
            {incidents.map((i) => (
              <li key={i.id} className={styles.incident}>
                <span className={i.resolvedAt ? styles.resolved : styles.ongoing}>{i.resolvedAt ? "Resolved" : "Ongoing"}</span>
                <span className={styles.incidentTitle}>{i.cause}</span>
                <span className={styles.muted}>
                  <LocalTime iso={i.startedAt} />
                  {i.resolvedAt && ` · down for ${formatDuration(new Date(i.resolvedAt).getTime() - new Date(i.startedAt).getTime())}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Latest checks</h2>
        </div>
        {recent.length === 0 ? (
          <p className={styles.muted}>No checks in the last 24 hours.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Result</th>
                  <th>HTTP status</th>
                  <th>Response</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <LocalTime iso={c.checkedAt} />
                    </td>
                    <td>{c.ok ? "Up" : <span className={styles.badText}>Down: {c.error}</span>}</td>
                    <td>{c.statusCode ?? "–"}</td>
                    <td>{c.responseMs} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Link href="/" className={styles.backLink}>
        ← All systems
      </Link>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.stat}>
      <div className={styles.statLabel}>{label}</div>
      <div className={styles.statValue}>{value}</div>
    </div>
  );
}
