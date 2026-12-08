/**
 * Voxel grid → one mesh of only the faces you can see, with soft corner shading (ambient occlusion)
 * baked into vertex colours, and a shared block texture that gives every cell a faint bevelled
 * frame. Used for the destructible road (rebuilt in slices after a blast), the landscape around it
 * and the tanks. Far fewer triangles than one cube per cell.
 */
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  LinearMipmapLinearFilter,
  NearestFilter,
  SRGBColorSpace,
  Uint16BufferAttribute,
  Uint32BufferAttribute,
} from "three";

/** Faces: +x, -x, +y, -y, +z, -z. */
export const enum Face {
  PX = 0,
  NX = 1,
  PY = 2,
  NY = 3,
  PZ = 4,
  NZ = 5,
}

export interface VoxelGrid {
  /** Material at a cell (0 = empty). Must answer for cells outside the range too. */
  at(i: number, j: number, k: number): number;
}

export interface MeshRange {
  i0: number;
  i1: number;
  j0: number;
  j1: number;
  k0: number;
  k1: number;
}

export interface MeshOptions {
  /** Cell size in world units, and the world position of cell (0, 0, 0)'s low corner. */
  cell: number;
  ox?: number;
  oy?: number;
  oz?: number;
  /** Skip faces pointing down (ground that is never seen from below). */
  skipBottom?: boolean;
  /** How dark a fully enclosed corner gets (0 = no corner shading). */
  ao?: number;
  /** Cells to leave out (their neighbours still see them through `at`). */
  skip?: (i: number, j: number, k: number) => boolean;
}

/** Colour of one face of one cell; write it into `out` (sRGB hex through Color is fine). */
export type ColorFn = (i: number, j: number, k: number, mat: number, face: Face, out: Color) => void;

// Axis of each face, its sign, and the two axes across it (u × v = outward normal).
const AX = [0, 0, 1, 1, 2, 2];
const SG = [1, -1, 1, -1, 1, -1];
const UA = [1, 1, 2, 2, 0, 0];
const VA = [2, 2, 0, 0, 1, 1];
const CORNERS = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

/** Builds the visible faces of the cells in `range`. Returns null when nothing is visible. */
export function meshVoxels(grid: VoxelGrid, range: MeshRange, color: ColorFn, opts: MeshOptions): BufferGeometry | null {
  const { cell } = opts;
  const ox = opts.ox ?? 0;
  const oy = opts.oy ?? 0;
  const oz = opts.oz ?? 0;
  const aoK = opts.ao ?? 0.42;
  const AO = [1 - aoK, 1 - aoK * 0.62, 1 - aoK * 0.28, 1];
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const c = new Color();
  const p = [0, 0, 0];
  const q = [0, 0, 0];
  const ao = [0, 0, 0, 0];
  for (let k = range.k0; k <= range.k1; k++)
    for (let j = range.j0; j <= range.j1; j++)
      for (let i = range.i0; i <= range.i1; i++) {
        const m = grid.at(i, j, k);
        if (!m || (opts.skip && opts.skip(i, j, k))) continue;
        for (let f = 0; f < 6; f++) {
          if (opts.skipBottom && f === Face.NY) continue;
          const a = AX[f];
          const s = SG[f];
          p[0] = i;
          p[1] = j;
          p[2] = k;
          p[a] += s;
          if (grid.at(p[0], p[1], p[2])) continue;
          color(i, j, k, m, f as Face, c);
          const u = UA[f];
          const v = VA[f];
          // Corner shading from the three cells around each corner in the layer in front of the face.
          for (let n = 0; n < 4; n++) {
            const du = CORNERS[n][0] ? 1 : -1;
            const dv = CORNERS[n][1] ? 1 : -1;
            q[0] = p[0];
            q[1] = p[1];
            q[2] = p[2];
            q[u] += du;
            const s1 = grid.at(q[0], q[1], q[2]) ? 1 : 0;
            q[v] += dv;
            const cc = grid.at(q[0], q[1], q[2]) ? 1 : 0;
            q[u] -= du;
            const s2 = grid.at(q[0], q[1], q[2]) ? 1 : 0;
            ao[n] = s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
          }
          const base = pos.length / 3;
          for (let n = 0; n < 4; n++) {
            q[0] = i;
            q[1] = j;
            q[2] = k;
            if (s > 0) q[a] += 1;
            q[u] += CORNERS[n][0];
            q[v] += CORNERS[n][1];
            pos.push(ox + q[0] * cell, oy + q[1] * cell, oz + q[2] * cell);
            nor.push(a === 0 ? s : 0, a === 1 ? s : 0, a === 2 ? s : 0);
            const b = AO[ao[n]];
            col.push(c.r * b, c.g * b, c.b * b);
            uv.push(CORNERS[n][0], CORNERS[n][1]);
          }
          // Split the quad along the diagonal that keeps the shading smooth.
          const flip = ao[0] + ao[2] < ao[1] + ao[3];
          if (s > 0) {
            if (flip) idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
            else idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          } else if (flip) idx.push(base + 1, base + 3, base + 2, base + 1, base, base + 3);
          else idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
        }
      }
  if (!idx.length) return null;
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(pos.length / 3 > 65535 ? new Uint32BufferAttribute(idx, 1) : new Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

const blockTex = new Map<number, CanvasTexture>();

/** Shared texture for voxel faces: a darker edge line and a lighter bevel just inside it, so cells
 *  read as blocks. `edge` 0…1 sets how strong the frame is (ground soft, tanks crisper). */
export function blockTexture(edge = 1): CanvasTexture {
  const cached = blockTex.get(edge);
  if (cached) return cached;
  const n = 32;
  const cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const g = cv.getContext("2d")!;
  const img = g.createImageData(n, n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const e = Math.min(x, y, n - 1 - x, n - 1 - y);
      // Edge line, a bright bevel just inside it, then the flat face with a faint grain.
      let v = 1 + (e === 0 ? -0.26 : e === 1 ? -0.1 : e <= 3 ? 0.04 : 0) * edge;
      if (e > 3) v -= (hash3(x, y, 7) - 0.5) * 0.035;
      const b = Math.max(0, Math.min(255, Math.round(v * 236)));
      const o = (y * n + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = b;
      img.data[o + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.magFilter = NearestFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  blockTex.set(edge, t);
  return t;
}

/** Stable pseudo-random number in [0, 1) for an integer cell. */
export function hash3(i: number, j: number, k: number): number {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1) on a plane (scale it by the feature size you want). */
export function noise2(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash3(xi, yi, seed);
  const b = hash3(xi + 1, yi, seed);
  const c = hash3(xi, yi + 1, seed);
  const d = hash3(xi + 1, yi + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
