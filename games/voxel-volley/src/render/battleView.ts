/**
 * Draws one Battle. Reads the battle state every frame; never changes it.
 * Terrain and walls are InstancedMeshes rebuilt only when a blast carves them.
 */
import {
  AmbientLight,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DynamicDrawUsage,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  Vector3,
  Fog,
  type BufferGeometry,
  type Material,
} from "three";
import type { Battle, BattleEvent, Tank } from "../core/battle";
import { DEG } from "../core/ballistics";
import { TANK_HEIGHT } from "../core/constants";
import { BASE_TOP, CELL, HALF_WIDTH, Mat } from "../core/terrain";
import { CameraRig } from "./cameraRig";
import { Effects } from "./effects";
import type { Engine } from "./engine";
import { BOSS_COLORS, DUMMY_COLORS, ENEMY_COLORS, SKINS, THEMES, type Theme } from "./palette";
import { buildTank, type TankView } from "./tankModel";
import { World } from "./world";
import { ShotKit, type ShotView } from "./shellModel";
import { blockTexture, Face, hash3, meshVoxels, noise2 } from "./voxelMesh";

const DOTS = 160;
/** Road slices along z (in cells) rebuilt separately after a blast. */
const CHUNK = 16;
/** How far the aim and shell cameras look across the road (degrees), so shots and blasts show from the side. */
const AIM_VIEW_DEG = 18;
const AIM_VIEW_DEG_PORTRAIT = 15;

export interface ViewEvents {
  onDamage?: (side: string, amount: number, screen: { x: number; y: number } | null, direct: boolean) => void;
}

export class BattleView {
  readonly theme: Theme;
  readonly rig: CameraRig;
  readonly effects: Effects;
  private root = new Group();
  private disposables: { dispose(): void }[] = [];
  private world: World;
  private chunks: (Mesh | null)[] = [];
  private terrainMat!: MeshLambertMaterial;
  private col2 = new Color();
  private scorch: { x: number; y: number; z: number; r: number }[] = [];
  private tankViews = new Map<number, TankView>();
  private propViews = new Map<number, Group>();
  private shellMeshes: ShotView[] = [];
  private shots = new ShotKit();
  private dots: InstancedMesh;
  private lastDots: InstancedMesh;
  private col = new Color();
  private lastImpact = new Vector3();
  private sun: DirectionalLight;
  private trailTick = 0;
  /** When true the aim preview shows the whole path with wind (the hint). */
  hint = false;
  private time = 0;

  constructor(private engine: Engine, private battle: Battle, skinId: string, private events: ViewEvents = {}) {
    this.theme = THEMES[battle.mission.theme];
    const t = this.theme;
    const scene = engine.scene;
    scene.add(this.root);
    this.rig = new CameraRig(engine.camera);
    this.effects = new Effects(scene);
    this.effects.ground = (x, z) => battle.terrain.groundAt(x, z);

    // Sky dome, clouds, landscape, sea and scenery; fog blends it all into the horizon.
    this.world = new World(t, { zMin: battle.terrain.zMin, zMax: battle.terrain.zMax, seed: battle.mission.n * 977 + 3, flat: engine.opts.flat });
    this.root.add(this.world.root);
    scene.background = new Color(t.fog);
    scene.fog = new Fog(t.fog, 70, 280);

    // Lights: hemisphere + one sun with shadows over the road.
    const hemi = new HemisphereLight(t.hemiSky, t.hemiGround, 1.4);
    this.root.add(hemi);
    this.root.add(new AmbientLight(0xffffff, 0.25));
    this.sun = new DirectionalLight(t.sun, t.sunIntensity);
    const D = battle.mission.distance;
    this.sun.position.set(-30, 60, D / 2 - 25);
    this.sun.target.position.set(0, 0, D / 2);
    this.sun.castShadow = engine.renderer.shadowMap.enabled;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -D / 2 - 16;
    sc.right = D / 2 + 16;
    sc.top = 24;
    sc.bottom = -24;
    sc.near = 1;
    sc.far = 160;
    this.sun.shadow.bias = -0.0008;
    this.root.add(this.sun, this.sun.target);

    this.buildTerrainMeshes();
    for (const tk of battle.tanks) this.addTank(tk, skinId);
    this.skinId = skinId;
    this.buildProps();

    // Shells.
    this.disposables.push(this.shots);
    for (let i = 0; i < 12; i++) {
      const m = i < 2 ? this.shots.rocket() : this.shots.shell();
      m.root.visible = false;
      this.root.add(m.root);
      this.shellMeshes.push(m);
    }

    // Aim line: 3D dashes (white voxel bars) along the shot path, as in the HUD design.
    const mkDashes = (opacity: number, thick: number) => {
      const g = new BoxGeometry(thick, thick, 1);
      const m = new MeshBasicMaterial({ color: 0xffffff, transparent: opacity < 1, opacity, fog: false, toneMapped: false });
      const im = new InstancedMesh(g, m, DOTS);
      im.instanceMatrix.setUsage(DynamicDrawUsage);
      im.count = 0;
      im.frustumCulled = false;
      im.renderOrder = 4;
      this.root.add(im);
      this.disposables.push(g, m, im);
      return im;
    };
    this.dots = mkDashes(1, 0.3);
    this.lastDots = mkDashes(0.45, 0.2);

    // Red arrow over the enemy so it can always be found, even behind a wall.
    const mgeo = this.geo(new CylinderGeometry(0.75, 0.0, 1.2, 4));
    this.marker = new Mesh(mgeo, new MeshBasicMaterial({ color: 0xff4b3a, fog: false }));
    this.disposables.push(this.marker.material as MeshBasicMaterial);
    this.root.add(this.marker);

    const p = battle.player;
    this.rig.snap(new Vector3(14, 22, D * 0.5 - 30), new Vector3(0, BASE_TOP, D * 0.55));
    this.aimCamera(p, 1.2);
  }

  private skinId = "olive";
  private marker!: Mesh;

  // ---------------- Building ----------------

  private mat(color: number): MeshLambertMaterial {
    const m = new MeshLambertMaterial({ color });
    this.disposables.push(m);
    return m;
  }

  private geo<T extends BufferGeometry>(g: T): T {
    this.disposables.push(g);
    return g;
  }

  private buildTerrainMeshes() {
    const tr = this.battle.terrain;
    this.terrainMat = new MeshLambertMaterial({ vertexColors: true, map: blockTexture(0.45) });
    this.disposables.push(this.terrainMat);
    this.chunks = new Array(Math.ceil(tr.nz / CHUNK)).fill(null);
    this.syncTerrain();
  }

  /** Ground and walls as one grid; outside the road, ground continues flat at BASE_TOP. */
  private grid = {
    at: (i: number, j: number, k: number): number => {
      const tr = this.battle.terrain;
      if (j < 0) return Mat.Rock;
      if (i < 0 || i >= tr.nx || k < 0 || k >= tr.nz) return j < BASE_TOP / CELL ? Mat.Dirt : 0;
      return tr.wallAtCell(i, j, k) || tr.groundAtCell(i, j, k);
    },
  };

  /** Colour of a road cell: grass patches on top, banded dirt and rock in the sides, scorch near blasts. */
  private cellColor = (i: number, j: number, k: number, mat: number, face: Face, out: Color) => {
    const t = this.theme;
    const h = hash3(i, j, k);
    if (mat === Mat.Top) {
      if (face === Face.PY) {
        const n = noise2(i * 0.16, k * 0.16, 11);
        out.setHex(t.top).lerp(this.col2.setHex(t.topAlt), Math.min(1, Math.max(0, (n - 0.35) * 2.2)));
        // A worn track down the middle of the road, with ragged edges.
        const x = Math.abs((i + 0.5) * CELL - HALF_WIDTH);
        const edge = 2.1 + noise2(i * 0.5, k * 0.35, 4) * 1.1;
        if (x < edge) out.lerp(this.col2.setHex(t.dirt), x < edge - 0.5 ? 0.42 : 0.24);
        out.multiplyScalar(0.95 + h * 0.1);
      } else out.setHex(t.topAlt).multiplyScalar(0.86 + h * 0.06);
    } else if (mat === Mat.Dirt) {
      out.setHex(t.dirt).multiplyScalar(((j >> 1) & 1 ? 0.93 : 1.02) * (0.93 + h * 0.12));
    } else if (mat === Mat.Rock) {
      out.setHex(t.rock).multiplyScalar(((j >> 1) % 3 === 0 ? 0.9 : 1) * (0.88 + h * 0.16));
    } else {
      const tr = this.battle.terrain;
      if (mat === Mat.Steel) out.setHex(0x6d7884).multiplyScalar((j & 1 ? 0.9 : 1.04) * (0.95 + h * 0.08));
      else {
        out.setHex(mat === Mat.BrickDark ? t.brickDark : t.brick);
        // Stone and reinforced walls: the world's brick colour weathered towards grey stone.
        if (tr.wallTier > 1) out.lerp(this.col2.setHex(tr.wallTier === 3 ? 0x8a8d90 : 0xa39e94), tr.wallTier === 3 ? 0.55 : 0.4);
        out.multiplyScalar(0.94 + h * 0.1);
      }
      // A cracked cell (hit, not broken) darkens with each hit, with a few deeper cracks.
      const hp = tr.wallHpAtCell(i, j, k);
      if (hp && hp < tr.wallTier) {
        const lost = 1 - hp / tr.wallTier;
        out.multiplyScalar(1 - lost * 0.55 - (h < 0.3 ? 0.18 : 0));
      }
    }
    // Scorch: blasted ground stays dark around each crater.
    if (this.scorch.length) {
      const x = (i + 0.5) * CELL - HALF_WIDTH;
      const y = (j + 0.5) * CELL;
      const z = (k + 0.5) * CELL + this.battle.terrain.zMin;
      let burn = 0;
      for (const s of this.scorch) {
        const d = Math.hypot(x - s.x, y - s.y, z - s.z);
        const reach = s.r + 0.9;
        if (d < reach) burn = Math.max(burn, 1 - d / reach);
      }
      if (burn > 0) out.lerp(this.col2.setHex(0x2e2621), Math.min(0.78, Math.sqrt(burn) * 0.85 + (h - 0.5) * 0.1));
    }
  };

  private syncTerrain() {
    const tr = this.battle.terrain;
    if (tr.dirtyK1 < tr.dirtyK0) return;
    // A cell's faces and corner shading depend on its neighbours: redraw one cell past each side.
    const c0 = Math.max(0, Math.floor((tr.dirtyK0 - 1) / CHUNK));
    const c1 = Math.min(this.chunks.length - 1, Math.floor((tr.dirtyK1 + 1) / CHUNK));
    tr.clearDirty();
    for (let c = c0; c <= c1; c++) {
      const old = this.chunks[c];
      if (old) {
        this.root.remove(old);
        old.geometry.dispose();
      }
      const geo = meshVoxels(
        this.grid,
        { i0: 0, i1: tr.nx - 1, j0: 0, j1: tr.ny - 1, k0: c * CHUNK, k1: Math.min(tr.nz - 1, c * CHUNK + CHUNK - 1) },
        this.cellColor,
        { cell: CELL, ox: -HALF_WIDTH, oy: 0, oz: tr.zMin, skipBottom: true },
      );
      if (!geo) {
        this.chunks[c] = null;
        continue;
      }
      const mesh = new Mesh(geo, this.terrainMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.root.add(mesh);
      this.chunks[c] = mesh;
    }
  }

  /** Cells a blast knocked out fly as real voxel chunks in their own colours. */
  private spawnChunks(x: number, y: number, z: number, r: number) {
    const log = this.battle.terrain.removed;
    const n = log.length / 4;
    if (!n) return;
    const tr = this.battle.terrain;
    const want = Math.min(n, 70);
    const step = n / want;
    for (let s = 0; s < want; s++) {
      const o = Math.floor(s * step + Math.random() * step * 0.99) * 4;
      const px = log[o];
      const py = log[o + 1];
      const pz = log[o + 2];
      const i = Math.floor((px + HALF_WIDTH) / CELL);
      const j = Math.floor(py / CELL);
      const k = Math.floor((pz - tr.zMin) / CELL);
      this.cellColor(i, j, k, log[o + 3], Face.PY, this.col);
      const dx = px - x;
      const dz = pz - z;
      const d = Math.max(0.3, Math.hypot(dx, dz));
      const sp = (3 + Math.random() * 5) * Math.sqrt(r / 2.4);
      this.effects.chunk(px, py + 0.2, pz, (dx / d) * sp + (Math.random() - 0.5) * 2, 5 + Math.random() * 8 + Math.max(0, py - y) * 2, (dz / d) * sp + (Math.random() - 0.5) * 2, CELL * (0.6 + Math.random() * 0.4), this.col.getHex());
    }
    log.length = 0;
  }

  private addScorch(x: number, y: number, z: number, r: number) {
    this.scorch.push({ x, y, z, r });
    if (this.scorch.length > 40) this.scorch.shift();
    this.battle.terrain.markDirty(Math.floor((z - r - 1 - this.battle.terrain.zMin) / CELL), Math.ceil((z + r + 1 - this.battle.terrain.zMin) / CELL));
  }

  private buildProps() {
    const box = this.geo(new BoxGeometry(1, 1, 1));
    const cyl = this.geo(new CylinderGeometry(0.55, 0.55, 1.3, 10));
    // Crate colours from the world art (wood), with red bands that mark it as explosive.
    const crateMat = this.mat(0xf4a659);
    const crateTrim = this.mat(0xe8402e);
    const barrelMat = this.mat(0xf08a24);
    const barrelBand = this.mat(0x3a3a3a);
    for (const p of this.battle.props) {
      const g = new Group();
      if (p.kind === "crate") {
        const b = new Mesh(box, crateMat);
        b.scale.set(1.3, 1.3, 1.3);
        b.position.y = 0.65;
        const s1 = new Mesh(box, crateTrim);
        s1.scale.set(1.34, 0.22, 1.34);
        s1.position.y = 0.65;
        const s2 = new Mesh(box, crateTrim);
        s2.scale.set(0.22, 1.34, 1.34);
        s2.position.y = 0.65;
        g.add(b, s1, s2);
      } else {
        const b = new Mesh(cyl, barrelMat);
        b.position.y = 0.65;
        const b1 = new Mesh(cyl, barrelBand);
        b1.scale.set(1.04, 0.1, 1.04);
        b1.position.y = 0.35;
        const b2 = b1.clone();
        b2.position.y = 0.95;
        g.add(b, b1, b2);
      }
      g.traverse((o) => {
        o.castShadow = true;
        o.receiveShadow = true;
      });
      g.position.set(p.x, p.y, p.z);
      this.root.add(g);
      this.propViews.set(p.id, g);
    }
  }

  private addTank(tk: Tank, skinId: string) {
    const skin = SKINS.find((s) => s.id === skinId) ?? SKINS[0];
    const colors = tk.side === "player" ? skin : tk.dummy ? DUMMY_COLORS : tk.boss ? BOSS_COLORS : ENEMY_COLORS;
    const v = buildTank(colors, { boss: tk.boss, dummy: tk.dummy });
    v.root.scale.setScalar(tk.size);
    this.root.add(v.root);
    this.tankViews.set(tk.id, v);
  }

  private removeTank(id: number) {
    const v = this.tankViews.get(id);
    if (!v) return;
    this.root.remove(v.root);
    v.dispose();
    this.tankViews.delete(id);
  }

  // ---------------- Per frame ----------------

  /** Handles one battle event (effects, camera shake). The UI handles banners and sounds. */
  handle(e: BattleEvent) {
    const t = this.theme;
    switch (e.type) {
      case "blast":
        this.effects.blast(e.x, e.y, e.z, e.r, [t.top, t.dirt, t.brick, 0xf28330], e.big);
        this.spawnChunks(e.x, e.y, e.z, e.r);
        this.addScorch(e.x, e.y, e.z, e.r);
        this.lastImpact.set(e.x, e.y, e.z);
        this.rig.shake(e.big ? 0.5 : 0.3);
        break;
      case "propBlast":
        this.effects.blast(e.x, e.y, e.z, e.r * 1.4, [0xff6a2a, 0xffd24a, 0x3a3a3a, t.dirt], true);
        this.spawnChunks(e.x, e.y, e.z, e.r);
        this.addScorch(e.x, e.y, e.z, e.r);
        this.lastImpact.set(e.x, e.y, e.z);
        this.rig.shake(0.6);
        break;
      case "fire": {
        const shooter = e.side === "player" ? this.battle.player : this.battle.enemy;
        this.tankViews.get(shooter.id)?.kick(e.kind === "rocket" ? 1.3 : 1);
        const sh = this.battle.shells[this.battle.shells.length - 1];
        this.effects.muzzle(e.x, e.y, e.z, true, sh?.v);
        if (e.side === "player") this.rig.shake(0.15);
        break;
      }
      case "destroyed": {
        const tk = this.battle.tanks.find((x) => x.id === e.id);
        const v = this.tankViews.get(e.id);
        const s = tk?.size ?? 1;
        this.effects.blast(e.x, e.y + 0.9 * s, e.z, 2.4 * s, [0x2a2626, 0x3a3533, 0xf28330], true);
        if (v) this.blowUp(v.explode(), e.x, e.y + 0.8 * s, e.z);
        this.effects.wreck(e.x, e.y, e.z);
        this.rig.shake(0.8);
        break;
      }
      case "damage": {
        this.events.onDamage?.(e.side, e.amount, this.engine.project(e.x, e.y, e.z), e.direct);
        const tk = this.battle.tanks.find((x) => x.id === e.id);
        const v = this.tankViews.get(e.id);
        if (!tk || !v) break;
        const power = Math.max(0.25, Math.min(1, (e.amount / tk.maxHp) * 2.5));
        const out = this.tmpV.set(e.ax, e.ay, e.az);
        // Knocked-off blocks fly away from the hit.
        for (const c of v.damage(out, power)) {
          const dx = c.x - e.ax, dy = c.y - e.ay, dz = c.z - e.az;
          const l = Math.hypot(dx, dy, dz) || 1;
          const sp = 3 + Math.random() * 4;
          this.effects.chunk(c.x, c.y, c.z, (dx / l) * sp + (Math.random() - 0.5) * 2, 3 + Math.random() * 5, (dz / l) * sp + (Math.random() - 0.5) * 2, c.size * 1.25, c.color);
        }
        break;
      }
      case "tankRemoved":
        this.removeTank(e.id);
        break;
      case "tankAdded": {
        const tk = this.battle.tanks.find((x) => x.id === e.id);
        if (tk) this.addTank(tk, this.skinId);
        break;
      }
      case "split":
        this.effects.muzzle(e.x, e.y, e.z);
        break;
    }
  }

  update(dt: number) {
    this.time += dt;
    this.syncTerrain();
    const b = this.battle;
    for (const tk of b.tanks) {
      let v = this.tankViews.get(tk.id);
      if (!v) continue;
      if (tk.alive && v.wrecked) {
        // Repaired after being destroyed: a fresh tank.
        this.removeTank(tk.id);
        this.addTank(tk, this.skinId);
        v = this.tankViews.get(tk.id);
        if (!v) continue;
      }
      // Speed from how far it moved since the last frame (drives the tracks, wheels and springs).
      const last = this.lastZ.get(tk.id) ?? tk.z;
      this.lastZ.set(tk.id, tk.z);
      const speed = dt > 0 ? ((tk.z - last) / dt) * tk.facing : 0;
      v.animate(dt, tk.alive ? speed : 0);
      if (tk.alive) this.driveEffects(tk, speed, dt);
      v.root.position.set(tk.x, tk.y, tk.z);
      v.root.rotation.y = tk.facing > 0 ? 0 : Math.PI;
      v.turret.rotation.y = tk.yaw * DEG * tk.facing;
      v.barrel.rotation.x = -tk.elev * DEG;
      // Recoil: the barrel snaps back and eases home.
      const rk = Math.min(1, tk.recoil / 0.3);
      v.gun.position.z = -0.34 * rk * rk;
      if (tk.alive) this.damageEffects(tk, v, dt);
      for (const m of v.flashMat) m.emissive.setScalar(tk.flash > 0 ? 0.6 : 0);
    }
    const en = b.enemy;
    this.marker.visible = en.alive && b.phase !== "won";
    this.marker.position.set(en.x, en.y + TANK_HEIGHT * en.size + 2.2 + Math.sin(this.time * 4) * 0.3, en.z);
    this.marker.rotation.y = this.time * 2;
    const md = this.engine.camera.position.distanceTo(this.marker.position);
    this.marker.scale.setScalar(Math.max(1, md / 30));
    for (const p of b.props) {
      const g = this.propViews.get(p.id);
      if (!g) continue;
      g.visible = p.alive;
      g.position.set(p.x, p.y, p.z);
      if (p.fuse >= 0) g.scale.setScalar(1 + Math.sin(this.time * 60) * 0.08);
    }
    // Shells.
    let si = 0;
    let rockets = 0;
    let shells = 2;
    this.trailTick += dt;
    const puff = this.trailTick > 0.03;
    if (puff) this.trailTick = 0;
    for (const s of b.shells) {
      if (!s.alive) continue;
      const idx = s.kind === "rocket" ? rockets++ : shells++;
      const shot = this.shellMeshes[idx];
      if (!shot) continue;
      const m = shot.root;
      m.visible = true;
      m.position.set(s.p.x, s.p.y, s.p.z);
      m.lookAt(s.p.x + s.v.x, s.p.y + s.v.y, s.p.z + s.v.z);
      m.scale.setScalar(s.kind === "bomblet" ? 0.75 : 1.15);
      shot.spin.rotation.z += dt * (s.kind === "rocket" ? 9 : 14);
      if (shot.flame) shot.flame.scale.z = 0.3 * (0.75 + Math.random() * 0.6);
      si++;
      if (puff && s.kind !== "bomblet") this.effects.trail(s.p.x - s.v.x * 0.03, s.p.y - s.v.y * 0.03, s.p.z - s.v.z * 0.03, s.kind === "rocket");
    }
    for (let i = 0; i < this.shellMeshes.length; i++) {
      if (i < 2 ? i >= rockets : i >= shells) this.shellMeshes[i].root.visible = false;
    }
    void si;
    this.updateDots();
    this.updateCamera();
    this.effects.update(dt);
    this.rig.update(dt);
    this.world.update(dt, this.engine.camera);
  }

  private lastZ = new Map<number, number>();
  private tmpV = new Vector3();
  private smokeT = new Map<number, number>();
  private flameT = new Map<number, number>();
  private dustT = 0;
  private exhaustT = 0;

  /** A destroyed tank's blocks fly out from its middle, bounce and lie on the ground a while. */
  private blowUp(blocks: { x: number; y: number; z: number; color: number; size: number }[], cx: number, cy: number, cz: number) {
    // Low-power mode throws half as many (bigger) blocks.
    const thin = this.engine.opts.flat;
    for (let i = 0; i < blocks.length; i += thin ? 2 : 1) {
      const c = blocks[i];
      const dx = c.x - cx, dy = c.y - cy, dz = c.z - cz;
      const l = Math.hypot(dx, dy, dz) || 1;
      const sp = 4 + Math.random() * 7;
      this.effects.chunk(
        c.x,
        c.y,
        c.z,
        (dx / l) * sp + (Math.random() - 0.5) * 3,
        5 + Math.max(0, dy / l) * 5 + Math.random() * 7,
        (dz / l) * sp + (Math.random() - 0.5) * 3,
        thin ? c.size * 1.3 : c.size,
        c.color,
        3.5 + Math.random() * 2.5,
      );
    }
  }

  /** Smoke from a tank under half health, flames too under 30%, from where it was hit. */
  private damageEffects(tk: Tank, v: TankView, dt: number) {
    const k = tk.hp / tk.maxHp;
    if (k >= 0.5 || v.wrecked) return;
    const fire = k < 0.3;
    const at = (n: number) => {
      if (v.hitSpot(n, this.tmpV) || v.hitSpot(0, this.tmpV)) return this.tmpV;
      // No hit recorded: the engine deck.
      return this.tmpV.set(tk.x, tk.y + 1.1 * tk.size, tk.z - 0.9 * tk.size * tk.facing);
    };
    let t = (this.smokeT.get(tk.id) ?? 0) + dt;
    const every = fire ? 0.09 : 0.15;
    while (t > every) {
      t -= every;
      const p = at(Math.random() < 0.6 ? 0 : 1);
      this.effects.smoke(p.x, p.y, p.z, fire);
    }
    this.smokeT.set(tk.id, t);
    if (!fire) return;
    let f = (this.flameT.get(tk.id) ?? 0) + dt;
    while (f > 0.04) {
      f -= 0.04;
      const p = at(Math.random() < 0.7 ? 0 : 1);
      this.effects.flame(p.x, p.y, p.z);
    }
    this.flameT.set(tk.id, f);
  }

  /** Dust from the tracks while driving, and exhaust puffs from the back of the hull. */
  private driveEffects(tk: Tank, speed: number, dt: number) {
    const f = tk.facing;
    const s = tk.size;
    const moving = Math.abs(speed) > 0.4;
    if (moving) {
      this.dustT += dt;
      if (this.dustT > 0.05) {
        this.dustT = 0;
        const back = speed > 0 ? -1 : 1;
        for (const side of [-1, 1]) {
          const x = tk.x + side * 0.95 * s * f;
          const z = tk.z + back * 1.35 * s * f;
          const c = Math.random() < 0.5 ? this.theme.dirt : this.theme.topAlt;
          this.effects.dust(x + (Math.random() - 0.5) * 0.3, tk.y + 0.15, z, (Math.random() - 0.5) * 0.8, back * f * (0.6 + Math.random() * 0.6), 0.32 + Math.random() * 0.2, c);
        }
      }
    }
    this.exhaustT -= dt;
    if (this.exhaustT <= 0) {
      this.exhaustT = moving ? 0.12 : 0.9 + Math.random() * 0.8;
      for (const side of [-1, 1]) {
        if (!moving && Math.random() < 0.5) continue;
        const x = tk.x + side * 0.33 * s * f;
        const z = tk.z - 1.45 * s * f;
        this.effects.dust(x, tk.y + 1.1 * s, z, (Math.random() - 0.5) * 0.3, -f * 0.3, moving ? 0.26 : 0.18, moving ? 0x6a6466 : 0x9a9496);
      }
    }
  }

  private dashObj = new Object3D();

  /** Lays dashes of length `dash` with `gap` between them along a polyline, starting `skip` in. */
  private layDashes(im: InstancedMesh, list: { x: number; y: number; z: number }[], dash: number, gap: number, skip: number) {
    const o = this.dashObj;
    let n = 0;
    let along = 0; // distance walked
    let next = skip; // where the next dash starts
    for (let i = 1; i < list.length && n < DOTS; i++) {
      const a = list[i - 1];
      const c = list[i];
      const seg = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z);
      if (seg < 1e-6) continue;
      while (next + dash <= along + seg && n < DOTS) {
        const k = (next + dash / 2 - along) / seg;
        o.position.set(a.x + (c.x - a.x) * k, a.y + (c.y - a.y) * k, a.z + (c.z - a.z) * k);
        o.lookAt(c.x, c.y, c.z);
        o.scale.set(1, 1, dash);
        o.updateMatrix();
        im.setMatrixAt(n++, o.matrix);
        next += dash + gap;
      }
      along += seg;
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
  }

  private updateDots() {
    const b = this.battle;
    if (b.canAim()) {
      this.layDashes(this.dots, b.previewPath(this.hint), 0.85, 0.55, 1.6);
      (this.dots.material as MeshBasicMaterial).color.setHex(this.hint ? 0xffe066 : 0xffffff);
      this.layDashes(this.lastDots, b.lastTrail, 0.5, 0.9, 1.6);
    } else {
      this.dots.count = 0;
      this.lastDots.count = 0;
    }
  }

  private v1 = new Vector3();
  private v2 = new Vector3();

  private aimCamera(p: Tank, rate = 3) {
    const port = this.engine.portrait;
    // Closer and lower than a chase view: the tank reads big at lower left, the enemy and the arc
    // fill the rest, as in the HUD design.
    const back = port ? 12.5 : 10.5;
    const up = port ? 8.5 : 6.2;
    const yaw = p.yaw * DEG * 0.5;
    // Camera off to the tank's right (screen right = −x), turned AIM_VIEW_DEG across the road so the
    // shot's arc and its blast read from the side; the tank sits at the lower left, the enemy and
    // the arc to its right, as in the HUD design.
    const side = port ? -5 : -8;
    const ahead = port ? 22 : 26;
    const across = Math.tan((port ? AIM_VIEW_DEG_PORTRAIT : AIM_VIEW_DEG) * DEG) * (ahead + back) + side;
    this.v1.set(p.x + side - Math.sin(yaw) * back, p.y + up, p.z - Math.cos(yaw) * back);
    // Look down far enough that the tank sits above the bottom buttons.
    this.v2.set(p.x + across + Math.sin(yaw) * 30, p.y + (port ? -7.6 : -3.2), p.z + ahead);
    this.rig.set(this.v1, this.v2, rate, 4);
  }

  private updateCamera() {
    const b = this.battle;
    const p = b.player;
    const e = b.enemy;
    const port = this.engine.portrait;
    const flying = b.shells.find((s) => s.alive && s.kind !== "bomblet") ?? b.shells.find((s) => s.alive);
    switch (b.phase) {
      case "intro":
        this.aimCamera(p, 1.4);
        break;
      case "aim":
        this.aimCamera(p);
        break;
      case "flight":
        if (flying) {
          // Behind the shell and off to the side at the aim view's angle, so the arc shows its curve.
          const back = port ? 13 : 9;
          const off = Math.tan((port ? AIM_VIEW_DEG_PORTRAIT : AIM_VIEW_DEG) * DEG) * (back + 6);
          this.v1.set(flying.p.x * 0.6 - off, flying.p.y + (port ? 6 : 3.5), flying.p.z - back);
          this.v2.set(flying.p.x, flying.p.y - 1, flying.p.z + 6);
          this.rig.set(this.v1, this.v2, 5, 8);
        } else {
          this.v2.copy(this.lastImpact);
          this.rig.set(this.rig.wantPos, this.v2, 2, 4);
        }
        break;
      case "hold":
        this.rig.set(this.rig.wantPos, this.lastImpact, 2, 4);
        break;
      case "enemyAim":
      case "enemyFlight":
      case "enemyHold": {
        // High view from behind the player: the whole road, the enemy far ahead, its shell coming in.
        const mid = (p.z + e.z) / 2;
        if (port) {
          // Portrait: the aim view, a little higher, so the tank stays above the buttons.
          this.aimCamera(p, 1.8);
          this.rig.wantPos.y += 4;
          if (flying && b.phase === "enemyFlight") this.rig.wantLook.set(flying.p.x * 0.5, Math.min(flying.p.y, p.y + 6) - 4, Math.max(p.z + 14, flying.p.z));
          break;
        }
        this.v1.set(p.x * 0.5, p.y + (port ? 24 : 17), p.z - (port ? 20 : 15));
        if (flying && b.phase === "enemyFlight") this.v2.set(flying.p.x * 0.5, Math.min(flying.p.y, p.y + 8), Math.max(p.z + 12, (flying.p.z + mid) / 2));
        else if (b.phase === "enemyHold") this.v2.set(this.lastImpact.x * 0.5, this.lastImpact.y, Math.max(p.z + 10, this.lastImpact.z));
        else this.v2.set(0, (e.y + p.y) / 2 - (port ? 4 : 0), p.z + (port ? 12 : 13));
        this.rig.set(this.v1, this.v2, 1.8, 2.5);
        break;
      }
      case "guardDown":
      case "bossIn":
        this.v1.set(port ? 14 : 10, e.y + (port ? 12 : 8), e.startZ - (port ? 26 : 20));
        this.v2.set(0, e.y + TANK_HEIGHT, e.z);
        this.rig.set(this.v1, this.v2, 2, 3);
        break;
      case "revive":
      case "won":
      case "lost": {
        const focus = b.phase === "won" ? e : p;
        const a = this.time * 0.25;
        this.v1.set(focus.x + Math.sin(a) * 12, focus.y + 7, focus.z + Math.cos(a) * 12 * (focus.facing > 0 ? -1 : 1));
        this.v2.set(focus.x, focus.y + 1, focus.z);
        this.rig.set(this.v1, this.v2, 1.5, 3);
        break;
      }
    }
  }

  dispose() {
    this.sun.shadow.dispose();
    this.engine.scene.remove(this.root);
    for (const v of this.tankViews.values()) v.dispose();
    this.tankViews.clear();
    for (const c of this.chunks) c?.geometry.dispose();
    this.chunks.length = 0;
    this.effects.dispose();
    this.world.dispose();
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
    this.engine.scene.fog = null;
    const bg = this.engine.scene.background;
    if (bg && (bg as { isTexture?: boolean }).isTexture) this.engine.scene.background = new Color(0x87c8f0);
    this.root.clear();
    void (null as unknown as Material);
  }
}
