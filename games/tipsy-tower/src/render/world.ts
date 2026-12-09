/*
 * world.ts — the Three.js scene: tiles, switches, bridges, goal, the tower and cubes, and every
 * animation (roll, fall, ice break, bridge open/close, split, join, win, level in/out).
 * Game rules never live here: the game hands over states and move results from src/core.
 *
 * Grid cell (x, y) is the world square x..x+1 by z = y..y+1; tile tops are at world y = 0.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { T, blockCells, type Dir, type Level, type Move, type Piece, type Result, type State, tileAt } from "../core/rules";
import { PAL } from "./palette";
import { textures } from "./textures";
import { Tweens, ease } from "./tween";

const UP = new THREE.Vector3(0, 1, 0);
const DIRV: Record<Dir, THREE.Vector3> = { U: new THREE.Vector3(0, 0, -1), D: new THREE.Vector3(0, 0, 1), L: new THREE.Vector3(-1, 0, 0), R: new THREE.Vector3(1, 0, 0) };
/** Camera looks from the front, a little from the left, high up. */
const VIEW = new THREE.Vector3(-0.38, 1.25, 1.0).normalize();
/** Tile thickness (tile tops are at y = 0). */
const TILE_H = 0.44;

export interface Insets { top: number; bottom: number; left: number; right: number }

/** Reorders a 6-group box so the top face is group 0 and the other five are group 1: 2 draw calls per mesh. */
function topAndSides(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const top = src.groups[2];
  const ranges = [[top.start, top.count], ...src.groups.filter((_, i) => i !== 2).map((g) => [g.start, g.count])];
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(src.attributes)) {
    const a = src.attributes[name] as THREE.BufferAttribute;
    const arr = new (a.array.constructor as any)(a.array.length);
    let o = 0;
    for (const [st, n] of ranges) { arr.set((a.array as any).subarray(st * a.itemSize, (st + n) * a.itemSize), o); o += n * a.itemSize; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  out.addGroup(0, top.count, 0);
  out.addGroup(top.count, src.attributes.position.count - top.count, 1);
  return out;
}

// ---------- shared geometry and materials (made once, never disposed) ----------
let shared: ReturnType<typeof makeShared> | null = null;
function makeShared() {
  const tx = textures();
  const lam = (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(o);
  const tileGeo6 = new RoundedBoxGeometry(0.96, TILE_H, 0.96, 2, 0.05);
  tileGeo6.translate(0, -TILE_H / 2, 0);
  const tileGeo = topAndSides(tileGeo6);
  const side = lam({ map: tx.side });
  const stoneTop = lam({ map: tx.stone });
  const iceTop = lam({ map: tx.ice });
  const iceSide = lam({ map: tx.iceSide });
  const plankTop = lam({ map: tx.plank });
  const plankSide = lam({ map: tx.plankSide });
  const mats = { stone: [stoneTop, side], ice: [iceTop, iceSide], plank: [plankTop, plankSide] };
  const switchMats = PAL.switchColors.map((c) => lam({ color: c }));
  const towerGeo = new RoundedBoxGeometry(0.94, 1.94, 0.94, 3, 0.1);
  const cubeGeo = new RoundedBoxGeometry(0.92, 0.92, 0.92, 3, 0.1);
  const towerPlain = lam({ map: tx.towerPlain });
  const towerFace = lam({ map: tx.towerSide });
  const towerEnd = lam({ map: tx.towerEnd });
  // BoxGeometry groups: +x, -x, +y, -y, +z, -z. The face looks toward +z (the camera).
  const towerMats = [towerPlain, towerPlain, towerEnd, towerEnd, towerFace, towerPlain];
  const cubeMat = lam({ map: tx.cube });
  return {
    tileGeo, mats, switchMats,
    softGeo: new THREE.CylinderGeometry(0.3, 0.34, 0.09, 28),
    heavyGeo: new THREE.BoxGeometry(0.72, 0.06, 0.72),
    barGeo: new THREE.BoxGeometry(0.62, 0.05, 0.12),
    ringGeo: new THREE.TorusGeometry(0.15, 0.045, 10, 24),
    stripGeo: new THREE.BoxGeometry(0.96, 0.03, 0.14),
    rimGeo: new THREE.BoxGeometry(0.96, TILE_H, 0.16),
    goldGeo: new THREE.RingGeometry(0.33 * Math.SQRT2, 0.43 * Math.SQRT2, 4, 1, Math.PI / 4),
    holeGeo: new THREE.PlaneGeometry(0.66, 0.66),
    glowGeo: new THREE.PlaneGeometry(1.7, 1.7),
    beamGeo: new THREE.CylinderGeometry(0.3, 0.36, 1.6, 24, 1, true),
    selGeo: new THREE.TorusGeometry(0.56, 0.05, 8, 40),
    arrowGeo: (() => {
      const s = new THREE.Shape();
      s.moveTo(0, 0.42); s.lineTo(0.32, 0.06); s.lineTo(0.13, 0.06); s.lineTo(0.13, -0.36); s.lineTo(-0.13, -0.36); s.lineTo(-0.13, 0.06); s.lineTo(-0.32, 0.06); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false });
      g.rotateX(-Math.PI / 2); // lies flat, points toward -z
      return g;
    })(),
    rimMat: lam({ color: PAL.goalRim, emissive: new THREE.Color(PAL.goalRim).multiplyScalar(0.35) }),
    holeMat: new THREE.MeshBasicMaterial({ color: PAL.goalHole }),
    glowMat: new THREE.MeshBasicMaterial({ map: tx.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    beamMat: new THREE.MeshBasicMaterial({ map: tx.beam, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
    splitMat: lam({ color: PAL.split, emissive: new THREE.Color(PAL.split).multiplyScalar(0.25) }),
    towerGeo, towerMats, cubeGeo, cubeMat,
    selMat: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
    ghostGeo: new THREE.RingGeometry(0.36 * Math.SQRT2, 0.46 * Math.SQRT2, 4, 1, Math.PI / 4),
    ghostMats: PAL.switchColors.map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.45, depthWrite: false })),
    hintMat: new THREE.MeshBasicMaterial({ color: PAL.hint }),
    sparkleMat: new THREE.SpriteMaterial({ map: tx.fx.sparkles, transparent: true, depthWrite: false }),
    fx: tx.fx,
    darkMat: lam({ color: PAL.stoneDark }),
  };
}

/** One tile: an instance in its kind's InstancedMesh, plus a group for its decorations. */
interface TileView {
  x: number; y: number; kind: T;
  im: THREE.InstancedMesh | null; i: number;
  deco: THREE.Group;
  h: number;        // height offset (intro, outro, bridges, breaking ice)
  s: number;        // x/z scale (bridges opening)
  rx: number;       // tilt (breaking ice)
  visible: boolean;
}

export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
  readonly tweens = new Tweens();
  private sh: ReturnType<typeof makeShared>;
  private sun: THREE.DirectionalLight;
  private board = new THREE.Group();
  private instanced: THREE.InstancedMesh[] = [];
  private dirty = false;
  private tmpM = new THREE.Matrix4();
  private tmpQ = new THREE.Quaternion();
  private tmpS = new THREE.Vector3();
  private tmpP = new THREE.Vector3();
  private tiles: TileView[] = [];
  private bridgeViews: TileView[][] = [];
  private switchViews: THREE.Object3D[] = [];
  private tower: THREE.Mesh;
  private cubes: THREE.Mesh[];
  private sel: THREE.Mesh;
  private arrow: THREE.Mesh;
  private glow: THREE.Mesh | null = null;
  private level: Level | null = null;
  private insets: Insets = { top: 0, bottom: 0, left: 0, right: 0 };
  private time = 0;
  private hint: { dir: THREE.Vector3; base: THREE.Vector3 } | null = null;
  private shake = 0;
  private camTarget = new THREE.Vector3();
  /** Short-lived effect sprites (dust, shards, star burst); their own tweens so they never hold up a move. */
  private fxGroup = new THREE.Group();
  private fxTweens = new Tweens();

  constructor(private container: HTMLElement, private flat: boolean) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(flat ? 1 : Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !flat;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);
    this.sh = shared ??= makeShared();

    this.scene.add(new THREE.HemisphereLight(PAL.ambientSky, PAL.ambientGround, 1.9));
    this.sun = new THREE.DirectionalLight(0xffffff, 1.8);
    this.sun.position.set(-5, 12, 7);
    this.sun.castShadow = !flat;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target, this.board);

    this.tower = new THREE.Mesh(this.sh.towerGeo, this.sh.towerMats);
    this.tower.castShadow = !flat;
    this.cubes = [0, 1].map(() => { const m = new THREE.Mesh(this.sh.cubeGeo, this.sh.cubeMat); m.castShadow = !flat; m.visible = false; return m; });
    this.sel = new THREE.Mesh(this.sh.selGeo, this.sh.selMat);
    this.sel.rotation.x = -Math.PI / 2;
    this.sel.visible = false;
    this.arrow = new THREE.Mesh(this.sh.arrowGeo, this.sh.hintMat);
    this.arrow.visible = false;
    this.scene.add(this.tower, ...this.cubes, this.sel, this.arrow, this.fxGroup);

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
  }

  // ---------- layout ----------
  setInsets(i: Insets) { this.insets = i; this.frame(); }
  resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.frame();
  }

  /** Fits the whole level (plus room for the tower standing) into the area between the HUD insets. */
  private frame() {
    const l = this.level;
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    const lw = l ? l.w : 10, lh = l ? l.h : 8;
    const center = new THREE.Vector3(lw / 2, 0, lh / 2);
    this.camTarget.copy(center);
    this.camera.position.copy(center).addScaledVector(VIEW, 40);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(center);
    this.camera.updateMatrixWorld();
    const inv = this.camera.matrixWorldInverse;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const x of [0, lw]) for (const z of [0, lh]) for (const y of [-0.4, 2]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(inv);
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    const availW = Math.max(50, w - this.insets.left - this.insets.right) * 0.94;
    const availH = Math.max(50, h - this.insets.top - this.insets.bottom) * 0.94;
    const scale = Math.min(availW / (maxX - minX), availH / (maxY - minY), 90); // px per world unit
    // Centre of the free area, in px from the canvas centre.
    const offX = (this.insets.left - this.insets.right) / 2, offY = (this.insets.bottom - this.insets.top) / 2;
    const cx = (minX + maxX) / 2 - offX / scale, cy = (minY + maxY) / 2 - offY / scale;
    this.camera.left = cx - w / 2 / scale; this.camera.right = cx + w / 2 / scale;
    this.camera.top = cy + h / 2 / scale; this.camera.bottom = cy - h / 2 / scale;
    this.camera.near = 1; this.camera.far = 100;
    this.camera.updateProjectionMatrix();
    // Shadow camera covers the board.
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    const r = Math.max(lw, lh) * 0.8 + 2;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 40;
    sc.updateProjectionMatrix();
    this.sun.position.copy(center).add(new THREE.Vector3(-5, 12, 7));
    this.sun.target.position.copy(center);
  }

  /** Which grid direction a swipe on screen means. */
  screenDir(dx: number, dy: number): Dir {
    const proj = (v: THREE.Vector3) => { const a = this.camTarget.clone().project(this.camera), b = this.camTarget.clone().add(v).project(this.camera); return new THREE.Vector2(b.x - a.x, -(b.y - a.y)).normalize(); };
    const s = new THREE.Vector2(dx, dy).normalize();
    let best: Dir = "R", bd = -Infinity;
    for (const d of ["U", "D", "L", "R"] as Dir[]) { const dot = proj(DIRV[d]).dot(s); if (dot > bd) { bd = dot; best = d; } }
    return best;
  }

  /** The cube under a screen point, if any. */
  pickCube(clientX: number, clientY: number): 0 | 1 | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    const hit = ray.intersectObjects(this.cubes.filter((c) => c.visible), false)[0];
    return hit ? (this.cubes.indexOf(hit.object as THREE.Mesh) as 0 | 1) : null;
  }

  // ---------- level building ----------
  private clearBoard() {
    for (const im of this.instanced) im.dispose();
    this.instanced = [];
    this.board.clear();
    this.tiles = []; this.bridgeViews = []; this.switchViews = []; this.glow = null;
    this.fxTweens.clear();
    for (const s of [...this.fxGroup.children] as THREE.Sprite[]) { s.material.dispose(); this.fxGroup.remove(s); }
  }

  /** One effect sprite: grows, rises and fades out. */
  private puff(map: THREE.Texture, at: THREE.Vector3, size: number, dur: number, rise = 0.35, delay = 0) {
    if (this.flat) return;
    const m = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 });
    const s = new THREE.Sprite(m);
    const img = map.image as { width: number; height: number } | undefined;
    const asp = img?.width ? img.height / img.width : 0.75;
    s.position.copy(at);
    s.scale.set(0.01, 0.01, 1);
    this.fxGroup.add(s);
    this.fxTweens.add(dur, (k) => {
      const sc = size * (0.55 + 0.45 * k);
      s.scale.set(sc, sc * asp, 1);
      s.position.y = at.y + rise * k;
      m.opacity = k < 0.15 ? k / 0.15 : 1 - ((k - 0.15) / 0.85) ** 2;
    }, { delay, ease: ease.out, done: () => { this.fxGroup.remove(s); m.dispose(); } });
  }

  private makeTile(l: Level, x: number, y: number, slots: Map<T, { im: THREE.InstancedMesh; n: number }>): TileView | null {
    const kind = tileAt(l, x, y);
    if (kind === T.Void) return null;
    const sh = this.sh;
    const g = new THREE.Group();
    g.position.set(x + 0.5, 0, y + 0.5);
    let im: THREE.InstancedMesh | null = null, i = -1;
    if (kind === T.Goal) {
      // A hollow frame (the tower drops through it), a dark hole and a glow.
      for (let k = 0; k < 4; k++) {
        const rim = new THREE.Mesh(sh.rimGeo, sh.mats.stone[1]);
        rim.receiveShadow = !this.flat;
        rim.position.y = -TILE_H / 2;
        if (k < 2) rim.position.z = k ? 0.4 : -0.4; else { rim.rotation.y = Math.PI / 2; rim.position.x = k === 3 ? 0.4 : -0.4; }
        g.add(rim);
      }
      const gold = new THREE.Mesh(sh.goldGeo, sh.rimMat);
      gold.rotation.x = -Math.PI / 2; gold.position.y = 0.006; g.add(gold);
      const hole = new THREE.Mesh(sh.holeGeo, sh.holeMat);
      hole.rotation.x = -Math.PI / 2; hole.position.y = -TILE_H + 0.06; g.add(hole);
      const glow = new THREE.Mesh(sh.glowGeo, sh.glowMat);
      glow.rotation.x = -Math.PI / 2; glow.position.y = 0.02;
      g.add(glow); this.glow = glow;
      const beam = new THREE.Mesh(sh.beamGeo, sh.beamMat); beam.position.y = 0.8; g.add(beam);
      const sparkle = new THREE.Sprite(sh.sparkleMat); sparkle.scale.set(1.1, 0.92, 1); sparkle.position.y = 1.35; g.add(sparkle);
    } else {
      const slotKind = kind === T.Ice ? T.Ice : kind === T.Bridge ? T.Bridge : T.Floor;
      const slot = slots.get(slotKind)!;
      im = slot.im; i = slot.n++;
      const si = l.switchAt[y * l.w + x];
      if (kind === T.Soft) {
        const b = new THREE.Mesh(sh.softGeo, sh.switchMats[si % sh.switchMats.length]); b.position.y = 0.045; b.castShadow = !this.flat; g.add(b); this.switchViews[si] = b;
      } else if (kind === T.Heavy) {
        const m = sh.switchMats[si % sh.switchMats.length];
        const p = new THREE.Mesh(sh.heavyGeo, sh.darkMat); p.position.y = 0.03;
        const a = new THREE.Mesh(sh.barGeo, m); a.rotation.y = Math.PI / 4; a.position.y = 0.07;
        const b = new THREE.Mesh(sh.barGeo, m); b.rotation.y = -Math.PI / 4; b.position.y = 0.07;
        const holder = new THREE.Group(); holder.add(p, a, b); g.add(holder); this.switchViews[si] = holder;
      } else if (kind === T.Split) {
        for (const dx of [-0.2, 0.2]) { const r = new THREE.Mesh(sh.ringGeo, sh.splitMat); r.rotation.x = -Math.PI / 2; r.position.set(dx, 0.03, 0); g.add(r); }
      } else if (kind === T.Bridge) {
        const b = l.bridgeAt[y * l.w + x];
        const owner = l.switches.findIndex((s) => s.bridges.includes(b));
        if (owner >= 0) { const st = new THREE.Mesh(sh.stripGeo, sh.switchMats[owner % sh.switchMats.length]); st.position.set(0, 0.005, 0); g.add(st); }
        // Faint outline where the bridge appears when it is closed.
        const ghost = new THREE.Mesh(sh.ghostGeo, sh.ghostMats[Math.max(0, owner) % sh.ghostMats.length]);
        ghost.rotation.x = -Math.PI / 2; ghost.position.set(x + 0.5, -0.25, y + 0.5);
        this.board.add(ghost);
      }
    }
    this.board.add(g);
    return { x, y, kind, im, i, deco: g, h: 0, s: 1, rx: 0, visible: true };
  }

  /** Writes every tile's instance matrix and decoration transform (when something changed). */
  private applyTiles() {
    if (!this.dirty) return;
    this.dirty = false;
    for (const t of this.tiles) {
      const s = t.visible ? t.s : 0;
      this.tmpP.set(t.x + 0.5, t.h, t.y + 0.5);
      this.tmpQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), t.rx);
      this.tmpS.set(Math.max(s, 1e-4), t.visible ? 1 : 1e-4, Math.max(s, 1e-4));
      if (t.im) t.im.setMatrixAt(t.i, this.tmpM.compose(this.tmpP, this.tmpQ, this.tmpS));
      t.deco.position.copy(this.tmpP); t.deco.quaternion.copy(this.tmpQ); t.deco.scale.copy(this.tmpS);
      t.deco.visible = t.visible;
    }
    for (const im of this.instanced) im.instanceMatrix.needsUpdate = true;
  }

  /** Builds a level. With `intro`, tiles rise in and the tower drops onto the start. */
  loadLevel(l: Level, s: State, intro: boolean, done?: () => void) {
    this.tweens.clear();
    this.clearBoard();
    this.level = l;
    this.frame();
    for (let b = 0; b < l.bridgeCells.length; b++) this.bridgeViews[b] = [];
    const count = (k: T) => { let n = 0; for (const v of l.tiles) if ((k === T.Floor ? v !== T.Void && v !== T.Goal && v !== T.Ice && v !== T.Bridge : v === k)) n++; return n; };
    const slots = new Map<T, { im: THREE.InstancedMesh; n: number }>();
    for (const [k, mats] of [[T.Floor, this.sh.mats.stone], [T.Ice, this.sh.mats.ice], [T.Bridge, this.sh.mats.plank]] as const) {
      const im = new THREE.InstancedMesh(this.sh.tileGeo, mats as unknown as THREE.Material[], Math.max(1, count(k)));
      im.receiveShadow = !this.flat;
      im.frustumCulled = false;
      this.instanced.push(im); this.board.add(im);
      slots.set(k, { im, n: 0 });
    }
    for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
      const t = this.makeTile(l, x, y, slots);
      if (!t) continue;
      this.tiles.push(t);
      if (t.kind === T.Bridge) this.bridgeViews[l.bridgeAt[y * l.w + x]].push(t);
    }
    for (const [, sl] of slots) sl.im.count = sl.n;
    this.setBridges(s.bridges, false);
    this.dirty = true; this.applyTiles();
    this.setPiece(s.p);
    this.hideHint();
    if (!intro) { done?.(); return; }
    const sx = l.start.x, sy = l.start.y;
    let maxDelay = 0;
    for (const t of this.tiles) {
      const d = Math.hypot(t.x - sx, t.y - sy) * 0.035;
      maxDelay = Math.max(maxDelay, d);
      t.h = -7;
      this.tweens.add(0.5, (k) => { t.h = -7 * (1 - k); this.dirty = true; }, { delay: d, ease: ease.back });
    }
    const p = this.tower.position.clone();
    this.tower.position.y = p.y + 9;
    this.tweens.add(0.5, (k) => (this.tower.position.y = p.y + 9 * (1 - k)), { delay: maxDelay + 0.3, ease: ease.bounce, done });
  }

  /** Level out: tower and tiles drop away. */
  outro(done: () => void) {
    this.hideHint();
    let maxDelay = 0;
    const gx = this.level?.goal[0] ?? 0, gy = this.level?.goal[1] ?? 0;
    for (const t of this.tiles) {
      const d = Math.hypot(t.x - gx, t.y - gy) * 0.03;
      maxDelay = Math.max(maxDelay, d);
      const y0 = t.h;
      this.tweens.add(0.45, (k) => { t.h = y0 - 9 * k; this.dirty = true; }, { delay: d, ease: ease.in });
    }
    this.tweens.wait(maxDelay + 0.5, done);
  }

  // ---------- piece placement ----------
  private towerPose(x: number, y: number, o: "S" | "X" | "Y") {
    const pos = o === "S" ? new THREE.Vector3(x + 0.5, 1, y + 0.5) : o === "X" ? new THREE.Vector3(x + 1, 0.5, y + 0.5) : new THREE.Vector3(x + 0.5, 0.5, y + 1);
    const q = new THREE.Quaternion();
    if (o === "X") q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2);
    if (o === "Y") q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    return { pos, q };
  }

  /** Snaps the tower / cubes to a piece (no animation). */
  setPiece(p: Piece) {
    this.tower.scale.setScalar(1);
    for (const c of this.cubes) c.scale.setScalar(1);
    if (p.t === "block") {
      const { pos, q } = this.towerPose(p.x, p.y, p.o);
      this.tower.position.copy(pos); this.tower.quaternion.copy(q); this.tower.visible = true;
      this.cubes.forEach((c) => (c.visible = false));
      this.sel.visible = false;
    } else {
      this.tower.visible = false;
      p.c.forEach(([x, y], i) => { const c = this.cubes[i]; c.visible = true; c.position.set(x + 0.5, 0.46, y + 0.5); c.quaternion.identity(); });
      this.placeSel(p);
    }
  }
  private placeSel(p: Piece) {
    if (p.t !== "cubes") { this.sel.visible = false; return; }
    const [x, y] = p.c[p.active];
    this.sel.visible = true;
    this.sel.position.set(x + 0.5, 0.03, y + 0.5);
  }
  /** Shows which cube is active (after a swap). */
  setActive(p: Piece) { this.placeSel(p); }

  setBridges(mask: number, animate: boolean, changed: number[] = []) {
    this.bridgeViews.forEach((views, b) => {
      const open = ((mask >> b) & 1) === 1;
      for (const v of views) {
        this.dirty = true;
        if (!animate || !changed.includes(b)) { v.visible = open; v.s = 1; v.h = 0; continue; }
        v.visible = true;
        if (open) this.tweens.add(0.3, (k) => { v.s = Math.max(0.01, k); v.h = -0.6 * (1 - k); this.dirty = true; }, { ease: ease.back });
        else this.tweens.add(0.28, (k) => { v.s = Math.max(0.01, 1 - k); v.h = -0.6 * k; this.dirty = true; }, { ease: ease.in, done: () => { v.visible = false; this.dirty = true; } });
      }
    });
  }

  // ---------- move animation ----------
  /**
   * Animates one move from `prev` to the result. Calls done when everything has settled.
   * For a fall the piece keeps tipping and drops out of sight; the game then restarts the level.
   */
  animateMove(prev: State, m: Move, r: Result, done: () => void) {
    this.hideHint();
    const roll = 0.18;
    const after = () => {
      if (r.fired.length) this.pressSwitches(r.fired);
      if (r.changed.length) this.setBridges(r.state.bridges, true, r.changed);
      if (r.outcome === "fall") { this.fall(r, m.d, done); return; }
      if (r.outcome === "win") { this.sinkWin(done); return; }
      if (r.split) { this.splitAnim(r.state.p, done); return; }
      if (r.merged) { this.mergeAnim(r.state.p, done); return; }
      const np = r.state.p;
      if (np.t === "block" && np.o === "S") this.puff(this.sh.fx.dust, new THREE.Vector3(np.x + 0.5, 0.15, np.y + 0.75), 0.8, 0.45, 0.25);
      this.setPieceKeepTowerSpin(r.state.p);
      done();
    };
    if (prev.p.t === "block") this.rollObject(this.tower, prev.p, m.d, roll, after);
    else {
      const ci = m.cube ?? prev.p.active;
      if (prev.p.active !== ci) this.placeSel({ ...prev.p, active: ci });
      this.sel.visible = false;
      this.rollObject(this.cubes[ci], { t: "cubes", c: prev.p.c, active: ci }, m.d, roll * 0.85, after);
    }
  }

  /** After a roll the tower keeps its rolled orientation (so the face rolls with it); only the position snaps. */
  private setPieceKeepTowerSpin(p: Piece) {
    if (p.t === "block") {
      const { pos } = this.towerPose(p.x, p.y, p.o);
      this.tower.position.copy(pos);
    } else {
      p.c.forEach(([x, y], i) => this.cubes[i].position.set(x + 0.5, 0.46, y + 0.5));
      this.placeSel(p);
    }
  }

  private rollObject(obj: THREE.Object3D, p: Piece, d: Dir, dur: number, done: () => void) {
    // Footprint bounds of what rolls.
    let minX: number, maxX: number, minZ: number, maxZ: number;
    if (p.t === "block") {
      const w = p.o === "X" ? 2 : 1, h = p.o === "Y" ? 2 : 1;
      minX = p.x; maxX = p.x + w; minZ = p.y; maxZ = p.y + h;
    } else {
      const [x, y] = p.c[p.active]; minX = x; maxX = x + 1; minZ = y; maxZ = y + 1;
    }
    const dv = DIRV[d];
    const pivot = new THREE.Vector3(
      dv.x > 0 ? maxX : dv.x < 0 ? minX : (minX + maxX) / 2, 0,
      dv.z > 0 ? maxZ : dv.z < 0 ? minZ : (minZ + maxZ) / 2);
    const axis = new THREE.Vector3().crossVectors(UP, dv).normalize();
    const p0 = obj.position.clone(), q0 = obj.quaternion.clone();
    const rel = p0.clone().sub(pivot);
    const qr = new THREE.Quaternion();
    this.tweens.add(dur, (k) => {
      qr.setFromAxisAngle(axis, (Math.PI / 2) * k);
      obj.position.copy(pivot).add(rel.clone().applyQuaternion(qr));
      obj.quaternion.copy(qr).multiply(q0);
    }, { ease: ease.inOut, done });
  }

  private pressSwitches(ids: number[]) {
    for (const i of ids) {
      const v = this.switchViews[i];
      if (!v) continue;
      const y0 = v.position.y;
      this.tweens.add(0.22, (k) => (v.position.y = y0 - 0.05 * Math.sin(Math.PI * k)), { ease: ease.linear });
    }
  }

  /**
   * A fall never passes through a tile: with nothing under it the piece drops straight down
   * through its own empty cells; a lying tower with one end still on a tile first tips over
   * that tile's edge (the held end swings up, away from the tile) and then drops through the
   * empty cell.
   */
  private fall(r: Result, _d: Dir, done: () => void) {
    const l = this.level!;
    const p = r.state.p;
    const obj = p.t === "block" ? this.tower : this.cubes[p.active];
    // Ice that broke drops first.
    for (const i of r.breaks) {
      const t = this.tiles.find((v) => v.y * l.w + v.x === i);
      if (t) this.tweens.add(0.6, (k) => { t.h = -8 * k; t.rx = k * 1.2; this.dirty = true; }, { ease: ease.in });
      this.puff(this.sh.fx.shards, new THREE.Vector3((i % l.w) + 0.5, 0.25, Math.floor(i / l.w) + 0.5), 1.1, 0.55, 0.2);
    }
    const gone = new Set([...r.unsupported, ...r.breaks]);
    const cells = p.t === "block" ? blockCells(p.x, p.y, p.o) : [p.c[p.active]];
    const held = cells.filter(([x, y]) => !gone.has(y * l.w + x));
    const free = cells.filter(([x, y]) => gone.has(y * l.w + x));
    this.shake = 0.15;
    const drop = () => {
      const y0 = obj.position.y;
      this.tweens.add(0.6, (k) => { obj.position.y = y0 - 10 * k * k; }, { ease: ease.linear, done });
    };
    if (!held.length || !free.length) { drop(); return; }
    // Tip over the shared edge of the held cell and the empty one.
    const [hx, hy] = held[0], [fx, fy] = free[0];
    const out = new THREE.Vector3(fx - hx, 0, fy - hy);
    const pivot = new THREE.Vector3((hx + fx) / 2 + 0.5, 0, (hy + fy) / 2 + 0.5);
    const axis = new THREE.Vector3().crossVectors(UP, out).normalize();
    const rel = obj.position.clone().sub(pivot), q0 = obj.quaternion.clone();
    const qr = new THREE.Quaternion();
    this.tweens.add(0.3, (k) => {
      qr.setFromAxisAngle(axis, (Math.PI / 2) * k);
      obj.position.copy(pivot).add(rel.clone().applyQuaternion(qr));
      obj.quaternion.copy(qr).multiply(q0);
    }, { ease: ease.in, done: drop });
  }

  private sinkWin(done: () => void) {
    const p0 = this.tower.position.clone();
    this.puff(this.sh.fx.starburst, new THREE.Vector3(p0.x, 1.2, p0.z), 1.9, 0.9, 0.5, 0.35);
    this.tweens.add(0.6, (k) => { this.tower.position.y = p0.y - 2.6 * k; }, { ease: ease.in, done: () => { this.tower.visible = false; done(); } });
  }

  private splitAnim(p: Piece, done: () => void) {
    if (p.t !== "cubes") { done(); return; }
    this.tweens.add(0.2, (k) => this.tower.scale.setScalar(1 - k), { ease: ease.in, done: () => (this.tower.visible = false) });
    p.c.forEach(([x, y], i) => {
      const c = this.cubes[i];
      c.visible = true; c.quaternion.identity(); c.position.set(x + 0.5, 0.46, y + 0.5); c.scale.setScalar(0.01);
      this.tweens.add(0.3, (k) => c.scale.setScalar(Math.max(0.01, k)), { delay: 0.15, ease: ease.back });
    });
    this.tweens.wait(0.5, () => { this.placeSel(p); done(); });
  }

  private mergeAnim(p: Piece, done: () => void) {
    if (p.t !== "block") { done(); return; }
    this.sel.visible = false;
    for (const c of this.cubes) this.tweens.add(0.15, (k) => c.scale.setScalar(1 - k * 0.99), { ease: ease.in, done: () => { c.visible = false; c.scale.setScalar(1); } });
    const { pos, q } = this.towerPose(p.x, p.y, p.o);
    this.tower.position.copy(pos); this.tower.quaternion.copy(q); this.tower.visible = true; this.tower.scale.setScalar(0.01);
    this.tweens.add(0.3, (k) => this.tower.scale.setScalar(Math.max(0.01, k)), { delay: 0.12, ease: ease.back, done });
  }

  // ---------- hint arrow ----------
  showHint(m: Move | null, s: State) {
    if (!m) { this.hideHint(); return; }
    // Footprint of what will move.
    let minX: number, maxX: number, minZ: number, maxZ: number;
    if (s.p.t === "block") {
      minX = s.p.x; minZ = s.p.y; maxX = s.p.x + (s.p.o === "X" ? 2 : 1); maxZ = s.p.y + (s.p.o === "Y" ? 2 : 1);
    } else {
      const [x, y] = s.p.c[m.cube ?? s.p.active]; minX = x; minZ = y; maxX = x + 1; maxZ = y + 1;
    }
    const dv = DIRV[m.d];
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const ex = dv.x > 0 ? maxX + 0.45 : dv.x < 0 ? minX - 0.45 : cx;
    const ez = dv.z > 0 ? maxZ + 0.45 : dv.z < 0 ? minZ - 0.45 : cz;
    const base = new THREE.Vector3(ex, 0.12, ez);
    this.arrow.visible = true;
    this.arrow.position.copy(base);
    this.arrow.rotation.set(0, { U: 0, L: Math.PI / 2, D: Math.PI, R: -Math.PI / 2 }[m.d], 0);
    this.hint = { dir: dv.clone(), base };
  }
  hideHint() { this.arrow.visible = false; this.hint = null; }

  // ---------- frame ----------
  update(dt: number) {
    this.time += dt;
    this.tweens.update(dt);
    this.fxTweens.update(dt);
    this.applyTiles();
    if (this.glow) { const s = 1 + 0.08 * Math.sin(this.time * 3); this.glow.scale.set(s, s, 1); }
    this.sh.sparkleMat.opacity = 0.65 + 0.35 * Math.sin(this.time * 2.4);
    if (this.sel.visible) { this.sel.scale.setScalar(1 + 0.06 * Math.sin(this.time * 5)); }
    if (this.hint) { const k = 0.12 * (0.5 + 0.5 * Math.sin(this.time * 7)); this.arrow.position.copy(this.hint.base).addScaledVector(this.hint.dir, k); }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const a = this.shake * 0.25;
      this.camera.position.x += (Math.random() - 0.5) * a; this.camera.position.y += (Math.random() - 0.5) * a;
      this.camera.updateMatrixWorld();
      if (this.shake === 0) this.frame();
    }
  }
  render() { this.renderer.render(this.scene, this.camera); }
  /** Hides or shows everything (Level Select draws on the sky only). */
  setVisible(on: boolean) { this.scene.visible = on; }
  get animating() { return this.tweens.busy; }
}
