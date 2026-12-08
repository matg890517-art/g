/**
 * Voxel tanks after the owner's reference image (7 Dec 2026): built from small bevelled cubes on a
 * grid — purple tracks with square grey road wheels (dark centre), a stepped hull with pink lamps at
 * the front corners, a stepped turret with a white star on each side and a hatch, and a thick square
 * barrel with an open muzzle. One InstancedMesh per colour per moving part; hidden cubes are skipped.
 */
import {
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Shape,
  Vector3,
  type BufferGeometry,
  type Material,
} from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";

/** Voxel size (world units). The tank is 9 × 11 × 8 voxels: 2.3 wide, 2.9 long, 2.1 tall. */
const U = 0.26;

/** One cube with chamfered edges (flat-shaded), shared by every tank. */
const cube: BufferGeometry = (() => {
  const a = 0.5 - 0.075;
  const b = 0.5;
  const pts: Vector3[] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        pts.push(new Vector3(sx * b, sy * a, sz * a), new Vector3(sx * a, sy * b, sz * a), new Vector3(sx * a, sy * a, sz * b));
      }
  const g = new ConvexGeometry(pts);
  g.scale(U, U, U);
  return g;
})();

// White star decal, shared by every tank.
const starShape = new Shape();
for (let i = 0; i < 10; i++) {
  const ang = (Math.PI / 5) * i + Math.PI / 2;
  const r = i % 2 ? 0.1 : 0.23;
  if (i === 0) starShape.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
  else starShape.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
}
const starGeo = new ExtrudeGeometry(starShape, { depth: 0.03, bevelEnabled: false });

const TRACK = 0x51437a;
const TREAD = 0x3b3160;
const WHEEL = 0xb8b4c9;
const HUB = 0x5e5876;
const LAMP = 0xff4fa3;
const BORE = 0x2a1c18;

export interface TankColors {
  hull: number;
  turret: number;
  trim: number;
}

export interface TankView {
  root: Group;
  /** Turns left/right (yaw). */
  turret: Group;
  /** Tilts up/down (elevation). */
  barrel: Group;
  /** The barrel, slid back on recoil. */
  gun: Group;
  materials: MeshLambertMaterial[];
  flashMat: MeshLambertMaterial[];
  dispose(): void;
}

/** A set of voxels by integer grid position, each with a material slot. */
class Vox {
  cells = new Map<string, { x: number; y: number; z: number; m: number }>();
  /** Fills the box x0..x1, y0..y1, z0..z1 (inclusive) with material slot m. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: number) {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.cells.set(`${x},${y},${z}`, { x, y, z, m });
    return this;
  }
  del(x: number, y: number, z: number) {
    this.cells.delete(`${x},${y},${z}`);
  }
  has(x: number, y: number, z: number) {
    return this.cells.has(`${x},${y},${z}`);
  }
  /** One InstancedMesh per material slot; cubes with all six neighbours filled are skipped. */
  build(mats: Material[], into: Group, list: InstancedMesh[]) {
    const per: { x: number; y: number; z: number }[][] = mats.map(() => []);
    for (const c of this.cells.values()) {
      const hidden =
        this.has(c.x + 1, c.y, c.z) &&
        this.has(c.x - 1, c.y, c.z) &&
        this.has(c.x, c.y + 1, c.z) &&
        this.has(c.x, c.y - 1, c.z) &&
        this.has(c.x, c.y, c.z + 1) &&
        this.has(c.x, c.y, c.z - 1);
      if (!hidden) per[c.m].push(c);
    }
    const mtx = new Matrix4();
    per.forEach((cells, i) => {
      if (!cells.length) return;
      const im = new InstancedMesh(cube, mats[i], cells.length);
      cells.forEach((c, k) => im.setMatrixAt(k, mtx.makeTranslation(c.x * U, c.y * U + U / 2, c.z * U)));
      im.castShadow = true;
      im.receiveShadow = true;
      into.add(im);
      list.push(im);
    });
  }
}

/** A single chamfered block of any size (wheels, barrel, muzzle). */
function block(mat: Material, sx: number, sy: number, sz: number, x: number, y: number, z: number) {
  const m = new Mesh(cube, mat);
  m.scale.set(sx / U, sy / U, sz / U);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Builds a tank facing +z. Units match the game's hit box (about 2.6 wide, 3.4 long, 1.7 tall) and
 *  the core's muzzle point (2.0 forward, 1.5 up). */
export function buildTank(c: TankColors, opts: { boss?: boolean; dummy?: boolean } = {}): TankView {
  const hullMat = new MeshLambertMaterial({ color: c.hull });
  const turretMat = new MeshLambertMaterial({ color: c.turret });
  const trimMat = new MeshLambertMaterial({ color: c.trim });
  const trackMat = new MeshLambertMaterial({ color: TRACK });
  const treadMat = new MeshLambertMaterial({ color: TREAD });
  const wheelMat = new MeshLambertMaterial({ color: WHEEL });
  const hubMat = new MeshLambertMaterial({ color: HUB });
  const lampMat = new MeshLambertMaterial({ color: LAMP, emissive: 0x8a1450 });
  const starMat = new MeshLambertMaterial({ color: 0xffffff, emissive: 0x3a3a3a });
  const boreMat = new MeshLambertMaterial({ color: BORE });
  const all = [hullMat, turretMat, trimMat, trackMat, treadMat, wheelMat, hubMat, lampMat, starMat, boreMat];
  const inst: InstancedMesh[] = [];
  const dispose = () => {
    all.forEach((m) => m.dispose());
    inst.forEach((m) => m.dispose());
  };
  const root = new Group();
  const turret = new Group();
  const barrel = new Group();
  const gun = new Group();

  if (opts.dummy) {
    // Practice target: a wooden board on legs with a painted bullseye, in voxels.
    const v = new Vox();
    v.box(-5, -4, 0, 5, 0, 0, 0).box(4, 5, 0, 5, 0, 0, 0);
    v.box(-7, 7, 5, 12, -1, 0, 1);
    v.box(-4, 4, 6, 11, 1, 1, 2);
    v.box(-2, 2, 7, 10, 2, 2, 1);
    v.box(-1, 1, 8, 9, 2, 2, 2);
    v.build([hullMat, turretMat, trimMat], root, inst);
    gun.visible = false;
    barrel.add(gun);
    turret.add(barrel);
    root.add(turret);
    const m = [hullMat, turretMat, trimMat];
    return { root, turret, barrel, gun, materials: m, flashMat: m, dispose };
  }

  // ---- Body (does not move). Grid: x −4…4, z −5…5 (front = +z). Material slots: ----
  const H = 0, TR = 1, TD = 2, LP = 3, TM = 4;
  const body = new Vox();
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -4 : 3;
    const x1 = s < 0 ? -3 : 4;
    // Track: 2 wide, 3 tall, rounded ends; darker tread on the bottom row.
    body.box(x0, x1, 0, 0, -4, 4, TD);
    body.box(x0, x1, 1, 1, -5, 5, TR);
    body.box(x0, x1, 2, 2, -4, 4, TR);
  }
  // Hull: belly between the tracks, a wide slab over them, a stepped deck.
  body.box(-2, 2, 0, 2, -3, 3, TD); // dark, recessed belly between the tracks
  body.box(-4, 4, 3, 3, -5, 5, H);
  body.box(-3, 3, 4, 4, -4, 4, H);
  for (const x of [-4, 4]) for (const z of [-5, 5]) body.del(x, 3, z);
  // Pink lamps at the front corners.
  body.box(-4, -4, 3, 3, 4, 4, LP).box(4, 4, 3, 3, 4, 4, LP);
  if (opts.boss) {
    // Armour skirts over the tracks and a front ram.
    body.box(-5, -5, 2, 3, -4, 4, TM).box(5, 5, 2, 3, -4, 4, TM);
    body.box(-3, 3, 0, 2, 5, 5, TM);
  }
  body.build([hullMat, trackMat, treadMat, lampMat, trimMat], root, inst);
  // Big square road wheels on the outside of each track: grey plate with a dark centre.
  for (const s of [-1, 1]) {
    for (const z of [-3, 0, 3]) {
      root.add(block(wheelMat, 0.1, 0.58, 0.64, s * 1.21, 0.39, z * U));
      root.add(block(hubMat, 0.1, 0.24, 0.26, s * 1.25, 0.39, z * U));
    }
  }

  // ---- Turret (turns): two wide layers and a top step. Local y 0 = top of the deck. ----
  turret.position.set(0, 5 * U, -0.5 * U);
  const tv = new Vox();
  tv.box(-2, 2, 0, 1, -2, 2, 0);
  tv.box(-1, 1, 2, 2, -1, 1, 0);
  for (const x of [-2, 2]) for (const z of [-2, 2]) tv.del(x, 1, z); // softened top corners
  tv.box(-1, 1, 0, 1, 3, 3, 1); // mantlet
  tv.build([turretMat, hullMat], turret, inst);
  for (const s of [-1, 1]) {
    const st = new Mesh(starGeo, starMat);
    st.position.set(s * (2.5 * U + 0.005), 1 * U, 0);
    st.rotation.y = (s * Math.PI) / 2;
    turret.add(st);
  }

  // ---- Barrel (tilts): thick square barrel, fat muzzle with a dark bore. ----
  barrel.position.set(0, 1 * U, 3.3 * U);
  const len = opts.boss ? 1.6 : 1.35;
  gun.add(block(turretMat, 0.3, 0.3, len, 0, 0, len / 2));
  gun.add(block(hullMat, 0.46, 0.46, 0.32, 0, 0, len - 0.04));
  gun.add(block(boreMat, 0.24, 0.24, 0.04, 0, 0, len + 0.12));
  barrel.add(gun);
  turret.add(barrel);
  root.add(turret);

  return { root, turret, barrel, gun, materials: all, flashMat: [hullMat, turretMat], dispose };
}
