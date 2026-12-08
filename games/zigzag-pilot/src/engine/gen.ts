/**
 * Our own level generator, used offline for the 18 Classic JSON tilemaps (tools/gen-levels.ts)
 * and live for Endless. Path first:
 *   1. Plan a zigzag path of 45° segments, floor/ceiling slides and ramp rides, with the input
 *      for each piece (held / released).
 *   2. Carve the corridor around it: floors and ceilings from blocks and 45° ramps, at least the
 *      chosen clearance away from the path (touching only where the path slides or rides).
 *   3. Place hazards only where they keep the chosen clearance from the path.
 * So every level and every Endless chunk has a known way through; tests replay it in the engine.
 */
import { BOOST_S, HIT_R, REVERSE_S, SPIKE_VIS, STEEP, STEEP_S, effectLen } from './constants';
import { type Pt, circleHitsDiamond, diamond, polysOverlap } from './geom';
import { type Hazard, type LevelData, type Ring, type RingKind, Tile, WARP_OUT_Y, type World, makeHazard, ringChar } from './world';

export interface GenParams {
  /** Rows in the world. */
  height: number;
  /** Diagonal segment length range (units, multiples of 0.5). */
  segMin: number; segMax: number;
  /** Clearance between the hitbox and floor/ceiling where the path does not touch. */
  mMin: number; mMax: number;
  /** Chance to slide after landing, share of slides on the ceiling, slide length range. */
  slide: number; ceilShare: number; slideMin: number; slideMax: number;
  /** Chance that a slide is followed by a ramp ride. */
  ride: number;
  /** Placement chances per column. */
  spike: number; wheel: number; gear: number; block: number; wallSpike: number;
  /** Clearance between hazards and the path's hitbox. */
  clear: number;
  /** 1.0.7: neon mine chance per column; ring chance per column and the share that are reverse rings. */
  mine?: number; ring?: number; revShare?: number;
  /** 1.0.9: chance per path decision to start a steep section; bonus ring and warp chances per column. */
  steep?: number; bonus?: number; warp?: number;
  /** 1.0.9: least distance in x between a ring and a turn (default 0.7; less for short zigzags). */
  ringEdge?: number;
}

type SegKind = 'up' | 'down' | 'floor' | 'ceil' | 'rideFU' | 'rideFD' | 'rideCU' | 'rideCD';
interface Seg { x0: number; y0: number; x1: number; y1: number; kind: SegKind; held: boolean; mF: number; mC: number; /** 1.0.9: |dy/dx| (2 while steep). */ k: number }

const R = HIT_R;
const frac = (v: number) => v - Math.floor(v);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
/** On the floor lattice (a slide on an integer floor). */
const onF = (y: number) => near(frac(y - R + 1e-7), 0) || near(frac(y - R), 0);
/** On the ceiling lattice. */
const onC = (y: number) => near(frac(y + R + 1e-7), 0) || near(frac(y + R), 0);

/** Small seeded random generator (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Columns either side used to smooth floors and ceilings (1.0.7). */
const SMOOTH = 2;

/** Builds a world incrementally: path, corridor, hazards. Implements World for Endless. */
export class Builder implements World {
  readonly height: number;
  /** Where the ship appears (1.0.6: lifted into the middle of the start pocket, see lift()). */
  startX: number;
  startY: number;
  finishX: number;
  /** The start point the path was planned from, before lift(). */
  private planX: number;
  segs: Seg[] = [];
  /** Built columns: tiles per column (index j), hazards per column. */
  cols: Uint8Array[] = [];
  hz: Hazard[][] = [];
  /** 1.0.7 rings per column, and the ring state along the planned path. */
  rg: Ring[][] = [];
  private revOn = false; private revAt = 0; private boostOn = false; private boostAt = 0; private lastRing = -99;
  /** 1.0.9: rings decided while planning the path (steep pairs, warp exits), by column. */
  private planned = new Map<number, Ring[]>();
  /** 1.0.9: x of every ring so far (spacing), steep sections and warp-skipped stretches [x0, x1]. */
  private ringXs: number[] = [];
  private steepRuns: [number, number][] = [];
  private skips: [number, number][] = [];
  private steepLeft = 0; private lastSteep = -99; private lastWarp = -99;
  /** Checkpoint ring positions still to place (1.0.11: a list; the long chapter 4 levels have two). */
  private cpXs: number[] = []; private cpDone = false;
  /** Floor and ceiling surfaces per column: [type, level]. */
  floorS: { t: 'flat' | 'up' | 'down'; f: number }[] = [];
  ceilS: { t: 'flat' | 'up' | 'down'; c: number }[] = [];
  /** Per column, per shape: the highest floor level / lowest ceiling level that clears the path. */
  private rawF: { flat: number; up: number; down: number }[] = [];
  private rawC: { flat: number; up: number; down: number }[] = [];
  private finDone = 0;
  /** Units after the planned start with no hazards (1.0.7: levels keep the first 3 s clear). */
  private safe = 4;
  /** The per-column best shape (1.0.6 surfaces) and whether the path touches that surface there. */
  private origF: { t: 'flat' | 'up' | 'down'; f: number; lock: boolean }[] = [];
  private origC: { t: 'flat' | 'up' | 'down'; c: number; lock: boolean }[] = [];
  private px: number; private py: number; private dir: 1 | -1 = 1;
  private justSlid = false;
  private surfDone = 0; private tileDone = 0; private hzDone = 0;
  private rand: () => number;

  constructor(public paramsAt: (x: number) => GenParams, seed: number, opts: { startX?: number; floor?: number; finishX?: number; safe?: number; checkpointAt?: number | number[] } = {}) {
    const p = paramsAt(0);
    this.height = p.height;
    this.rand = rng(seed);
    this.startX = opts.startX ?? 3;
    this.startY = (opts.floor ?? 4) + R;
    this.finishX = opts.finishX ?? Infinity;
    this.px = this.startX; this.py = this.startY;
    this.planX = this.startX;
    this.safe = opts.safe ?? 4;
    const cp = opts.checkpointAt;
    this.cpXs = cp === undefined ? [] : Array.isArray(cp) ? [...cp].sort((a, b) => a - b) : [cp];
    this.cpDone = !this.cpXs.length;
    // The start pocket: floor under the start, 1.0.6 with room above it for the start portal.
    this.segs.push({ x0: 0, y0: this.startY, x1: this.startX, y1: this.startY, kind: 'floor', held: false, mF: 1.5, mC: 3.2, k: 1 });
    this.lift();
  }

  /**
   * 1.0.6 (owner: "the pilot should appear at the portal's midpoint"): the ship appears in the
   * middle of the start pocket, where the start portal is centred, and the reference path first
   * glides down 45° into the planned start point (see solution()).
   */
  private lift() {
    this.ensure(Math.ceil(this.startX) + 2);
    const x0 = this.startX, y0 = this.startY;
    const empty = (x: number, y: number) => this.tile(Math.floor(x), Math.floor(y)) === Tile.Empty;
    let best = { h: 0, score: Infinity };
    // Candidate spawns along the 45° line up-left of the planned start: the line down to the
    // start must be open, the spawn needs ≥ 1 unit of room above and below, and the one nearest
    // the middle of its pocket wins.
    for (let h = 0; h <= x0 - 0.75 + 1e-9; h += 0.25) {
      let open = true;
      for (let t = 0; t <= h && open; t += 0.125) open = empty(x0 - h + t, y0 + h - t) && empty(x0 - h + t, y0 + h - t + R) && empty(x0 - h + t, y0 + h - t - R);
      if (!open) break;
      const i = Math.floor(x0 - h), y = y0 + h;
      let j0 = Math.floor(y), j1 = j0;
      while (j0 - 1 >= 0 && this.tile(i, j0 - 1) === Tile.Empty) j0--;
      while (j1 + 1 < this.height && this.tile(i, j1 + 1) === Tile.Empty) j1++;
      const room = Math.min(y - j0, j1 + 1 - y);
      const score = Math.abs(y - (j0 + j1 + 1) / 2) + (room < 1 ? 100 : 0);
      if (score < best.score - 1e-9) best = { h, score };
    }
    this.startX = x0 - best.h;
    this.startY = y0 + best.h;
  }

  // ---------- 1. path ----------
  private pick(min: number, max: number) {
    const n = Math.round((max - min) / 0.5);
    return min + 0.5 * Math.floor(this.rand() * (n + 1));
  }
  private push(kind: SegKind, len: number, held: boolean, dy: -1 | 0 | 1, m: number, k = 1) {
    // Now and then leave extra room above or below the path for a wheel, gear or block.
    const p = this.paramsAt(this.px);
    const room = Math.min(0.6, (p.wheel + p.gear + p.block) * 1.6);
    const big = 2.0 + p.clear;
    const r = this.rand();
    const mF = r < room / 2 ? Math.max(m, big) : m, mC = r > 1 - room / 2 ? Math.max(m, big) : m;
    const s: Seg = { x0: this.px, y0: this.py, x1: this.px + len, y1: this.py + dy * len * k, kind, held, mF, mC, k };
    this.segs.push(s);
    this.px = s.x1; this.py = s.y1;
  }

  /** Plans the path until it reaches x. */
  planTo(x: number) {
    while (this.px < x) {
      const p = this.paramsAt(this.px);
      const yLo = 2 + R, yHi = this.height - 2 - R;
      const m = p.mMin + (p.mMax - p.mMin) * this.rand();
      if (this.steepLeft > 0) { this.planSteep(p, m); continue; }
      if (this.startSteep(p, m)) continue;
      const slide = !this.justSlid && this.rand() < p.slide;
      const onCeil = this.rand() < p.ceilShare;
      if (this.dir === 1) {
        // Fly up. To slide on the ceiling afterwards the end must be on the ceiling lattice.
        const room = yHi - this.py;
        let len = Math.min(this.pick(p.segMin, p.segMax), Math.floor(room * 2) / 2);
        const wantCeil = slide && onCeil;
        if (wantCeil && !onC(this.py + len)) len = len - 0.5 >= 0.5 ? len - 0.5 : len + 0.5;
        if (this.py + len > yHi + 1e-9) len -= 1;
        if (len < 0.5) { this.dir = -1; continue; }
        this.push('up', len, true, 1, m);
        this.justSlid = false;
        this.dir = wantCeil && onC(this.py) ? this.slideAndRide('ceil', p, m) : -1;
      } else {
        const room = this.py - yLo;
        let len = Math.min(this.pick(p.segMin, p.segMax), Math.floor(room * 2) / 2);
        const wantFloor = slide && !onCeil;
        if (wantFloor && !onF(this.py - len)) len = len - 0.5 >= 0.5 ? len - 0.5 : len + 0.5;
        if (this.py - len < yLo - 1e-9) len -= 1;
        if (len < 0.5) { this.dir = 1; continue; }
        this.push('down', len, false, -1, m);
        this.justSlid = false;
        this.dir = wantFloor && onF(this.py) ? this.slideAndRide('floor', p, m) : 1;
      }
    }
  }

  /** 1.0.9: a ring decided while planning, put into its column when the column is built. */
  private plan(kind: RingKind, x: number, y: number): Ring {
    const i = Math.floor(x), j = Math.floor(y);
    const g: Ring = { kind, i, j, x: i + 0.5, y: j + 0.5, id: i * 64 + j };
    if (i < this.tileDone) this.rg[i].push(g); // column already built
    else { if (!this.planned.has(i)) this.planned.set(i, []); this.planned.get(i)!.push(g); }
    this.ringXs.push(g.x);
    return g;
  }
  private ringNear(x: number, d: number) { return this.ringXs.some((r) => Math.abs(r - x) < d); }
  private inRuns(x: number, pad: number) {
    return this.steepRuns.some(([a, b]) => x > a - pad && x < b + pad) || this.skips.some(([a, b]) => x > a - pad && x < b + pad);
  }

  /**
   * 1.0.9 steep section (red rings): a normal diagonal ends on a column centre at the entry ring,
   * the path goes on in the same direction at STEEP per unit (no slides) for 8–12 units of x, and
   * the exit ring sits where the last steep piece hands over to a normal piece in the same direction.
   */
  private startSteep(p: GenParams, m: number): boolean {
    if (!(p.steep ?? 0) || this.px < this.planX + this.safe + 6 || this.px > this.finishX - 30 || this.px - this.lastSteep < 14) return false;
    if (this.justSlid || this.rand() >= p.steep!) return false;
    const yLo = 2 + R, yHi = this.height - 2 - R, d = this.dir;
    // The entry ring sits on a column centre 1.5–2.5 ahead (paths are not always on a 0.5 grid).
    const L1 = Math.ceil(this.px + 1 - 1e-9) + 0.5 - this.px;
    const room = d === 1 ? yHi - this.py : this.py - yLo;
    if (room < L1 + 2 * STEEP || this.ringNear(this.px + L1, 4) || this.inRuns(this.px + L1, 4)) return false;
    this.push(d === 1 ? 'up' : 'down', L1, d === 1, d, m);
    const g = this.plan('steep', this.px, this.py);
    // 1.1: one ring, a fixed stretch (STEEP_S seconds), then normal again where the time runs out.
    this.steepRuns.push([g.x, g.x + effectLen(STEEP_S)]);
    this.steepLeft = effectLen(STEEP_S);
    this.justSlid = false;
    return true;
  }
  private planSteep(p: GenParams, m: number) {
    const yLo = 2 + R, yHi = this.height - 2 - R, d = this.dir;
    const room = d === 1 ? yHi - this.py : this.py - yLo;
    const maxLen = Math.floor((room / STEEP) * 2) / 2;
    const len = Math.min(this.pick(1, 2), maxLen, this.steepLeft);
    if (len < 0.5 - 1e-9) { this.dir = -d as 1 | -1; return; }
    this.push(d === 1 ? 'up' : 'down', len, d === 1, d, m, STEEP);
    this.steepLeft -= len;
    if (this.steepLeft <= 1e-9) { this.steepLeft = 0; this.lastSteep = this.px; return; } // time's up: normal from here
    this.dir = -d as 1 | -1;
  }

  /** Slides on the floor or ceiling, maybe rides a ramp after; returns the next direction. */
  private slideAndRide(where: 'floor' | 'ceil', p: GenParams, m: number): 1 | -1 {
    const yLo = 2 + R, yHi = this.height - 2 - R;
    let len = this.pick(p.slideMin, p.slideMax);
    const ride = this.rand() < p.ride;
    // Ramps are whole tiles: a ride starts at an integer x.
    if (ride && !near(frac(this.px + len), 0)) len += 0.5;
    this.push(where, len, where === 'ceil', 0, m);
    this.justSlid = true;
    const after: 1 | -1 = where === 'floor' ? 1 : -1;
    if (!ride) return after;
    const n = 1 + Math.floor(this.rand() * 3);
    const up = this.rand() < 0.5;
    if (up && this.py + n <= yHi) { this.push(where === 'floor' ? 'rideFU' : 'rideCU', n, true, 1, m); this.justSlid = false; return 1; }
    if (!up && this.py - n >= yLo) { this.push(where === 'floor' ? 'rideFD' : 'rideCD', n, false, -1, m); this.justSlid = false; return -1; }
    return after;
  }

  /** Path y at x (the segment list is sorted and contiguous). */
  private segAt(x: number): Seg {
    let lo = 0, hi = this.segs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.segs[mid].x0 <= x) lo = mid; else hi = mid - 1;
    }
    return this.segs[lo];
  }
  pathY(x: number): number {
    const s = this.segAt(x);
    const t = s.x1 > s.x0 ? Math.min(1, Math.max(0, (x - s.x0) / (s.x1 - s.x0))) : 0;
    return s.y0 + (s.y1 - s.y0) * t;
  }
  /** Distance in x from x to the nearest piece of path touching the floor (or ceiling). */
  private touchDist(x: number, floor: boolean): number {
    let best = Infinity;
    const s0 = this.segs.indexOf(this.segAt(x));
    for (let k = Math.max(0, s0 - 6); k < Math.min(this.segs.length, s0 + 7); k++) {
      const s = this.segs[k];
      const touches = floor ? s.kind === 'floor' || s.kind === 'rideFU' || s.kind === 'rideFD'
        : s.kind === 'ceil' || s.kind === 'rideCU' || s.kind === 'rideCD';
      if (!touches) continue;
      const d = x < s.x0 ? s.x0 - x : x > s.x1 ? x - s.x1 : 0;
      if (d < best) best = d;
    }
    return best;
  }

  // ---------- 2. corridor ----------
  private surfaces(i: number) {
    const N = 20;
    let bestF = { t: 'flat' as 'flat' | 'up' | 'down', f: -99, avg: -Infinity };
    let bestC = { t: 'flat' as 'flat' | 'up' | 'down', c: 99, avg: Infinity };
    const shapes: ['flat' | 'up' | 'down', (t: number) => number][] = [['flat', () => 0], ['up', (t) => t], ['down', (t) => 1 - t]];
    const g: number[] = [], h: number[] = [];
    const rawF = { flat: 0, up: 0, down: 0 }, rawC = { flat: 0, up: 0, down: 0 };
    let lockF = false, lockC = false;
    for (let k = 0; k <= N; k++) {
      const x = i + k / N, y = this.pathY(x), s = this.segAt(x);
      // The path slides on or rides this floor / ceiling here: keep its exact shape.
      if (this.touchDist(x, true) < s.mF) lockF = true;
      if (this.touchDist(x, false) < s.mC) lockC = true;
      g.push(y - R - Math.min(s.mF, this.touchDist(x, true)));
      h.push(y + R + Math.min(s.mC, this.touchDist(x, false)));
    }
    for (const [t, fn] of shapes) {
      let f = Infinity, c = -Infinity;
      for (let k = 0; k <= N; k++) { f = Math.min(f, g[k] - fn(k / N)); c = Math.max(c, h[k] - fn(k / N)); }
      const fi = Math.floor(f + 1e-6), ci = Math.ceil(c - 1e-6);
      const fa = fi + (t === 'flat' ? 0 : 0.5) + (t === 'flat' ? 1e-3 : 0); // flat wins ties
      const ca = ci + (t === 'flat' ? 0 : 0.5) - (t === 'flat' ? 1e-3 : 0);
      if (fa > bestF.avg) bestF = { t, f: fi, avg: fa };
      if (ca < bestC.avg) bestC = { t, c: ci, avg: ca };
      rawF[t] = fi; rawC[t] = ci;
    }
    this.rawF[i] = rawF;
    this.rawC[i] = rawC;
    this.origF[i] = { t: bestF.t, f: Math.max(1, bestF.f), lock: lockF };
    this.origC[i] = { t: bestC.t, c: Math.min(this.height - 2, bestC.c), lock: lockC };
  }

  /**
   * 1.0.7 smoother walls (owner: "the floor and ceil are messy"). The floor level of a column is the
   * lowest of the highest flat floors that fit within ±SMOOTH columns (the ceiling likewise the
   * highest of the lowest), so floors and ceilings follow the path's envelope instead of every
   * zigzag. That only ever adds room. Ramps then join neighbouring levels where they still clear
   * the path; otherwise the column stays flat (a straight step).
   */
  private finalize(i: number) {
    const lvF = (k: number) => this.rawF[Math.max(0, k)].flat;
    const lvC = (k: number) => this.rawC[Math.max(0, k)].flat;
    const F = (k: number) => { let v = Infinity; for (let d = -SMOOTH; d <= SMOOTH; d++) v = Math.min(v, lvF(k + d)); return Math.max(1, v); };
    const C = (k: number) => { let v = -Infinity; for (let d = -SMOOTH; d <= SMOOTH; d++) v = Math.max(v, lvC(k + d)); return Math.min(this.height - 2, v); };
    const f = F(i), fl = F(i - 1), fr = F(i + 1);
    const rf = this.rawF[i];
    let fs: { t: 'flat' | 'up' | 'down'; f: number } = { t: 'flat', f };
    if (fr > f && fl <= f && rf.up >= f) fs = { t: 'up', f };
    else if (fl > f && fr <= f && rf.down >= f) fs = { t: 'down', f };
    const c = C(i), cl = C(i - 1), cr = C(i + 1);
    const rc = this.rawC[i];
    let cs: { t: 'flat' | 'up' | 'down'; c: number } = { t: 'flat', c };
    if (cr < c && cl >= c && c - 1 >= rc.down) cs = { t: 'down', c: c - 1 };
    else if (cl < c && cr >= c && c - 1 >= rc.up) cs = { t: 'up', c: c - 1 };
    // Where the path touches a surface, that surface keeps the shape the path was planned on.
    const oF = this.origF[i], oC = this.origC[i];
    this.floorS[i] = oF.lock ? { t: oF.t, f: oF.f } : fs;
    this.ceilS[i] = oC.lock ? { t: oC.t, c: oC.c } : cs;
  }

  private fillColumn(i: number) {
    const H = this.height;
    const col = new Uint8Array(H);
    const fs = this.floorS[i], cs = this.ceilS[i];
    const fl = (k: number) => this.floorS[k]?.f ?? fs.f;
    const ch = (k: number) => this.ceilS[k] ? this.ceilS[k].c + (this.ceilS[k].t === 'flat' ? 0 : 1) : cs.c;
    const bandLo = Math.max(0, Math.min(fl(i - 1), fs.f, fl(i + 1)) - 2);
    for (let j = bandLo; j < fs.f; j++) col[j] = Tile.Block;
    if (fs.t !== 'flat') col[fs.f] = fs.t === 'up' ? Tile.RampLR : Tile.RampLL;
    const top = cs.c + (cs.t === 'flat' ? 0 : 1);
    const bandHi = Math.min(H - 1, Math.max(ch(i - 1), top, ch(i + 1)) + 2);
    if (cs.t !== 'flat') col[cs.c] = cs.t === 'up' ? Tile.RampUL : Tile.RampUR;
    for (let j = top; j <= bandHi; j++) col[j] = Tile.Block;
    this.cols[i] = col;
    this.hz[i] = [];
    this.rg[i] = [...(this.planned.get(i) ?? [])];
  }

  // ---------- 3. hazards ----------
  /** Whether a shape keeps `clear` from the path's hitbox around column i. */
  private clearOf(test: (x: number, y: number, r: number) => boolean, i: number, clear: number): boolean {
    for (let x = Math.max(0, i - 2.5); x <= i + 3.5; x += 0.05) if (test(x, this.pathY(x), R + clear)) return false;
    return true;
  }
  private polyClear(poly: Pt[], i: number, clear: number) {
    return this.clearOf((x, y, r) => polysOverlap(diamond(x, y, r), poly), i, clear);
  }
  private tryPlace(i: number, j: number, c: string, clear: number): boolean {
    if (j < 0 || j >= this.height || this.cols[i][j] !== Tile.Empty) return false;
    if (this.hz[i].some((h) => h.j === j)) return false;
    const hzd = makeHazard(c, i, j)!;
    let ok: boolean;
    if (hzd.kind === 'spike') {
      const { halfBase: hb, height: hh } = SPIKE_VIS;
      const p = hzd.dir === 'up' ? [{ x: i + 0.5 - hb, y: j }, { x: i + 0.5 + hb, y: j }, { x: i + 0.5, y: j + hh }]
        : hzd.dir === 'down' ? [{ x: i + 0.5 + hb, y: j + 1 }, { x: i + 0.5 - hb, y: j + 1 }, { x: i + 0.5, y: j + 1 - hh }]
          : [{ x: i + 1, y: j + 0.5 - hb }, { x: i + 1, y: j + 0.5 + hb }, { x: i + 1 - hh, y: j + 0.5 }];
      ok = this.polyClear(p, i, clear);
    } else {
      const vr = hzd.kind === 'wheel' ? 0.8 : hzd.kind === 'mine' ? 0.55 : 0.78;
      ok = this.clearOf((x, y, r) => circleHitsDiamond(hzd.cx!, hzd.cy!, vr, x, y, r), i, clear);
    }
    if (ok) this.hz[i].push(hzd);
    return ok;
  }
  private tryBlock(i: number, j: number, clear: number): boolean {
    if (j < 1 || j >= this.height - 1 || this.cols[i][j] !== Tile.Empty || this.hz[i].length) return false;
    // Keep a free cell above and below so the block stands alone in the corridor.
    if (this.cols[i][j - 1] !== Tile.Empty || this.cols[i][j + 1] !== Tile.Empty) return false;
    const sq = [{ x: i, y: j }, { x: i + 1, y: j }, { x: i + 1, y: j + 1 }, { x: i, y: j + 1 }];
    if (!this.polyClear(sq, i, clear)) return false;
    this.cols[i][j] = Tile.Block;
    return true;
  }

  private hazards(i: number) {
    const p = this.paramsAt(i);
    if (i < this.planX + this.safe || i > this.finishX - 3) return;
    const r = this.rand;
    const fs = this.floorS[i], cs = this.ceilS[i];
    const run = 1 + Math.floor(r() * 3);
    if (fs.t === 'flat' && r() < p.spike) for (let k = 0; k < run && i + k < this.cols.length && this.floorS[i + k]?.t === 'flat' && this.floorS[i + k].f === fs.f; k++) this.tryPlace(i + k, fs.f, '^', p.clear);
    if (cs.t === 'flat' && r() < p.spike) for (let k = 0; k < run && i + k < this.cols.length && this.ceilS[i + k]?.t === 'flat' && this.ceilS[i + k].c === cs.c; k++) this.tryPlace(i + k, cs.c - 1, 'v', p.clear);
    if (r() < p.wheel) {
      const o = r();
      if (o < 0.4) this.tryPlace(i, fs.f, 'O', p.clear);
      else if (o < 0.8) this.tryPlace(i, cs.c - 1, 'O', p.clear);
      else this.tryPlace(i, Math.floor((fs.f + cs.c) / 2), 'O', p.clear);
    }
    if (r() < p.gear) {
      const o = r();
      if (o < 0.5) this.tryPlace(i, Math.floor((fs.f + cs.c) / 2), 'G', p.clear);
      else if (o < 0.75) this.tryPlace(i, fs.f, 'G', p.clear);
      else this.tryPlace(i, cs.c - 1, 'G', p.clear);
    }
    if (r() < p.block) {
      const lo = fs.f + 1, hi = cs.c - 2;
      // 1.0.2: try every free height (from a random start) so blocks are found where there is room.
      const n = hi - lo + 1, k0 = Math.floor(r() * Math.max(1, n));
      for (let k = 0; k < n; k++) if (this.tryBlock(i, lo + ((k0 + k) % n), p.clear)) break;
    }
    // 1.0.7 neon mines: a free height in the corridor, kept clear of the path like wheels.
    if ((p.mine ?? 0) > 0 && r() < p.mine!) {
      const lo = fs.f + 1, hi = cs.c - 2, n = hi - lo + 1;
      if (n > 0) { const k0 = Math.floor(r() * n); for (let k = 0; k < n; k++) if (this.tryPlace(i, lo + ((k0 + k) % n), 'M', p.clear)) break; }
    }
    this.rings(i, p);
    // 1.0.9: a wall of neon mines across the middle of a warp-skipped stretch (the warp is the way on).
    for (const [a, b] of this.skips) {
      if (i !== Math.floor((a + b) / 2)) continue;
      for (let j = 0; j < this.height; j++) if (this.cols[i][j] === Tile.Empty && !this.hz[i].some((h) => h.j === j)) this.hz[i].push(makeHazard('M', i, j)!);
    }
    // Spikes on the face of a step up (the wall faces left, at x = i + 1).
    const nf = this.floorS[i + 1];
    if (nf && r() < p.wallSpike && nf.f > fs.f + (fs.t === 'up' ? 1 : 0)) {
      for (let j = fs.f + (fs.t === 'flat' ? 0 : 1); j < nf.f; j++) this.tryPlace(i, j, '<', p.clear);
    }
  }

  /**
   * 1.0.7 rings, on the planned path in the middle of a free diagonal (never near a turn), at least
   * 3 units apart. A reverse ring is followed by another within ~12 units (controls back to normal);
   * a boost ring by a calm ring within ~16.
   */
  private rings(i: number, p: GenParams) {
    const chance = p.ring ?? 0;
    const x = i + 0.5;
    // 1.1: timed effects end on their own a fixed distance after their ring.
    if (this.revOn && x >= this.revAt + effectLen(REVERSE_S)) this.revOn = false;
    if (this.boostOn && x >= this.boostAt + effectLen(BOOST_S)) this.boostOn = false;
    if (chance <= 0 && !p.bonus && !p.warp && this.cpDone) return;
    if (x - this.lastRing < 3 || this.ringNear(x, 3) || this.inRuns(x, 1.5)) return;
    const sg = this.segAt(x);
    const edge = p.ringEdge ?? 0.7;
    if ((sg.kind !== 'up' && sg.kind !== 'down') || sg.k !== 1 || x - sg.x0 < edge || sg.x1 - x < edge) return;
    const y = this.pathY(x), j = Math.floor(y);
    if (this.cols[i][j] !== Tile.Empty || this.hz[i].some((h) => h.j === j) || this.rg[i].length) return;
    let kind: RingKind | null = null;
    const calm = !this.revOn && !this.boostOn;
    if (calm && !this.cpDone && x >= this.cpXs[0]) { kind = 'checkpoint'; this.cpXs.shift(); this.cpDone = !this.cpXs.length; }
    else if (calm && x < this.finishX - 30 && x - this.lastWarp > 30 && (p.warp ?? 0) > 0 && this.rand() < p.warp! && this.warp(i, x, y)) return;
    else if (calm && x < this.finishX - effectLen(REVERSE_S) - 6 && this.rand() < chance) kind = this.rand() < (p.revShare ?? 0) ? 'reverse' : 'boost';
    else if (x < this.finishX - 4 && (p.bonus ?? 0) > 0 && this.rand() < p.bonus!) kind = 'bonus';
    if (!kind) return;
    if (kind === 'reverse') { this.revOn = true; this.revAt = x; }
    if (kind === 'boost') { this.boostOn = true; this.boostAt = x; }
    this.lastRing = x;
    this.ringXs.push(x);
    this.rg[i].push({ kind, i, j, x, y: j + 0.5, id: i * 64 + j });
  }

  /**
   * 1.0.9 warp pair: the entry ring here, the exit ring 10–16 units on, exactly on the planned path
   * (a normal diagonal, away from turns, where the path is at a cell's centre height). The stretch
   * between is skipped: no rings in it, and a wall of mines across its middle.
   */
  private warp(i: number, x: number, y: number): boolean {
    const gaps = [9, 10, 11, 12, 13, 14, 15, 16, 17];
    for (let k = gaps.length - 1; k > 0; k--) { const r = Math.floor(this.rand() * (k + 1)); [gaps[k], gaps[r]] = [gaps[r], gaps[k]]; }
    for (const gap of gaps) {
      const b = x + gap;
      if (b > this.finishX - 10) continue;
      this.planTo(b + 14);
      const sg = this.segAt(b), yb = this.pathY(b);
      const edge = this.paramsAt(b).ringEdge ?? 0.7;
      if ((sg.kind !== 'up' && sg.kind !== 'down') || sg.k !== 1 || b - sg.x0 < edge || sg.x1 - b < edge) continue;
      if (!near(frac(yb), WARP_OUT_Y)) continue;
      if (this.segs.some((s) => s.k !== 1 && s.x1 > x - 1 && s.x0 < b + 2)) continue;
      if (this.ringNear(b, 3) || this.inRuns(b, 3) || this.steepRuns.some(([a]) => a > x && a < b + 3)) continue;
      const ent: Ring = { kind: 'warpIn', i, j: Math.floor(y), x, y: Math.floor(y) + 0.5, id: i * 64 + Math.floor(y) };
      ent.to = this.plan('warpOut', b, yb);
      ent.to.y = yb;
      this.rg[i].push(ent);
      this.ringXs.push(x);
      this.lastRing = b;
      this.skips.push([x, b]);
      this.lastWarp = b;
      return true;
    }
    return false;
  }
  ringsIn(i0: number, i1: number, out: Ring[]): void {
    if (i1 >= this.hzDone) this.ensure(i1);
    for (let i = Math.max(0, i0); i <= i1; i++) for (const g of this.rg[i] ?? []) out.push(g);
  }

  /** Builds everything through column i. */
  ensure(i: number) {
    if (i < this.hzDone) return;
    const target = i + 1;
    this.planTo(target + 12);
    while (this.surfDone <= target + 1 + SMOOTH + 1) this.surfaces(this.surfDone++);
    while (this.finDone <= target + 1) this.finalize(this.finDone++);
    while (this.tileDone <= target) this.fillColumn(this.tileDone++);
    while (this.hzDone <= i && this.hzDone < this.tileDone - 1) this.hazards(this.hzDone++);
  }

  // ---------- World ----------
  tile(i: number, j: number): Tile {
    if (j < 0 || j >= this.height) return Tile.Block;
    if (i < 0) return Tile.Block;
    if (i >= this.hzDone) this.ensure(i);
    return this.cols[i][j] as Tile;
  }
  hazardsIn(i0: number, i1: number, out: Hazard[]): void {
    if (i1 >= this.hzDone) this.ensure(i1);
    for (let i = Math.max(0, i0); i <= i1; i++) for (const h of this.hz[i]) out.push(h);
  }

  /** The planned input: held at the start, then the x where it flips. */
  solution(): { held0: boolean; toggles: number[] } {
    const toggles: number[] = [];
    let held = true;
    for (const s of this.segs.slice(1)) {
      if (s.held !== held) { toggles.push(s.x0); held = s.held; }
    }
    // 1.0.7: after a reverse ring the input that keeps the planned direction flips, so the input
    // plan flips there too (rings are never at a turn, so no flip coincides).
    const rev: number[] = [];
    for (let i = 0; i < this.rg.length; i++) for (const g of this.rg[i] ?? []) if (g.kind === 'reverse') rev.push(g.x, g.x + effectLen(REVERSE_S)); // 1.1: flips back when it runs out
    const all = [...toggles, ...rev].sort((a, b) => a - b);
    // Lifted start: glide down (not held) to the planned start, then the planned path.
    if (this.startX < this.planX - 1e-9) return { held0: false, toggles: [this.planX, ...all] };
    return { held0: true, toggles: all };
  }

  /** Writes columns [0, width) as a JSON tilemap. */
  toLevel(id: number, name: string, width: number): LevelData {
    this.ensure(width + 2);
    const ch = ['.', '#', '/', '\\', 'A', 'B'];
    const hzc = (h: Hazard) => h.kind === 'spike' ? (h.dir === 'up' ? '^' : h.dir === 'down' ? 'v' : '<') : h.kind === 'wheel' ? 'O' : h.kind === 'mine' ? 'M' : 'G';
    const rows: string[] = [];
    for (let j = this.height - 1; j >= 0; j--) {
      let row = '';
      for (let i = 0; i < width; i++) {
        const hzd = this.hz[i].find((h) => h.j === j);
        const rgd = this.rg[i].find((g) => g.j === j);
        row += hzd ? hzc(hzd) : rgd ? ringChar(rgd.kind) : ch[this.cols[i][j]];
      }
      rows.push(row);
    }
    const sol = this.solution();
    sol.toggles = sol.toggles.filter((x) => x < width);
    return { id, name, height: this.height, start: [this.startX, this.startY], finishX: this.finishX, rows, solution: sol };
  }
}

/** Endless difficulty by distance: easy open corridors at first, denser and tighter later. */
export function endlessParams(x: number): GenParams {
  // A gentle, hazard-free opening for the first 40 m.
  if (x < 43) return { height: 18, segMin: 3, segMax: 5, mMin: 2.9, mMax: 3.6, slide: 0.2, ceilShare: 0.4, slideMin: 2, slideMax: 3, ride: 0, spike: 0, wheel: 0, gear: 0, block: 0, wallSpike: 0, clear: 1.8 };
  const d = Math.min(1, Math.max(0, x / 2400));
  const lerp = (a: number, b: number) => a + (b - a) * d;
  // 1.0.2: more room (margins +0.55 to +0.65, clearance +0.3) and static blocks from 250 m.
  return {
    height: 18,
    segMin: d < 0.5 ? 1.5 : 1, segMax: lerp(4.5, 2.5),
    mMin: lerp(1.85, 1.1), mMax: lerp(2.85, 1.65),
    slide: 0.3, ceilShare: 0.45, slideMin: 1, slideMax: 3, ride: 0.35,
    spike: lerp(0.18, 0.5), wheel: x > 150 ? lerp(0.04, 0.12) : 0, gear: x > 300 ? lerp(0.04, 0.12) : 0,
    block: x > 250 ? lerp(0.06, 0.2) : 0, wallSpike: x > 900 ? 0.3 : 0,
    clear: lerp(1.3, 0.75),
    // 1.0.7: neon mines from 200 m; boost rings from 120 m, reverse rings from 350 m.
    mine: x > 200 ? lerp(0.04, 0.12) : 0, ring: x > 120 ? lerp(0.03, 0.07) : 0, revShare: x > 350 ? 0.5 : 0,
    // 1.0.9: bonus rings from 50 m, warp pairs from 250 m, steep sections from 450 m (no checkpoints).
    bonus: x > 50 ? 0.03 : 0, warp: x > 250 ? 0.02 : 0, steep: x > 450 ? 0.04 : 0,
  };
}

/** A fresh Endless world. */
export function makeEndless(seed: number): Builder {
  return new Builder(endlessParams, seed, { startX: 3, floor: 6 });
}
