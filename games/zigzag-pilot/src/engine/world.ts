/**
 * The world: a tile grid (y up) plus hazards. Classic levels come from our JSON tilemaps
 * (C10); Endless builds the same structures on the fly (see gen.ts).
 *
 * Tile characters in a level's "rows" (top row first):
 *   .  empty            #  block (wall / floor / ceiling)
 *   /  ramp, solid lower-right (floor rising)     \  ramp, solid lower-left (floor falling)
 *   A  ramp, solid upper-left (ceiling rising)     B  ramp, solid upper-right (ceiling falling)
 *   ^  spike on a floor (points up)   v  spike on a ceiling (points down)   <  spike on a wall (points left)
 *   O  thorn wheel (centred in the cell)           G  gear (centred in the cell)
 *   M  neon mine (1.0.7, centred in the cell)
 *   R  reverse ring   F  boost ring   S  calm ring   (1.0.7; centred in the cell, not solid)
 *   T  steep ring   $  bonus ring   K  checkpoint ring   W  warp entry   X  warp exit   (1.0.9)
 *   1.0.11: Reverse, Boost and Steep are single rings with a timer (no closing rings any more).
 *      The k-th W (left to right) leads to the k-th X. An exit is at height j + 0.25 in its cell (the
 *      planned path's heights are always at a quarter), so the ship comes out exactly on the path.
 */
import { EPS, GEAR_HIT_R, MINE_HIT_R, SPIKE_HIT, WHEEL_HIT_R } from './constants';
import { type Pt, diamond, polysOverlap, circleHitsDiamond } from './geom';

export const enum Tile { Empty = 0, Block = 1, RampLR = 2, RampLL = 3, RampUL = 4, RampUR = 5 }

export type HazardKind = 'spike' | 'wheel' | 'gear' | 'mine';

/**
 * 1.0.7 rings (owner: "circles, e.g. pass a reverse circle, then press goes down and release up").
 * Flying through one changes the ship: reverse flips the controls, boost speeds up, calm returns
 * to normal speed. Not solid; each ring works once per run.
 */
export type RingKind = 'reverse' | 'boost' | 'steep' | 'bonus' | 'checkpoint' | 'warpIn' | 'warpOut';
/**
 * 1.0.9 (owner picked red, gold, green and the warp pair): steep (red) switches the climb and dive
 * to about 63° until the next steep ring; bonus (gold) pays coins; checkpoint (green) is a free
 * continue point in Classic; a warp entry sends the ship to its exit ring further ahead.
 */
export interface Ring { kind: RingKind; i: number; j: number; x: number; y: number; id: number; to?: Ring }
const RING_OF: Record<string, RingKind> = { R: 'reverse', F: 'boost', T: 'steep', $: 'bonus', K: 'checkpoint', W: 'warpIn', X: 'warpOut' };
const CHAR_OF: Record<RingKind, string> = { reverse: 'R', boost: 'F', steep: 'T', bonus: '$', checkpoint: 'K', warpIn: 'W', warpOut: 'X' };
export const ringChar = (k: RingKind) => CHAR_OF[k];
export function makeRing(c: string, i: number, j: number): Ring | null {
  const k = RING_OF[c];
  return k ? { kind: k, i, j, x: i + 0.5, y: j + (k === 'warpOut' ? WARP_OUT_Y : 0.5), id: i * 64 + j } : null;
}
/** Height of a warp exit inside its cell. */
export const WARP_OUT_Y = 0.25;
/** Links the k-th warp entry to the k-th warp exit (both sorted by x). */
export function linkWarps(rings: Ring[]) {
  const ins = rings.filter((g) => g.kind === 'warpIn').sort((a, b) => a.x - b.x);
  const outs = rings.filter((g) => g.kind === 'warpOut').sort((a, b) => a.x - b.x);
  ins.forEach((g, k) => { if (outs[k]) g.to = outs[k]; });
}
export interface Hazard {
  kind: HazardKind;
  /** Cell the hazard sits in. */
  i: number; j: number;
  /** Spikes: which way the tip points. */
  dir?: 'up' | 'down' | 'left';
  /** Wheels and gears: centre and hit radius. */
  cx?: number; cy?: number; r?: number;
  /** Spikes: hit triangle. */
  poly?: Pt[];
}

export interface World {
  /** Rows in the grid; y outside [0, height] is solid. */
  readonly height: number;
  readonly startX: number;
  readonly startY: number;
  /** x of the finish gate; Infinity in Endless. */
  readonly finishX: number;
  tile(i: number, j: number): Tile;
  /** Adds every hazard whose cell column is in [i0, i1] to out. */
  hazardsIn(i0: number, i1: number, out: Hazard[]): void;
  /** 1.0.7: adds every ring whose cell column is in [i0, i1] to out. */
  ringsIn?(i0: number, i1: number, out: Ring[]): void;
}

export interface LevelData {
  id: number;
  name: string;
  height: number;
  start: [number, number];
  finishX: number;
  rows: string[];
  /** Reference path that clears the level: held state at the start, then the x where the input flips. */
  solution?: { held0: boolean; toggles: number[] };
}

const TILE_OF: Record<string, Tile> = { '#': Tile.Block, '/': Tile.RampLR, '\\': Tile.RampLL, 'A': Tile.RampUL, 'B': Tile.RampUR };

/** Builds the hazard for character c in cell (i, j), or null. */
export function makeHazard(c: string, i: number, j: number): Hazard | null {
  const { halfBase: hb, height: h } = SPIKE_HIT;
  switch (c) {
    case '^': return { kind: 'spike', dir: 'up', i, j, poly: [{ x: i + 0.5 - hb, y: j }, { x: i + 0.5 + hb, y: j }, { x: i + 0.5, y: j + h }] };
    case 'v': return { kind: 'spike', dir: 'down', i, j, poly: [{ x: i + 0.5 + hb, y: j + 1 }, { x: i + 0.5 - hb, y: j + 1 }, { x: i + 0.5, y: j + 1 - h }] };
    case '<': return { kind: 'spike', dir: 'left', i, j, poly: [{ x: i + 1, y: j + 0.5 - hb }, { x: i + 1, y: j + 0.5 + hb }, { x: i + 1 - h, y: j + 0.5 }] };
    case 'O': return { kind: 'wheel', i, j, cx: i + 0.5, cy: j + 0.5, r: WHEEL_HIT_R };
    case 'G': return { kind: 'gear', i, j, cx: i + 0.5, cy: j + 0.5, r: GEAR_HIT_R };
    case 'M': return { kind: 'mine', i, j, cx: i + 0.5, cy: j + 0.5, r: MINE_HIT_R };
  }
  return null;
}

/** Tile type of a level character (hazards and '.' are empty). */
export const tileOf = (c: string): Tile => TILE_OF[c] ?? Tile.Empty;

/** A world backed by a fixed grid (Classic levels, tests). */
export class GridWorld implements World {
  readonly height: number;
  readonly width: number;
  readonly startX: number;
  readonly startY: number;
  readonly finishX: number;
  private tiles: Uint8Array;
  private hz: Hazard[][];
  private rg: Ring[][];

  constructor(public readonly data: LevelData) {
    this.height = data.height;
    this.width = data.rows[0].length;
    this.startX = data.start[0];
    this.startY = data.start[1];
    this.finishX = data.finishX;
    this.tiles = new Uint8Array(this.width * this.height);
    this.hz = Array.from({ length: this.width }, () => []);
    this.rg = Array.from({ length: this.width }, () => []);
    data.rows.forEach((row, r) => {
      const j = this.height - 1 - r;
      for (let i = 0; i < row.length; i++) {
        const c = row[i];
        this.tiles[j * this.width + i] = tileOf(c);
        const h = makeHazard(c, i, j);
        if (h) this.hz[i].push(h);
        const g = makeRing(c, i, j);
        if (g) this.rg[i].push(g);
      }
    });
    linkWarps(this.rg.flat());
  }

  tile(i: number, j: number): Tile {
    if (j < 0 || j >= this.height) return Tile.Block;
    if (i < 0 || i >= this.width) return i < 0 ? Tile.Block : Tile.Empty;
    return this.tiles[j * this.width + i] as Tile;
  }

  hazardsIn(i0: number, i1: number, out: Hazard[]): void {
    for (let i = Math.max(0, i0); i <= Math.min(this.width - 1, i1); i++) for (const h of this.hz[i]) out.push(h);
  }

  ringsIn(i0: number, i1: number, out: Ring[]): void {
    for (let i = Math.max(0, i0); i <= Math.min(this.width - 1, i1); i++) for (const g of this.rg[i]) out.push(g);
  }

  /** All hazards, for drawing. */
  allHazards(): Hazard[] { return this.hz.flat(); }
}

/** Polygon of a solid tile shape, or null for empty. */
export function tilePoly(t: Tile, i: number, j: number): Pt[] | null {
  switch (t) {
    case Tile.Block: return [{ x: i, y: j }, { x: i + 1, y: j }, { x: i + 1, y: j + 1 }, { x: i, y: j + 1 }];
    case Tile.RampLR: return [{ x: i, y: j }, { x: i + 1, y: j }, { x: i + 1, y: j + 1 }];
    case Tile.RampLL: return [{ x: i, y: j }, { x: i + 1, y: j }, { x: i, y: j + 1 }];
    case Tile.RampUL: return [{ x: i, y: j }, { x: i + 1, y: j + 1 }, { x: i, y: j + 1 }];
    case Tile.RampUR: return [{ x: i + 1, y: j }, { x: i + 1, y: j + 1 }, { x: i, y: j + 1 }];
  }
  return null;
}

/** Whether a diamond of radius r at (x, y) overlaps any solid tile. */
export function hitsSolid(w: World, x: number, y: number, r: number): boolean {
  const rr = r - EPS;
  const i0 = Math.floor(x - rr), i1 = Math.floor(x + rr), j0 = Math.floor(y - rr), j1 = Math.floor(y + rr);
  let d: Pt[] | null = null;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const t = w.tile(i, j);
      if (t === Tile.Empty) continue;
      d ??= diamond(x, y, rr);
      if (polysOverlap(d, tilePoly(t, i, j)!)) return true;
    }
  }
  return false;
}

const scratch: Hazard[] = [];
/** The hazard a diamond of radius r at (x, y) touches, or null. */
export function hitHazard(w: World, x: number, y: number, r: number): Hazard | null {
  scratch.length = 0;
  w.hazardsIn(Math.floor(x) - 2, Math.floor(x) + 2, scratch);
  let d: Pt[] | null = null;
  for (const h of scratch) {
    if (h.kind === 'spike') {
      d ??= diamond(x, y, r);
      if (polysOverlap(d, h.poly!)) return h;
    } else if (circleHitsDiamond(h.cx!, h.cy!, h.r!, x, y, r)) return h;
  }
  return null;
}
