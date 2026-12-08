/**
 * Generates the Classic levels as our own JSON tilemaps in src/levels/ (doc C10): the doc's 18,
 * and 1.0.6 adds 19–36 (owner: "make more rounds").
 * Each level follows the doc's "what it teaches" table. A level is kept only if its planned
 * path clears it in the real ship physics and it has the hazards it is meant to teach.
 * Run: npm run levels   (levels can be edited by hand afterwards; tests re-check them)
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { Builder, type GenParams } from '../src/engine/gen';
import { GridWorld } from '../src/engine/world';
import { replay } from '../src/engine/replay';
import { newShip, stepShip } from '../src/engine/ship';

const base: GenParams = {
  height: 14, segMin: 2, segMax: 4, mMin: 1.5, mMax: 2.2, slide: 0.2, ceilShare: 0.4, slideMin: 1, slideMax: 3, ride: 0,
  spike: 0, wheel: 0, gear: 0, block: 0, wallSpike: 0, clear: 1.2,
};
type Def = { name: string; len: number; p: Partial<GenParams>; cp?: boolean;
  need?: Partial<Record<'spike' | 'wheel' | 'gear' | 'block' | 'ramp' | 'mine' | 'reverse' | 'boost' | 'steep' | 'bonus' | 'warp' | 'checkpoint', number>> };
const DEFS: Def[] = [
  { name: 'First Flight', len: 48, p: { segMin: 3, segMax: 5, mMin: 2.2, mMax: 3, slide: 0.15 } },
  { name: 'Long Zigzag', len: 70, p: { segMin: 2, segMax: 4.5, mMin: 1.8, mMax: 2.6, slide: 0.2 } },
  { name: 'Safe Slide', len: 80, p: { segMin: 2, segMax: 4, mMin: 1.5, mMax: 2.2, slide: 0.7, ceilShare: 0.5, slideMin: 2, slideMax: 4 } },
  { name: 'First Spikes', len: 90, p: { segMin: 2, segMax: 4, mMin: 1.6, mMax: 2.3, slide: 0.3, spike: 0.22, clear: 1.3 }, need: { spike: 6 } },
  { name: 'Spike Alley', len: 100, p: { segMin: 1.5, segMax: 3.5, mMin: 1.3, mMax: 1.9, slide: 0.3, spike: 0.42, clear: 1.0 }, need: { spike: 14 } },
  { name: 'Ramp Rider', len: 100, p: { height: 16, segMin: 1.5, segMax: 3.5, mMin: 1.3, mMax: 1.9, slide: 0.55, ride: 0.75, spike: 0.15, clear: 1.0 }, need: { ramp: 8 } },
  { name: 'Thorn Wheel', len: 105, p: { height: 16, segMin: 1.5, segMax: 3.5, mMin: 1.3, mMax: 1.9, slide: 0.3, ride: 0.3, spike: 0.12, wheel: 0.3, clear: 0.95 }, need: { wheel: 3 } },
  { name: 'Spin and Spike', len: 110, p: { height: 16, segMin: 1.5, segMax: 3.5, mMin: 1.2, mMax: 1.8, slide: 0.3, ride: 0.3, spike: 0.35, wheel: 0.25, clear: 0.9 }, need: { spike: 10, wheel: 3 } },
  { name: 'Gear Works', len: 115, p: { height: 16, segMin: 1.5, segMax: 3.5, mMin: 1.2, mMax: 1.8, slide: 0.3, ride: 0.3, spike: 0.15, gear: 0.3, clear: 0.9 }, need: { gear: 3 } },
  { name: 'Narrow Pass', len: 115, p: { height: 16, segMin: 1.5, segMax: 3, mMin: 0.75, mMax: 1.1, slide: 0.3, ride: 0.3, spike: 0.15, clear: 0.85 } },
  { name: 'Cog Field', len: 125, p: { height: 16, segMin: 1.5, segMax: 3, mMin: 0.9, mMax: 1.4, slide: 0.3, ride: 0.3, spike: 0.35, gear: 0.3, clear: 0.8 }, need: { spike: 10, gear: 4 } },
  { name: 'Slope Trap', len: 125, p: { height: 16, segMin: 1.5, segMax: 3, mMin: 0.9, mMax: 1.4, slide: 0.5, ride: 0.8, spike: 0.35, wheel: 0.12, gear: 0.12, clear: 0.75 }, need: { ramp: 10, spike: 8 } },
  { name: 'Quick Hands', len: 130, p: { height: 16, segMin: 1, segMax: 2.5, mMin: 0.9, mMax: 1.3, slide: 0.25, ride: 0.3, spike: 0.3, wheel: 0.12, gear: 0.12, clear: 0.75 } },
  { name: 'Mixed Signals', len: 135, p: { height: 16, segMin: 1, segMax: 3, mMin: 0.85, mMax: 1.3, slide: 0.3, ride: 0.4, spike: 0.35, wheel: 0.2, gear: 0.2, block: 0.15, wallSpike: 0.5, clear: 0.7 }, need: { spike: 10, wheel: 2, gear: 2, block: 2 } },
  { name: 'Deep Space Run', len: 160, p: { height: 16, segMin: 1, segMax: 3, mMin: 0.8, mMax: 1.2, slide: 0.3, ride: 0.4, spike: 0.45, wheel: 0.2, gear: 0.2, block: 0.15, wallSpike: 0.5, clear: 0.65 } },
  { name: 'Read the Glow', len: 160, p: { height: 16, segMin: 1, segMax: 2.5, mMin: 0.75, mMax: 1.15, slide: 0.35, ride: 0.5, spike: 0.55, wheel: 0.25, gear: 0.25, block: 0.2, wallSpike: 0.6, clear: 0.55 } },
  { name: 'Hard Light', len: 170, p: { height: 16, segMin: 1, segMax: 2, mMin: 0.65, mMax: 1.0, slide: 0.3, ride: 0.5, spike: 0.55, wheel: 0.28, gear: 0.28, block: 0.2, wallSpike: 0.6, clear: 0.5 } },
  { name: 'Pilot Supreme', len: 180, p: { height: 16, segMin: 1, segMax: 2, mMin: 0.6, mMax: 0.95, slide: 0.3, ride: 0.5, spike: 0.6, wheel: 0.3, gear: 0.3, block: 0.25, wallSpike: 0.6, clear: 0.45 } },
  // 1.0.6: levels 19–36. Each has its own theme; room stays near levels 14–18 (the owner found
  // tight corridors bad), difficulty comes from density, mixes and length.
  { name: 'Neon Drift', len: 150, p: { height: 16, segMin: 1.5, segMax: 3.5, mMin: 0.9, mMax: 1.35, slide: 0.35, ride: 0.4, spike: 0.4, wheel: 0.2, clear: 0.7 }, need: { spike: 10, wheel: 3 } },
  { name: 'Blade Garden', len: 160, p: { height: 16, segMin: 1, segMax: 3, mMin: 0.85, mMax: 1.25, slide: 0.3, ride: 0.3, spike: 0.62, wallSpike: 0.65, clear: 0.65 }, need: { spike: 24 } },
  { name: 'Orbit Lock', len: 160, p: { height: 16, segMin: 1.5, segMax: 3, mMin: 0.85, mMax: 1.3, slide: 0.3, ride: 0.3, spike: 0.2, wheel: 0.38, gear: 0.1, clear: 0.65 }, need: { wheel: 6 } },
  { name: 'Ramp Storm', len: 165, p: { height: 16, segMin: 1.5, segMax: 3.5, mMin: 0.85, mMax: 1.3, slide: 0.6, ride: 0.9, spike: 0.32, wheel: 0.1, gear: 0.1, clear: 0.65 }, need: { ramp: 16, spike: 8 } },
  { name: 'Crystal Teeth', len: 165, p: { height: 16, segMin: 1, segMax: 2.2, mMin: 0.85, mMax: 1.25, slide: 0.3, ride: 0.35, spike: 0.66, wallSpike: 0.7, gear: 0.1, clear: 0.6 }, need: { spike: 26 } },
  { name: 'Twin Gears', len: 170, p: { height: 16, segMin: 1.5, segMax: 3, mMin: 0.85, mMax: 1.3, slide: 0.3, ride: 0.35, spike: 0.2, gear: 0.4, wheel: 0.1, clear: 0.62 }, need: { gear: 7 } },
  { name: 'Pulse Gate', len: 170, p: { height: 16, segMin: 1.5, segMax: 3, mMin: 0.9, mMax: 1.35, slide: 0.3, ride: 0.35, spike: 0.3, block: 0.42, clear: 0.62 }, need: { block: 8, spike: 8 } },
  { name: 'Night Circuit', len: 175, p: { height: 16, segMin: 1, segMax: 3, mMin: 0.8, mMax: 1.2, slide: 0.3, ride: 0.45, spike: 0.45, wheel: 0.25, gear: 0.25, block: 0.25, wallSpike: 0.55, clear: 0.6 }, need: { spike: 14, wheel: 3, gear: 3 } },
  { name: 'Comet Tail', len: 185, p: { height: 16, segMin: 2, segMax: 4, mMin: 0.75, mMax: 1.05, slide: 0.25, ride: 0.3, spike: 0.35, wheel: 0.15, gear: 0.15, clear: 0.6 } },
  { name: 'Static Field', len: 180, p: { height: 16, segMin: 1.5, segMax: 3, mMin: 0.85, mMax: 1.3, slide: 0.3, ride: 0.35, spike: 0.3, wheel: 0.2, gear: 0.2, block: 0.46, clear: 0.6 }, need: { block: 9 } },
  { name: 'Long Haul', len: 230, p: { height: 16, segMin: 1, segMax: 3, mMin: 0.8, mMax: 1.2, slide: 0.3, ride: 0.45, spike: 0.45, wheel: 0.22, gear: 0.22, block: 0.25, wallSpike: 0.55, clear: 0.58 } },
  { name: 'Glass Canyon', len: 190, p: { height: 16, segMin: 1.5, segMax: 3, mMin: 0.7, mMax: 1.0, slide: 0.35, ride: 0.4, spike: 0.32, wheel: 0.1, gear: 0.1, clear: 0.6 } },
  { name: 'Event Horizon', len: 195, p: { height: 16, segMin: 1, segMax: 2.5, mMin: 0.75, mMax: 1.15, slide: 0.3, ride: 0.45, spike: 0.58, wheel: 0.28, gear: 0.28, block: 0.28, wallSpike: 0.6, clear: 0.55 } },
  { name: 'Spiral Arm', len: 195, p: { height: 16, segMin: 1.5, segMax: 3.5, mMin: 0.8, mMax: 1.2, slide: 0.55, ride: 0.85, spike: 0.35, wheel: 0.3, gear: 0.3, clear: 0.55 }, need: { ramp: 14, wheel: 4, gear: 4 } },
  { name: 'Overdrive', len: 200, p: { height: 16, segMin: 0.8, segMax: 1.8, mMin: 0.8, mMax: 1.15, slide: 0.25, ride: 0.35, spike: 0.52, wheel: 0.2, gear: 0.2, wallSpike: 0.55, clear: 0.55 } },
  { name: 'Last Light', len: 210, p: { height: 16, segMin: 1, segMax: 2.2, mMin: 0.7, mMax: 1.05, slide: 0.3, ride: 0.5, spike: 0.6, wheel: 0.3, gear: 0.3, block: 0.3, wallSpike: 0.6, clear: 0.5 } },
  { name: 'Starfall', len: 215, p: { height: 16, segMin: 1, segMax: 2, mMin: 0.65, mMax: 1.0, slide: 0.3, ride: 0.5, spike: 0.62, wheel: 0.32, gear: 0.32, block: 0.3, wallSpike: 0.65, clear: 0.47 } },
  { name: 'Zigzag Legend', len: 230, p: { height: 16, segMin: 0.8, segMax: 2, mMin: 0.62, mMax: 0.95, slide: 0.3, ride: 0.5, spike: 0.65, wheel: 0.33, gear: 0.33, block: 0.32, wallSpike: 0.65, clear: 0.45 } },
];

/**
 * 1.0.11 (owner: "add more rounds. 36 is not enough"; picked 72): two more chapters of 18.
 * Chapter 3 "Deep Space" (37–54) and chapter 4 "Edge of Space" (55–72). Each opens with two
 * easier breather levels; difficulty then rises through combinations and length (33–36 are
 * already near the tightest the physics allows). Every level mixes all the rings and mines.
 */
type Flavor = 'spike' | 'wheel' | 'gear' | 'block' | 'ramp' | 'mix';
const MORE: [string, number, Flavor][] = [
  // Deep Space
  ['Quasar Run', 160, 'mix'], ['Dust Lanes', 165, 'ramp'], ['Solar Wind', 170, 'spike'], ['Ion Storm', 170, 'wheel'],
  ['Comet Garden', 175, 'gear'], ['Dark Matter', 175, 'block'], ['Pulsar Beat', 180, 'mix'], ['Nebula Drift', 180, 'ramp'],
  ['Red Giant', 185, 'spike'], ['Binary Stars', 185, 'gear'], ['Magnetar', 190, 'wheel'], ['Asteroid Belt', 190, 'block'],
  ['Photon Rush', 195, 'mix'], ['Cosmic Web', 195, 'spike'], ['Warp Lane', 200, 'mix'], ['Supernova', 200, 'gear'],
  ['Star Forge', 205, 'block'], ['Galaxy Core', 210, 'mix'],
  // Edge of Space
  ['Outer Rim', 180, 'mix'], ['Void Walker', 185, 'ramp'], ['Silent Orbit', 195, 'wheel'], ['Black Ice', 195, 'spike'],
  ['Dark Nebula', 200, 'gear'], ['Neutron Maze', 200, 'block'], ['Time Dilation', 205, 'mix'], ['Ghost Signal', 205, 'spike'],
  ['Shatter Point', 210, 'wheel'], ['Singularity', 210, 'mix'], ['Hyperlane', 215, 'ramp'], ['Zero Gravity', 215, 'gear'],
  ['Antimatter', 220, 'block'], ['Wormhole', 220, 'mix'], ['Last Frontier', 225, 'spike'], ['Omega Gate', 225, 'mix'],
  ['Infinite Night', 230, 'mix'], ['Zigzag Infinity', 240, 'mix'],
];
MORE.forEach(([name, len, fl], k) => {
  const id = 37 + k, ch4 = id >= 55, t = (k % 18) / 17; // 0 → 1 across the chapter
  const breather = k % 18 < 2;
  const L = (a: number, b: number) => +(a + (b - a) * t).toFixed(2);
  // Zigzag lengths stay on half units, so the path keeps to quarter heights (warp exits need that).
  const H = (a: number, b: number) => Math.round((a + (b - a) * t) * 2) / 2;
  const p: Partial<GenParams> = breather
    ? { height: 16, segMin: 2, segMax: 4, mMin: ch4 ? 0.9 : 1.0, mMax: ch4 ? 1.3 : 1.4, slide: 0.35, ride: 0.4, spike: 0.3, wheel: 0.1, gear: 0.1, clear: 0.7 }
    : ch4
      ? { height: 16, segMin: 1, segMax: H(2.5, 2), mMin: L(0.78, 0.68), mMax: L(1.15, 1.0), slide: 0.3, ride: 0.45, clear: L(0.56, 0.47) }
      : { height: 16, segMin: H(1.5, 1), segMax: H(3.5, 2.5), mMin: L(0.9, 0.76), mMax: L(1.35, 1.12), slide: 0.3, ride: 0.4, clear: L(0.66, 0.56) };
  const need: Def['need'] = {};
  if (!breather) {
    const h = ch4 ? 1.1 : 1;
    if (fl === 'spike') Object.assign(p, { spike: 0.6 * h, wallSpike: 0.6, gear: 0.1 }), (need.spike = 20);
    if (fl === 'wheel') Object.assign(p, { spike: 0.25, wheel: 0.36 * h, gear: 0.1 }), (need.wheel = 5);
    if (fl === 'gear') Object.assign(p, { spike: 0.25, gear: 0.38 * h, wheel: 0.1 }), (need.gear = 5);
    if (fl === 'block') Object.assign(p, { spike: 0.3, block: 0.42, wheel: 0.1, gear: 0.1 }), (need.block = 7);
    if (fl === 'ramp') Object.assign(p, { slide: 0.6, ride: 0.9, spike: 0.32, wheel: 0.15, gear: 0.15 }), (need.ramp = 14);
    if (fl === 'mix') Object.assign(p, { spike: 0.5 * h, wheel: 0.25, gear: 0.25, block: 0.28, wallSpike: 0.55 });
  }
  // Rings and mines (the 1.0.7 table's columns): ring chance, reverse share, mine chance; needs.
  Object.assign(p, { ring: breather ? 0.06 : 0.09, revShare: 0.55, mine: breather ? 0.06 : ch4 ? 0.15 : 0.12, block: Math.max(p.block ?? 0, breather ? 0.15 : 0.3) });
  Object.assign(need, { reverse: breather ? 0 : 1, boost: 1, mine: breather ? 2 : ch4 ? 5 : 4, block: Math.max(need.block ?? 0, breather ? 1 : 4) });
  DEFS.push({ name, len, p, need });
});


/**
 * 1.0.2 (owner: "pilot is too big and environment is too tight", "more static blocks"):
 * every corridor gets more room (path-to-wall margins and hazard clearance), levels get two more
 * rows of height for it, and floating static blocks start at level 8 instead of 14.
 */
const BLOCKS: Record<number, [number, number]> = { // level id → [block chance, blocks needed]
  8: [0.12, 2], 9: [0.14, 2], 10: [0.16, 2], 11: [0.18, 3], 12: [0.2, 3], 13: [0.22, 3],
  14: [0.28, 4], 15: [0.3, 4], 16: [0.32, 5], 17: [0.34, 5], 18: [0.36, 6],
  // 1.0.6
  19: [0.3, 4], 20: [0.28, 4], 21: [0.3, 4], 22: [0.3, 4], 23: [0.3, 4], 24: [0.32, 5], 25: [0.42, 8], 26: [0.34, 5], 27: [0.3, 4],
  28: [0.46, 9], 29: [0.36, 6], 30: [0.3, 4], 31: [0.36, 6], 32: [0.32, 5], 33: [0.34, 5], 34: [0.38, 6], 35: [0.44, 6], 36: [0.44, 6],
};
/**
 * 1.0.7 (owner: "more blockers and circles, e.g. a reverse circle"): rings and neon mines.
 * id → [ring chance, reverse share, reverse rings needed, boost rings needed, mine chance, mines needed]
 */
const NEW: Record<number, [number, number, number, number, number, number]> = {
  7: [0.05, 0, 0, 1, 0, 0], 8: [0.05, 0, 0, 2, 0, 0],
  9: [0.06, 1, 1, 0, 0, 0], 10: [0.06, 0.5, 1, 1, 0, 0], 11: [0.06, 0.5, 1, 1, 0, 0],
  12: [0.05, 0.5, 1, 1, 0.08, 2], 13: [0.05, 0.5, 1, 1, 0.08, 2], 14: [0.1, 0.9, 4, 0, 0.1, 3],
  15: [0.06, 0.6, 2, 1, 0.1, 3], 16: [0.06, 0.6, 2, 1, 0.12, 3], 17: [0.07, 0.6, 2, 1, 0.12, 4], 18: [0.07, 0.6, 2, 1, 0.12, 4],
  19: [0.06, 0.3, 1, 2, 0.08, 2], 20: [0.05, 0.5, 1, 1, 0.06, 2], 21: [0.06, 0.5, 1, 1, 0.1, 3], 22: [0.06, 0.4, 1, 1, 0.06, 2],
  23: [0.05, 0.5, 1, 1, 0.06, 2], 24: [0.06, 0.5, 1, 1, 0.1, 3], 25: [0.07, 0.7, 2, 1, 0.08, 2], 26: [0.07, 0.6, 2, 1, 0.12, 4],
  27: [0.07, 0.2, 1, 3, 0.08, 2], 28: [0.06, 0.6, 2, 1, 0.1, 3], 29: [0.07, 0.6, 3, 1, 0.12, 4], 30: [0.07, 0.6, 2, 1, 0.1, 3],
  31: [0.08, 0.6, 3, 1, 0.12, 4], 32: [0.06, 0.4, 1, 2, 0.14, 5], 33: [0.09, 0.5, 2, 1, 0.1, 3], 34: [0.08, 0.6, 3, 1, 0.14, 4],
  35: [0.08, 0.6, 3, 1, 0.14, 5], 36: [0.09, 0.6, 2, 1, 0.15, 5],
};
DEFS.forEach((d, idx) => {
  const id = idx + 1;
  const q = { ...base, ...d.p };
  d.p = { ...d.p, height: q.height + 2, mMin: q.mMin + 0.55, mMax: q.mMax + 0.65, clear: q.clear + 0.3 };
  const b = BLOCKS[id];
  if (b) { d.p.block = Math.max(q.block, b[0]); d.need = { ...d.need, block: Math.max(d.need?.block ?? 0, b[1]) }; }
  const n = NEW[id];
  // 1.1: one reverse ring per former pair (the table counted rings, two per pair).
  if (n) { Object.assign(d.p, { ring: n[0], revShare: n[1], mine: n[4] }); d.need = { ...d.need, reverse: Math.ceil(n[2] / 2), boost: n[3], mine: n[5] }; }
  // 1.0.9 (owner picked red, gold, green and the warp pair):
  //   bonus (gold) from level 2, a checkpoint ring (green) half way from level 10,
  //   warp pairs from level 12 (two from 24), steep pairs (red) from 16 (two from 26).
  const bonus = id >= 2 ? (id >= 20 ? 2 : 1) : 0;
  const warps = id >= 55 && d.len >= 210 ? 3 : id >= 24 ? 2 : id >= 12 ? 1 : 0; // 1.1: three in the longest chapter 4 levels
  const steeps = id >= 26 ? 2 : id >= 16 ? 1 : 0;
  Object.assign(d.p, { bonus: bonus ? 0.07 : 0, warp: warps ? 0.08 : 0, steep: steeps ? 0.06 * steeps : 0 });
  // Warps and the checkpoint use up calm stretches, so reverse / boost rings get more chances there.
  if (warps && d.p.ring) d.p.ring *= 1.7;
  // Short zigzags (levels 33–36): rings may sit closer to a turn.
  if (id >= 33 && (q.segMax ?? 9) < 2.5) d.p.ringEdge = 0.45;
  d.cp = id >= 10;
  d.need = { ...d.need, bonus, warp: warps, steep: steeps, checkpoint: !d.cp ? 0 : id >= 55 && d.len >= 200 ? 2 : 1 };
});

/** 3 s of flight from the spawn with the button never pressed / held all along. */
function survives3s(w: GridWorld, held: boolean) {
  const s = newShip(w.startX, w.startY);
  for (let k = 0; k < 3 * 240 && !s.crashed && !s.finished; k++) stepShip(w, s, held);
  return !s.crashed;
}

function count(rows: string[], chars: string) {
  let n = 0;
  for (const r of rows) for (const c of r) if (chars.includes(c)) n++;
  return n;
}

mkdirSync('src/levels', { recursive: true });
const WHY: Record<string, number> = {};
DEFS.forEach((d, idx) => {
  const id = idx + 1;
  const p = { ...base, ...d.p };
  // ONLY=33,34 regenerates just those levels (the others keep their JSON).
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(String(id))) return;
  for (let seed = id * 10000 + 1; seed < id * 10000 + 8000; seed++) {
    const startX = 3, finishX = startX + d.len;
    // 1.0.11: the long chapter 4 levels (200+) get two checkpoint rings, at a third and two thirds.
    const cps = !d.cp ? undefined : id >= 55 && d.len >= 200 ? [startX + d.len / 3, startX + (d.len * 2) / 3] : [startX + d.len * 0.5];
    const b = new Builder(() => p, seed, { startX, floor: 4, finishX, safe: 20, checkpointAt: cps });
    const lvl = b.toLevel(id, d.name, finishX + 12);
    if (process.env.SEED === String(seed)) {
      const bb = b as any;
      console.log('runs', JSON.stringify(bb.steepRuns), 'skips', JSON.stringify(bb.skips));
      console.log('segs', bb.segs.filter((g: any) => g.x0 > 125 && g.x0 < 150).map((g: any) => `${g.x0}-${g.x1} ${g.kind} k${g.k} y${g.y0.toFixed(2)}>${g.y1.toFixed(2)}`).join(' | '));
      console.log('rings', bb.rg.flat().filter((g: any) => g.x > 120 && g.x < 160).map((g: any) => `${g.kind}@${g.x},${g.y}`).join(' '));
      const sol = lvl.solution!; console.log('toggles', sol.toggles.filter((t) => t > 125 && t < 150).join(','));
    }
    const w = new GridWorld(lvl);
    const s = replay(w, lvl.solution!);
    const why = (r: string) => { if (process.env.DBG === String(id)) WHY[r] = (WHY[r] ?? 0) + 1; };
    if (!s.finished) {
      why('replay');
      if (process.env.DBG === String(id) && (WHY.replay ?? 0) <= 3) {
        const near = (ch: string) => { const out: string[] = []; lvl.rows.forEach((r, ri) => { for (let i = Math.max(0, Math.floor(s.x) - 14); i <= Math.floor(s.x) + 2; i++) if (ch.includes(r[i])) out.push(`${r[i]}@${i},${lvl.height - 1 - ri}`); }); return out.join(' '); };
        console.log('REPLAY', seed, s.crashed, s.x.toFixed(3), s.y.toFixed(3), 'steep', s.steep, 'rev', s.rev, 'rings', near('RFSTW$KX'));
      }
      continue;
    }
    const have = { spike: count(lvl.rows, '^v<'), wheel: count(lvl.rows, 'O'), gear: count(lvl.rows, 'G'), ramp: count(lvl.rows, '/\\AB'), block: 0,
      mine: count(lvl.rows, 'M'), reverse: count(lvl.rows, 'R'), boost: count(lvl.rows, 'F'),
      steep: count(lvl.rows, 'T'), bonus: count(lvl.rows, '$'), warp: count(lvl.rows, 'W'), checkpoint: count(lvl.rows, 'K') };
    // Floating blocks: '#' with empty cells above and below inside the corridor.
    lvl.rows.forEach((r, ri) => { for (let i = 0; i < r.length; i++) if (r[i] === '#' && lvl.rows[ri - 1]?.[i] === '.' && lvl.rows[ri + 1]?.[i] === '.') have.block++; });
    // 1.0.9: after 3000 seeds, levels with short zigzags may go without the reverse / boost minimum.
    const relaxed = seed >= id * 10000 + 3000;
    const need = relaxed ? { ...d.need, reverse: 0, boost: 0, warp: Math.max(1, (d.need?.warp ?? 0) - 1) } : d.need;
    const miss = need ? Object.entries(need).filter(([k, v]) => have[k as keyof typeof have] < (v as number)).map(([k]) => k) : [];
    if (miss.length) { why(miss.join('+')); continue; }
    if (id <= 3 && have.spike + have.wheel + have.gear > 0) continue;
    // Every reverse ring is paired (controls are normal again before the finish), boost ends calm.
    // 1.0.9: steep rings in pairs (normal angle at the finish), every warp entry has its exit.
    if (have.warp !== count(lvl.rows, 'X')) continue;
    // 1.0.7 (owner: "in 3 seconds, should survive"): launched with no input, or held all along,
    // the ship lives through its first 3 seconds.
    if (!survives3s(w, false) || !survives3s(w, true)) { why('3s'); continue; }
    // 1.0.7: the start portal needs a real pocket: ≥ 1 unit above and below the spawn point.
    {
      const si = Math.floor(lvl.start[0]), sy = lvl.start[1];
      let j0 = Math.floor(sy), j1 = j0;
      while (j0 > 0 && w.tile(si, j0 - 1) === 0) j0--;
      while (j1 + 1 < lvl.height && w.tile(si, j1 + 1) === 0) j1++;
      if (Math.min(sy - j0, j1 + 1 - sy) < 1) continue;
    }
    if (id < 6 && have.ramp > 0 && false) continue;
    writeFileSync(`src/levels/level-${String(id).padStart(2, '0')}.json`, JSON.stringify(lvl, null, 1).replace(/\n\s+(-?[\d.]+,?)/g, ' $1').replace(/\[ ([\d. ,-]+)\n\s*\]/g, '[$1]'));
    console.log(`level ${id} "${d.name}" seed ${seed}: ${d.len} units, toggles ${lvl.solution!.toggles.length}, spikes ${have.spike}, wheels ${have.wheel}, gears ${have.gear}, ramps ${have.ramp}, blocks ${have.block}, mines ${have.mine}, ${relaxed ? '(relaxed) ' : ''}rings R${have.reverse}/F${have.boost}/T${have.steep}/$${have.bonus}/K${have.checkpoint}/W${have.warp}`);
    return;
  }
  throw new Error(`level ${id}: no seed passed ${JSON.stringify(WHY)}`);
});
