/** Tiny 24-hour response-time trend shown next to each monitor. */
import { areaPath, downsample, linePath, type Point } from "@/lib/monitoring/chart";
import styles from "./status.module.css";

const W = 120;
const H = 32;

export function Sparkline({ points, label }: { points: Point[]; label: string }) {
  const data = downsample(points, 48);
  if (data.length < 2) return <span className={styles.sparkEmpty}>Collecting data…</span>;
  const t0 = data[0].t;
  const span = data[data.length - 1].t - t0 || 1;
  const max = Math.max(...data.map((p) => p.ms ?? 0), 1) * 1.15;
  const x = (t: number) => ((t - t0) / span) * W;
  const y = (v: number) => H - 2 - (v / max) * (H - 4);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={styles.spark} role="img" aria-label={label}>
      <path d={areaPath(data, x, y, H)} className={styles.sparkArea} />
      <path d={linePath(data, x, y)} className={styles.sparkLine} vectorEffect="non-scaling-stroke" />
      {data.map((p, i) =>
        p.failed ? <rect key={i} x={x(p.t) - 1} y={H - 6} width={2} height={6} className={styles.failTick} /> : null,
      )}
    </svg>
  );
}
