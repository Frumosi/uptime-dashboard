import Link from "next/link";
import { Suspense } from "react";
import { IconActivity, IconAlert, IconCheck, IconClock, IconGlobe, IconShield, IconX, IconZap } from "@/components/Icons";
import { LocalTime } from "@/components/LocalTime";
import { Sparkline } from "@/components/Sparkline";
import { StatusDot } from "@/components/StatusPill";
import { UptimeBars } from "@/components/UptimeBars";
import styles from "@/components/status.module.css";
import { getStatusOverview, HISTORY_DAYS } from "@/lib/monitoring/queries";
import { formatDuration, formatUptime, overallStatus } from "@/lib/monitoring/stats";
import { demoMode } from "@/plugins/database";
import { Section } from "@/plugins/ui";

const BANNER = {
  operational: { Icon: IconCheck, title: "All systems operational", text: "Every monitored site answered its last check." },
  degraded: { Icon: IconAlert, title: "Partial outage", text: "Some sites are not responding right now." },
  outage: { Icon: IconX, title: "Major outage", text: "None of the monitored sites are responding." },
  unknown: { Icon: IconClock, title: "Waiting for the first checks", text: "Results appear within 5 minutes." },
} as const;

function hostOf(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export default function StatusPage() {
  return (
    <Section>
      <div className={styles.pageHead}>
        <p className={styles.eyebrow}>
          <span className={styles.liveDot} aria-hidden /> Live status
        </p>
        <h1 className={styles.pageTitle}>System status</h1>
        <p className={styles.lede}>Real-time availability and response times, checked every 5 minutes.</p>
      </div>
      <Suspense fallback={<div className={styles.skeleton} aria-label="Loading live status" />}>
        <LiveStatus />
      </Suspense>
    </Section>
  );
}

async function LiveStatus() {
  const { monitors, incidents, lastCheckedAt, totals } = await getStatusOverview();
  const overall = overallStatus(monitors.map((m) => (m.latest ? m.latest.ok : null)));
  const banner = BANNER[overall];

  return (
    <>
      {demoMode && <p className={styles.notice}>Demo mode: showing sample data, not real checks.</p>}

      <section className={`${styles.hero} ${styles[`hero_${overall}`]}`} role="status">
        <span className={styles.heroIcon}>
          <banner.Icon size={26} />
        </span>
        <div className={styles.heroText}>
          <h2>{banner.title}</h2>
          <p>
            {banner.text}
            {lastCheckedAt && (
              <>
                {" "}
                Last check <LocalTime iso={lastCheckedAt} relative />.
              </>
            )}
          </p>
        </div>
      </section>

      <div className={styles.kpis}>
        <Kpi icon={<IconGlobe size={18} />} label="Sites monitored" value={String(monitors.length)} hint={`${totals.up} up · ${totals.down} down`} />
        <Kpi icon={<IconShield size={18} />} label={`Uptime, ${HISTORY_DAYS} days`} value={formatUptime(totals.uptime90)} hint="All sites combined" />
        <Kpi icon={<IconZap size={18} />} label="Avg response" value={totals.avgResponseMs !== null ? `${totals.avgResponseMs} ms` : "–"} hint="Latest checks" />
        <Kpi icon={<IconActivity size={18} />} label="Incidents, 30 days" value={String(totals.incidents30d)} hint={totals.incidents30d ? "See below" : "Nothing to report"} />
      </div>

      <div className={styles.sectionHead}>
        <h2>Monitors</h2>
        <span className={styles.legend} aria-hidden>
          <i className={styles.lgUp} /> No downtime <i className={styles.lgPartial} /> Some downtime <i className={styles.lgDown} /> Outage{" "}
          <i className={styles.lgNone} /> No data
        </span>
      </div>

      {monitors.length === 0 ? (
        <div className={styles.empty}>
          <IconGlobe size={28} />
          <p>No websites are being monitored yet.</p>
          <Link href="/admin" className={styles.emptyCta}>
            Add your first website
          </Link>
        </div>
      ) : (
        <ul className={styles.monitorList}>
          {monitors.map(({ monitor, latest, bars, uptime90, spark, avg24h }) => (
            <li key={monitor.id} className={styles.monitorCard}>
              <div className={styles.monitorTop}>
                <div className={styles.monitorIdentity}>
                  <StatusDot ok={latest ? latest.ok : null} />
                  <div>
                    <Link href={`/monitors/${monitor.id}`} className={styles.monitorLink}>
                      {monitor.name}
                    </Link>
                    <div className={styles.host}>{hostOf(monitor.url)}</div>
                  </div>
                </div>
                <div className={styles.monitorStats}>
                  <Sparkline points={spark} label={`Response time for ${monitor.name}, last 24 hours`} />
                  <Metric label="Response" value={latest ? (latest.ok ? `${latest.responseMs} ms` : "Down") : "–"} bad={latest ? !latest.ok : false} />
                  <Metric label="24h avg" value={avg24h !== null ? `${avg24h} ms` : "–"} />
                  <Metric label="Uptime" value={formatUptime(uptime90)} />
                </div>
              </div>
              <UptimeBars bars={bars} name={monitor.name} />
            </li>
          ))}
        </ul>
      )}

      <div className={styles.sectionHead}>
        <h2>Recent incidents</h2>
      </div>
      {incidents.length === 0 ? (
        <div className={styles.calm}>
          <IconCheck size={18} /> No incidents recorded. Everything has been running smoothly.
        </div>
      ) : (
        <ol className={styles.timeline}>
          {incidents.map((i) => (
            <li key={i.id} className={styles.timelineItem}>
              <span className={`${styles.timelineDot} ${i.resolvedAt ? styles.tlResolved : styles.tlOngoing}`} aria-hidden />
              <div className={styles.timelineBody}>
                <div className={styles.timelineTitle}>
                  <span className={i.resolvedAt ? styles.badgeResolved : styles.badgeOngoing}>{i.resolvedAt ? "Resolved" : "Ongoing"}</span>
                  <Link href={`/monitors/${i.monitorId}`}>{i.monitorName}</Link>
                  <span className={styles.cause}>{i.cause}</span>
                </div>
                <div className={styles.timelineMeta}>
                  <LocalTime iso={i.startedAt} />
                  {i.resolvedAt
                    ? ` · down for ${formatDuration(new Date(i.resolvedAt).getTime() - new Date(i.startedAt).getTime())}`
                    : " · still investigating"}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function Kpi({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint: string }) {
  return (
    <div className={styles.kpi}>
      <div className={styles.kpiLabel}>
        <span className={styles.kpiIcon}>{icon}</span>
        {label}
      </div>
      <div className={styles.kpiValue}>{value}</div>
      <div className={styles.kpiHint}>{hint}</div>
    </div>
  );
}

function Metric({ label, value, bad = false }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className={styles.metric}>
      <span className={styles.metricLabel}>{label}</span>
      <span className={`${styles.metricValue} ${bad ? styles.badText : ""}`}>{value}</span>
    </div>
  );
}
