/**
 * Menu backdrop, as in the screen designs: canyon at dusk, the player's tank turning slowly on a
 * floating grass island with a flag (home, missions) or on a lit metal platform (Hangar).
 */
import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  Shape,
  SRGBColorSpace,
  Vector3,
} from "three";
import { Rng } from "../core/rng";
import { CameraRig } from "./cameraRig";
import type { Engine } from "./engine";
import { ENEMY_COLORS, SKINS, THEMES } from "./palette";
import { buildTank, type TankView } from "./tankModel";

export type HomeMode = "home" | "hangar" | "versus";

export class HomeView {
  private root = new Group();
  private island = new Group();
  private platform = new Group();
  private tank: TankView | null = null;
  /** Versus: a second island with the rival's tank, facing the player's. */
  private island2: Group | null = null;
  private rival: TankView | null = null;
  private rivalOn = true;
  /** The player's flag: red as in the menu art, green in Versus (the rival's stays red). */
  private cloth!: Mesh;
  private flagRed: MeshLambertMaterial | null = null;
  private flagGreen: MeshLambertMaterial | null = null;
  private rig: CameraRig;
  private t = 0;
  private box = new BoxGeometry(1, 1, 1);
  private disposables: { dispose(): void }[] = [];
  private portrait: boolean | null = null;
  private sun: DirectionalLight;
  private mode: HomeMode = "home";
  private glow: MeshBasicMaterial;

  constructor(private engine: Engine, skinId: string) {
    const th = THEMES.canyon;
    const scene = engine.scene;
    // Dusk sky: violet → pink → orange.
    const c = document.createElement("canvas");
    c.width = 2;
    c.height = 256;
    const g = c.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#6a5bd6");
    grad.addColorStop(0.55, "#c86fb0");
    grad.addColorStop(1, "#ffa35a");
    g.fillStyle = grad;
    g.fillRect(0, 0, 2, 256);
    const sky = new CanvasTexture(c);
    sky.colorSpace = SRGBColorSpace;
    scene.background = sky;
    this.disposables.push(sky);
    scene.fog = new Fog(0xd98aa0, 40, 130);
    scene.add(this.root);
    this.root.add(new HemisphereLight(0xffd3e8, 0x8a4a2e, 1.5));
    this.root.add(new AmbientLight(0xffffff, 0.35));
    this.sun = new DirectionalLight(0xffe0b8, 2.6);
    this.sun.position.set(-8, 14, 8);
    this.sun.castShadow = engine.renderer.shadowMap.enabled;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
    this.root.add(this.sun);

    this.buildMesas(th.top, th.dirt, th.rock);
    this.buildIsland();
    this.glow = new MeshBasicMaterial({ color: 0xffb030 });
    this.disposables.push(this.glow);
    this.buildPlatform();
    this.root.add(this.island, this.platform);
    this.rig = new CameraRig(engine.camera);
    this.setSkin(skinId);
    this.setMode("home", true);
  }

  private mat(color: number, emissive = 0) {
    const m = new MeshLambertMaterial({ color, emissive });
    this.disposables.push(m);
    return m;
  }

  private instanced(cells: [number, number, number, number, number, number, number][], parent: Group, shadow = true) {
    // cells: x, y, z, sx, sy, sz, colour
    const m = new InstancedMesh(this.box, this.mat(0xffffff), Math.max(1, cells.length));
    const o = new Object3D();
    const col = new Color();
    cells.forEach(([x, y, z, sx, sy, sz, cc], i) => {
      o.position.set(x, y, z);
      o.scale.set(sx, sy, sz);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, col.setHex(cc));
    });
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    this.disposables.push(m);
    return m;
  }

  /** Stepped red-rock mesas in a ring around the scene (lighter towards the top, like the cover art). */
  private buildMesas(top: number, mid: number, dark: number) {
    const rng = new Rng(77);
    const cells: [number, number, number, number, number, number, number][] = [];
    const tones = [dark, 0xb4532f, mid, 0xd06a3a, top];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rng.range(-0.08, 0.08);
      const r = rng.range(42, 70);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r - 14;
      const h = rng.range(10, 30);
      const w = rng.range(7, 13);
      const steps = 5;
      let y = -8;
      for (let k = 0; k < steps; k++) {
        const ww = w * (1 - k * 0.16);
        const hh = (h / steps) * rng.range(0.8, 1.2);
        cells.push([x + rng.range(-0.8, 0.8), y + hh / 2, z + rng.range(-0.8, 0.8), ww, hh, ww * rng.range(0.75, 1.1), tones[k]]);
        y += hh;
      }
    }
    // Small floating islands in the sky.
    for (let i = 0; i < 7; i++) {
      const x = rng.range(-30, 30);
      const z = rng.range(-36, -16);
      const y = rng.range(5, 14);
      cells.push([x, y, z, 2.4, 0.8, 2.4, 0x6cc24a], [x, y - 0.9, z, 1.8, 1, 1.8, 0x8a5a3b], [x, y - 1.8, z, 1, 0.8, 1, 0x6a4630]);
    }
    this.instanced(cells, this.root, false);
  }

  private buildIsland() {
    const cells: [number, number, number, number, number, number, number][] = [];
    const th = THEMES.meadow;
    for (let x = -5; x <= 5; x++)
      for (let z = -5; z <= 5; z++) {
        const r = Math.hypot(x, z);
        if (r > 5.4) continue;
        const depth = Math.max(1, Math.round(4.5 - r * 0.65));
        for (let y = 0; y < depth; y++) cells.push([x, -y - 0.5, z, 1, 1, 1, y === 0 ? ((x + z) & 1 ? th.top : th.topAlt) : y === depth - 1 ? 0x6a4630 : th.dirt]);
      }
    // Grass tufts, a grey rock.
    for (const [x, z] of [[-4, 2], [3, 4], [-2, -4], [4, -2], [-4, -1]]) cells.push([x, 0.25, z, 0.5, 0.5, 0.5, 0x8fd65a]);
    cells.push([-3.2, 0.4, 3.2, 1.3, 0.8, 1.1, 0xb8b4c4], [-2.6, 0.9, 3.4, 0.8, 0.6, 0.8, 0xd2cfdc]);
    this.instanced(cells, this.island);
    // Flag: pole + red cloth with a white star.
    const pole = new Mesh(new CylinderGeometry(0.08, 0.08, 3.6, 6), this.mat(0x6a4630));
    this.disposables.push(pole.geometry);
    pole.position.set(-3.6, 1.8, -2.6);
    pole.castShadow = true;
    const cloth = new Mesh(this.box, this.mat(0xe8402e));
    cloth.scale.set(1.6, 1.1, 0.08);
    cloth.position.set(-2.75, 3.0, -2.6);
    cloth.castShadow = true;
    this.cloth = cloth;
    const star = this.starMesh(0.32, 0xffffff);
    star.position.set(-2.75, 3.0, -2.55);
    this.island.add(pole, cloth, star);
  }

  private starMesh(r: number, color: number) {
    const s = new Shape();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i + Math.PI / 2;
      const rr = i % 2 ? r * 0.45 : r;
      if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const geo = new ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false });
    this.disposables.push(geo);
    return new Mesh(geo, this.mat(color));
  }

  /** Hangar: octagonal metal platform with glowing light strips and a red star banner. */
  private buildPlatform() {
    const cells: [number, number, number, number, number, number, number][] = [];
    for (let x = -5; x <= 5; x++)
      for (let z = -5; z <= 5; z++) {
        if (Math.abs(x) + Math.abs(z) > 7.5) continue;
        cells.push([x, -0.5, z, 1, 1, 1, (x + z) & 1 ? 0x5a5f72 : 0x50556a]);
        cells.push([x, -1.5, z, 1, 1, 1, 0x3a3e4e]);
      }
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (Math.abs(x) + Math.abs(z) <= 4) cells.push([x, 0.1, z, 1, 0.2, 1, 0x6a7088]);
    this.instanced(cells, this.platform);
    const lights = new InstancedMesh(this.box, this.glow, 8);
    const o = new Object3D();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      o.position.set(Math.cos(a) * 4.6, 0.05, Math.sin(a) * 4.6);
      o.rotation.set(0, -a, 0);
      o.scale.set(0.3, 0.12, 1.6);
      o.updateMatrix();
      lights.setMatrixAt(i, o.matrix);
    }
    this.platform.add(lights);
    this.disposables.push(lights);
    // Banner.
    const banner = new Mesh(this.box, this.mat(0xc9302a));
    banner.scale.set(2.2, 3.4, 0.15);
    banner.position.set(-6, 3.2, -4);
    banner.castShadow = true;
    const star = this.starMesh(0.7, 0xffffff);
    star.position.set(-6, 3.6, -3.9);
    // Crates.
    const crates: [number, number, number, number, number, number, number][] = [
      [6, 0.6, -3, 1.2, 1.2, 1.2, 0xc9773a],
      [6.6, 0.6, -1.6, 1.2, 1.2, 1.2, 0xb8692f],
      [6.2, 1.8, -2.4, 1.2, 1.2, 1.2, 0xd9884a],
      [-6.5, 0.6, 2, 1.2, 1.2, 1.2, 0x5f7a3a],
    ];
    this.instanced(crates, this.platform);
    this.platform.add(banner, star);
  }

  setSkin(id: string) {
    if (this.tank) {
      this.root.remove(this.tank.root);
      this.tank.dispose();
    }
    const skin = SKINS.find((s) => s.id === id) ?? SKINS[0];
    this.tank = buildTank(skin);
    this.tank.root.scale.setScalar(1.35);
    this.tank.barrel.rotation.x = -0.45;
    this.root.add(this.tank.root);
  }

  /** Versus: shows or hides the rival's tank (its island stays: the place is free). */
  setRival(on: boolean) {
    this.rivalOn = on;
  }

  private buildRival() {
    if (this.island2) return;
    this.island2 = this.island.clone(true);
    this.root.add(this.island2);
    this.rival = buildTank(ENEMY_COLORS);
    this.rival.root.scale.setScalar(1.35);
    this.rival.barrel.rotation.x = -0.45;
    this.root.add(this.rival.root);
  }

  setMode(mode: HomeMode, snap = false) {
    this.mode = mode;
    if (mode === "versus") {
      if (this.flagRed) this.cloth.material = this.flagRed;
      this.buildRival();
    }
    this.flagRed ??= this.cloth.material as MeshLambertMaterial;
    this.flagGreen ??= this.mat(0x3fae35);
    this.cloth.material = mode === "versus" ? this.flagGreen : this.flagRed;
    this.island.visible = mode !== "hangar";
    if (this.island2) this.island2.visible = mode === "versus";
    this.platform.visible = mode === "hangar";
    this.frame(snap);
  }

  private frame(snap = false) {
    this.portrait = this.engine.portrait;
    const p = this.portrait;
    let pos: Vector3;
    let look: Vector3;
    if (this.mode === "home") {
      // Landscape: close on the island so the tank is big on the left, as in 4-home.png.
      pos = p ? new Vector3(0, 9, 19) : new Vector3(-0.6, 6.6, 12.2);
      look = p ? new Vector3(0, -1.2, 0) : new Vector3(4.3, 0.4, 0);
    } else if (this.mode === "versus") {
      // Both islands in view, the space between and under them free for the text and buttons.
      pos = p ? new Vector3(0, 8, 25) : new Vector3(0, 6.4, 20);
      look = p ? new Vector3(0, -3.4, 0) : new Vector3(0, -1.1, 0);
    } else {
      // Hangar: tank on the left in landscape, at the top in portrait (the panel covers the rest).
      pos = p ? new Vector3(0, 8, 15) : new Vector3(-1, 6.5, 14);
      look = p ? new Vector3(0, -4.2, 0) : new Vector3(5.6, 0.6, 0);
    }
    if (snap) this.rig.snap(pos, look);
    else this.rig.set(pos, look, 3, 3);
  }

  update(dt: number) {
    this.t += dt;
    if (this.engine.portrait !== this.portrait) this.frame();
    if (this.mode === "versus") this.updateVersus(dt);
    else if (this.tank) {
      this.tank.root.position.x = this.tank.root.position.z = 0;
      this.tank.root.rotation.y = this.t * 0.45;
      this.tank.turret.rotation.y = Math.sin(this.t * 0.8) * 0.5;
      // Turning on the stand: the two tracks run opposite ways; idle engine rumble and antenna.
      this.tank.animate(dt, 0, 0.45);
      this.tank.root.position.y = this.mode === "home" ? Math.sin(this.t * 1.6) * 0.05 : 0.2;
    }
    if (this.mode !== "versus") this.island.position.set(0, Math.sin(this.t * 0.9) * 0.15, 0);
    this.glow.color.setHSL(0.1, 1, 0.55 + Math.sin(this.t * 3) * 0.08);
    this.rig.update(dt);
  }

  /** The two tanks face each other, a little towards the camera, and size each other up. */
  private updateVersus(dt: number) {
    const p = !!this.portrait;
    // Portrait: side by side does not fit, so the player stands lower left and the rival upper right.
    const a = p ? { x: -3.1, y: -1.6, z: 3 } : { x: -7.6, y: 0, z: 0 };
    const b = p ? { x: 3.3, y: 3.2, z: -3.5 } : { x: 7.6, y: 0, z: 0 };
    const set = (isl: Group | null, t: TankView | null, at: typeof a, side: 1 | -1, phase: number, on: boolean) => {
      const y = at.y + Math.sin(this.t * 0.9 + phase) * 0.15;
      isl?.position.set(at.x, y, at.z);
      if (!t) return;
      t.root.visible = on;
      t.root.position.set(at.x, y + 0.02, at.z);
      t.root.rotation.y = side * (Math.PI / 2 - 0.5);
      t.turret.rotation.y = side * 0.25 + Math.sin(this.t * 0.7 + phase) * 0.16;
      t.barrel.rotation.x = -0.45 + Math.sin(this.t * 0.9 + phase * 2) * 0.09;
      t.animate(dt, 0, 0);
    };
    set(this.island, this.tank, a, 1, 0, true);
    set(this.island2, this.rival, b, -1, 2, this.rivalOn);
    // Portrait, free place: the room code stands where the rival will come.
    if (this.island2) this.island2.visible = this.rivalOn || !p;
  }

  dispose() {
    this.rival?.dispose();
    this.island2?.traverse((o) => o instanceof InstancedMesh && o.dispose());
    this.sun.shadow.dispose();
    this.engine.scene.remove(this.root);
    this.tank?.dispose();
    this.box.dispose();
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
    this.engine.scene.fog = null;
    this.engine.scene.background = new Color(0x2c1d40);
    this.root.clear();
  }
}
