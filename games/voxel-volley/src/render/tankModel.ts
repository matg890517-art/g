/**
 * Voxel tanks, Roblox-style blocks, after the owner's reference (7 Dec 2026): purple tracks, grey
 * road wheels with dark hubs on the outside, a stepped hull with pink lamps on the front corners,
 * a faceted turret with a white star on each side and a hatch, a thick square barrel with a muzzle
 * brake. Built from small cells (0.13 units) with only the visible faces drawn, corner shading and
 * a bevelled block texture.
 *
 * Moving parts: a continuous track of separate shoes that runs around the wheels as the tank
 * drives, road wheels and sprockets that turn, a sprung hull that pitches and bobs when the tank
 * starts, stops or fires, a barrel that recoils, and an antenna that sways.
 */
import {
  Color,
  DynamicDrawUsage,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  Shape,
  Vector3,
  type BufferGeometry,
} from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { blockTexture, hash3, meshVoxels } from "./voxelMesh";

/** Cell size (world units). Tank: 18 cells wide (2.34), 22 long (2.86), about 15 tall. */
const U = 0.13;

/** A unit cube with chamfered edges (flat-shaded), for track shoes, wheels and the antenna. */
const chamfer: BufferGeometry = (() => {
  const a = 0.5 - 0.09;
  const b = 0.5;
  const pts: Vector3[] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) pts.push(new Vector3(sx * b, sy * a, sz * a), new Vector3(sx * a, sy * b, sz * a), new Vector3(sx * a, sy * a, sz * b));
  return new ConvexGeometry(pts);
})();

// White star decal, shared by every tank.
const starShape = new Shape();
for (let i = 0; i < 10; i++) {
  const ang = (Math.PI / 5) * i + Math.PI / 2;
  const r = i % 2 ? 0.09 : 0.21;
  if (i === 0) starShape.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
  else starShape.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
}
const starGeo = new ExtrudeGeometry(starShape, { depth: 0.03, bevelEnabled: false });

const TRACK = 0x51437a;
const TREAD = 0x3b3160;
const WHEEL = 0xb8b4c9;
const HUB = 0x4e4866;
const LAMP = 0xff4fa3;
const BORE = 0x1e1614;
const DARK = 0x2e2a36;
const STEEL = 0x8a8698;

export interface TankColors {
  hull: number;
  turret: number;
  trim: number;
}

export interface TankView {
  root: Group;
  /** Hull and turret on the springs (pitches and bobs). */
  body: Group;
  /** Turns left/right (yaw). */
  turret: Group;
  /** Tilts up/down (elevation). */
  barrel: Group;
  /** The barrel, slid back on recoil. */
  gun: Group;
  materials: MeshLambertMaterial[];
  flashMat: MeshLambertMaterial[];
  /** Runs the tracks and wheels and the hull springs; `speed` is units/s forward (negative = reverse). */
  animate(dt: number, speed: number): void;
  /** Firing kick: the hull rocks back, the antenna whips. */
  kick(strength?: number): void;
  dispose(): void;
}

/** A set of cells by integer position, each with a colour. */
class Cells {
  private m = new Map<number, number>();
  private static key(x: number, y: number, z: number) {
    return ((x + 64) * 128 + (y + 64)) * 128 + (z + 64);
  }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number) {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.m.set(Cells.key(x, y, z), c);
    return this;
  }
  /** A box and its mirror across the centre line (cell x ↔ −1−x). */
  pair(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number) {
    this.box(x0, x1, y0, y1, z0, z1, c);
    return this.box(-1 - x1, -1 - x0, y0, y1, z0, z1, c);
  }
  del(x: number, y: number, z: number) {
    this.m.delete(Cells.key(x, y, z));
    return this;
  }
  delPair(x: number, y: number, z: number) {
    this.del(x, y, z);
    return this.del(-1 - x, y, z);
  }
  get(x: number, y: number, z: number) {
    return this.m.get(Cells.key(x, y, z)) ?? 0;
  }
  /** One mesh of the visible faces; colour per cell with a tiny hand-made variation. */
  geometry(): BufferGeometry | null {
    let x0 = 99, x1 = -99, y0 = 99, y1 = -99, z0 = 99, z1 = -99;
    for (const k of this.m.keys()) {
      const z = (k % 128) - 64;
      const y = (Math.floor(k / 128) % 128) - 64;
      const x = Math.floor(k / 16384) - 64;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
    const grid = { at: (i: number, j: number, k: number) => (this.m.has(Cells.key(i, j, k)) ? 1 : 0) };
    return meshVoxels(
      grid,
      { i0: x0, i1: x1, j0: y0, j1: y1, k0: z0, k1: z1 },
      (i, j, k, _m, _f, out) => out.setHex(this.get(i, j, k)).multiplyScalar(0.97 + hash3(i, j, k) * 0.06),
      { cell: U, ao: 0.36 },
    );
  }
}

const shade = (hex: number, k: number) => new Color(hex).multiplyScalar(k).getHex();

/** Builds a tank facing +z. Fits the game's hit box (about 2.6 wide, 3.4 long, 1.7 tall) and the
 *  core's muzzle point (2.0 forward, 1.5 up). */
export function buildTank(c: TankColors, opts: { boss?: boolean; dummy?: boolean } = {}): TankView {
  const tex = blockTexture(1);
  const bodyMat = new MeshLambertMaterial({ vertexColors: true, map: tex });
  const turretMat = new MeshLambertMaterial({ vertexColors: true, map: tex });
  const gunMat = new MeshLambertMaterial({ vertexColors: true, map: tex });
  const trackMat = new MeshLambertMaterial({ color: 0xffffff });
  const wheelMat = new MeshLambertMaterial({ color: 0xffffff });
  const starMat = new MeshLambertMaterial({ color: 0xffffff, emissive: 0x3a3a3a });
  const antMat = new MeshLambertMaterial({ color: DARK });
  const mats = [bodyMat, turretMat, gunMat, trackMat, wheelMat, starMat, antMat];
  const geos: BufferGeometry[] = [];
  const inst: InstancedMesh[] = [];
  const dispose = () => {
    mats.forEach((m) => m.dispose());
    geos.forEach((g) => g.dispose());
    inst.forEach((m) => m.dispose());
  };
  const root = new Group();
  const body = new Group();
  const turret = new Group();
  const barrel = new Group();
  const gun = new Group();
  const meshOf = (cells: Cells, mat: MeshLambertMaterial) => {
    const g = cells.geometry();
    if (!g) return new Group();
    geos.push(g);
    const m = new Mesh(g, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  if (opts.dummy) {
    // Practice target: a wooden board on legs with a painted bullseye.
    const v = new Cells();
    v.pair(6, 7, 0, 10, -1, 0, shade(c.hull, 0.8));
    v.box(-12, 11, 10, 24, -1, 0, c.hull);
    v.box(-8, 7, 12, 22, 1, 1, c.trim);
    v.box(-5, 4, 14, 20, 2, 2, c.turret);
    v.box(-2, 1, 16, 18, 3, 3, c.trim);
    root.add(body);
    body.add(meshOf(v, bodyMat));
    gun.visible = false;
    barrel.add(gun);
    turret.add(barrel);
    body.add(turret);
    const m = [bodyMat];
    return { root, body, turret, barrel, gun, materials: m, flashMat: m, animate: () => {}, kick: () => {}, dispose };
  }

  const hull = c.hull;
  const hullDark = shade(c.hull, 0.72);
  const hullLight = shade(c.hull, 1.12);

  // ---------------- Hull (on the springs) ----------------
  // Cells: x −9…8 (centre line between −1 and 0), z −11…10 (front = +z), y 0 = ground.
  const h = new Cells();
  h.box(-5, 4, 2, 5, -10, 9, hullDark); // belly between the tracks
  h.box(-9, 8, 6, 6, -11, 10, hull); // fenders over the tracks
  h.pair(8, 8, 6, 6, -10, 9, c.trim); // coloured fender edge
  h.box(-8, 7, 7, 8, -10, 8, hull); // upper hull
  // Sloped glacis at the front, a step down at the back.
  h.box(-8, 7, 7, 7, 9, 9, hullLight).box(-7, 6, 6, 6, 10, 10, hullLight);
  h.box(-7, 6, 5, 5, 10, 10, hullDark);
  for (let x = -8; x <= 7; x++) h.del(x, 8, -10);
  // Clipped corners.
  h.delPair(7, 8, 8).delPair(8, 6, 10).delPair(8, 6, -11);
  // Pink lamps on the front corners, small red tail lights.
  h.pair(6, 7, 7, 7, 9, 9, LAMP).pair(7, 7, 6, 6, 10, 10, LAMP);
  h.pair(6, 6, 7, 7, -10, -10, 0xff6a5a);
  // Engine deck: vent slats and two exhaust stacks at the back.
  for (let z = -9; z <= -6; z += 2) h.box(-4, 3, 8, 8, z, z, DARK);
  h.pair(2, 3, 6, 7, -11, -11, STEEL).pair(2, 3, 8, 8, -11, -11, DARK);
  // Tool box and a spare track link on the deck sides.
  h.pair(5, 7, 9, 9, -8, -5, shade(c.trim, 0.9));
  h.pair(5, 6, 9, 9, 3, 5, TREAD);
  if (opts.boss) {
    // Armour skirts over the tracks and a front ram.
    h.pair(9, 9, 2, 6, -9, 8, c.trim);
    h.box(-6, 5, 2, 4, 10, 11, c.trim).box(-4, 3, 1, 2, 11, 11, DARK);
  }
  body.add(meshOf(h, bodyMat));

  // ---------------- Turret (turns) ----------------
  // Sits on the deck (y 9 cells), a little behind the middle. Local cells: x −5…4, z −7…5.
  turret.position.set(0, 9 * U, -1 * U);
  const t = new Cells();
  const tc = c.turret;
  t.box(-5, 4, 0, 1, -6, 4, tc); // wide base
  t.box(-4, 3, 2, 3, -5, 4, shade(tc, 1.06)); // narrower top
  for (const [x, y, z] of [
    [4, 0, 4],
    [4, 1, 4],
    [4, 0, -6],
    [4, 1, -6],
    [3, 2, 4],
    [3, 3, 4],
    [3, 2, -5],
    [3, 3, -5],
    [3, 3, 3],
  ])
    t.delPair(x, y, z);
  t.box(-3, 2, 0, 1, 5, 5, shade(tc, 0.9)); // mantlet plate under the barrel
  t.box(-3, 2, 0, 2, -7, -7, shade(tc, 0.85)); // rear bustle box
  t.box(-4, -2, 4, 4, -4, -2, shade(tc, 0.92)).box(-4, -2, 5, 5, -4, -2, hullDark); // cupola and hatch lid
  t.box(-3, -3, 5, 5, -1, -1, 0x9fe6ff); // periscope glass
  t.box(1, 2, 4, 4, -3, -2, DARK).box(1, 1, 5, 5, -2, 1, DARK); // roof machine gun
  turret.add(meshOf(t, turretMat));
  for (const s of [-1, 1]) {
    const st = new Mesh(starGeo, starMat);
    st.position.set(s * (5 * U + 0.006), 1 * U, -0.6 * U);
    st.rotation.y = (s * Math.PI) / 2;
    turret.add(st);
  }
  // Antenna on the back corner; whips when the hull moves.
  const antenna = new Group();
  antenna.position.set(3.5 * U, 2 * U, -5.5 * U);
  const antGeo = chamfer.clone();
  antGeo.scale(0.035, 0.95, 0.035);
  geos.push(antGeo);
  const ant = new Mesh(antGeo, antMat);
  ant.position.y = 0.475;
  antenna.add(ant);
  turret.add(antenna);

  // ---------------- Barrel (tilts) ----------------
  barrel.position.set(0, 2 * U, 5 * U);
  const len = opts.boss ? 13 : 11;
  const g = new Cells();
  g.box(-2, 1, -2, 1, 0, 2, hull); // sleeve at the mantlet
  g.box(-1, 0, -1, 0, 3, len, tc); // square barrel
  g.box(-2, 1, -2, 1, len - 5, len - 4, shade(tc, 0.85)); // fume extractor band
  g.box(-2, 1, -2, 1, len + 1, len + 2, hull); // muzzle brake
  g.box(-1, 0, -1, 0, len + 2, len + 2, BORE); // dark bore at the tip
  g.pair(1, 1, -1, 0, len + 1, len + 1, DARK); // brake side ports
  gun.add(meshOf(g, gunMat));
  barrel.add(gun);
  turret.add(barrel);
  body.add(turret);
  root.add(body);

  // ---------------- Tracks and wheels (on the ground) ----------------
  // Each track is a loop of separate shoes on a racetrack path: straights ±A along z, round ends of radius R.
  const R = 0.37;
  const A = 1.0;
  const X = 7 * U; // track centre across
  const P = 4 * A + 2 * Math.PI * R;
  const N = 44;
  const pitch = P / N;
  const shoes = new InstancedMesh(chamfer, trackMat, N * 2);
  shoes.instanceMatrix.setUsage(DynamicDrawUsage);
  shoes.castShadow = true;
  shoes.receiveShadow = true;
  for (let i = 0; i < N * 2; i++) shoes.setColorAt(i, new Color(i % 2 ? TREAD : TRACK));
  inst.push(shoes);
  root.add(shoes);
  // Road wheels (z, centre height, radius), then the drive sprocket (front) and idler (back).
  const wheels: [number, number, number][] = [
    ...[-0.76, -0.38, 0, 0.38, 0.76].map((z) => [z, 0.25, 0.27] as [number, number, number]),
    [A, R, 0.24],
    [-A, R, 0.24],
  ];
  const nWheels = wheels.length * 2;
  const plates = new InstancedMesh(chamfer, wheelMat, nWheels * 2);
  const hubs = new InstancedMesh(chamfer, wheelMat, nWheels);
  for (const im of [plates, hubs]) {
    im.instanceMatrix.setUsage(DynamicDrawUsage);
    im.castShadow = true;
    inst.push(im);
    root.add(im);
  }
  for (let i = 0; i < nWheels * 2; i++) plates.setColorAt(i, new Color(Math.floor(i / 2) % wheels.length >= 5 ? STEEL : WHEEL));
  for (let i = 0; i < nWheels; i++) hubs.setColorAt(i, new Color(HUB));
  const o = new Object3D();

  /** Place and angle on the track loop at distance s: the bottom run goes backwards from the front. */
  const trackPose = (s: number) => {
    let d = ((s % P) + P) % P;
    const r = R - 0.05;
    if (d < 2 * A) {
      o.position.set(0, 0.05, A - d);
      o.rotation.set(0, 0, 0);
      return;
    }
    d -= 2 * A;
    if (d < Math.PI * R) {
      const a = d / R; // round the back, going up
      o.position.set(0, R - Math.cos(a) * r, -A - Math.sin(a) * r);
      o.rotation.set(a, 0, 0);
      return;
    }
    d -= Math.PI * R;
    if (d < 2 * A) {
      o.position.set(0, R + r, -A + d);
      o.rotation.set(0, 0, 0);
      return;
    }
    d -= 2 * A;
    const a = d / R; // round the front, going down
    o.position.set(0, R + Math.cos(a) * r, A + Math.sin(a) * r);
    o.rotation.set(a, 0, 0);
  };

  let travel = 0;
  const place = () => {
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i < N; i++) {
        trackPose(travel + i * pitch);
        o.position.x = side ? X : -X;
        o.scale.set(4 * U, 0.1, pitch * 0.86);
        o.updateMatrix();
        shoes.setMatrixAt(side * N + i, o.matrix);
      }
    }
    shoes.instanceMatrix.needsUpdate = true;
    let w = 0;
    for (const s of [-1, 1]) {
      const x = s * (9 * U + 0.05);
      for (const [z, y, r] of wheels) {
        const ang = travel / r;
        // Two crossed plates make an eight-sided wheel; the hub is a dark square in the middle.
        for (let k = 0; k < 2; k++) {
          o.position.set(x, y, z);
          o.rotation.set(ang + (k * Math.PI) / 4, 0, 0);
          o.scale.set(0.09, r * 1.68, r * 1.68);
          o.updateMatrix();
          plates.setMatrixAt(w * 2 + k, o.matrix);
        }
        o.position.set(x + s * 0.02, y, z);
        o.rotation.set(ang, 0, 0);
        o.scale.set(0.09, r * 0.8, r * 0.8);
        o.updateMatrix();
        hubs.setMatrixAt(w, o.matrix);
        w++;
      }
    }
    plates.instanceMatrix.needsUpdate = true;
    hubs.instanceMatrix.needsUpdate = true;
  };
  place();

  // ---------------- Springs ----------------
  let pitchA = 0; // hull pitch (radians, + = nose up)
  let pitchV = 0;
  let bob = 0; // hull height offset
  let bobV = 0;
  let slide = 0; // hull pushed back by a shot
  let lastSpeed = 0;
  let sway = 0;
  let swayV = 0;
  let clock = Math.random() * 10;
  const kick = (strength = 1) => {
    pitchV += 2.4 * strength;
    bobV -= 0.6 * strength;
    slide = Math.max(slide, 0.1 * strength);
    swayV -= 6 * strength;
  };
  const animate = (dt: number, speed: number) => {
    if (dt <= 0) return;
    if (Math.abs(speed) > 1e-4) {
      travel += speed * dt;
      place();
    }
    // Starting or stopping tips the hull on its springs (nose up when speeding up).
    const accel = Math.max(-40, Math.min(40, (speed - lastSpeed) / dt));
    lastSpeed = speed;
    const target = accel * 0.0035;
    pitchV += ((target - pitchA) * 110 - pitchV * 10) * dt;
    pitchA = Math.max(-0.12, Math.min(0.12, pitchA + pitchV * dt));
    bobV += (-bob * 150 - bobV * 12) * dt;
    bob = Math.max(-0.07, Math.min(0.07, bob + bobV * dt));
    slide *= Math.exp(-dt * 6);
    // Engine shake while driving, a lighter idle rumble otherwise.
    clock += dt;
    const shakeY = Math.sin(clock * 52) * (Math.abs(speed) > 0.05 ? 0.012 : 0.004);
    body.position.set(0, bob + shakeY, -slide);
    body.rotation.x = -pitchA;
    // The antenna whips with the hull.
    swayV += (-sway * 70 - swayV * 3.5 - pitchV * 8 - accel * 0.15) * dt;
    sway = Math.max(-0.5, Math.min(0.5, sway + swayV * dt));
    antenna.rotation.x = sway;
  };

  return {
    root,
    body,
    turret,
    barrel,
    gun,
    materials: mats,
    flashMat: [bodyMat, turretMat, gunMat],
    animate,
    kick,
    dispose,
  };
}
