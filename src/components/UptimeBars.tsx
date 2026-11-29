/** 90 small bars, one per day, coloured by that day's uptime. */
import type { DayBar } from "@/lib/monitoring/stats";
import { formatUptime } from "@/lib/monitoring/stats";
import styles from "./status.module.css";

const LABEL = { up: "No downtime", partial: "Some downtime", down: "Major outage", none: "No data" } as const;

export function UptimeBars({ bars, name }: { bars: DayBar[]; name: string }) {
  return (
    <div className={styles.barsBlock}>
      <ol className={styles.bars} aria-label={`Daily uptime for ${name}, last ${bars.length} days`}>
        {bars.map((b) => (
          <li key={b.day} className={`${styles.bar} ${styles[b.status]}`} tabIndex={0} aria-label={`${b.day}: ${LABEL[b.status]}`}>
            <span className={styles.barTip} role="tooltip">
              <strong>{new Date(b.day + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</strong>
              <span>{LABEL[b.status]}</span>
              {b.total > 0 && (
                <span>
                  {formatUptime(b.uptime)} · {b.total} checks{b.avgMs !== null ? ` · ${b.avgMs} ms avg` : ""}
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
      <div className={styles.barsLegend}>
        <span className={styles.desktopOnly}>{bars.length} days ago</span>
        <span className={styles.mobileOnly}>30 days ago</span>
        <span>Today</span>
      </div>
    </div>
  );
}
