/**
 * Everything around the road, all in voxels: a sky dome that blends into the fog at the horizon,
 * drifting block clouds, a voxel landscape (hills, mesas or peaks with banded rock sides, beaches
 * and lakes) that falls away into a sea (water, ice, lava, glowing liquid or a sand flat), far
 * stepped mountains, and scenery made of blocks: trees, pines, rock spires, cacti, crystals,
 * stumps, reeds, boulders, bushes, grass tufts and flowers. Built once per battle.
 */
import {
  BackSide,
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  type Camera,
  type Material,
} from "three";
import { Rng } from "../core/rng";
import { BASE_TOP, HALF_WIDTH } from "../core/terrain";
import type { Theme } from "./palette";
import { blockTexture, Face, hash3, meshVoxels, noise2 } from "./voxelMesh";

/** Sea level (just under the flat ground at BASE_TOP). */
export const SEA_Y = BASE_TOP - 0.6;
/** Landscape reach across the road (units each side). */
const REACH = 48;
/** Landscape slices along z (cells), so the camera skips what it cannot see. */
const SLICE = 32;

export interface WorldOptions {
  /** Road ends along z. */
  zMin: number;
  zMax: number;
  seed: number;
  /** Lighter graphics: no wave animation, fewer tufts. */
  flat: boolean;
}

interface Cloud {
  x: number;
  y: number;
  z: number;
  speed: number;
  parts: [number, number, number, number, number, number][]; // dx, dy, dz, sx, sy, sz
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class World {
  readonly root = new Group();
  private disposables: { dispose(): void }[] = [];
  private dome: Mesh;
  private clouds: Cloud[] = [];
  private cloudMesh: InstancedMesh;
  private sea: Mesh | null = null;
  private seaRest: Float32Array | null = null;
  private time = 0;
  private tmp = new Object3D();
  private col = new Color();
  private col2 = new Color();
  // Landscape height map (units), one value per 1-unit column.
  private x0 = -REACH;
  private z0: number;
  private w = REACH * 2;
  private l: number;
  private hm: Uint8Array;
  private shore: Uint8Array;

  constructor(private t: Theme, private o: WorldOptions) {
    this.z0 = Math.floor(o.zMin) - 34;
    this.l = Math.ceil(o.zMax) + 60 - this.z0;
    this.hm = new Uint8Array(this.w * this.l);
    this.shore = new Uint8Array(this.w * this.l);
    this.dome = this.buildDome();
    this.buildHeights();
    this.buildLand();
    this.buildSea();
    this.buildMountains();
    this.cloudMesh = this.buildClouds();
    this.buildScenery();
  }

  private keep<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  // ---------------- Sky ----------------

  /** A big inside-out sphere coloured by height: fog colour at the horizon, skyMid, then skyTop. */
  private buildDome(): Mesh {
    const t = this.t;
    const g = this.keep(new SphereGeometry(480, 32, 20));
    const pos = g.getAttribute("position");
    const c = new Float32Array(pos.count * 3);
    const hz = new Color(t.fog);
    const mid = new Color(t.skyMid);
    const top = new Color(t.skyTop);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 480;
      if (y < 0.04) this.col.copy(hz);
      else if (y < 0.3) this.col.copy(hz).lerp(mid, smooth(0.04, 0.3, y));
      else this.col.copy(mid).lerp(top, smooth(0.3, 0.85, y));
      c[i * 3] = this.col.r;
      c[i * 3 + 1] = this.col.g;
      c[i * 3 + 2] = this.col.b;
    }
    g.setAttribute("color", new Float32BufferAttribute(c, 3));
    const m = this.keep(new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }));
    const dome = new Mesh(g, m);
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.root.add(dome);
    return dome;
  }

  private buildClouds(): InstancedMesh {
    const t = this.t;
    const rng = new Rng(this.o.seed * 31 + 7);
    const n = 20;
    for (let i = 0; i < n; i++) {
      const parts: Cloud["parts"] = [];
      const w = rng.range(9, 18);
      const d = rng.range(6, 10);
      const h = rng.range(2, 3.2);
      parts.push([0, 0, 0, w, h, d]);
      // Puffs: smaller blocks on top and at the ends, so each cloud has a stepped outline.
      const puffs = rng.int(3, 6);
      for (let k = 0; k < puffs; k++) {
        const sx = rng.range(3, w * 0.55);
        const sz = rng.range(3, d * 0.8);
        const sy = rng.range(1.6, 3.4);
        parts.push([rng.range(-w / 2 + sx / 2, w / 2 - sx / 2), h / 2 + sy / 2 - 0.3, rng.range(-d / 4, d / 4), sx, sy, sz]);
      }
      parts.push([w / 2 + 1.2, -0.3, rng.range(-1, 1), 3, h * 0.8, d * 0.6]);
      parts.push([-w / 2 - 1.2, -0.2, rng.range(-1, 1), 3, h * 0.7, d * 0.5]);
      this.clouds.push({
        x: rng.range(-170, 170),
        y: rng.range(28, 52),
        z: rng.range(this.o.zMin - 30, this.o.zMax + 170),
        speed: rng.range(0.8, 1.8),
        parts,
      });
    }
    const count = this.clouds.reduce((a, c) => a + c.parts.length, 0);
    const box = this.keep(new BoxGeometry(1, 1, 1));
    const em = new Color(t.cloud).multiplyScalar(0.5);
    const mat = this.keep(new MeshLambertMaterial({ color: t.cloud, emissive: em, map: blockTexture(0.35) }));
    const im = this.keep(new InstancedMesh(box, mat, count));
    im.instanceMatrix.setUsage(DynamicDrawUsage);
    im.frustumCulled = false;
    this.root.add(im);
    this.placeClouds(im);
    return im;
  }

  private placeClouds(im: InstancedMesh) {
    let n = 0;
    for (const c of this.clouds) {
      for (const [dx, dy, dz, sx, sy, sz] of c.parts) {
        this.tmp.position.set(c.x + dx, c.y + dy, c.z + dz);
        this.tmp.rotation.set(0, 0, 0);
        this.tmp.scale.set(sx, sy, sz);
        this.tmp.updateMatrix();
        im.setMatrixAt(n++, this.tmp.matrix);
      }
    }
    im.instanceMatrix.needsUpdate = true;
  }

  // ---------------- Land ----------------

  private hAt(ii: number, kk: number): number {
    if (ii < 0 || ii >= this.w || kk < 0 || kk >= this.l) return 0;
    return this.hm[kk * this.w + ii];
  }

  /** Landscape ground height at a world point (sea floor in the water). */
  heightAt(x: number, z: number): number {
    return this.hAt(Math.floor(x - this.x0), Math.floor(z - this.z0));
  }

  private inRoad(x: number, z: number) {
    return Math.abs(x) < HALF_WIDTH && z >= this.o.zMin && z < this.o.zMax;
  }

  /** Distance from a point to the road (0 on it). */
  private roadDist(x: number, z: number) {
    const dx = Math.max(0, Math.abs(x) - HALF_WIDTH);
    const dz = Math.max(0, this.o.zMin - z, z - this.o.zMax);
    return Math.hypot(dx, dz);
  }

  private buildHeights() {
    const { amp, style, lakes } = this.t.land;
    const seed = this.o.seed % 997;
    for (let kk = 0; kk < this.l; kk++)
      for (let ii = 0; ii < this.w; ii++) {
        const x = this.x0 + ii + 0.5;
        const z = this.z0 + kk + 0.5;
        const d = this.roadDist(x, z);
        const n = noise2(x * 0.045, z * 0.045, seed) * 0.62 + noise2(x * 0.11, z * 0.11, seed + 1) * 0.28 + noise2(x * 0.25, z * 0.25, seed + 2) * 0.1;
        let hill: number;
        if (style === "mesas") {
          // Flat-topped buttes with cliff sides, stepped in 3-unit layers, away from the road.
          const m = Math.max(0, n - 0.44) / 0.56;
          hill = d < 4 ? 0 : m > 0.05 ? 3 + Math.floor((m * amp) / 3) * 3 : m > 0.0 ? 1 : 0;
          hill *= smooth(4, 9, d) > 0.5 ? 1 : 0;
        } else if (style === "peaks") {
          hill = Math.pow(Math.max(0, n - 0.22) / 0.78, 1.5) * amp * 1.5 * smooth(2.5, 16, d);
        } else {
          hill = (Math.max(0, n - 0.28) / 0.72) * amp * smooth(2.5, 14, d);
        }
        // Coast: the land falls into the sea near the edges of the map.
        const edge = Math.min(REACH - Math.abs(x), z - this.z0, this.z0 + this.l - z);
        const coast = smooth(3, 15, edge);
        let h = BASE_TOP + hill * coast - (1 - coast) * 3.2;
        if (lakes > 0 && d > 5) {
          const lk = noise2(x * 0.06 + 40, z * 0.06 + 40, seed + 3);
          if (lk < lakes * 0.8 && hill < amp * 0.4) h = Math.min(h, lk < lakes * 0.6 ? BASE_TOP - 2 : BASE_TOP - 1);
        }
        this.hm[kk * this.w + ii] = Math.max(1, Math.min(40, Math.round(h)));
      }
    // Beaches: ground at sea level next to water.
    for (let kk = 0; kk < this.l; kk++)
      for (let ii = 0; ii < this.w; ii++) {
        const h = this.hm[kk * this.w + ii];
        if (h > BASE_TOP + 1 || h < BASE_TOP) continue;
        let wet = false;
        for (let a = -2; a <= 2 && !wet; a++) for (let b = -2; b <= 2 && !wet; b++) if (this.hAt(ii + a, kk + b) < BASE_TOP && this.hAt(ii + a, kk + b) > 0) wet = true;
        const x = this.x0 + ii + 0.5;
        const z = this.z0 + kk + 0.5;
        if (wet && !this.inRoad(x, z)) this.shore[kk * this.w + ii] = 1;
      }
  }

  private landColor = (ii: number, j: number, kk: number, _m: number, face: Face, out: Color) => {
    const t = this.t;
    const h = this.hAt(ii, kk);
    const r = hash3(ii, j, kk);
    const x = this.x0 + ii;
    const z = this.z0 + kk;
    if (j < SEA_Y - 0.5) {
      // Under water: sand.
      out.setHex(t.shore).multiplyScalar(0.8 + r * 0.1);
    } else if (j === h - 1) {
      if (this.shore[kk * this.w + ii]) out.setHex(t.shore).multiplyScalar(0.94 + r * 0.1);
      else if (face === Face.PY) {
        const n = noise2(x * 0.08, z * 0.08, 5);
        out.setHex(t.top).lerp(this.col2.setHex(t.topAlt), Math.min(1, Math.max(0, (n - 0.3) * 2)));
        // High ground is lighter (snowy peaks, sunlit mesa tops).
        if (j > BASE_TOP + 6) out.lerp(this.col2.setHex(0xffffff), Math.min(0.35, (j - BASE_TOP - 6) * 0.05));
        out.multiplyScalar(0.94 + r * 0.1);
      } else out.setHex(t.topAlt).multiplyScalar(0.84 + r * 0.08);
    } else {
      // Banded rock in the sides: dirt, rock and two in-between layers, 2 units each.
      const band = (Math.floor((j + Math.floor(noise2(x * 0.05, z * 0.05, 9) * 3)) / 2) % 4 + 4) % 4;
      out.setHex(t.dirt);
      if (band === 1) out.lerp(this.col2.setHex(t.rock), 0.55);
      else if (band === 2) out.setHex(t.rock);
      else if (band === 3) out.lerp(this.col2.setHex(0xffffff), 0.14);
      out.multiplyScalar(0.9 + r * 0.12);
    }
  };

  private buildLand() {
    const grid = {
      at: (ii: number, j: number, kk: number) => {
        if (j < 0) return 1;
        const x = this.x0 + ii + 0.5;
        const z = this.z0 + kk + 0.5;
        if (this.inRoad(x, z)) return 0; // the road draws itself
        if (ii < 0 || ii >= this.w || kk < 0 || kk >= this.l) return j < 1 ? 1 : 0;
        return j < this.hm[kk * this.w + ii] ? 1 : 0;
      },
    };
    const skip = (ii: number, _j: number, kk: number) => this.inRoad(this.x0 + ii + 0.5, this.z0 + kk + 0.5);
    const mat = this.keep(new MeshLambertMaterial({ vertexColors: true, map: blockTexture(0.5) }));
    let maxH = 0;
    for (const v of this.hm) maxH = Math.max(maxH, v);
    for (let k0 = 0; k0 < this.l; k0 += SLICE) {
      const geo = meshVoxels(grid, { i0: 0, i1: this.w - 1, j0: 0, j1: maxH, k0, k1: Math.min(this.l - 1, k0 + SLICE - 1) }, this.landColor, {
        cell: 1,
        ox: this.x0,
        oy: 0,
        oz: this.z0,
        skipBottom: true,
        skip,
        ao: 0.38,
      });
      if (!geo) continue;
      this.keep(geo);
      const m = new Mesh(geo, mat);
      m.receiveShadow = true;
      this.root.add(m);
    }
  }

  private buildSea() {
    const t = this.t;
    // Far floor to the horizon (sand flat, sea bed).
    const far = this.keep(new PlaneGeometry(1400, 1400));
    far.rotateX(-Math.PI / 2);
    const kind = t.seaKind;
    const farMat = this.keep(
      new MeshLambertMaterial({
        color: kind === "sand" ? t.sea : new Color(t.sea).multiplyScalar(kind === "water" ? 0.8 : 1),
        emissive: kind === "lava" ? new Color(t.sea).multiplyScalar(0.7) : kind === "glow" ? new Color(t.sea).multiplyScalar(0.45) : 0x000000,
      }),
    );
    const floor = new Mesh(far, farMat);
    floor.position.set(0, kind === "sand" ? SEA_Y + 0.25 : SEA_Y - 0.02, (this.o.zMin + this.o.zMax) / 2);
    floor.receiveShadow = kind === "sand";
    this.root.add(floor);
    if (kind === "sand") return;
    // Near the land: a low-poly surface with rolling waves (flat-shaded facets catch the light).
    const w = this.w + 60;
    const l = this.l + 60;
    const geo = this.keep(new PlaneGeometry(w, l, Math.round(w / 2.5), Math.round(l / 2.5)));
    geo.rotateX(-Math.PI / 2);
    const pos = geo.getAttribute("position");
    // Jitter the grid a little so the facets look hand-cut, not ruled.
    const rng = new Rng(this.o.seed + 99);
    for (let i = 0; i < pos.count; i++) {
      pos.setX(i, pos.getX(i) + rng.range(-0.6, 0.6));
      pos.setZ(i, pos.getZ(i) + rng.range(-0.6, 0.6));
    }
    this.seaRest = new Float32Array(pos.array as Float32Array);
    const mat = this.keep(
      new MeshLambertMaterial({
        color: t.sea,
        flatShading: true,
        transparent: kind === "water" || kind === "glow",
        opacity: kind === "water" ? 0.82 : kind === "glow" ? 0.88 : 1,
        emissive: kind === "lava" ? new Color(t.sea).multiplyScalar(0.75) : kind === "glow" ? new Color(t.sea).multiplyScalar(0.5) : new Color(t.sea).multiplyScalar(0.12),
      }),
    );
    const sea = new Mesh(geo, mat);
    sea.position.set(0, SEA_Y, this.z0 + this.l / 2);
    sea.receiveShadow = kind === "ice";
    this.root.add(sea);
    if (kind !== "ice") this.sea = sea;
  }

  private buildMountains() {
    const t = this.t;
    const rng = new Rng(this.o.seed * 7 + 5);
    const box = this.keep(new BoxGeometry(1, 1, 1));
    const n = 34;
    const mat = this.keep(new MeshLambertMaterial({ color: 0xffffff, map: blockTexture(0.3) }));
    const im = this.keep(new InstancedMesh(box, mat, n * 4));
    let c = 0;
    const base = new Color(t.mountain);
    for (let i = 0; i < n; i++) {
      // A ring of stepped voxel mountains well past the sea.
      const a = (i / n) * Math.PI * 2 + rng.range(-0.08, 0.08);
      const r = rng.range(150, 230);
      const x = Math.cos(a) * r;
      const z = (this.o.zMin + this.o.zMax) / 2 + Math.sin(a) * r * 1.15;
      const h = rng.range(18, t.land.style === "hills" ? 34 : 52);
      const w = rng.range(26, 46);
      const ry = rng.range(0, 1.5);
      const tiers = t.land.style === "mesas" ? 2 : 4;
      for (let k = 0; k < tiers; k++) {
        const f = 1 - k / tiers;
        const th = h / tiers;
        this.tmp.position.set(x, SEA_Y + th * k + th / 2 - 1, z);
        this.tmp.rotation.set(0, ry, 0);
        this.tmp.scale.set(w * (t.land.style === "mesas" ? 1 - k * 0.15 : f), th, w * 0.8 * (t.land.style === "mesas" ? 1 - k * 0.15 : f));
        this.tmp.updateMatrix();
        im.setMatrixAt(c, this.tmp.matrix);
        im.setColorAt(c++, this.col.copy(base).multiplyScalar(0.92 + k * 0.05));
      }
    }
    im.count = c;
    this.root.add(im);
  }

  // ---------------- Scenery ----------------

  private buildScenery() {
    const t = this.t;
    const rng = new Rng(this.o.seed * 13 + 1);
    const box = this.keep(new BoxGeometry(1, 1, 1));
    const lit: number[] = []; // x, y, z, sx, sy, sz, rotY, colour
    const glow: number[] = [];
    const put = (list: number[], x: number, y: number, z: number, sx: number, sy: number, sz: number, ry: number, c: number) => list.push(x, y, z, sx, sy, sz, ry, c);
    const shade = (hex: number, k: number) => this.col.setHex(hex).multiplyScalar(k).getHex();
    // Picks a dry, fairly level spot off the road; nearer the road more often (that is what the camera sees).
    const spot = (minD: number, maxD: number, wantWater = false) => {
      for (let tries = 0; tries < 8; tries++) {
        const side = rng.sign();
        const d = minD + Math.pow(rng.next(), 1.5) * (maxD - minD);
        let x = side * (HALF_WIDTH + d);
        let z = rng.range(this.o.zMin - 26, this.o.zMax + 40);
        if (rng.chance(0.15)) {
          // Some past the road ends too.
          x = rng.range(-REACH + 4, REACH - 4);
          z = rng.chance(0.5) ? this.o.zMin - d : this.o.zMax + d;
        }
        if (Math.abs(x) > REACH - 4) continue;
        const ii = Math.floor(x - this.x0);
        const kk = Math.floor(z - this.z0);
        const h = this.hAt(ii, kk);
        const water = h < BASE_TOP;
        if (water !== wantWater || this.inRoad(x, z)) continue;
        if (!wantWater) {
          // Skip cliff edges.
          if (Math.abs(this.hAt(ii + 1, kk) - h) > 1 || Math.abs(this.hAt(ii - 1, kk) - h) > 1 || Math.abs(this.hAt(ii, kk + 1) - h) > 1 || Math.abs(this.hAt(ii, kk - 1) - h) > 1) continue;
          if (this.shore[kk * this.w + ii]) continue;
        }
        return { x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5, y: h };
      }
      return null;
    };

    const big = 120;
    for (let i = 0; i < big; i++) {
      const p = spot(2, 40);
      if (!p) continue;
      const { x, y, z } = p;
      const s = rng.range(0.8, 1.35);
      const ry = rng.range(0, Math.PI / 2);
      if (t.scenery === "trees") {
        const th = rng.range(1.4, 2.6) * s;
        put(lit, x, y + th / 2, z, 0.6 * s, th, 0.6 * s, ry, shade(t.trunk, rng.range(0.9, 1.1)));
        const cw = rng.range(2.2, 3) * s;
        const cc = rng.chance(0.5) ? t.crown : t.crownAlt;
        put(lit, x, y + th + cw / 2 - 0.3, z, cw, cw * 0.85, cw, ry, shade(cc, rng.range(0.92, 1.05)));
        put(lit, x, y + th + cw * 0.95, z, cw * 0.62, cw * 0.5, cw * 0.62, ry + 0.3, shade(cc, 1.1));
        for (let k = 0; k < 2; k++) {
          const a = ry + k * Math.PI + rng.range(-0.4, 0.4);
          put(lit, x + Math.cos(a) * cw * 0.5, y + th + cw * 0.3, z + Math.sin(a) * cw * 0.5, cw * 0.45, cw * 0.45, cw * 0.45, ry, shade(cc === t.crown ? t.crownAlt : t.crown, 1));
        }
      } else if (t.scenery === "pines") {
        const th = rng.range(0.8, 1.4) * s;
        put(lit, x, y + th / 2, z, 0.5 * s, th, 0.5 * s, ry, t.trunk);
        let yy = y + th;
        for (let k = 0; k < 3; k++) {
          const w = (2.8 - k * 0.8) * s;
          const hh = 1.1 * s;
          put(lit, x, yy + hh / 2, z, w, hh, w, ry, shade(k % 2 ? t.crownAlt : t.crown, 1));
          // Snow on each tier.
          put(lit, x, yy + hh + 0.1, z, w * 0.8, 0.2, w * 0.8, ry, 0xf4f8ff);
          yy += hh * 0.85;
        }
      } else if (t.scenery === "pillars") {
        if (t.cacti && rng.chance(0.5)) {
          // Voxel cactus: trunk and two arms.
          const h = rng.range(1.8, 3.2);
          put(lit, x, y + h / 2, z, 0.6, h, 0.6, 0, 0x68a133);
          put(lit, x - 0.55, y + h * 0.5, z, 0.5, 0.4, 0.4, 0, 0x68a133);
          put(lit, x - 0.8, y + h * 0.7, z, 0.4, 0.8, 0.4, 0, 0x87d042);
          put(lit, x + 0.55, y + h * 0.38, z, 0.5, 0.4, 0.4, 0, 0x68a133);
          put(lit, x + 0.8, y + h * 0.56, z, 0.4, 0.7, 0.4, 0, 0x87d042);
          put(lit, x, y + h + 0.1, z, 0.3, 0.2, 0.3, 0, 0xff7aa8);
          continue;
        }
        // Rock spire (canyon) or crystal spire (glowing): stacked, narrowing, banded blocks.
        const crystal = !!t.glow && rng.chance(0.55);
        const list = crystal ? glow : lit;
        let yy = y;
        let w = rng.range(1.4, 2.6) * s;
        const tiers = rng.int(2, 4);
        for (let k = 0; k < tiers; k++) {
          const hh = rng.range(1.4, 2.8) * s;
          put(list, x, yy + hh / 2, z, w, hh, w, ry + (crystal ? k * 0.4 : 0), shade(k % 2 ? t.crownAlt : t.crown, crystal ? 1 : rng.range(0.9, 1.05)));
          yy += hh;
          w *= crystal ? 0.62 : 0.78;
        }
        if (crystal) put(glow, x + 1.1 * s, y + 0.8 * s, z + 0.4, 0.6 * s, 1.6 * s, 0.6 * s, ry + 0.6, t.crownAlt);
      } else {
        // Stumps: dead trunk with a broken branch; embers or moss blocks beside it.
        const th = rng.range(0.8, 2.6) * s;
        put(lit, x, y + th / 2, z, 0.8 * s, th, 0.8 * s, ry, shade(t.trunk, rng.range(0.9, 1.15)));
        if (th > 1.6) put(lit, x + 0.6 * s, y + th * 0.7, z, 0.9 * s, 0.3 * s, 0.3 * s, ry, t.trunk);
        if (t.glow) put(glow, x + 0.9, y + 0.2, z + 0.3, 0.7, 0.4, 0.7, ry, rng.chance(0.5) ? t.crown : t.crownAlt);
        else put(lit, x + 0.8, y + 0.25, z - 0.2, 0.9, 0.5, 0.9, ry, shade(t.crown, 1));
      }
    }
    // Boulders everywhere: two or three grey blocks.
    const rock = t.seaKind === "lava" ? 0x3a3034 : t.land.style === "mesas" ? 0xb8683c : 0x8f9296;
    for (let i = 0; i < 44; i++) {
      const p = spot(1, 36);
      if (!p) continue;
      const s = rng.range(0.6, 1.5);
      const ry = rng.range(0, 1.5);
      put(lit, p.x, p.y + 0.45 * s, p.z, 1.3 * s, 0.9 * s, 1.1 * s, ry, shade(rock, rng.range(0.9, 1.1)));
      put(lit, p.x + 0.7 * s, p.y + 0.3 * s, p.z + 0.3 * s, 0.7 * s, 0.6 * s, 0.7 * s, ry, shade(rock, 0.85));
      if (t.seaKind === "ice") put(lit, p.x, p.y + 0.95 * s, p.z, 1.1 * s, 0.15, 0.9 * s, ry, 0xf4f8ff);
    }
    // Bushes on green worlds.
    const green = t.scenery === "trees" || t.seaKind === "water";
    if (green)
      for (let i = 0; i < 60; i++) {
        const p = spot(0.6, 30);
        if (!p) continue;
        const s = rng.range(0.6, 1.1);
        put(lit, p.x, p.y + 0.4 * s, p.z, 1.1 * s, 0.8 * s, 1.1 * s, rng.range(0, 1.5), shade(rng.chance(0.5) ? t.crown : t.crownAlt, rng.range(0.95, 1.15)));
        if (rng.chance(0.4)) put(lit, p.x + 0.4, p.y + 0.95 * s, p.z, 0.3, 0.3, 0.3, 0, rng.chance(0.5) ? 0xff6f91 : 0xffe066);
      }
    // Tufts and flowers close to the road edge: small cubes that break up the flat green.
    const tufts = this.o.flat ? 160 : 380;
    const tuftCol = t.seaKind === "lava" ? 0x55443f : t.seaKind === "ice" ? 0xdfe9f6 : t.land.style === "mesas" ? 0xc98a4a : t.topAlt;
    for (let i = 0; i < tufts; i++) {
      const p = spot(0.2, 14);
      if (!p) continue;
      const x = p.x + rng.range(-0.4, 0.4);
      const z = p.z + rng.range(-0.4, 0.4);
      const s = rng.range(0.16, 0.3);
      if (t.glow && rng.chance(0.3)) {
        put(glow, x, p.y + s, z, s * 0.7, s * 2, s * 0.7, rng.range(0, 1.5), rng.chance(0.5) ? t.crown : t.crownAlt);
        continue;
      }
      put(lit, x, p.y + s * 0.8, z, s, s * 1.6, s, rng.range(0, 1.5), shade(tuftCol, rng.range(0.75, 0.95)));
      if (green && rng.chance(0.18)) put(lit, x + 0.12, p.y + s * 1.9, z, 0.16, 0.16, 0.16, 0, [0xffffff, 0xffe066, 0xff8fb1, 0xb98cff][rng.int(0, 3)]);
    }
    // Reeds and lily pads on lakes (marsh, meadow, autumn).
    if (t.seaKind === "water")
      for (let i = 0; i < 50; i++) {
        const p = spot(5, 40, true);
        if (!p) continue;
        if (rng.chance(0.5)) put(lit, p.x, SEA_Y + 0.05, p.z, 0.9, 0.08, 0.9, rng.range(0, 1.5), 0x5f9a3a);
        else for (let k = 0; k < 3; k++) put(lit, p.x + rng.range(-0.5, 0.5), SEA_Y + 0.6, p.z + rng.range(-0.5, 0.5), 0.14, rng.range(1, 1.8), 0.14, 0, 0x6f8f3a);
      }

    const make = (list: number[], mat: Material) => {
      const n = list.length / 8;
      if (!n) return;
      const im = this.keep(new InstancedMesh(box, mat, n));
      for (let i = 0; i < n; i++) {
        const o = i * 8;
        this.tmp.position.set(list[o], list[o + 1], list[o + 2]);
        this.tmp.rotation.set(0, list[o + 6], 0);
        this.tmp.scale.set(list[o + 3], list[o + 4], list[o + 5]);
        this.tmp.updateMatrix();
        im.setMatrixAt(i, this.tmp.matrix);
        im.setColorAt(i, this.col.setHex(list[o + 7]));
      }
      im.castShadow = true;
      im.receiveShadow = true;
      this.root.add(im);
    };
    make(lit, this.keep(new MeshLambertMaterial({ color: 0xffffff, map: blockTexture(0.6) })));
    make(glow, this.keep(new MeshBasicMaterial({ color: 0xffffff, map: blockTexture(0.6) })));
  }

  // ---------------- Per frame ----------------

  update(dt: number, camera: Camera) {
    this.time += dt;
    this.dome.position.copy(camera.position);
    // Clouds drift and wrap around.
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > 180) c.x -= 360;
    }
    this.placeClouds(this.cloudMesh);
    // Waves: each vertex bobs on two crossing swells.
    if (this.sea && this.seaRest && !this.o.flat) {
      const pos = this.sea.geometry.getAttribute("position");
      const arr = pos.array as Float32Array;
      const rest = this.seaRest;
      const tt = this.time * (this.t.seaKind === "lava" ? 0.5 : 1);
      for (let i = 0; i < arr.length; i += 3) {
        const x = rest[i];
        const z = rest[i + 2];
        arr[i + 1] = Math.sin(x * 0.35 + tt * 1.3) * 0.09 + Math.sin(z * 0.27 - tt * 1.1 + x * 0.1) * 0.11;
      }
      pos.needsUpdate = true;
    }
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
    this.root.clear();
  }
}

