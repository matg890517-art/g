/**
 * Ground for side-view physics games: a smooth chain through control points, plus a height lookup.
 * Points are given as (x, height) in metres with height measured UP from a base line;
 * the world y of the ground is `baseY - height` (y points down, see world.ts).
 */
import { Chain, Vec2, type Body } from "planck";
import { CAT, type PhysicsWorld, type Tag } from "./world";

export interface TerrainOptions {
  /** World y of height 0 (metres). */
  baseY: number;
  /** Extra points between two control points (Catmull-Rom). 0 = straight lines. */
  smooth?: number;
  friction?: number;
  /** Collision category (default CAT.GROUND) and mask (default everything). */
  category?: number;
  mask?: number;
  tag?: Tag;
}

export interface Terrain {
  body: Body;
  /** Smoothed points in world metres (x, y down), left to right. Use them to draw the ground. */
  points: { x: number; y: number }[];
  /** World y of the ground surface at x (metres). */
  yAt(x: number): number;
  /** Slope angle at x (radians, y-down convention: negative = rising to the right). */
  slopeAt(x: number): number;
  minX: number;
  maxX: number;
}

/** Catmull-Rom smoothing of (x, height) control points into world points. */
export function smoothPoints(ctrl: readonly [number, number][], baseY: number, sub: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const P = ctrl.map(([x, h]) => ({ x, y: baseY - h }));
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)];
    const p1 = P[i];
    const p2 = P[i + 1];
    const p3 = P[Math.min(P.length - 1, i + 2)];
    const n = sub + 1;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      // x stays linear so the ground is always a function of x (no overhangs).
      const x = p1.x + (p2.x - p1.x) * t;
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push({ x, y });
    }
  }
  const last = P[P.length - 1];
  out.push({ x: last.x, y: last.y });
  return out;
}

/** Builds a static ground body from control points. */
export function createTerrain(pw: PhysicsWorld, ctrl: readonly [number, number][], opt: TerrainOptions): Terrain {
  const points = smoothPoints(ctrl, opt.baseY, opt.smooth ?? 4);
  const body = pw.world.createBody({ type: "static" });
  body.setUserData(opt.tag ?? { tag: "ground" });
  body.createFixture({
    shape: new Chain(points.map((p) => new Vec2(p.x, p.y)), false),
    friction: opt.friction ?? 0.9,
    filterCategoryBits: opt.category ?? CAT.GROUND,
    filterMaskBits: opt.mask ?? 0xffff,
  });
  const yAt = (x: number): number => {
    if (x <= points[0].x) return points[0].y;
    if (x >= points[points.length - 1].x) return points[points.length - 1].y;
    // binary search on x
    let lo = 0;
    let hi = points.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (points[mid].x <= x) lo = mid;
      else hi = mid;
    }
    const a = points[lo];
    const b = points[hi];
    const t = (x - a.x) / (b.x - a.x || 1);
    return a.y + (b.y - a.y) * t;
  };
  const slopeAt = (x: number): number => Math.atan2(yAt(x + 0.5) - yAt(x - 0.5), 1);
  return { body, points, yAt, slopeAt, minX: points[0].x, maxX: points[points.length - 1].x };
}

/** A vertical invisible wall (keeps bodies inside the level). */
export function createWall(pw: PhysicsWorld, x: number, yTop: number, yBottom: number, mask = 0xffff): Body {
  const body = pw.world.createBody({ type: "static", position: new Vec2(x, 0) });
  body.setUserData({ tag: "wall", hidden: true } as Tag);
  body.createFixture({
    shape: new Chain([new Vec2(0, yTop), new Vec2(0, yBottom)], false),
    filterCategoryBits: CAT.WALL,
    filterMaskBits: mask,
  });
  return body;
}

/**
 * Rolling hills generator: deterministic control points from a seed.
 * Use it to sketch levels quickly, then copy the printed points into level data.
 */
export function generateHills(
  seed: number,
  length: number,
  opts: { step?: number; amp?: number; base?: number; flatStart?: number; flatEnd?: number } = {},
): [number, number][] {
  const step = opts.step ?? 9;
  const amp = opts.amp ?? 3;
  const base = opts.base ?? 4;
  const flatStart = opts.flatStart ?? 14;
  const flatEnd = opts.flatEnd ?? 10;
  let s = seed >>> 0 || 1;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const pts: [number, number][] = [];
  let h = base;
  for (let x = -20; x <= length + 20; x += step) {
    if (x < flatStart || x > length - flatEnd) {
      pts.push([x, base]);
      continue;
    }
    h = base + (rnd() * 2 - 1) * amp + (h - base) * 0.35;
    pts.push([x, Math.max(0.5, +h.toFixed(2))]);
  }
  return pts;
}
