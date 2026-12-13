import { Vector3 } from 'three';
import { ROAD_WIDTH, type TrackPath } from './paths.ts';

export interface EdgeSpan { start: number; end: number }
interface EdgeOptions {
  offset: number;
  padding: number;
  clearance: number;
  start?: number;
  end?: number;
  omit?: (at: number, height: number) => boolean;
}

/** Keep edges only beside their own road, never across a feeder at vehicle height. */
export function roadEdgeSpans(path: TrackPath, others: readonly Vector3[], options: EdgeOptions): EdgeSpan[] {
  const { offset, padding, clearance, start = 0, end = path.length, omit } = options;
  const stepCount = Math.max(1, Math.ceil((end - start) / .10));
  const radius2 = (ROAD_WIDTH / 2 + padding) ** 2;
  const result: EdgeSpan[] = [];
  const p = new Vector3(), t = new Vector3();
  let from: number | undefined, to: number | undefined;
  function flush() {
    if (from !== undefined && to !== undefined && to - from >= .14) result.push({ start: from, end: to });
    from = to = undefined;
  }
  for (let i = 0; i <= stepCount; i++) {
    const at = start + (end - start) * i / stepCount;
    path.sample(at, p, t);
    const mul = offset / (Math.hypot(t.x, t.z) || 1);
    const x = p.x - t.z * mul, z = p.z + t.x * mul;
    const blocked = omit?.(at, p.y) || others.some(q => Math.abs(q.y - p.y) < clearance
      && (q.x - x) ** 2 + (q.z - z) ** 2 < radius2);
    if (blocked) flush();
    else { from ??= at; to = at; }
  }
  flush();
  return result;
}
