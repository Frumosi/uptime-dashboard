/**
 * Chart maths for the response-time graph: downsampling, nice axis ticks,
 * and SVG path building. Kept separate from React so it can be unit tested.
 */

export type Point = { t: number; ms: number | null; failed: boolean };

/**
 * Reduces many points to at most `max` by averaging into equal time buckets.
 * A bucket counts as failed if any check in it failed, so outages never vanish.
 */
export function downsample(points: Point[], max: number): Point[] {
  if (points.length <= max) return points;
  const start = points[0].t;
  const span = points[points.length - 1].t - start || 1;
  const buckets: { t: number; sum: number; n: number; failed: boolean; count: number }[] = [];
  for (const p of points) {
    const i = Math.min(max - 1, Math.floor(((p.t - start) / span) * max));
    const b = (buckets[i] ??= { t: 0, sum: 0, n: 0, failed: false, count: 0 });
    b.t += p.t;
    b.count += 1;
    if (p.failed) b.failed = true;
    if (p.ms !== null) {
      b.sum += p.ms;
      b.n += 1;
    }
  }
  return buckets
    .filter(Boolean)
    .map((b) => ({ t: Math.round(b.t / b.count), ms: b.n ? Math.round(b.sum / b.n) : null, failed: b.failed }));
}

/** Round axis ticks (0, 100, 200…) covering 0..max. */
export function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0];
  const rough = max / count;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= rough)!;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(Math.round(v));
  if (ticks[ticks.length - 1] < max) ticks.push(Math.round(ticks[ticks.length - 1] + step));
  return ticks;
}

type Scale = (v: number) => number;

/**
 * Builds the line path. Points without a value (failed checks) break the line
 * into separate segments rather than drawing a misleading drop to zero.
 */
export function linePath(points: Point[], x: Scale, y: Scale): string {
  let d = "";
  let pen = false;
  for (const p of points) {
    if (p.ms === null) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.ms).toFixed(1)}`;
    pen = true;
  }
  return d;
}

/** The same line closed down to the baseline, for the soft area fill. */
export function areaPath(points: Point[], x: Scale, y: Scale, baseline: number): string {
  const segments: Point[][] = [];
  let cur: Point[] = [];
  for (const p of points) {
    if (p.ms === null) {
      if (cur.length) segments.push(cur);
      cur = [];
    } else cur.push(p);
  }
  if (cur.length) segments.push(cur);
  return segments
    .map((seg) => {
      const top = seg.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.ms!).toFixed(1)}`).join("");
      return `${top}L${x(seg[seg.length - 1].t).toFixed(1)},${baseline}L${x(seg[0].t).toFixed(1)},${baseline}Z`;
    })
    .join("");
}

/** Index of the point closest in time to `t` (points sorted by time). */
export function nearestIndex(points: Point[], t: number): number {
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(points[lo - 1].t - t) <= Math.abs(points[lo].t - t)) return lo - 1;
  return lo;
}
