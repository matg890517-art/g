/**
 * Destructible voxel world: 1-unit ground cells and 0.5-unit wall cells.
 * The road runs along +z: the player starts near z = 0 and the enemy at z = distance.
 */
import { Rng } from "./rng";

export const HALF_WIDTH = 8; // road from x = -8 to +8
export const BASE_TOP = 3; // flat ground level (cells y 0..2 filled)
export const MAX_H = 14; // grid height in cells
export const Z_BEFORE = 14; // ground behind the player
export const Z_AFTER = 14; // ground behind the enemy

/** Cell materials. 0 = empty. */
export const enum Mat {
  Empty = 0,
  Dirt = 1,
  Top = 2,
  Rock = 3,
  Brick = 4,
  BrickDark = 5,
}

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
  /** Plateau heights above BASE_TOP, whole cells. */
  playerRise: number;
  enemyRise: number;
  /** Extra mounds between the tanks: centre z (as a fraction 0..1 of the distance) and height. */
  mounds: { at: number; h: number; len: number }[];
  walls: WallSpec[];
}

export class Terrain {
  readonly nx = HALF_WIDTH * 2;
  readonly nz: number;
  readonly ny = MAX_H;
  readonly zMin = -Z_BEFORE;
  readonly cells: Uint8Array;
  // Walls on a grid twice as fine.
  readonly wnx: number;
  readonly wnz: number;
  readonly wny: number;
  readonly wcells: Uint8Array;
  /** Bumped every time cells change, so the renderer knows when to rebuild. */
  version = 0;
  wallVersion = 0;

  constructor(readonly spec: TerrainSpec, seed: number) {
    this.nz = Math.ceil(spec.distance) + Z_BEFORE + Z_AFTER;
    this.cells = new Uint8Array(this.nx * this.nz * this.ny);
    this.wnx = this.nx * 2;
    this.wnz = this.nz * 2;
    this.wny = this.ny * 2;
    this.wcells = new Uint8Array(this.wnx * this.wnz * this.wny);
    this.generate(seed);
  }

  private idx(i: number, j: number, k: number) {
    return (k * this.ny + j) * this.nx + i;
  }
  private widx(i: number, j: number, k: number) {
    return (k * this.wny + j) * this.wnx + i;
  }

  private generate(seed: number) {
    const rng = new Rng(seed);
    const s = this.spec;
    const D = s.distance;
    const heights: number[] = [];
    for (let k = 0; k < this.nz; k++) {
      const z = this.zMin + k + 0.5;
      // Plateaus around each tank, a smooth ramp between.
      const t = Math.min(1, Math.max(0, (z - 7) / (D - 14)));
      const ease = t * t * (3 - 2 * t);
      let h = s.playerRise + (s.enemyRise - s.playerRise) * ease;
      for (const m of s.mounds) {
        const mz = m.at * D;
        const dz = Math.abs(z - mz) / m.len;
        if (dz < 1) h += m.h * (0.5 + 0.5 * Math.cos(dz * Math.PI));
      }
      heights.push(BASE_TOP + Math.round(h));
    }
    for (let k = 0; k < this.nz; k++) {
      for (let i = 0; i < this.nx; i++) {
        // Raised banks at the road edges, slightly uneven.
        const edge = i === 0 || i === this.nx - 1 ? 1 + (rng.next() < 0.25 ? 1 : 0) : i === 1 || i === this.nx - 2 ? (rng.next() < 0.12 ? 1 : 0) : 0;
        const top = Math.min(this.ny - 1, heights[k] + edge);
        for (let j = 0; j < top; j++) {
          this.cells[this.idx(i, j, k)] = j === 0 ? Mat.Rock : j === top - 1 ? Mat.Top : Mat.Dirt;
        }
      }
    }
    for (const w of s.walls) this.addWall(w);
  }

  /** Adds a wall standing on the ground under its centre. */
  addWall(w: WallSpec) {
    const base = this.groundAt(w.x, w.z) - 0.5; // sink half a cell so no gap shows
    const i0 = Math.round((w.x - w.w / 2 + HALF_WIDTH) * 2);
    const i1 = Math.round((w.x + w.w / 2 + HALF_WIDTH) * 2);
    const k0 = Math.round((w.z - w.d / 2 - this.zMin) * 2);
    const k1 = Math.round((w.z + w.d / 2 - this.zMin) * 2);
    const j0 = Math.round(base * 2);
    const j1 = Math.round((base + w.h + 0.5) * 2);
    for (let k = Math.max(0, k0); k < Math.min(this.wnz, k1); k++)
      for (let j = Math.max(0, j0); j < Math.min(this.wny, j1); j++)
        for (let i = Math.max(0, i0); i < Math.min(this.wnx, i1); i++) {
          // Brick pattern: rows offset every other layer.
          const brick = ((i + (j & 2 ? 1 : 0)) >> 1) + j + k;
          this.wcells[this.widx(i, j, k)] = brick % 3 === 0 ? Mat.BrickDark : Mat.Brick;
        }
    this.wallVersion++;
  }

  /** Ground cell at world point, or 0. Outside the road the world is flat ground at BASE_TOP. */
  groundCell(x: number, y: number, z: number): number {
    const i = Math.floor(x + HALF_WIDTH);
    const j = Math.floor(y);
    const k = Math.floor(z - this.zMin);
    if (j < 0) return Mat.Rock;
    if (i < 0 || i >= this.nx || k < 0 || k >= this.nz) return y < BASE_TOP ? Mat.Dirt : Mat.Empty;
    if (j >= this.ny) return Mat.Empty;
    return this.cells[this.idx(i, j, k)];
  }

  wallCell(x: number, y: number, z: number): number {
    const i = Math.floor((x + HALF_WIDTH) * 2);
    const j = Math.floor(y * 2);
    const k = Math.floor((z - this.zMin) * 2);
    if (i < 0 || i >= this.wnx || j < 0 || j >= this.wny || k < 0 || k >= this.wnz) return 0;
    return this.wcells[this.widx(i, j, k)];
  }

  solid(x: number, y: number, z: number): boolean {
    return this.groundCell(x, y, z) !== 0 || this.wallCell(x, y, z) !== 0;
  }

  /** Height of the ground surface at (x, z): top of the highest ground cell in that column. */
  groundAt(x: number, z: number): number {
    const i = Math.floor(x + HALF_WIDTH);
    const k = Math.floor(z - this.zMin);
    if (i < 0 || i >= this.nx || k < 0 || k >= this.nz) return BASE_TOP;
    for (let j = this.ny - 1; j >= 0; j--) if (this.cells[this.idx(i, j, k)]) return j + 1;
    return 0;
  }

  /** Highest ground under a rectangle (a tank's footprint). */
  groundUnder(x: number, z: number, halfW: number, halfL: number): number {
    let h = 0;
    for (let dx = -halfW; dx <= halfW + 1e-6; dx += halfW) for (let dz = -halfL; dz <= halfL + 1e-6; dz += halfL / 2) h = Math.max(h, this.groundAt(x + dx, z + dz));
    return h;
  }

  /** Removes every ground and wall cell whose centre lies within r of (x, y, z). Bedrock (y = 0) stays. */
  carve(x: number, y: number, z: number, r: number): number {
    let removed = 0;
    const r2 = r * r;
    const i0 = Math.max(0, Math.floor(x - r + HALF_WIDTH));
    const i1 = Math.min(this.nx - 1, Math.floor(x + r + HALF_WIDTH));
    const j0 = Math.max(1, Math.floor(y - r));
    const j1 = Math.min(this.ny - 1, Math.floor(y + r));
    const k0 = Math.max(0, Math.floor(z - r - this.zMin));
    const k1 = Math.min(this.nz - 1, Math.floor(z + r - this.zMin));
    for (let k = k0; k <= k1; k++)
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const cx = i - HALF_WIDTH + 0.5 - x;
          const cy = j + 0.5 - y;
          const cz = k + this.zMin + 0.5 - z;
          if (cx * cx + cy * cy + cz * cz <= r2) {
            const n = this.idx(i, j, k);
            if (this.cells[n]) {
              this.cells[n] = 0;
              removed++;
            }
          }
        }
    if (removed) this.version++;
    // Walls, finer grid.
    let wremoved = 0;
    const wi0 = Math.max(0, Math.floor((x - r + HALF_WIDTH) * 2));
    const wi1 = Math.min(this.wnx - 1, Math.floor((x + r + HALF_WIDTH) * 2));
    const wj0 = Math.max(0, Math.floor((y - r) * 2));
    const wj1 = Math.min(this.wny - 1, Math.floor((y + r) * 2));
    const wk0 = Math.max(0, Math.floor((z - r - this.zMin) * 2));
    const wk1 = Math.min(this.wnz - 1, Math.floor((z + r - this.zMin) * 2));
    for (let k = wk0; k <= wk1; k++)
      for (let j = wj0; j <= wj1; j++)
        for (let i = wi0; i <= wi1; i++) {
          const cx = (i + 0.5) / 2 - HALF_WIDTH - x;
          const cy = (j + 0.5) / 2 - y;
          const cz = (k + 0.5) / 2 + this.zMin - z;
          if (cx * cx + cy * cy + cz * cz <= r2) {
            const n = this.widx(i, j, k);
            if (this.wcells[n]) {
              this.wcells[n] = 0;
              wremoved++;
            }
          }
        }
    if (wremoved) this.wallVersion++;
    return removed + wremoved;
  }

  /** Visits every ground cell that has at least one open face (for drawing). */
  forEachVisible(fn: (x: number, y: number, z: number, mat: number) => void) {
    const { nx, ny, nz } = this;
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const m = this.cells[this.idx(i, j, k)];
          if (!m) continue;
          const open =
            j === ny - 1 ||
            !this.cells[this.idx(i, j + 1, k)] ||
            (i > 0 && !this.cells[this.idx(i - 1, j, k)]) ||
            (i < nx - 1 && !this.cells[this.idx(i + 1, j, k)]) ||
            (k > 0 && !this.cells[this.idx(i, j, k - 1)]) ||
            (k < nz - 1 && !this.cells[this.idx(i, j, k + 1)]) ||
            i === 0 ||
            i === nx - 1;
          if (open) fn(i - HALF_WIDTH + 0.5, j + 0.5, k + this.zMin + 0.5, m);
        }
  }

  forEachWall(fn: (x: number, y: number, z: number, mat: number) => void) {
    const { wnx, wny, wnz } = this;
    for (let k = 0; k < wnz; k++)
      for (let j = 0; j < wny; j++)
        for (let i = 0; i < wnx; i++) {
          const m = this.wcells[this.widx(i, j, k)];
          if (m) fn((i + 0.5) / 2 - HALF_WIDTH, (j + 0.5) / 2, (k + 0.5) / 2 + this.zMin, m);
        }
  }

  get zMax() {
    return this.zMin + this.nz;
  }
}
