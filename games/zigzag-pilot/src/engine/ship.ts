/**
 * Ship physics (doc "Core rules and physics"). Constant horizontal speed; vertical speed is
 * +speed while held and -speed while released, changed on the same step as the input. No gravity,
 * no inertia. Per fixed 1/240 s step:
 *   1. Move diagonally in the input direction if that is free.
 *   2. Otherwise move up to the surface, then slide horizontally if that is free (floors, ceilings).
 *   3. Otherwise the way ahead is a 45° ramp or a wall. If the ship flew straight at it through the
 *      air (same direction as the last free step), that is a head-on hit: crash. If it was already on
 *      a surface (sliding, riding, or touching when the input flipped), it rides the ramp along the
 *      other diagonal. A wall blocks that too: crash.
 *   4. Any contact with a hazard crashes.
 */
import { BOOST, BOOST_S, HIT_R, REVERSE_S, RING_R, STEEP, STEEP_S, STEP, effectLen } from './constants';

import { type Hazard, type Ring, type World, hitHazard, hitsSolid } from './world';

export type CrashCause = 'hazard' | 'wall' | 'ramp';

export interface Ship {
  x: number;
  y: number;
  /** Vertical direction of the last move: 1 up, -1 down, 0 flat (sliding). */
  vy: -1 | 0 | 1;
  held: boolean;
  /** The last move ran along a surface (slide or ride). */
  contact: boolean;
  /** Direction of the last free diagonal move, 0 if the last move was not free. */
  lastFreeDir: -1 | 0 | 1;
  crashed: CrashCause | null;
  crashHazard: Hazard | null;
  finished: boolean;
  /** 1.0.7 rings: controls reversed, speed multiplier, rings already used, the ring hit this step. */
  rev: boolean;
  spd: number;
  used: number[];
  ringHit: Ring | null;
  /** 1.0.9: steep ring on (climb and dive at STEEP per unit forward). */
  steep: boolean;
  /** 1.1: x where each timed effect ends (from its ring), and an effect that ended this step. */
  revEnd: number; boostEnd: number; steepEnd: number;
  ended: 'reverse' | 'boost' | 'steep' | null;
}

export function newShip(x: number, y: number): Ship {
  return { x, y, vy: 0, held: false, contact: true, lastFreeDir: 0, crashed: null, crashHazard: null, finished: false, rev: false, spd: 1, used: [], ringHit: null, steep: false, revEnd: 0, boostEnd: 0, steepEnd: 0, ended: null };
}

/** Largest fraction t in [0, 1] of the move (dx, dy) that stays free (binary search). */
function freeFraction(w: World, x: number, y: number, dx: number, dy: number): number {
  let lo = 0, hi = 1;
  for (let k = 0; k < 14; k++) {
    const mid = (lo + hi) / 2;
    if (hitsSolid(w, x + dx * mid, y + dy * mid, HIT_R)) hi = mid; else lo = mid;
  }
  return lo;
}

/** Advances the ship by one fixed step with the given input. */
export function stepShip(w: World, s: Ship, held: boolean): void {
  if (s.crashed || s.finished) return;
  s.held = held;
  // 1.0.7: after a reverse ring, holding goes down and releasing goes up; boost rings speed up.
  const dir: 1 | -1 = held !== s.rev ? 1 : -1;
  const d = STEP; // boost speeds up time (Run), never the step, so paths stay on the same grid
  const k = s.steep ? STEEP : 1; // 1.0.9 steep ring: steeper climb and dive, same forward step
  const x0 = s.x;
  if (!hitsSolid(w, s.x + d, s.y + dir * d * k, HIT_R)) {
    s.x += d; s.y += dir * d * k;
    s.vy = dir; s.contact = false; s.lastFreeDir = dir;
  } else {
    // Up to the surface along the diagonal.
    const f = freeFraction(w, s.x, s.y, d, dir * d * k);
    s.x += d * f; s.y += dir * d * k * f;
    let rem = d * (1 - f);
    if (!hitsSolid(w, s.x + rem, s.y, HIT_R)) {
      // Flat floor or ceiling: slide.
      s.x += rem; s.vy = 0; s.contact = true; s.lastFreeDir = 0;
    } else {
      const g = freeFraction(w, s.x, s.y, rem, 0);
      s.x += rem * g; rem *= 1 - g;
      const headOn = !s.contact && s.lastFreeDir === dir;
      const ride = (-dir) as 1 | -1;
      if (headOn) {
        s.crashed = hitsSolid(w, s.x + rem, s.y + ride * rem, HIT_R) ? 'wall' : 'ramp';
      } else if (!hitsSolid(w, s.x + rem, s.y + ride * rem, HIT_R)) {
        s.x += rem; s.y += ride * rem;
        s.vy = ride; s.contact = true; s.lastFreeDir = 0;
      } else {
        s.crashed = 'wall';
      }
      if (s.crashed) return;
    }
  }
  const h = hitHazard(w, s.x, s.y, HIT_R);
  if (h) { s.crashed = 'hazard'; s.crashHazard = h; return; }
  if (w.ringsIn) passRings(w, s, x0);
  // 1.1 timed effects end a fixed distance after their ring (same threshold as rings and input flips).
  if (s.rev && s.x >= s.revEnd - 1e-7) { s.rev = false; s.ended = 'reverse'; }
  if (s.spd !== 1 && s.x >= s.boostEnd - 1e-7) { s.spd = 1; s.ended = 'boost'; }
  if (s.steep && s.x >= s.steepEnd - 1e-7) { s.steep = false; s.ended = 'steep'; }
  if (s.x >= w.finishX) s.finished = true;
}

const ringScratch: Ring[] = [];
/** A ring counts when the ship's centre crosses its x within RING_R of its centre, once per run. */
function passRings(w: World, s: Ship, x0: number) {
  ringScratch.length = 0;
  w.ringsIn!(Math.floor(x0) - 1, Math.floor(s.x), ringScratch);
  for (const g of ringScratch) {
    // Same threshold as the replay's input flips (x >= t - 1e-7), so both happen on the same step.
    if (!(x0 < g.x - 1e-7 && s.x >= g.x - 1e-7) || Math.abs(s.y - g.y) >= RING_R || s.used.includes(g.id)) continue;
    s.used.push(g.id);
    s.ringHit = g;
    // 1.1: one ring starts a timed effect (a second one restarts its timer).
    if (g.kind === 'reverse') { s.rev = true; s.revEnd = g.x + effectLen(REVERSE_S); }
    else if (g.kind === 'boost') { s.spd = BOOST; s.boostEnd = g.x + effectLen(BOOST_S); }
    else if (g.kind === 'steep') { s.steep = true; s.steepEnd = g.x + effectLen(STEEP_S); }
    else if (g.kind === 'warpIn' && g.to) {
      // 1.0.9 warp: straight to the exit ring (on the planned path); the Run pauses meanwhile.
      s.used.push(g.to.id);
      s.x = g.to.x; s.y = g.to.y;
      s.contact = false;
      return;
    }
    // bonus and checkpoint change nothing here: the Run and the scene act on the ring event.
  }
}

/** Classic / Practice progress: (x - start) / (finish - start), clamped 0–100, whole number. */
export function progressPct(x: number, startX: number, finishX: number): number {
  const p = ((x - startX) / (finishX - startX)) * 100;
  return Math.max(0, Math.min(100, Math.floor(p + 1e-9)));
}
