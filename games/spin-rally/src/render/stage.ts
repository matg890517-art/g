import {
  AmbientLight, BoxGeometry, BufferGeometry, Euler, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide,
  ExtrudeGeometry, Fog, Group, HemisphereLight, InstancedMesh, LatheGeometry, Material, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, Quaternion, Raycaster, RingGeometry, Scene, Shape,
  ShapeGeometry, SphereGeometry, SRGBColorSpace, Texture, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as C from '../core/constants';
import type { BatDef } from '../core/content';
import type { Match } from '../core/match';
import { buildEnv, canvasTex, disposeTree, Theme } from './envs';
import { BALL_COLOR, CPU_BAT, THEMES } from './palette';
const BALL_VIS_R = 0.03; // drawn a little bigger than the real 2 cm so it reads on a phone

// ---- Bats (drawn only; the rules use the bat's x, y, z from the match) ----
// An egg-shaped blade (wider at the top, a neck into the handle), dark outline, coloured edge ring, glossy face
// showing the bat's own menu picture, and a flared wooden handle. Sizes in metres; drawn bigger than a real bat so it reads on a phone.
const BLADE_W = 0.104; // half-width scale of the blade
const BLADE_H = 0.114; // half-height of the blade
const NECK_Y = -BLADE_H - 0.022; // the handle starts here
const HANDLE_LEN = 0.105;
const BLADE_T = 0.009; // core thickness (plus a 2 mm bevel each side)
const FACE_SCALE = 0.875; // face inside the edge ring, like the menu art (rubber r 34 inside r 38)
const EDGE_SCALE = 0.94;
const FACE_UV_R = 0.1; // the face picture covers a square of this half-size
/** Lean outward with distance from the table's centre line: radians per metre, and the most it leans. */
const BAT_ROLL_PER_M = 0.9;
const BAT_ROLL_MAX = 1.05;
/** Over the table the bat first opens its face (tilts back) for a low ball, then lifts, so no part goes into the table. */
const BAT_OPEN_PER_M = 5;
const BAT_OPEN_MAX = 0.75;
const BAT_CLEAR = 0.01; // lowest part stays this far above the table top
const TABLE_EDGE_SOFT = 0.03; // within this distance outside the table edge the rule fades out
export interface BatPose { roll: number; open: number }

interface Fx { mesh: Mesh; life: number; max: number; kind: 'ring' | 'mark' | 'splat' }
interface Bit { v: Vector3; p: Vector3; r: Vector3; c: Color }

export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(42, 1, 0.05, 80);
  private flat: boolean;
  private env = new Group();
  private tableGroup = new Group();
  private ball: Mesh;
  private ballShadow: Mesh;
  private trail: Mesh[] = [];
  private trailPos: Vector3[] = [];
  private yourBat: Group;
  private cpuBat: Group;
  private yourFace: MeshStandardMaterial;
  private yourPose: BatPose = { roll: 0, open: 0 };
  private cpuPose: BatPose = { roll: 0, open: 0 };
  private fx: Fx[] = [];
  private confetti: InstancedMesh;
  private bits: Bit[] = [];
  private hemi: HemisphereLight;
  private sun: DirectionalLight;
  private camBase = new Vector3();
  private camTarget = new Vector3();
  private shake = 0;
  private theme: Theme | null = null;
  private ray = new Raycaster();
  private batPlane = new Plane(new Vector3(0, 1, 0), -(C.TABLE_Y + C.BAT_AIM_HEIGHT)); // where balls are usually hit
  private gripOffset = new Vector3();
  private tmpM = new Matrix4();
  private tmpQ = new Quaternion();
  private tmpV = new Vector3();
  serveHint: Mesh;
  /** Target challenge ring and Bug Squash bugs (made on first use). */
  private ring: Group | null = null;
  private bugMeshes: Group[] = [];
  private width = 1;
  private height = 1;

  constructor(container: HTMLElement, flat: boolean) {
    this.flat = flat;
    this.renderer = new WebGLRenderer({ antialias: !flat, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(flat ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.shadowMap.enabled = !flat;
    this.renderer.shadowMap.type = PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.hemi = new HemisphereLight(0xffffff, 0x444444, 1.2);
    this.scene.add(this.hemi);
    this.scene.add(new AmbientLight(0xffffff, 0.25));
    this.sun = new DirectionalLight(0xffffff, 2);
    this.sun.position.set(2.5, 6, 3);
    this.sun.target.position.set(0, 0, 0);
    if (!flat) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(1024, 1024);
      const cam = this.sun.shadow.camera;
      cam.left = -3; cam.right = 3; cam.top = 3; cam.bottom = -3; cam.near = 1; cam.far = 14;
      this.sun.shadow.bias = -0.0005;
    }
    this.scene.add(this.sun, this.sun.target);
    this.scene.add(this.env, this.tableGroup);

    // Ball, its shadow and a short trail.
    this.ball = new Mesh(new SphereGeometry(BALL_VIS_R, 20, 14), new MeshStandardMaterial({ color: BALL_COLOR, roughness: 0.23, emissive: new Color(BALL_COLOR), emissiveIntensity: 0.18 }));
    this.scene.add(this.ball);
    this.ballShadow = new Mesh(new CircleGeometry(BALL_VIS_R * 1.1, 20), new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.ballShadow);
    const trailGeo = new SphereGeometry(BALL_VIS_R, 10, 8);
    for (let i = 0; i < 6; i++) {
      const m = new Mesh(trailGeo, new MeshBasicMaterial({ color: BALL_COLOR, transparent: true, opacity: 0.25 * (1 - i / 6), depthWrite: false }));
      m.scale.setScalar(0.9 - i * 0.1);
      this.trail.push(m);
      this.trailPos.push(new Vector3());
      this.scene.add(m);
    }

    // Serve hint: a soft ring under the ball while it waits for your serve.
    this.serveHint = new Mesh(new RingGeometry(0.05, 0.065, 32), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, depthTest: false, side: DoubleSide }));
    this.serveHint.visible = false;
    this.scene.add(this.serveHint);

    // Bats.
    this.yourFace = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 });
    this.yourBat = this.makeBat(this.yourFace, '#2b2b2b', '#c98b4a');
    const cpuFace = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, map: faceTexture({ face: CPU_BAT.face, edge: CPU_BAT.edge, pattern: 'plain' }) });
    this.cpuBat = this.makeBat(cpuFace, CPU_BAT.edge, CPU_BAT.handle);
    this.cpuBat.rotation.y = Math.PI;
    this.scene.add(this.yourBat, this.cpuBat);

    // Confetti for big moments.
    this.confetti = new InstancedMesh(new BoxGeometry(0.025, 0.004, 0.015), new MeshBasicMaterial({ color: 0xffffff }), 80);
    this.confetti.count = 0;
    this.confetti.frustumCulled = false;
    this.scene.add(this.confetti);

    this.buildTable();
  }

  private makeBat(face: MeshStandardMaterial, edge: string, handle: string): Group {
    const g = new Group();
    const parts = batParts();
    const body = new Mesh(parts.body, new MeshStandardMaterial({ color: '#1d2140', roughness: 0.55 }));
    const ring = new Mesh(parts.edge, new MeshStandardMaterial({ color: edge, roughness: 0.5 }));
    const faces = new Mesh(parts.face, face);
    const hd = new Mesh(parts.handle, new MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, map: woodTexture(handle) }));
    body.castShadow = hd.castShadow = !this.flat;
    g.add(body, ring, faces, hd);
    g.userData.edge = ring;
    g.userData.handle = hd;
    return g;
  }

  setYourBat(def: BatDef) {
    const old = this.yourFace.map;
    this.yourFace.map = faceTexture(def, `./art/bat-pack/faces/${def.id}.png`);
    this.yourFace.color.set(0xffffff);
    this.yourFace.needsUpdate = true;
    old?.dispose();
    const g = this.yourBat;
    ((g.userData.edge as Mesh).material as MeshStandardMaterial).color.set(def.id === 'starter' ? '#e9bf84' : def.edge);
    const hm = (g.userData.handle as Mesh).material as MeshStandardMaterial;
    hm.map?.dispose();
    hm.map = woodTexture(def.id === 'starter' ? '#e8ad65' : def.handle, def.id === 'starter');
    hm.needsUpdate = true;
  }

  /**
   * Places a bat: it leans outward with its distance from the centre line (like a player reaching for a wide ball),
   * and over the table it tilts open and lifts so neither the blade nor the handle goes through the table top.
   * Only the drawing moves; the rules keep using the match's bat position.
   */
  private placeBat(g: Group, pose: BatPose, x: number, y: number, z: number, pitch: number, yaw: number, roll: number, openSign: number, dt: number) {
    const lift = poseBat(g.rotation, pose, x, y, z, pitch, yaw, roll, openSign, dt);
    g.position.set(x, y + lift, z);
  }

  private buildTable() {
    const t = this.tableGroup;
    const grain = canvasTex(128, 128, (g) => {
      g.fillStyle = '#f1f1f1'; g.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
        const shade = 224 + ((x * 163 ^ y * 317 ^ x * y) & 31);
        g.fillStyle = `rgb(${shade} ${shade} ${shade})`;
        g.fillRect(x, y, 1, 1);
      }
    }, [7, 11]);
    grain.anisotropy = 4;
    const edge = new MeshStandardMaterial({ roughness: 0.54 });
    const surface = new MeshStandardMaterial({ roughness: 0.39, map: grain });
    const top = new Mesh(new BoxGeometry(C.HALF_W * 2, 0.055, C.HALF_L * 2), [edge, edge, surface, edge, edge, edge]);
    top.position.y = C.TABLE_Y - 0.0275;
    top.receiveShadow = !this.flat;
    top.castShadow = !this.flat;
    top.name = 'top';
    t.add(top);
    const lineMat = new MeshBasicMaterial({ color: 0xffffff });
    lineMat.name = 'line';
    const lw = 0.013;
    const y = C.TABLE_Y + 0.001;
    const addLine = (w: number, l: number, x: number, z: number) => {
      const m = new Mesh(new PlaneGeometry(w, l), lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      t.add(m);
    };
    addLine(lw, C.HALF_L * 2, -C.HALF_W + lw / 2, 0);
    addLine(lw, C.HALF_L * 2, C.HALF_W - lw / 2, 0);
    addLine(C.HALF_W * 2, lw, 0, -C.HALF_L + lw / 2);
    addLine(C.HALF_W * 2, lw, 0, C.HALF_L - lw / 2);
    addLine(0.004, C.HALF_L * 2, 0, 0);
    // Net.
    const netW = (C.HALF_W + C.NET_OVERHANG) * 2;
    const netTex = canvasTex(1024, 96, (g) => {
      g.strokeStyle = '#101e31';
      g.lineWidth = 2;
      for (let x = 0; x <= 1024; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 96); g.stroke(); }
      for (let y = 12; y < 96; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
      g.fillStyle = '#101e31';
      g.fillRect(0, 93, 1024, 3);
    });
    netTex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    const net = new Mesh(new PlaneGeometry(netW, C.NET_H), new MeshBasicMaterial({ map: netTex, alphaTest: 0.35, side: DoubleSide }));
    net.position.set(0, C.TABLE_Y + C.NET_H / 2, 0);
    t.add(net);
    const band = new Mesh(new BoxGeometry(netW, 0.014, 0.012), new MeshBasicMaterial({ color: 0xffffff }));
    band.position.set(0, C.TABLE_Y + C.NET_H - 0.007, 0);
    t.add(band);
    const legMat = new MeshStandardMaterial({ color: 0x222222 });
    legMat.name = 'legs';
    const orange = new MeshStandardMaterial({ color: '#ff600a', roughness: .52 });
    const decals = canvasTex(128, 32, (g) => {
      g.fillStyle = '#ff6209';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(113, 0); g.lineTo(88, 32); g.lineTo(0, 32); g.fill();
      g.beginPath(); g.moveTo(121, 0); g.lineTo(128, 0); g.lineTo(103, 32); g.lineTo(96, 32); g.fill();
    });
    const decalMat = new MeshBasicMaterial({ map: decals, transparent: true, side: DoubleSide });
    for (const sx of [-1, 1]) {
      const decal = new Mesh(new PlaneGeometry(.22, .041), decalMat);
      decal.position.set(sx * (C.HALF_W - .12), C.TABLE_Y - .029, C.HALF_L + .001);
      decal.scale.x = -sx;
      t.add(decal);
      const post = new Mesh(new BoxGeometry(0.036, C.NET_H + 0.052, 0.043), legMat);
      post.position.set(sx * (netW / 2), C.TABLE_Y + C.NET_H / 2 - 0.01, 0);
      t.add(post);
      // The support runs from the apron to the bottom of the overhanging post.
      const armLength = C.NET_OVERHANG + 0.028;
      const arm = new Mesh(new BoxGeometry(armLength, 0.025, 0.05), legMat);
      arm.position.set(sx * (netW / 2 - armLength / 2 + 0.012), C.TABLE_Y - 0.028, 0);
      t.add(arm);
      for (const y of [0.022, 0.038]) {
        const stripe = new Mesh(new BoxGeometry(0.037, 0.008, 0.044), orange);
        stripe.position.copy(post.position);
        stripe.position.y += y;
        t.add(stripe);
      }
      for (const sz of [-1, 1]) {
        const leg = new Mesh(new BoxGeometry(0.079, C.TABLE_Y - 0.03, 0.073), legMat);
        leg.position.set(sx * (C.HALF_W - 0.15), (C.TABLE_Y - 0.03) / 2, sz * (C.HALF_L - 0.3));
        leg.castShadow = !this.flat;
        t.add(leg);
      }
    }
  }

  setTheme(theme: Theme) {
    if (this.theme === theme) return;
    this.theme = theme;
    const c = THEMES[theme];
    const old = this.scene.background as Texture | null;
    if (old && (old as Texture).isTexture) old.dispose();
    this.scene.background = canvasTex(4, 256, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, c.skyTop);
      gr.addColorStop(0.62, c.sky);
      gr.addColorStop(1, c.sky);
      g.fillStyle = gr;
      g.fillRect(0, 0, 4, 256);
    });
    this.scene.fog = new Fog(c.sky, c.fog[0], c.fog[1]);
    this.hemi.color.set(c.hemiSky);
    this.hemi.groundColor.set(c.hemiGround);
    this.sun.color.set(c.sun);
    this.sun.intensity = c.sunI;
    const top = this.tableGroup.getObjectByName('top') as Mesh;
    (top.material as MeshStandardMaterial[]).forEach((m, i) => m.color.set(i === 2 ? c.table : c.tableSide));
    this.tableGroup.traverse((o) => {
      const m = (o as Mesh).material as MeshStandardMaterial | undefined;
      if (m && !Array.isArray(m) && m.name === 'line') m.color.set(c.line);
      if (m && !Array.isArray(m) && m.name === 'legs') m.color.set(c.legs);
    });
    disposeTree(this.env);
    this.env.clear();
    buildEnv(this.env, theme, this.flat);
  }

  // ---------- camera ----------
  resize(w: number, h: number) {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.domElement.style.width = `${this.width}px`;
    this.renderer.domElement.style.height = `${this.height}px`;
    this.fit();
  }

  /**
   * Frames the table like the screen designs: camera low behind your end, horizon in the top third,
   * with the near edge up to 87% of the width in landscape and 90% in portrait.
   * Reserve room for the opponent and the player serve.
   */
  private fit() {
    const cam = this.camera;
    const aspect = this.width / this.height;
    const portrait = aspect < 1;
    cam.aspect = aspect;
    cam.fov = portrait ? 60 : 32;
    cam.updateProjectionMatrix();
    const target = new Vector3(0, C.TABLE_Y, portrait ? -0.7 : 0.18);
    const dir = new Vector3(0, portrait ? 0.4 : 0.27, 1).normalize();
    const nearW = portrait ? 0.9 : Math.min(0.87, 0.87 * (1.78 / Math.max(aspect, 1.2)) ** 0.5);
    const corners = [new Vector3(-C.HALF_W, C.TABLE_Y, C.HALF_L), new Vector3(C.HALF_W, C.TABLE_Y, C.HALF_L)];
    const must = [
      new Vector3(-0.85, C.TABLE_Y + 0.35, -C.HALF_L - 0.5), new Vector3(0.85, C.TABLE_Y + 0.35, -C.HALF_L - 0.5),
      new Vector3(0, C.TABLE_Y - 0.10, C.SERVE_Z + 0.23), // leave room for a mouse windup at grip height
    ];
    const top = portrait ? 0.66 : 0.76; // room for the HUD
    const ok = (d: number) => {
      cam.position.copy(target).addScaledVector(dir, d);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      for (const p of corners) if (Math.abs(this.tmpV.copy(p).project(cam).x) > nearW) return false;
      for (const p of must) {
        const v = this.tmpV.copy(p).project(cam);
        if (Math.abs(v.x) > 0.96 || v.y > top || v.y < -0.98) return false;
      }
      return true;
    };
    let lo = 1.5, hi = 25;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
    ok(hi);
    this.camBase.copy(cam.position);
    this.camTarget.copy(target);
  }

  /** Project the pointer onto the grip plane, then recover the blade centre. */
  screenToBat(clientX: number, clientY: number, touch: boolean): { x: number; z: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const y = clientY - (touch ? this.height * 0.07 : 0);
    const ndc = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    // Touch keeps its raised aiming point. Mouse follows the actual rendered hand grip.
    const grip = this.gripOffset.set(0, 0, 0);
    if (!touch) grip.set(0, NECK_Y + 0.004 - HANDLE_LEN / 2, 0).applyQuaternion(this.yourBat.quaternion);
    this.batPlane.constant = -(touch ? C.TABLE_Y + C.BAT_AIM_HEIGHT : Math.max(0.15, this.yourBat.position.y + grip.y));
    this.ray.setFromCamera(ndc, this.camera);
    const hit = this.ray.ray.intersectPlane(this.batPlane, this.tmpV);
    if (!hit) return { x: Math.max(-1.3, Math.min(1.3, ndc.x * 1.5)), z: C.BAT_MIN_Z };
    return { x: hit.x - grip.x, z: hit.z - grip.z };
  }

  // ---------- per frame ----------
  sync(m: Match, dt: number, showServeHint: boolean) {
    const b = m.ball.p;
    this.ball.position.set(b.x, b.y, b.z);
    // Trail.
    for (let i = this.trailPos.length - 1; i > 0; i--) this.trailPos[i].copy(this.trailPos[i - 1]);
    this.trailPos[0].copy(this.ball.position);
    const fast = Math.hypot(m.ball.v.x, m.ball.v.z) > 3 && m.phase === 'rally';
    this.trail.forEach((t, i) => { t.visible = fast; t.position.copy(this.trailPos[Math.min(this.trailPos.length - 1, i + 1)]); });
    // Shadow on the table or the floor.
    const over = Math.abs(b.x) <= C.HALF_W && Math.abs(b.z) <= C.HALF_L && b.y >= C.TABLE_Y - 0.01;
    const sy = over ? C.TABLE_Y + 0.002 : 0.002;
    const hgt = Math.max(0, b.y - sy);
    this.ballShadow.position.set(b.x, sy, b.z);
    this.ballShadow.scale.setScalar(1 + hgt * 1.2);
    (this.ballShadow.material as MeshBasicMaterial).opacity = Math.max(0.08, 0.4 - hgt * 0.35);
    // Serve hint.
    this.serveHint.visible = showServeHint;
    if (showServeHint) {
      this.serveHint.position.set(b.x, b.y, b.z);
      this.serveHint.quaternion.copy(this.camera.quaternion);
      this.serveHint.scale.setScalar(1 + 0.25 * Math.sin(performance.now() / 180));
    }
    // Bats lean with their side position (plus a little with sideways speed) and never go into the table.
    const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
    const y = m.yourBat;
    this.placeBat(this.yourBat, this.yourPose, y.x, y.y + C.BAT_FACE_Y_OFFSET, y.z, -0.25 + clamp(y.vz * 0.05, 0.4), 0,
      -0.18 - clamp(y.x * BAT_ROLL_PER_M, BAT_ROLL_MAX) + clamp(-y.vx * 0.03, 0.2), -1, dt);
    const c = m.cpuBat;
    this.placeBat(this.cpuBat, this.cpuPose, c.x, c.y + C.BAT_FACE_Y_OFFSET, c.z, 0.25, Math.PI,
      clamp(c.x * BAT_ROLL_PER_M, BAT_ROLL_MAX) + clamp(c.vx * 0.03, 0.2), 1, dt);
    this.syncDrill(m);
    this.stepFx(dt);
  }

  private syncDrill(m: Match) {
    const kind = m.rules.kind;
    if (kind === 'target') {
      if (!this.ring) this.ring = makeRing(this.scene);
      const r = m.ringAt();
      this.ring.visible = m.phase !== 'over';
      this.ring.position.set(r.x, C.TABLE_Y + 0.004, r.z);
      this.ring.scale.setScalar(r.r * (1 + 0.04 * Math.sin(performance.now() / 160)));
    } else if (this.ring) this.ring.visible = false;
    const bugs = kind === 'bugs' ? m.bugs : [];
    while (this.bugMeshes.length < bugs.length) this.bugMeshes.push(makeBug(this.scene));
    const wiggle = performance.now() / 70;
    this.bugMeshes.forEach((g, i) => {
      const b = bugs[i];
      g.visible = !!b && b.alive && m.phase !== 'over';
      if (!g.visible) return;
      g.position.set(b.x, C.TABLE_Y + 0.001, b.z);
      g.rotation.y = -b.dir;
      // Legs paddle a little.
      g.children.forEach((c, k) => { if (c.userData.leg) c.rotation.y = c.userData.base + 0.35 * Math.sin(wiggle + b.id + k); });
    });
  }

  /** A hit target: a gold flash on the table. */
  targetHit(x: number, z: number) {
    const ring = new Mesh(new RingGeometry(0.05, 0.08, 36), new MeshBasicMaterial({ color: 0xffd43b, transparent: true, opacity: 0.9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, C.TABLE_Y + 0.006, z);
    this.scene.add(ring);
    this.fx.push({ mesh: ring, life: 0, max: 0.5, kind: 'ring' });
  }

  /** A squashed bug: a green splat that fades. */
  squash(x: number, z: number) {
    const splat = new Mesh(new CircleGeometry(0.045, 9), new MeshBasicMaterial({ color: 0x8bd346, transparent: true, opacity: 0.9, depthWrite: false }));
    splat.rotation.x = -Math.PI / 2;
    splat.rotation.z = Math.random() * Math.PI;
    splat.position.set(x, C.TABLE_Y + 0.005, z);
    this.scene.add(splat);
    this.fx.push({ mesh: splat, life: 0, max: 1.2, kind: 'splat' });
    this.shake = Math.max(this.shake, 0.08);
  }

  hitBurst(x: number, y: number, z: number, power: number) {
    const ring = new Mesh(new RingGeometry(0.04, 0.06, 28), new MeshBasicMaterial({ color: power > 0.75 ? 0xffd43b : 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, side: DoubleSide }));
    ring.position.set(x, y, z);
    ring.quaternion.copy(this.camera.quaternion);
    this.scene.add(ring);
    this.fx.push({ mesh: ring, life: 0, max: 0.28, kind: 'ring' });
    if (power > 0.85) this.shake = Math.max(this.shake, 0.12);
  }

  bounceMark(x: number, z: number) {
    const ring = new Mesh(new RingGeometry(0.02, 0.035, 24), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, C.TABLE_Y + 0.003, z);
    this.scene.add(ring);
    this.fx.push({ mesh: ring, life: 0, max: 0.45, kind: 'mark' });
  }

  burstConfetti(x: number, y: number, z: number) {
    const colors = ['#ffd43b', '#ff6b6b', '#4dabf7', '#69db7c', '#f783ac', '#ffffff'];
    for (let i = 0; i < 60; i++) {
      if (this.bits.length >= 80) this.bits.shift();
      this.bits.push({
        p: new Vector3(x, y, z),
        v: new Vector3((Math.random() - 0.5) * 3, 2 + Math.random() * 2.5, (Math.random() - 0.5) * 3),
        r: new Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        c: new Color(colors[i % colors.length]),
      });
    }
  }

  private stepFx(dt: number) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.life += dt;
      const k = f.life / f.max;
      const mat = f.mesh.material as MeshBasicMaterial;
      mat.opacity = Math.max(0, (f.kind === 'mark' ? 0.7 : 0.9) * (1 - k * k));
      f.mesh.scale.setScalar(f.kind === 'splat' ? Math.min(1, 0.4 + k * 6) : 1 + k * (f.kind === 'ring' ? 2.5 : 1.2));
      if (k >= 1) {
        this.scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        mat.dispose();
        this.fx.splice(i, 1);
      }
    }
    // Confetti.
    let n = 0;
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i];
      b.v.y -= 6 * dt;
      b.v.multiplyScalar(1 - dt * 0.8);
      b.p.addScaledVector(b.v, dt);
      b.r.x += dt * 7; b.r.y += dt * 5;
      if (b.p.y < 0) { this.bits.splice(i, 1); continue; }
    }
    for (const b of this.bits) {
      this.tmpQ.setFromAxisAngle(this.tmpV.set(1, 0.4, 0.2).normalize(), b.r.x);
      this.tmpM.compose(b.p, this.tmpQ, new Vector3(1, 1, 1));
      this.confetti.setMatrixAt(n, this.tmpM);
      this.confetti.setColorAt(n, b.c);
      n++;
    }
    this.confetti.count = n;
    this.confetti.instanceMatrix.needsUpdate = true;
    if (this.confetti.instanceColor) this.confetti.instanceColor.needsUpdate = true;
    // Camera shake.
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const a = this.shake * 0.05;
      this.camera.position.set(this.camBase.x + (Math.random() - 0.5) * a, this.camBase.y + (Math.random() - 0.5) * a, this.camBase.z);
    } else {
      this.camera.position.copy(this.camBase);
    }
    this.camera.lookAt(this.camTarget);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  /** Clears passing effects (leaving a level). */
  clearFx() {
    for (const f of this.fx) { this.scene.remove(f.mesh); f.mesh.geometry.dispose(); (f.mesh.material as Material).dispose(); }
    this.fx.length = 0;
    this.bits.length = 0;
    this.confetti.count = 0;
  }
}


// ---------- helpers ----------
/** The bat outline (egg-shaped blade and its neck), scaled about the blade centre. */
function bladeShape(scale = 1): Shape {
  const sh = new Shape();
  const d = 0.26; // the bottom arc that the neck replaces
  const n = 56;
  for (let i = 0; i <= n; i++) {
    const t = Math.PI + d + (i / n) * (2 * Math.PI - 2 * d);
    const w = BLADE_W * (1 + 0.1 * Math.cos(t)); // wider at the top
    const px = w * Math.sin(t) * scale, py = BLADE_H * Math.cos(t) * scale;
    if (i) sh.lineTo(px, py); else sh.moveTo(px, py);
  }
  const ny = NECK_Y * scale;
  sh.quadraticCurveTo(0.017 * scale, ny + 0.013 * scale, 0.0145 * scale, ny);
  sh.lineTo(-0.0145 * scale, ny);
  const t0 = Math.PI + d;
  sh.quadraticCurveTo(-0.017 * scale, ny + 0.013 * scale, BLADE_W * (1 + 0.1 * Math.cos(t0)) * Math.sin(t0) * scale, BLADE_H * Math.cos(t0) * scale);
  return sh;
}

const HANDLE_PROFILE: [number, number][] = [
  [0.0001, -HANDLE_LEN], [0.01, -HANDLE_LEN + 0.0004], [0.0165, -HANDLE_LEN + 0.004], [0.0188, -HANDLE_LEN + 0.012], [0.0178, -HANDLE_LEN + 0.026],
  [0.0148, -HANDLE_LEN + 0.05], [0.0136, -0.03], [0.0138, -0.01], [0.0152, 0],
];
const HANDLE_FLAT = 0.62; // the handle's thickness is this share of its width

/**
 * Points checked against the table top: the blade's whole outline on both faces (bevel included) and rings around
 * the handle — the drawn bat sits inside them (tests/bat-pose.test.ts checks every vertex).
 */
const BAT_PROBE: [number, number, number][] = (() => {
  const pts: [number, number, number][] = [];
  const zf = BLADE_T / 2 + 0.002;
  for (const q of bladeShape(1).getPoints(8)) {
    const r = Math.hypot(q.x, q.y) || 1;
    const k = (r + 0.0025) / r; // grow by the bevel
    pts.push([q.x * k, q.y * k, zf], [q.x * k, q.y * k, -zf]);
  }
  const top = NECK_Y + 0.004;
  for (const [r, yy] of HANDLE_PROFILE) {
    for (let a = 0; a < 12; a++) {
      const t = (a / 12) * Math.PI * 2;
      pts.push([r * Math.sin(t) * 1.02, top + yy, r * Math.cos(t) * HANDLE_FLAT * 1.02]);
    }
  }
  return pts;
})();

const probeV = new Vector3();
/**
 * Sets a bat's rotation (into `rot`) and returns how far to lift it: it leans with `roll` (smoothed), and where its
 * lower edge, neck or handle would go into the table it first tilts open (smoothed), then lifts the rest.
 */
export function poseBat(rot: Euler, pose: BatPose, x: number, y: number, z: number, pitch: number, yaw: number, roll: number, openSign: number, dt: number): number {
  pose.roll += (roll - pose.roll) * Math.min(1, dt * 14);
  const lift = (open: number) => {
    rot.set(pitch + openSign * open, yaw, pose.roll);
    let need = -Infinity;
    for (const [px, py, pz] of BAT_PROBE) {
      probeV.set(px, py, pz).applyEuler(rot);
      const inside = Math.min(C.HALF_W - Math.abs(x + probeV.x), C.HALF_L - Math.abs(z + probeV.z));
      if (inside < -TABLE_EDGE_SOFT) continue;
      const w = Math.min(1, (inside + TABLE_EDGE_SOFT) / TABLE_EDGE_SOFT);
      need = Math.max(need, C.TABLE_Y + BAT_CLEAR - probeV.y - (1 - w) * 0.06);
    }
    return Math.max(0, need - y);
  };
  const want = Math.min(BAT_OPEN_MAX, lift(0) * BAT_OPEN_PER_M);
  pose.open += (want - pose.open) * Math.min(1, dt * 10);
  return lift(pose.open);
}

/** Shared bat geometry (both bats use the same shapes). */
let batGeo: { body: BufferGeometry; edge: BufferGeometry; face: BufferGeometry; handle: BufferGeometry } | null = null;
export function batParts() {
  if (batGeo) return batGeo;
  const bevel = 0.002;
  const body = new ExtrudeGeometry(bladeShape(1), { depth: BLADE_T, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 12 });
  body.translate(0, 0, -BLADE_T / 2);
  const surface = BLADE_T / 2 + bevel;
  /** A flat layer on both faces: the front faces +z, the back (mirrored) faces -z. */
  const layer = (scale: number, z: number, uv: boolean) => {
    const f = new ShapeGeometry(bladeShape(scale), 12);
    if (uv) {
      const pos = f.getAttribute('position');
      const uvs = f.getAttribute('uv');
      for (let i = 0; i < pos.count; i++) uvs.setXY(i, pos.getX(i) / (2 * FACE_UV_R) + 0.5, pos.getY(i) / (2 * FACE_UV_R) + 0.5);
    }
    f.translate(0, 0, z);
    const b = f.clone();
    b.rotateY(Math.PI);
    return mergeGeometries([f, b])!;
  };
  // Handle: turned wood, flared at the end, flattened like a real handle.
  const handle = new LatheGeometry(HANDLE_PROFILE.map(([r, yy]) => new Vector2(r, yy)), 18);
  handle.scale(1, 1, HANDLE_FLAT);
  handle.translate(0, NECK_Y + 0.004, 0);
  batGeo = { body, edge: layer(EDGE_SCALE, surface + 0.0004, false), face: layer(FACE_SCALE, surface + 0.0008, true), handle };
  return batGeo;
}

/** Procedural fallback or full-bleed artwork mapped directly to the blade UVs. */
function faceTexture(def: Pick<BatDef, 'face' | 'edge' | 'pattern'> & { accent?: string }, picture?: string): CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = picture ? 512 : 256;
  const g = cv.getContext('2d')!;
  g.scale(cv.width / 256, cv.height / 256);
  g.fillStyle = def.face;
  g.fillRect(0, 0, 256, 256);
  g.save();
  g.scale(2, 2);
    g.fillStyle = def.accent || def.edge;
    if (def.pattern === 'stripe') for (let i = -128; i < 256; i += 36) { g.save(); g.translate(i, 0); g.rotate(0.6); g.fillRect(0, -40, 12, 260); g.restore(); }
    if (def.pattern === 'dots') for (let x = 12; x < 128; x += 26) for (let y = 12 + ((x / 26) % 2) * 13; y < 128; y += 26) { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); }
    if (def.pattern === 'ring') { g.lineWidth = 10; g.strokeStyle = def.accent || def.edge; g.beginPath(); g.arc(64, 64, 34, 0, Math.PI * 2); g.stroke(); }
    if (def.pattern === 'half') { g.fillRect(0, 64, 128, 64); }
    // The newer patterns follow scripts/bat-art.ts (disc frame: centre 50,42, radius 34 → canvas centre 64,64, radius 64).
    const X = (v: number) => 64 + (v - 50) * (64 / 34);
    const Y = (v: number) => 64 + (v - 42) * (64 / 34);
    const S = 64 / 34;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = def.accent || def.edge;
    if (def.pattern === 'wave') {
      g.lineWidth = 3.6 * S;
      for (let y = 22; y <= 66; y += 11) {
        g.beginPath();
        g.moveTo(X(10), Y(y));
        for (let x = 10; x < 90; x += 20) { g.quadraticCurveTo(X(x + 5), Y(y - 6), X(x + 10), Y(y)); g.quadraticCurveTo(X(x + 15), Y(y + 6), X(x + 20), Y(y)); }
        g.stroke();
      }
    }
    if (def.pattern === 'diag') { g.beginPath(); g.moveTo(X(90), Y(2)); g.lineTo(X(90), Y(82)); g.lineTo(X(10), Y(82)); g.closePath(); g.fill(); }
    if (def.pattern === 'zigzag') {
      g.lineWidth = 4 * S;
      for (let y = 26; y <= 62; y += 18) {
        g.beginPath();
        for (let x = 10, k = 0; x <= 90; x += 8, k++) { const py = Y(y + (k % 2 ? -5 : 5)); if (k) g.lineTo(X(x), py); else g.moveTo(X(x), py); }
        g.stroke();
      }
    }
    if (def.pattern === 'star') {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 8 : 19;
        const t = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = X(50 + r * Math.cos(t)), py = Y(42 + r * Math.sin(t));
        if (i) g.lineTo(px, py); else g.moveTo(px, py);
      }
      g.closePath();
      g.fill();
    }
    if (def.pattern === 'rays') {
      for (let i = 0; i < 12; i += 2) {
        const t0 = (i * Math.PI) / 6, t1 = ((i + 1) * Math.PI) / 6;
        g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + 200 * Math.cos(t0), 64 + 200 * Math.sin(t0)); g.lineTo(64 + 200 * Math.cos(t1), 64 + 200 * Math.sin(t1)); g.closePath(); g.fill();
      }
    }
    if (def.pattern === 'check') {
      for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2 === 0) g.fillRect(X(8 + i * 12), Y(j * 12), 12 * S + 0.5, 12 * S + 0.5);
    }
  g.restore();
  // Gloss and a soft rim shade, like the menu art.
  const shade = g.createRadialGradient(128, 128, 90, 128, 128, 132);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.22)');
  g.fillStyle = shade;
  g.fillRect(0, 0, 256, 256);
  if (!picture) {
    for (let y = 2; y < 256; y += 5) for (let x = 2 + (y % 2) * 2; x < 256; x += 5) {
      g.fillStyle = '#070b282e';
      g.fillRect(x, y, 2, 2);
      g.fillStyle = '#fff2c831';
      g.fillRect(x, y + 2, 2, 1);
    }
  }
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  if (picture) {
    const im = new Image();
    im.onload = () => {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(im, 0, 0, cv.width, cv.height);
      t.needsUpdate = true;
    };
    im.src = picture;
  }
  return t;
}

/** Turned-wood handle: the bat's handle colour with darker grain running along it. */
function woodTexture(color: string, gripStripe = false): CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 128;
  const g = cv.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, 64, 128);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = 'rgba(60,30,10,0.16)';
  for (let i = 0; i < 9; i++) {
    const x0 = rnd() * 64;
    g.lineWidth = 1 + rnd() * 2;
    g.beginPath();
    g.moveTo(x0, 0);
    g.bezierCurveTo(x0 + (rnd() - 0.5) * 10, 40, x0 + (rnd() - 0.5) * 10, 90, x0 + (rnd() - 0.5) * 6, 128);
    g.stroke();
  }
  if (gripStripe) {
    for (const x of [12, 44]) {
      g.fillStyle = '#f2d297'; g.fillRect(x - 3, 4, 13, 124);
      g.fillStyle = '#d84a20'; g.fillRect(x, 7, 7, 121);
    }
  }
  const sh = g.createLinearGradient(0, 0, 0, 128);
  sh.addColorStop(0, 'rgba(255,255,255,0.06)'); // canvas top = the neck end (textures are flipped: v = 1)
  sh.addColorStop(0.7, 'rgba(0,0,0,0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.18)'); // the flared end a little darker
  g.fillStyle = sh;
  g.fillRect(0, 0, 64, 128);
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  if (gripStripe) {
    const grain = new Image();
    grain.onload = () => {
      g.globalAlpha = 0.4;
      g.drawImage(grain, 0, 0, 64, 128);
      g.globalAlpha = 1;
      t.needsUpdate = true;
    };
    grain.src = './art/v2/grip-maple.webp';
  }
  return t;
}

/** Kept for older callers: the face pattern made in code, without the picture. */
export function batTexture(def: BatDef): CanvasTexture {
  return faceTexture(def);
}

/** Target challenge ring: an orange band with a pale centre, radius 1 (scaled to the ring's size). */
function makeRing(scene: Scene): Group {
  const g = new Group();
  const flat = (m: Mesh) => { m.rotation.x = -Math.PI / 2; m.renderOrder = 2; g.add(m); return m; };
  flat(new Mesh(new CircleGeometry(1, 40), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false })));
  flat(new Mesh(new RingGeometry(0.8, 1, 48), new MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.95, depthWrite: false })));
  flat(new Mesh(new RingGeometry(0.36, 0.5, 40), new MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.8, depthWrite: false })));
  flat(new Mesh(new CircleGeometry(0.14, 24), new MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.9, depthWrite: false })));
  g.visible = false;
  scene.add(g);
  return g;
}

let bugParts: { body: SphereGeometry; head: SphereGeometry; spot: CircleGeometry; leg: BoxGeometry; red: MeshStandardMaterial; ink: MeshStandardMaterial } | null = null;

/** A ladybird-like bug about 7 cm long, facing +x. */
function makeBug(scene: Scene): Group {
  if (!bugParts) {
    bugParts = {
      body: new SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      head: new SphereGeometry(0.014, 12, 8),
      spot: new CircleGeometry(0.006, 10),
      leg: new BoxGeometry(0.004, 0.004, 0.026),
      red: new MeshStandardMaterial({ color: 0xe03131, roughness: 0.35 }),
      ink: new MeshStandardMaterial({ color: 0x1d2140, roughness: 0.6 }),
    };
  }
  const p = bugParts;
  const g = new Group();
  const body = new Mesh(p.body, p.red);
  body.scale.set(0.034, 0.022, 0.027);
  body.castShadow = true;
  g.add(body);
  const head = new Mesh(p.head, p.ink);
  head.position.set(0.032, 0.006, 0);
  g.add(head);
  for (const [x, z] of [[0.012, 0.011], [0.012, -0.011], [-0.012, 0.01], [-0.012, -0.01], [0, 0]] as const) {
    const s = new Mesh(p.spot, p.ink);
    s.rotation.x = -Math.PI / 2;
    // On the dome's surface: height of the scaled half-sphere at (x, z).
    const h = 0.022 * Math.sqrt(Math.max(0, 1 - (x / 0.034) ** 2 - (z / 0.027) ** 2));
    s.position.set(x, h + 0.0015, z);
    g.add(s);
  }
  for (const x of [-0.016, 0, 0.016]) {
    for (const side of [1, -1]) {
      const leg = new Mesh(p.leg, p.ink);
      leg.position.set(x, 0.004, side * 0.026);
      leg.userData = { leg: true, base: side * 0.5 * Math.sign(x || 1) };
      leg.rotation.y = leg.userData.base;
      g.add(leg);
    }
  }
  g.visible = false;
  scene.add(g);
  return g;
}
