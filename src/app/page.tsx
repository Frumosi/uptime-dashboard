import Link from "next/link";
import { Suspense } from "react";
import { LocalTime } from "@/components/LocalTime";
import { StatusPill } from "@/components/StatusPill";
import { UptimeBars } from "@/components/UptimeBars";
import styles from "@/components/status.module.css";
import { getStatusOverview, HISTORY_DAYS } from "@/lib/monitoring/queries";
import { formatDuration, formatUptime, overallStatus } from "@/lib/monitoring/stats";
import { demoMode } from "@/plugins/database";
import { Section } from "@/plugins/ui";

const BANNER = {
  operational: { icon: "✓", title: "All systems operational" },
  degraded: { icon: "!", title: "Some systems are down" },
  outage: { icon: "✕", title: "Major outage" },
  unknown: { icon: "…", title: "Waiting for the first checks" },
} as const;

export default function StatusPage() {
  return (
    <Section>
      <h1 style={{ marginBottom: 0 }}>System status</h1>
      <Suspense fallback={<p className={styles.muted}>Loading live status…</p>}>
        <LiveStatus />
      </Suspense>
    </Section>
  );
}

async function LiveStatus() {
  const { monitors, incidents, lastCheckedAt } = await getStatusOverview();
  const overall = overallStatus(monitors.map((m) => (m.latest ? m.latest.ok : null)));
  const banner = BANNER[overall];

  return (
    <>
      {demoMode && <p className={styles.notice}>Demo mode: showing sample data, not real checks.</p>}
      <div className={`${styles.banner} ${styles[`banner_${overall}`]}`} role="status">
        <span className={styles.bannerIcon} aria-hidden>
          {banner.icon}
        </span>
        <div>
          <h2>{banner.title}</h2>
          <p>
            {lastCheckedAt ? (
              <>
                Last checked <LocalTime iso={lastCheckedAt} relative /> · checks run every 5 minutes
              </>
            ) : (
              "Checks run every 5 minutes"
            )}
          </p>
        </div>
      </div>

      {monitors.length === 0 ? (
        <div className={styles.empty}>
          <p>No websites are being monitored yet.</p>
          <p>
            <Link href="/admin">Log in to add your first website</Link>
          </p>
        </div>
      ) : (
        <ul className={styles.monitorList}>
          {monitors.map(({ monitor, latest, bars, uptime90 }) => (
            <li key={monitor.id} className={styles.monitorItem}>
              <div className={styles.monitorHead}>
                <span className={styles.monitorName}>
                  <StatusPill ok={latest ? latest.ok : null} />
                  <Link href={`/monitors/${monitor.id}`}>{monitor.name}</Link>
                </span>
                <span className={styles.monitorMeta}>
                  {latest?.ok && `${latest.responseMs} ms · `}
                  {formatUptime(uptime90)} uptime ({HISTORY_DAYS} days)
                </span>
              </div>
              <UptimeBars bars={bars} name={monitor.name} />
            </li>
          ))}
        </ul>
      )}

      <h2 style={{ marginTop: "2.5rem" }}>Recent incidents</h2>
      {incidents.length === 0 ? (
        <p className={styles.muted}>No incidents recorded. 🎉</p>
      ) : (
        <ul className={styles.incidents}>
          {incidents.map((i) => (
            <li key={i.id} className={styles.incident}>
              <span className={i.resolvedAt ? styles.resolved : styles.ongoing}>{i.resolvedAt ? "Resolved" : "Ongoing"}</span>
              <span className={styles.incidentTitle}>
                <Link href={`/monitors/${i.monitorId}`}>{i.monitorName}</Link>: {i.cause}
              </span>
              <span className={styles.muted}>
                <LocalTime iso={i.startedAt} />
                {i.resolvedAt && ` · down for ${formatDuration(new Date(i.resolvedAt).getTime() - new Date(i.startedAt).getTime())}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
