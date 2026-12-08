/**
 * Blasts, muzzle flashes, flying debris and smoke — all 3D voxel cubes (Roblox-style rule:
 * nothing 2D in the world). Two pooled InstancedMeshes: lit cubes (debris, smoke) and
 * unlit glowing cubes (fire, sparks, flash). One point light flashes with each blast.
 * No allocations during play.
 */
import {
  BoxGeometry,
  Float32BufferAttribute,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PointLight,
  Scene,
  Vector3,
} from "three";

const MAX_LIT = 1100;
const MAX_GLOW = 220;

/** Fire colour ramp over a cube's life (0 → 1): white-hot, yellow, orange, red, dark ember. */
const FIRE = [0xfff6c8, 0xffd23f, 0xff8a1e, 0xf2401c, 0x5a2418].map((h) => new Color(h));

type Kind = 0 | 1 | 2 | 3 | 4; // 0 debris (gravity, bounces), 1 smoke (rises), 2 fire (drag, ramp), 3 spark (gravity, ramp), 4 dust (drifts, fades)

interface Bit {
  p: Vector3;
  v: Vector3;
  r: Vector3;
  rv: Vector3;
  life: number;
  max: number;
  size: number;
  grow: number;
  kind: Kind;
  color: number;
  /** Start point on the fire ramp (0 white-hot … ~0.35 orange), so a fireball has mixed colours. */
  heat: number;
}

/** Unit cube with per-face brightness baked in (top bright, sides mid, bottom dark), so unlit
 *  glowing cubes still read as voxels. */
function shadedCube(): BoxGeometry {
  const g = new BoxGeometry(1, 1, 1);
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z (4 vertices each).
  const shade = [0.86, 0.74, 1, 0.55, 0.93, 0.68];
  const c: number[] = [];
  for (const k of shade) for (let i = 0; i < 4; i++) c.push(k, k, k);
  g.setAttribute("color", new Float32BufferAttribute(c, 3));
  return g;
}

class Pool {
  bits: Bit[] = [];
  mesh: InstancedMesh;
  constructor(scene: Scene, mat: MeshLambertMaterial | MeshBasicMaterial, private max: number, shaded = false) {
    this.mesh = new InstancedMesh(shaded ? shadedCube() : new BoxGeometry(1, 1, 1), mat, max);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, new Color(1, 1, 1));
    scene.add(this.mesh);
  }
  take(): Bit {
    if (this.bits.length < this.max) {
      const b: Bit = { p: new Vector3(), v: new Vector3(), r: new Vector3(), rv: new Vector3(), life: 0, max: 0, size: 0, grow: 0, kind: 0, color: 0, heat: 0 };
      this.bits.push(b);
      return b;
    }
    // Reuse a finished cube, else the one nearest its end.
    let best = this.bits[0];
    let bestK = -1;
    for (const c of this.bits) {
      const k = c.life / (c.max || 1);
      if (k >= 1) return c;
      if (k > bestK) {
        bestK = k;
        best = c;
      }
    }
    return best;
  }
}

export class Effects {
  private lit: Pool;
  private glow: Pool;
  private light: PointLight;
  private lightT = 1;
  private lightMax = 1;
  private lightPeak = 0;
  private tmp = new Object3D();
  private col = new Color();
  private v = new Vector3();
  /** Ground height under a point, so debris bounces and settles on the blasted ground. */
  ground: ((x: number, z: number) => number) | null = null;

  constructor(private scene: Scene) {
    this.lit = new Pool(scene, new MeshLambertMaterial({ color: 0xffffff }), MAX_LIT);
    this.lit.mesh.castShadow = false;
    // Unlit and not tone-mapped so fire cubes read as glowing in any light.
    const gm = new MeshBasicMaterial({ color: 0xffffff, vertexColors: true, fog: false, toneMapped: false });
    this.glow = new Pool(scene, gm, MAX_GLOW, true);
    this.glow.mesh.renderOrder = 3;
    // Always in the scene (intensity 0 when idle) so materials never recompile mid-battle.
    this.light = new PointLight(0xffa040, 0, 26, 1.6);
    scene.add(this.light);
  }

  private spawn(pool: Pool, kind: Kind, p: Vector3, v: Vector3, size: number, life: number, color = 0, grow = 0): Bit {
    const b = pool.take();
    b.p.copy(p);
    b.v.copy(v);
    b.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    const spin = kind === 1 ? 2 : 12;
    b.rv.set((Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin);
    b.life = 0;
    b.max = life;
    b.size = size;
    b.grow = grow;
    b.kind = kind;
    b.color = color;
    b.heat = Math.random() * 0.3;
    return b;
  }

  private flashLight(x: number, y: number, z: number, peak: number, dur: number) {
    this.light.position.set(x, y, z);
    this.lightPeak = peak;
    this.lightT = 0;
    this.lightMax = dur;
  }

  /** A blast: a voxel fireball (white-hot core, rolling fire cubes, sparks), a ground ring, debris and smoke. */
  blast(x: number, y: number, z: number, r: number, colors: number[], big = false) {
    const p = new Vector3(x, y + 0.3, z);
    const s = big ? 1.25 : 1;
    // Core: a few big cubes that swell fast and burn out.
    for (let i = 0; i < 7; i++) {
      const q = this.v.set((Math.random() - 0.5) * r * 0.7, Math.random() * r * 0.5, (Math.random() - 0.5) * r * 0.7).add(p);
      this.spawn(this.glow, 2, q, new Vector3(0, 2 + Math.random() * 2, 0), r * 0.3 * s, 0.4 + Math.random() * 0.15, 0, 1.5).heat = 0;
    }
    // Rolling fire: cubes pushed out and up, slowed by drag.
    const nf = Math.min(46, Math.round((14 + r * 5) * s));
    for (let i = 0; i < nf; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * 1.1;
      const sp = (4 + Math.random() * 7) * Math.sqrt(r / 3) * s;
      const v = new Vector3(Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 2, Math.sin(a) * Math.cos(e) * sp);
      this.spawn(this.glow, 2, p, v, (0.35 + Math.random() * 0.45) * Math.sqrt(r / 2) * s, 0.45 + Math.random() * 0.35, 0, 0.8);
    }
    // Sparks: small hot cubes thrown high.
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 6 + Math.random() * 8;
      const v = new Vector3(Math.cos(a) * sp, 9 + Math.random() * 9, Math.sin(a) * sp);
      this.spawn(this.glow, 3, p, v, 0.16 + Math.random() * 0.12, 0.7 + Math.random() * 0.5);
    }
    // Ground ring: flat fire cubes racing outward.
    const ring = 14;
    for (let i = 0; i < ring; i++) {
      const a = (i / ring) * Math.PI * 2;
      const v = new Vector3(Math.cos(a) * r * 3.4, 0.3, Math.sin(a) * r * 3.4);
      this.spawn(this.glow, 2, new Vector3(x, y + 0.15, z), v, 0.55 * s, 0.32, 0, -0.4);
    }
    // A few loose bits in the ground's colours (the carved cells themselves fly via chunk()).
    const n = Math.min(14, Math.round(4 + r * 2));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 7;
      const v = new Vector3(Math.cos(a) * sp, 5 + Math.random() * 9, Math.sin(a) * sp);
      this.spawn(this.lit, 0, p, v, 0.25 + Math.random() * 0.35, 1.1 + Math.random() * 0.8, colors[i % colors.length]);
    }
    // Smoke: grey cubes that roll up after the fire.
    for (let i = 0; i < 9; i++) {
      const v = new Vector3((Math.random() - 0.5) * 2.5, 2 + Math.random() * 2, (Math.random() - 0.5) * 2.5);
      const q = p.clone().add(new Vector3((Math.random() - 0.5) * r, Math.random() * r * 0.5, (Math.random() - 0.5) * r));
      this.spawn(this.lit, 1, q, v, (0.6 + Math.random() * 0.5) * s, 1.4 + Math.random() * 0.9, i % 3 ? 0x8d8680 : 0x5e5853);
    }
    this.flashLight(x, y + r * 0.6, z, big ? 9 : 6, big ? 0.5 : 0.35);
  }

  /** Muzzle flash: a burst of glowing cubes at the barrel tip, pushed along the barrel, and a puff. */
  muzzle(x: number, y: number, z: number, flash = true, dir?: { x: number; y: number; z: number }) {
    const p = new Vector3(x, y, z);
    const d = dir ? new Vector3(dir.x, dir.y, dir.z).normalize() : new Vector3(0, 0.4, 1).normalize();
    if (flash) {
      this.spawn(this.glow, 2, p, d.clone().multiplyScalar(3), 0.55, 0.14, 0, 1.6);
      for (let i = 0; i < 7; i++) {
        const v = d.clone().multiplyScalar(6 + Math.random() * 8).add(new Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4));
        this.spawn(this.glow, 2, p, v, 0.28 + Math.random() * 0.22, 0.14 + Math.random() * 0.08);
      }
      this.flashLight(x, y, z, 3, 0.12);
    }
    for (let i = 0; i < 6; i++) {
      const v = d.clone().multiplyScalar(1.5).add(new Vector3((Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2));
      this.spawn(this.lit, 1, p, v, 0.35 + Math.random() * 0.3, 0.8, i % 2 ? 0xd9d2c8 : 0xa8a29b);
    }
  }

  /** Smoke cubes left behind a flying shell (rockets leave a hot trail). */
  trail(x: number, y: number, z: number, hot = false) {
    const p = new Vector3(x, y, z);
    const v = new Vector3((Math.random() - 0.5) * 0.4, 0.3, (Math.random() - 0.5) * 0.4);
    if (hot) {
      // Rocket: a fire tail and a thick smoke line.
      this.spawn(this.glow, 2, p, v, 0.34, 0.28, 0, 0.3);
      this.spawn(this.lit, 1, p, v.clone().multiplyScalar(0.5), 0.3, 1.1, Math.random() < 0.5 ? 0xd8d2cc : 0xb8b2ac);
    } else {
      // Shell: a short glowing tracer streak and a thin smoke line.
      this.spawn(this.glow, 3, p, v.clone().multiplyScalar(0.2), 0.14, 0.2).heat = 0.15;
      this.spawn(this.lit, 1, p, v, 0.18, 0.7, 0xf2eeea);
    }
  }

  /** Real cells knocked out of the ground or a wall: they fly out from the blast, bounce and settle. */
  chunk(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, color: number, life = 1.8 + Math.random() * 1.2) {
    this.spawn(this.lit, 0, this.v.set(x, y, z), new Vector3(vx, vy, vz), size, life, color);
  }

  /** A damaged tank: a thin line of smoke from a hit spot (darker when it is burning). */
  smoke(x: number, y: number, z: number, dark: boolean) {
    const p = this.v.set(x + (Math.random() - 0.5) * 0.2, y + 0.3, z + (Math.random() - 0.5) * 0.2);
    const v = new Vector3((Math.random() - 0.5) * 0.4 + 0.25, 2 + Math.random() * 1.2, (Math.random() - 0.5) * 0.4);
    const c = dark ? (Math.random() < 0.5 ? 0x2e2a28 : 0x45403c) : Math.random() < 0.5 ? 0x7a7470 : 0x5e5955;
    this.spawn(this.lit, 1, p, v, 0.15 + Math.random() * 0.12, 1 + Math.random() * 0.6, c);
  }

  /** A badly hurt tank: small flames licking up from a hit spot. */
  flame(x: number, y: number, z: number) {
    const p = this.v.set(x + (Math.random() - 0.5) * 0.3, y + 0.05, z + (Math.random() - 0.5) * 0.3);
    const v = new Vector3((Math.random() - 0.5) * 0.5, 1.2 + Math.random() * 1.2, (Math.random() - 0.5) * 0.5);
    this.spawn(this.glow, 2, p, v, 0.14 + Math.random() * 0.14, 0.3 + Math.random() * 0.2, 0, 0.3).heat = 0.2 + Math.random() * 0.25;
  }

  /** Dust kicked up by tracks: soft cubes that drift up and fade. */
  dust(x: number, y: number, z: number, vx: number, vz: number, size: number, color: number) {
    const b = this.spawn(this.lit, 4, this.v.set(x, y, z), new Vector3(vx, 0.6 + Math.random() * 0.8, vz), size, 0.7 + Math.random() * 0.5, color);
    b.rv.multiplyScalar(0.2);
  }

  /** Wreck: burning cubes and a dark smoke column for a destroyed tank. */
  wreck(x: number, y: number, z: number) {
    const p = new Vector3(x, y + 1, z);
    for (let i = 0; i < 16; i++) {
      const v = new Vector3((Math.random() - 0.5) * 6, 4 + Math.random() * 8, (Math.random() - 0.5) * 6);
      this.spawn(this.lit, 0, p, v, 0.3 + Math.random() * 0.4, 1.5 + Math.random(), 0x333333);
    }
    for (let i = 0; i < 14; i++) {
      const v = new Vector3((Math.random() - 0.5) * 3, 3 + Math.random() * 4, (Math.random() - 0.5) * 3);
      this.spawn(this.glow, 2, p, v, 0.5 + Math.random() * 0.4, 0.6 + Math.random() * 0.4, 0, 0.6);
    }
    for (let i = 0; i < 12; i++) {
      const v = new Vector3((Math.random() - 0.5) * 1.8, 2.5 + Math.random() * 2.5, (Math.random() - 0.5) * 1.8);
      this.spawn(this.lit, 1, p, v, 0.35 + Math.random() * 0.3, 1.6 + Math.random(), i % 2 ? 0x4a4542 : 0x3a3633);
    }
  }

  private draw(pool: Pool, dt: number) {
    let n = 0;
    for (const b of pool.bits) {
      if (b.life >= b.max) continue;
      b.life += dt;
      if (b.life >= b.max) continue;
      if (b.kind === 1) {
        b.v.multiplyScalar(1 - 1.5 * dt);
        b.v.y += 0.8 * dt;
      } else if (b.kind === 4) {
        b.v.multiplyScalar(1 - 2.5 * dt);
        b.v.y += 0.3 * dt;
      } else if (b.kind === 2) {
        b.v.multiplyScalar(Math.max(0, 1 - 4 * dt));
        b.v.y += 3 * dt; // hot air rises
      } else {
        b.v.y -= 22 * dt;
      }
      b.p.addScaledVector(b.v, dt);
      if (b.kind === 0) {
        if (b.p.y < -1) b.life = b.max;
        else if (this.ground) {
          // Bounce off the ground, lose speed, then lie still until it shrinks away.
          const gy = this.ground(b.p.x, b.p.z) + b.size * 0.5;
          if (b.p.y < gy && b.p.y > gy - 1.2) {
            b.p.y = gy;
            b.v.y = Math.abs(b.v.y) * 0.3;
            b.v.x *= 0.55;
            b.v.z *= 0.55;
            b.rv.multiplyScalar(0.45);
            if (b.v.y < 1) {
              b.v.y = 0;
              b.rv.multiplyScalar(0.3);
            }
          }
        }
      }
      b.r.addScaledVector(b.rv, dt);
      const k = b.life / b.max;
      let s: number;
      if (b.kind === 1) s = b.size * (1 + k * 1.8) * (1 - k * 0.6);
      else if (b.kind === 4) s = b.size * (0.6 + k * 1.2) * (1 - k * k);
      else if (b.kind === 0) s = b.size * Math.min(1, (b.max - b.life) / 0.35);
      else if (b.kind === 2) s = b.size * (1 + b.grow * Math.min(1, k * 3)) * (1 - k * k);
      else s = b.size * (1 - k * k);
      this.tmp.position.copy(b.p);
      this.tmp.rotation.set(b.r.x, b.r.y, b.r.z);
      this.tmp.scale.setScalar(Math.max(0.001, s));
      this.tmp.updateMatrix();
      pool.mesh.setMatrixAt(n, this.tmp.matrix);
      if (b.kind >= 2) {
        const f = Math.min(0.999, b.heat + Math.pow(k, 1.4) * (1 - b.heat)) * (FIRE.length - 1);
        const i = Math.floor(f);
        this.col.copy(FIRE[i]).lerp(FIRE[i + 1], f - i);
      } else if (b.kind === 1 || b.kind === 4) {
        // Smoke and dust lighten as they thin.
        this.col.setHex(b.color).offsetHSL(0, 0, k * 0.25);
      } else {
        this.col.setHex(b.color);
      }
      pool.mesh.setColorAt(n, this.col);
      n++;
    }
    pool.mesh.count = n;
    pool.mesh.instanceMatrix.needsUpdate = true;
    if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number) {
    this.draw(this.lit, dt);
    this.draw(this.glow, dt);
    if (this.lightT < this.lightMax) {
      this.lightT += dt;
      const k = Math.min(1, this.lightT / this.lightMax);
      this.light.intensity = this.lightPeak * (1 - k) * (1 - k) * 40;
    } else this.light.intensity = 0;
  }

  clear() {
    this.lit.bits.length = 0;
    this.glow.bits.length = 0;
    this.lit.mesh.count = 0;
    this.glow.mesh.count = 0;
    this.light.intensity = 0;
    this.lightT = this.lightMax;
  }

  dispose() {
    for (const pool of [this.lit, this.glow]) {
      this.scene.remove(pool.mesh);
      pool.mesh.geometry.dispose();
      (pool.mesh.material as MeshBasicMaterial).dispose();
      pool.mesh.dispose();
    }
    this.scene.remove(this.light);
    this.light.dispose();
  }
}
