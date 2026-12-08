/**
 * Draws one Battle. Reads the battle state every frame; never changes it.
 * Terrain and walls are InstancedMeshes rebuilt only when a blast carves them.
 */
import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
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
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
  Fog,
  type BufferGeometry,
  type Material,
} from "three";
import type { Battle, BattleEvent, Tank } from "../core/battle";
import { DEG } from "../core/ballistics";
import { TANK_HEIGHT } from "../core/constants";
import { BASE_TOP, HALF_WIDTH, Mat } from "../core/terrain";
import { Rng } from "../core/rng";
import { CameraRig } from "./cameraRig";
import { Effects } from "./effects";
import type { Engine } from "./engine";
import { BOSS_COLORS, DUMMY_COLORS, ENEMY_COLORS, SKINS, THEMES, type Theme } from "./palette";
import { buildTank, type TankView } from "./tankModel";

const DOTS = 160;

export interface ViewEvents {
  onDamage?: (side: string, amount: number, screen: { x: number; y: number } | null, direct: boolean) => void;
}

export class BattleView {
  readonly theme: Theme;
  readonly rig: CameraRig;
  readonly effects: Effects;
  private root = new Group();
  private disposables: { dispose(): void }[] = [];
  private terrainMesh!: InstancedMesh;
  private wallMesh!: InstancedMesh;
  private terrainVersion = -1;
  private wallVersion = -1;
  private tankViews = new Map<number, TankView>();
  private propViews = new Map<number, Group>();
  private shellMeshes: Mesh[] = [];
  private dots: InstancedMesh;
  private lastDots: InstancedMesh;
  private tmp = new Object3D();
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

    // Sky gradient and fog.
    const c = document.createElement("canvas");
    c.width = 2;
    c.height = 256;
    const g = c.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#" + t.skyTop.toString(16).padStart(6, "0"));
    grad.addColorStop(1, "#" + t.skyBottom.toString(16).padStart(6, "0"));
    g.fillStyle = grad;
    g.fillRect(0, 0, 2, 256);
    const sky = new CanvasTexture(c);
    sky.colorSpace = SRGBColorSpace;
    scene.background = sky;
    this.disposables.push(sky);
    scene.fog = new Fog(t.fog, 70, 190);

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

    this.buildGround();
    this.buildScenery();
    this.buildTerrainMeshes();
    for (const tk of battle.tanks) this.addTank(tk, skinId);
    this.skinId = skinId;
    this.buildProps();

    // Shells.
    const shellGeo = new BoxGeometry(0.32, 0.32, 0.7);
    const rocketGeo = new BoxGeometry(0.38, 0.38, 1.1);
    const shellMat = new MeshLambertMaterial({ color: 0xffc846, emissive: 0x553300 });
    const rocketMat = new MeshLambertMaterial({ color: 0xff6a2a, emissive: 0x552200 });
    this.disposables.push(shellGeo, rocketGeo, shellMat, rocketMat);
    for (let i = 0; i < 12; i++) {
      const m = new Mesh(i < 2 ? rocketGeo : shellGeo, i < 2 ? rocketMat : shellMat);
      m.visible = false;
      m.castShadow = true;
      this.root.add(m);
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

  private buildGround() {
    const t = this.theme;
    const tr = this.battle.terrain;
    const plane = this.geo(new PlaneGeometry(1, 1));
    plane.rotateX(-Math.PI / 2);
    const m = this.mat(t.outer);
    const far = 260;
    const parts: [number, number, number, number][] = [
      // x0, x1, z0, z1
      [-far, -HALF_WIDTH, -far, far],
      [HALF_WIDTH, far, -far, far],
      [-HALF_WIDTH, HALF_WIDTH, -far, tr.zMin],
      [-HALF_WIDTH, HALF_WIDTH, tr.zMax, far],
    ];
    for (const [x0, x1, z0, z1] of parts) {
      const mesh = new Mesh(plane, m);
      mesh.scale.set(x1 - x0, 1, z1 - z0);
      mesh.position.set((x0 + x1) / 2, BASE_TOP, (z0 + z1) / 2);
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
  }

  private buildScenery() {
    const t = this.theme;
    const D = this.battle.mission.distance;
    const rng = new Rng(this.battle.mission.n * 977 + 3);
    const box = this.geo(new BoxGeometry(1, 1, 1));
    // Distant mountains: big blocks faded by fog.
    const mount = new InstancedMesh(box, this.mat(t.mountain), 26);
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      const z = -40 + (i / 26) * (D + 140);
      const x = side * rng.range(70, 120);
      const h = rng.range(14, 40);
      this.tmp.position.set(x, BASE_TOP + h / 2 - 2, z);
      this.tmp.rotation.set(0, rng.range(0, 1.5), 0);
      this.tmp.scale.set(rng.range(18, 34), h, rng.range(18, 34));
      this.tmp.updateMatrix();
      mount.setMatrixAt(i, this.tmp.matrix);
    }
    this.root.add(mount);
    this.disposables.push(mount);

    // Trees / pillars / pines / stumps along both sides of the road.
    const N = 70;
    const trunk = new InstancedMesh(box, this.mat(t.trunk), N);
    const crown = new InstancedMesh(box, this.mat(0xffffff), N * 5);
    crown.setColorAt(0, this.col.setHex(t.crown));
    let ci = 0;
    for (let i = 0; i < N; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * rng.range(10.5, 40);
      const z = rng.range(-30, D + 40);
      const s = rng.range(0.8, 1.4);
      let th = 1.6 * s;
      let tw = 0.5 * s;
      const cactus = t.scenery === "pillars" && rng.chance(0.45);
      if (t.scenery === "pillars" && !cactus) {
        th = rng.range(3, 9);
        tw = rng.range(1.6, 3.2);
      }
      if (cactus) {
        // Green voxel cactus: trunk and two arms (drawn with the crown mesh), close to the road.
        const cx = side * rng.range(9.5, 18);
        const h = rng.range(1.8, 3);
        const parts: [number, number, number, number, number, number][] = [
          [0, h / 2, 0, 0.6, h, 0.6],
          [-0.55, h * 0.55, 0, 0.5, 0.4, 0.4],
          [-0.8, h * 0.75, 0, 0.4, 0.8, 0.4],
          [0.55, h * 0.4, 0, 0.5, 0.4, 0.4],
          [0.8, h * 0.6, 0, 0.4, 0.7, 0.4],
        ];
        for (const [px, py, pz, sx, sy, sz] of parts) {
          this.tmp.position.set(cx + px, BASE_TOP + py, z + pz);
          this.tmp.rotation.set(0, 0, 0);
          this.tmp.scale.set(sx, sy, sz);
          this.tmp.updateMatrix();
          crown.setMatrixAt(ci, this.tmp.matrix);
          crown.setColorAt(ci++, this.col.setHex(py > h * 0.5 ? 0x87d042 : 0x68a133));
        }
        this.tmp.scale.set(0, 0, 0);
        this.tmp.updateMatrix();
        trunk.setMatrixAt(i, this.tmp.matrix);
        continue;
      }
      if (t.scenery === "stumps") th = rng.range(1, 3.2) * s;
      this.tmp.position.set(x, BASE_TOP + th / 2, z);
      this.tmp.rotation.set(0, rng.range(0, 1.5), 0);
      this.tmp.scale.set(tw, th, tw);
      this.tmp.updateMatrix();
      trunk.setMatrixAt(i, this.tmp.matrix);
      if (t.scenery === "pillars") {
        // Stepped rock: a lighter ledge and cap on top of the pillar.
        const ry = this.tmp.rotation.y;
        for (const [k, f] of [[0, 1.12], [1, 0.72]] as const) {
          this.tmp.position.set(x, BASE_TOP + th + (k ? 0.9 : -th * 0.35), z);
          this.tmp.rotation.set(0, ry, 0);
          this.tmp.scale.set(tw * f, k ? 1.4 : th * 0.3, tw * f);
          this.tmp.updateMatrix();
          crown.setMatrixAt(ci, this.tmp.matrix);
          crown.setColorAt(ci++, this.col.setHex(k ? t.crownAlt : t.crown));
        }
      }
      if (t.scenery === "trees") {
        const w = rng.range(1.8, 2.6) * s;
        this.tmp.position.set(x, BASE_TOP + th + w / 2 - 0.2, z);
        this.tmp.scale.set(w, w, w);
        this.tmp.updateMatrix();
        crown.setMatrixAt(ci, this.tmp.matrix);
        crown.setColorAt(ci++, this.col.setHex(rng.chance(0.5) ? t.crown : t.crownAlt));
      } else if (t.scenery === "pines") {
        for (let k = 0; k < 2; k++) {
          const w = (2.2 - k * 0.9) * s;
          this.tmp.position.set(x, BASE_TOP + th + k * 1.1 * s + 0.4, z);
          this.tmp.scale.set(w, 1.1 * s, w);
          this.tmp.updateMatrix();
          crown.setMatrixAt(ci, this.tmp.matrix);
          crown.setColorAt(ci++, this.col.setHex(k ? t.crownAlt : t.crown));
        }
      } else if (t.scenery === "stumps" && rng.chance(0.4)) {
        // Glowing ember blocks.
        this.tmp.position.set(x + 0.8, BASE_TOP + 0.2, z);
        this.tmp.scale.set(0.9, 0.4, 0.9);
        this.tmp.updateMatrix();
        crown.setMatrixAt(ci, this.tmp.matrix);
        crown.setColorAt(ci++, this.col.setHex(rng.chance(0.5) ? t.crown : t.crownAlt));
      }
    }
    crown.count = ci;
    trunk.castShadow = true;
    crown.castShadow = true;
    if (t.scenery === "stumps") (crown.material as MeshLambertMaterial).emissive.setHex(0x662200);
    this.root.add(trunk, crown);
    this.disposables.push(trunk, crown);
  }

  private buildTerrainMeshes() {
    const tr = this.battle.terrain;
    const box = this.geo(new BoxGeometry(1, 1, 1));
    const m = this.mat(0xffffff);
    this.terrainMesh = new InstancedMesh(box, m, tr.nx * tr.nz * tr.ny);
    this.terrainMesh.receiveShadow = true;
    this.terrainMesh.castShadow = true;
    this.terrainMesh.setColorAt(0, this.col);
    this.root.add(this.terrainMesh);
    const wbox = this.geo(new BoxGeometry(0.5, 0.5, 0.5));
    let wallCount = 0;
    tr.forEachWall(() => wallCount++);
    this.wallMesh = new InstancedMesh(wbox, this.mat(0xffffff), Math.max(1, wallCount));
    this.wallMesh.castShadow = true;
    this.wallMesh.receiveShadow = true;
    this.wallMesh.setColorAt(0, this.col);
    this.root.add(this.wallMesh);
    this.disposables.push(this.terrainMesh, this.wallMesh);
    this.syncTerrain();
  }

  private syncTerrain() {
    const tr = this.battle.terrain;
    const t = this.theme;
    if (tr.version !== this.terrainVersion) {
      this.terrainVersion = tr.version;
      let n = 0;
      tr.forEachVisible((x, y, z, mat) => {
        this.tmp.position.set(x, y, z);
        this.tmp.rotation.set(0, 0, 0);
        this.tmp.scale.set(1, 1, 1);
        this.tmp.updateMatrix();
        this.terrainMesh.setMatrixAt(n, this.tmp.matrix);
        const base = mat === Mat.Top ? (((x + z) | 0) & 1 ? t.top : t.topAlt) : mat === Mat.Rock ? t.rock : t.dirt;
        // Small per-cell shade change for a hand-made voxel look.
        const j = Math.abs((Math.sin(x * 12.9898 + z * 78.233 + y * 3.7) * 43758.5453) % 1);
        this.col.setHex(base).multiplyScalar(0.9 + j * 0.2);
        this.terrainMesh.setColorAt(n, this.col);
        n++;
      });
      this.terrainMesh.count = n;
      this.terrainMesh.instanceMatrix.needsUpdate = true;
      if (this.terrainMesh.instanceColor) this.terrainMesh.instanceColor.needsUpdate = true;
    }
    if (tr.wallVersion !== this.wallVersion) {
      this.wallVersion = tr.wallVersion;
      let n = 0;
      tr.forEachWall((x, y, z, mat) => {
        this.tmp.position.set(x, y, z);
        this.tmp.rotation.set(0, 0, 0);
        this.tmp.scale.set(1, 1, 1);
        this.tmp.updateMatrix();
        this.wallMesh.setMatrixAt(n, this.tmp.matrix);
        this.wallMesh.setColorAt(n, this.col.setHex(mat === Mat.BrickDark ? t.brickDark : t.brick));
        n++;
      });
      this.wallMesh.count = n;
      this.wallMesh.instanceMatrix.needsUpdate = true;
      if (this.wallMesh.instanceColor) this.wallMesh.instanceColor.needsUpdate = true;
    }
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
        this.lastImpact.set(e.x, e.y, e.z);
        this.rig.shake(e.big ? 0.5 : 0.3);
        break;
      case "propBlast":
        this.effects.blast(e.x, e.y, e.z, e.r * 1.4, [0xff6a2a, 0xffd24a, 0x3a3a3a, t.dirt], true);
        this.lastImpact.set(e.x, e.y, e.z);
        this.rig.shake(0.6);
        break;
      case "fire": {
        const sh = this.battle.shells[this.battle.shells.length - 1];
        this.effects.muzzle(e.x, e.y, e.z, true, sh?.v);
        if (e.side === "player") this.rig.shake(0.15);
        break;
      }
      case "destroyed":
        this.effects.wreck(e.x, e.y, e.z);
        this.rig.shake(0.6);
        break;
      case "damage":
        this.events.onDamage?.(e.side, e.amount, this.engine.project(e.x, e.y, e.z), e.direct);
        break;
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
      const v = this.tankViews.get(tk.id);
      if (!v) continue;
      v.root.position.set(tk.x, tk.y, tk.z);
      v.root.rotation.y = tk.facing > 0 ? 0 : Math.PI;
      v.turret.rotation.y = tk.yaw * DEG * tk.facing;
      v.barrel.rotation.x = -tk.elev * DEG;
      v.gun.position.z = -Math.min(0.35, tk.recoil * 1.2);
      if (!tk.alive) {
        v.root.rotation.z = 0.12;
        for (const m of v.materials) m.color.lerp(this.col.setHex(0x2a2a2a), Math.min(1, dt * 3));
      } else v.root.rotation.z = 0;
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
    const puff = this.trailTick > 0.05;
    if (puff) this.trailTick = 0;
    for (const s of b.shells) {
      if (!s.alive) continue;
      const idx = s.kind === "rocket" ? rockets++ : shells++;
      const m = this.shellMeshes[idx];
      if (!m) continue;
      m.visible = true;
      m.position.set(s.p.x, s.p.y, s.p.z);
      m.lookAt(s.p.x + s.v.x, s.p.y + s.v.y, s.p.z + s.v.z);
      m.scale.setScalar(s.kind === "bomblet" ? 0.7 : 1);
      si++;
      if (puff && s.kind !== "bomblet") this.effects.trail(s.p.x - s.v.x * 0.03, s.p.y - s.v.y * 0.03, s.p.z - s.v.z * 0.03, s.kind === "rocket");
    }
    for (let i = 0; i < this.shellMeshes.length; i++) {
      if (i < 2 ? i >= rockets : i >= shells) this.shellMeshes[i].visible = false;
    }
    void si;
    this.updateDots();
    this.updateCamera();
    this.effects.update(dt);
    this.rig.update(dt);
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
    // Camera off to the tank's right (screen right = −x) and aimed past it, so the tank sits at the
    // lower left with the enemy and the arc to its right, as in the HUD design.
    const side = port ? -2.8 : -6;
    this.v1.set(p.x + side - Math.sin(yaw) * back, p.y + up, p.z - Math.cos(yaw) * back);
    // Look down far enough that the tank sits above the bottom buttons.
    this.v2.set(p.x + (port ? -1.6 : -3.8) + Math.sin(yaw) * 30, p.y + (port ? -8.5 : -4.2), p.z + (port ? 22 : 26));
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
          this.v1.set(flying.p.x * 0.6, flying.p.y + (port ? 6 : 3.5), flying.p.z - (port ? 13 : 9));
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
    this.effects.dispose();
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
    this.engine.scene.fog = null;
    const bg = this.engine.scene.background;
    if (bg && (bg as { isTexture?: boolean }).isTexture) this.engine.scene.background = new Color(0x87c8f0);
    this.root.clear();
    void (null as unknown as Material);
  }
}
