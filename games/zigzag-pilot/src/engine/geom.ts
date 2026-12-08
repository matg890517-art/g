/**
 * Collision geometry. The ship hitbox is a diamond (an L1 ball). Tiles are squares or
 * 45° right triangles, so diamond-vs-tile needs only four separating axes. Hazards use
 * a general separating-axis test (spikes) or point-to-polygon distance (wheels, gears).
 */

export type Pt = { x: number; y: number };

/** Vertices of the diamond hitbox, counter-clockwise from the right vertex. */
export function diamond(cx: number, cy: number, r: number): Pt[] {
  return [{ x: cx + r, y: cy }, { x: cx, y: cy + r }, { x: cx - r, y: cy }, { x: cx, y: cy - r }];
}

/** Projects a polygon on axis (ax, ay) and returns [min, max]. */
function project(poly: Pt[], ax: number, ay: number): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const p of poly) {
    const d = p.x * ax + p.y * ay;
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  return [lo, hi];
}

/** Separating-axis test for two convex polygons. Touching (zero overlap) is not a hit. */
export function polysOverlap(a: Pt[], b: Pt[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const ax = -(q.y - p.y), ay = q.x - p.x;
      const [a0, a1] = project(a, ax, ay);
      const [b0, b1] = project(b, ax, ay);
      if (a1 <= b0 || b1 <= a0) return false;
    }
  }
  return true;
}

/** Squared distance from point p to segment ab. */
function segDist2(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const ex = a.x + t * dx - p.x, ey = a.y + t * dy - p.y;
  return ex * ex + ey * ey;
}

/** Whether a circle overlaps the diamond centred at (cx, cy) with radius r. */
export function circleHitsDiamond(ox: number, oy: number, rad: number, cx: number, cy: number, r: number): boolean {
  if (Math.abs(ox - cx) + Math.abs(oy - cy) < r) return true;
  const d = diamond(cx, cy, r);
  const o = { x: ox, y: oy };
  for (let i = 0; i < 4; i++) if (segDist2(o, d[i], d[(i + 1) % 4]) < rad * rad) return true;
  return false;
}
