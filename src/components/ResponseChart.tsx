"use client";

/**
 * Response-time line chart with a hover crosshair and tooltip.
 * Plain SVG, no chart library: the maths lives in lib/monitoring/chart.ts.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { areaPath, downsample, linePath, nearestIndex, niceTicks, type Point } from "@/lib/monitoring/chart";
import styles from "./status.module.css";

const HEIGHT = 220;
const PAD = { top: 12, right: 12, bottom: 28, left: 48 };
const MAX_POINTS = 300;

function formatTime(t: number, spanMs: number) {
  const d = new Date(t);
  return spanMs > 2 * 24 * 3600e3
    ? d.toLocaleDateString(undefined, { month: "short", day: "numeric" })
    : d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export function ResponseChart({ points: raw, label }: { points: Point[]; label: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const points = useMemo(() => downsample(raw, Math.min(MAX_POINTS, Math.floor(width / 2))), [raw, width]);

  if (points.length < 2) {
    return <p className={styles.muted}>Not enough checks yet to draw a chart. Checks run every 5 minutes.</p>;
  }

  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const span = t1 - t0 || 1;
  const maxMs = Math.max(...points.map((p) => p.ms ?? 0), 1);
  const ticks = niceTicks(maxMs);
  const yMax = ticks[ticks.length - 1];
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + ((t - t0) / span) * plotW;
  const y = (v: number) => PAD.top + plotH - (v / yMax) * plotH;
  const baseline = PAD.top + plotH;
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => t0 + f * span);
  const hp = hover !== null ? points[hover] : null;

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const t = t0 + ((e.clientX - box.left) / box.width) * span;
    setHover(nearestIndex(points, t));
  }

  return (
    <div ref={wrapRef} className={styles.chartWrap}>
      <svg width={width} height={HEIGHT} role="img" aria-label={label} className={styles.chart}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} className={styles.grid} />
            <text x={PAD.left - 8} y={y(v)} dy="0.32em" textAnchor="end" className={styles.axis}>
              {v} ms
            </text>
          </g>
        ))}
        {xTicks.map((t, i) => (
          <text key={i} x={x(t)} y={HEIGHT - 8} textAnchor={i === 0 ? "start" : i === 4 ? "end" : "middle"} className={styles.axis}>
            {formatTime(t, span)}
          </text>
        ))}
        <path d={areaPath(points, x, y, baseline)} className={styles.area} />
        <path d={linePath(points, x, y)} className={styles.line} />
        {/* Failed checks: red ticks along the baseline. */}
        {points.map((p, i) =>
          p.failed ? <rect key={i} x={x(p.t) - 1.5} y={baseline - 8} width={3} height={8} rx={1} className={styles.failTick} /> : null,
        )}
        {hp && (
          <g pointerEvents="none">
            <line x1={x(hp.t)} x2={x(hp.t)} y1={PAD.top} y2={baseline} className={styles.crosshair} />
            {hp.ms !== null && <circle cx={x(hp.t)} cy={y(hp.ms)} r={4.5} className={styles.chartDot} />}
          </g>
        )}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={plotW}
          height={plotH}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {hp && (
        <div
          className={styles.tooltip}
          style={{ left: Math.min(Math.max(x(hp.t), 80), width - 80), top: 0 }}
          role="status"
        >
          <strong>{hp.ms !== null ? `${hp.ms} ms` : "No response"}</strong>
          <span>{new Date(hp.t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
          {hp.failed && <span className={styles.badText}>● Check failed</span>}
        </div>
      )}
    </div>
  );
}
