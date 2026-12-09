/**
 * Destructible voxel world on one fine grid: ground and wall cells are both 0.5 units, so a shot
 * carves a round crater instead of knocking out whole 1-unit blocks.
 * The road runs along +z: the player starts near z = 0 and the enemy at z = distance.
 */
import { Rng } from "./rng";

export const HALF_WIDTH = 8; // road from x = -8 to +8
export const BASE_TOP = 3; // flat ground level (units)
export const MAX_H = 14; // grid height in units
export const Z_BEFORE = 14; // ground behind the player
export const Z_AFTER = 14; // ground behind the enemy
/** Size of one ground or wall cell (units). */
export const CELL = 0.5;
const PER = 1 / CELL; // cells per unit
/** Removed cells kept for the renderer's debris (oldest dropped past this). */
const REMOVED_CAP = 4000;

/** Cell materials. 0 = empty. */
export const enum Mat {
  Empty = 0,
  Dirt = 1,
  Top = 2,
  Rock = 3,
  Brick = 4,
  BrickDark = 5,
  /** Steel band of a reinforced (tier 3) wall. */
  Steel = 6,
}

/** Wall build quality: 1 brick, 2 stone, 3 reinforced. A wall cell takes tier + 1 hits (wallHp). */
export type WallTier = 1 | 2 | 3;

export interface WallSpec {
  /** Centre across the road. */
  x: number;
  /** Centre along the road. */
  z: number;
  /** Size across (x), along (z) and up, in units (multiples of 0.5). */
  w: number;
  d: number;
  h: number;
}

export interface TerrainSpec {
  distance: number;
  /** Plateau heights above BASE_TOP, whole units. */
  playerRise: number;
  enemyRise: number;
  /** Extra mounds between the tanks: centre z (as a fraction 0..1 of the distance) and height. */
  mounds: { at: number; h: number; len: number }[];
  walls: WallSpec[];
  /** Wall quality (default 1: every hit in the crater removes the cell). */
  wallTier?: WallTier;
}

export class Terrain {
  readonly nx = HALF_WIDTH * 2 * PER;
  readonly nz: number;
  readonly ny = MAX_H * PER;
  readonly zMin = -Z_BEFORE;
  readonly cells: Uint8Array;
  readonly wcells: Uint8Array;
  /** Hits left per wall cell (0 where there is no wall). */
  readonly whp: Uint8Array;
  readonly wallTier: WallTier;
  /** Hits a fresh wall cell takes: 2 brick, 3 stone, 4 reinforced. */
  readonly wallHp: number;
  /** Bumped every time cells change, so the renderer knows when to rebuild. */
  version = 0;
  wallVersion = 0;
  /** Cells changed since the renderer last looked, as a z-cell range (inclusive); empty when k0 > k1. */
  dirtyK0 = Number.MAX_SAFE_INTEGER;
  dirtyK1 = -1;
  /** Cells removed since the renderer last looked: x, y, z (centre) and material, 4 numbers each. */
  readonly removed: number[] = [];

  constructor(readonly spec: TerrainSpec, seed: number) {
    this.nz = (Math.ceil(spec.distance) + Z_BEFORE + Z_AFTER) * PER;
    this.cells = new Uint8Array(this.nx * this.nz * this.ny);
    this.wcells = new Uint8Array(this.nx * this.nz * this.ny);
    this.whp = new Uint8Array(this.nx * this.nz * this.ny);
    this.wallTier = spec.wallTier ?? 1;
    this.wallHp = this.wallTier + 1;
    this.generate(seed);
  }

  private idx(i: number, j: number, k: number) {
    return (k * this.ny + j) * this.nx + i;
  }

  private generate(seed: number) {
    const rng = new Rng(seed);
    const s = this.spec;
    const D = s.distance;
    const heights: number[] = [];
    for (let k = 0; k < this.nz; k++) {
      const z = this.zMin + (k + 0.5) * CELL;
      // Plateaus around each tank, a smooth ramp between (in half-unit steps).
      const t = Math.min(1, Math.max(0, (z - 7) / (D - 14)));
      const ease = t * t * (3 - 2 * t);
      let h = s.playerRise + (s.enemyRise - s.playerRise) * ease;
      for (const m of s.mounds) {
        const mz = m.at * D;
        const dz = Math.abs(z - mz) / m.len;
        if (dz < 1) h += m.h * (0.5 + 0.5 * Math.cos(dz * Math.PI));
      }
      heights.push(Math.round((BASE_TOP + h) * PER));
    }
    // Raised banks along both road edges: 1 unit wide, uneven in 1-unit runs.
    const bank: number[][] = [[], []];
    for (const side of [0, 1])
      for (let k = 0; k < this.nz; k += 2) {
        const b = 2 + (rng.next() < 0.3 ? 1 : 0) + (rng.next() < 0.15 ? 1 : 0);
        bank[side][k] = bank[side][k + 1] = b;
      }
    for (let k = 0; k < this.nz; k++) {
      for (let i = 0; i < this.nx; i++) {
        let edge = 0;
        if (i < 2) edge = bank[0][k];
        else if (i >= this.nx - 2) edge = bank[1][k];
        else if ((i < 4 || i >= this.nx - 4) && rng.next() < 0.1) edge = 1;
        const top = Math.min(this.ny - 1, heights[k] + edge);
        for (let j = 0; j < top; j++) {
          // Layers: grass on top, 2 units of dirt, rock below (bedrock row j = 0 never breaks).
          this.cells[this.idx(i, j, k)] = j === 0 ? Mat.Rock : j === top - 1 ? Mat.Top : j >= top - 1 - 4 ? Mat.Dirt : Mat.Rock;
        }
      }
    }
    for (const w of s.walls) this.addWall(w);
    this.dirtyK0 = 0;
    this.dirtyK1 = this.nz - 1;
  }

  /** Adds a wall standing on the ground under its centre. */
  addWall(w: WallSpec) {
    const base = this.groundAt(w.x, w.z) - CELL; // sink one cell so no gap shows
    const i0 = Math.round((w.x - w.w / 2 + HALF_WIDTH) * PER);
    const i1 = Math.round((w.x + w.w / 2 + HALF_WIDTH) * PER);
    const k0 = Math.round((w.z - w.d / 2 - this.zMin) * PER);
    const k1 = Math.round((w.z + w.d / 2 - this.zMin) * PER);
    const j0 = Math.round(base * PER);
    const j1 = Math.round((base + w.h + CELL) * PER);
    for (let k = Math.max(0, k0); k < Math.min(this.nz, k1); k++)
      for (let j = Math.max(0, j0); j < Math.min(this.ny, j1); j++)
        for (let i = Math.max(0, i0); i < Math.min(this.nx, i1); i++) {
          const n = this.idx(i, j, k);
          // Reinforced walls: a steel band every 2 units up and a steel cap on top.
          if (this.wallTier === 3 && (j === j1 - 1 || (j - j0) % 4 === 1)) this.wcells[n] = Mat.Steel;
          else if (this.wallTier === 2) {
            // Stone: bigger blocks (1 unit wide, 1 unit tall), offset every other course.
            const block = ((i + ((j >> 1) & 1)) >> 1) + (j >> 1) + k;
            this.wcells[n] = block % 3 === 0 ? Mat.BrickDark : Mat.Brick;
          } else {
            // Brick pattern: rows offset every other layer.
            const brick = ((i + (j & 2 ? 1 : 0)) >> 1) + j + k;
            this.wcells[n] = brick % 3 === 0 ? Mat.BrickDark : Mat.Brick;
          }
          this.whp[n] = this.wallHp;
        }
    this.wallVersion++;
    this.markDirty(k0, k1);
  }

  /** Marks z-cells k0..k1 for redrawing (the renderer also uses it for scorch marks). */
  markDirty(k0: number, k1: number) {
    this.dirtyK0 = Math.max(0, Math.min(this.dirtyK0, k0));
    this.dirtyK1 = Math.min(this.nz - 1, Math.max(this.dirtyK1, k1));
  }

  /** The renderer calls this after redrawing the dirty range. */
  clearDirty() {
    this.dirtyK0 = Number.MAX_SAFE_INTEGER;
    this.dirtyK1 = -1;
  }

  /** Ground material at integer cell (i, j, k), 0 outside the grid. */
  groundAtCell(i: number, j: number, k: number): number {
    if (i < 0 || i >= this.nx || j < 0 || j >= this.ny || k < 0 || k >= this.nz) return 0;
    return this.cells[this.idx(i, j, k)];
  }

  /** Wall material at integer cell (i, j, k), 0 outside the grid. */
  wallAtCell(i: number, j: number, k: number): number {
    if (i < 0 || i >= this.nx || j < 0 || j >= this.ny || k < 0 || k >= this.nz) return 0;
    return this.wcells[this.idx(i, j, k)];
  }

  /** Hits a wall cell has left (0 = no wall). */
  wallHpAtCell(i: number, j: number, k: number): number {
    if (i < 0 || i >= this.nx || j < 0 || j >= this.ny || k < 0 || k >= this.nz) return 0;
    return this.whp[this.idx(i, j, k)];
  }

  /** Ground cell at world point, or 0. Outside the road the world is flat ground at BASE_TOP. */
  groundCell(x: number, y: number, z: number): number {
    const i = Math.floor((x + HALF_WIDTH) * PER);
    const j = Math.floor(y * PER);
    const k = Math.floor((z - this.zMin) * PER);
    if (j < 0) return Mat.Rock;
    if (i < 0 || i >= this.nx || k < 0 || k >= this.nz) return y < BASE_TOP ? Mat.Dirt : Mat.Empty;
    if (j >= this.ny) return Mat.Empty;
    return this.cells[this.idx(i, j, k)];
  }

  wallCell(x: number, y: number, z: number): number {
    return this.wallAtCell(Math.floor((x + HALF_WIDTH) * PER), Math.floor(y * PER), Math.floor((z - this.zMin) * PER));
  }

  solid(x: number, y: number, z: number): boolean {
    return this.groundCell(x, y, z) !== 0 || this.wallCell(x, y, z) !== 0;
  }

  /** Height of the ground surface at (x, z): top of the highest ground cell in that column. */
  groundAt(x: number, z: number): number {
    const i = Math.floor((x + HALF_WIDTH) * PER);
    const k = Math.floor((z - this.zMin) * PER);
    if (i < 0 || i >= this.nx || k < 0 || k >= this.nz) return BASE_TOP;
    for (let j = this.ny - 1; j >= 0; j--) if (this.cells[this.idx(i, j, k)]) return (j + 1) * CELL;
    return 0;
  }

  /** Highest ground under a rectangle (a tank's footprint). */
  groundUnder(x: number, z: number, halfW: number, halfL: number): number {
    let h = 0;
    for (let dx = -halfW; dx <= halfW + 1e-6; dx += halfW) for (let dz = -halfL; dz <= halfL + 1e-6; dz += halfL / 2) h = Math.max(h, this.groundAt(x + dx, z + dz));
    return h;
  }

  /**
   * Removes every ground cell whose centre lies within r of (x, y, z) (bedrock, j = 0, stays).
   * Wall cells there take `power` hits, one more in the inner half of the crater, and go when
   * they run out (the edge of the crater mostly cracks; the middle breaks).
   */
  carve(x: number, y: number, z: number, r: number, power = 1): number {
    let removed = 0;
    let wremoved = 0;
    let wdamaged = 0;
    const inner2 = r * r * 0.25;
    const r2 = r * r;
    const i0 = Math.max(0, Math.floor((x - r + HALF_WIDTH) * PER));
    const i1 = Math.min(this.nx - 1, Math.floor((x + r + HALF_WIDTH) * PER));
    const j0 = Math.max(0, Math.floor((y - r) * PER));
    const j1 = Math.min(this.ny - 1, Math.floor((y + r) * PER));
    const k0 = Math.max(0, Math.floor((z - r - this.zMin) * PER));
    const k1 = Math.min(this.nz - 1, Math.floor((z + r - this.zMin) * PER));
    const log = this.removed;
    for (let k = k0; k <= k1; k++)
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const px = (i + 0.5) * CELL - HALF_WIDTH;
          const py = (j + 0.5) * CELL;
          const pz = (k + 0.5) * CELL + this.zMin;
          const dx = px - x;
          const dy = py - y;
          const dz = pz - z;
          if (dx * dx + dy * dy + dz * dz > r2) continue;
          const n = this.idx(i, j, k);
          const g = this.cells[n];
          if (g && j > 0) {
            this.cells[n] = 0;
            removed++;
            log.push(px, py, pz, g);
          }
          const w = this.wcells[n];
          if (w) {
            const hits = power + (dx * dx + dy * dy + dz * dz <= inner2 ? 1 : 0);
            if (this.whp[n] > hits) {
              this.whp[n] -= hits;
              wdamaged++;
              continue;
            }
            this.wcells[n] = 0;
            this.whp[n] = 0;
            wremoved++;
            log.push(px, py, pz, w);
          }
        }
    if (log.length > REMOVED_CAP * 4) log.splice(0, log.length - REMOVED_CAP * 4);
    if (removed) this.version++;
    if (wremoved || wdamaged) this.wallVersion++;
    if (removed || wremoved || wdamaged) this.markDirty(k0, k1);
    return removed + wremoved;
  }

  get zMax() {
    return this.zMin + this.nz * CELL;
  }
}
