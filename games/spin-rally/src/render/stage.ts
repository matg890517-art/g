import {
  AmbientLight, BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Fog,
  Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, Quaternion, Raycaster, RingGeometry, Scene,
  SphereGeometry, SRGBColorSpace, Texture, TorusGeometry, Vector2, Vector3, WebGLRenderer, ConeGeometry,
  BufferAttribute, Points, PointsMaterial, Shape, ShapeGeometry, DodecahedronGeometry, Line, LineBasicMaterial, AdditiveBlending,
} from 'three';
import * as C from '../core/constants';
import type { BatDef } from '../core/content';
import type { Match } from '../core/match';
import { BALL_COLOR, CPU_BAT, THEMES } from './palette';

type Theme = keyof typeof THEMES;
const BALL_VIS_R = 0.03; // drawn a little bigger than the real 2 cm so it reads on a phone
const BAT_VIS_R = 0.105;

interface Fx { mesh: Mesh; life: number; max: number; kind: 'ring' | 'mark' }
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
  private tmpM = new Matrix4();
  private tmpQ = new Quaternion();
  private tmpV = new Vector3();
  serveHint: Mesh;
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
    this.ball = new Mesh(new SphereGeometry(BALL_VIS_R, 20, 14), new MeshStandardMaterial({ color: BALL_COLOR, roughness: 0.45, emissive: new Color(BALL_COLOR), emissiveIntensity: 0.18 }));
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
    this.serveHint = new Mesh(new RingGeometry(0.05, 0.065, 32), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, side: DoubleSide }));
    this.serveHint.visible = false;
    this.scene.add(this.serveHint);

    // Bats.
    this.yourFace = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    this.yourBat = this.makeBat(this.yourFace, '#2b2b2b', '#c98b4a');
    const cpuFace = new MeshStandardMaterial({ color: CPU_BAT.face, roughness: 0.6 });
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
    const disc = new Mesh(new CylinderGeometry(BAT_VIS_R, BAT_VIS_R, 0.014, 36), [new MeshStandardMaterial({ color: edge }), face, face]);
    // Cylinder caps: material index 1 = top cap, 2 = bottom cap; turn the disc so a cap faces the far end.
    disc.rotation.x = Math.PI / 2;
    disc.castShadow = !this.flat;
    const rim = new Mesh(new TorusGeometry(BAT_VIS_R, 0.006, 8, 36), new MeshStandardMaterial({ color: edge }));
    const hd = new Mesh(new BoxGeometry(0.03, 0.11, 0.022), new MeshStandardMaterial({ color: handle, roughness: 0.8 }));
    hd.position.y = -BAT_VIS_R - 0.045;
    hd.castShadow = !this.flat;
    g.add(disc, rim, hd);
    g.userData.rim = rim;
    g.userData.disc = disc;
    g.userData.handle = hd;
    return g;
  }

  setYourBat(def: BatDef) {
    const old = this.yourFace.map;
    this.yourFace.map = batTexture(def);
    this.yourFace.color.set(0xffffff);
    this.yourFace.needsUpdate = true;
    old?.dispose();
    const g = this.yourBat;
    ((g.userData.rim as Mesh).material as MeshStandardMaterial).color.set(def.edge);
    const disc = g.userData.disc as Mesh;
    ((disc.material as Material[])[0] as MeshStandardMaterial).color.set(def.edge);
    ((g.userData.handle as Mesh).material as MeshStandardMaterial).color.set(def.handle);
  }

  private buildTable() {
    const t = this.tableGroup;
    const top = new Mesh(new BoxGeometry(C.HALF_W * 2, 0.03, C.HALF_L * 2), [
      new MeshStandardMaterial({ roughness: 0.7 }), new MeshStandardMaterial({ roughness: 0.7 }),
      new MeshStandardMaterial({ roughness: 0.55 }), new MeshStandardMaterial({ roughness: 0.7 }),
      new MeshStandardMaterial({ roughness: 0.7 }), new MeshStandardMaterial({ roughness: 0.7 }),
    ]);
    top.position.y = C.TABLE_Y - 0.015;
    top.receiveShadow = !this.flat;
    top.castShadow = !this.flat;
    top.name = 'top';
    t.add(top);
    const lineMat = new MeshBasicMaterial({ color: 0xffffff });
    lineMat.name = 'line';
    const lw = 0.02;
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
    addLine(0.006, C.HALF_L * 2, 0, 0);
    // Net.
    const netW = (C.HALF_W + C.NET_OVERHANG) * 2;
    const netTex = canvasTex(512, 32, (g) => {
      g.fillStyle = 'rgba(22,28,44,0.55)';
      g.fillRect(0, 0, 512, 32);
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.lineWidth = 1.5;
      for (let x = 0; x <= 512; x += 9) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 32); g.stroke(); }
      for (let y = 0; y <= 32; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
    });
    const net = new Mesh(new PlaneGeometry(netW, C.NET_H), new MeshBasicMaterial({ map: netTex, transparent: true, side: DoubleSide, depthWrite: false }));
    net.position.set(0, C.TABLE_Y + C.NET_H / 2, 0);
    t.add(net);
    const band = new Mesh(new BoxGeometry(netW, 0.018, 0.006), new MeshBasicMaterial({ color: 0xffffff }));
    band.position.set(0, C.TABLE_Y + C.NET_H - 0.009, 0);
    t.add(band);
    const legMat = new MeshStandardMaterial({ color: 0x222222 });
    legMat.name = 'legs';
    for (const sx of [-1, 1]) {
      const post = new Mesh(new BoxGeometry(0.02, C.NET_H + 0.03, 0.03), legMat);
      post.position.set(sx * (netW / 2), C.TABLE_Y + C.NET_H / 2 - 0.01, 0);
      t.add(post);
      for (const sz of [-1, 1]) {
        const leg = new Mesh(new BoxGeometry(0.06, C.TABLE_Y - 0.03, 0.06), legMat);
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
   * the near edge about 60% of the width in landscape and 90% in portrait. The CPU's bat and your
   * bat zone always stay on screen.
   */
  private fit() {
    const cam = this.camera;
    const aspect = this.width / this.height;
    const portrait = aspect < 1;
    cam.aspect = aspect;
    cam.fov = portrait ? 60 : 40;
    cam.updateProjectionMatrix();
    const target = new Vector3(0, C.TABLE_Y, portrait ? -0.7 : -0.9);
    const dir = new Vector3(0, portrait ? 0.4 : 0.24, 1).normalize();
    const nearW = portrait ? 0.9 : Math.min(0.62, 0.62 * (1.78 / Math.max(aspect, 1.2)) ** 0.5);
    const corners = [new Vector3(-C.HALF_W, C.TABLE_Y, C.HALF_L), new Vector3(C.HALF_W, C.TABLE_Y, C.HALF_L)];
    const must = [
      new Vector3(-0.85, C.TABLE_Y + 0.35, -C.HALF_L - 0.5), new Vector3(0.85, C.TABLE_Y + 0.35, -C.HALF_L - 0.5),
      new Vector3(0, C.TABLE_Y, C.HALF_L + 0.25),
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

  /** Pointer (client px) to bat position on the bat plane. */
  screenToBat(clientX: number, clientY: number, touch: boolean): { x: number; z: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const y = clientY - (touch ? this.height * 0.07 : 0);
    const ndc = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const hit = this.ray.ray.intersectPlane(this.batPlane, this.tmpV);
    if (!hit) return { x: Math.max(-1.3, Math.min(1.3, ndc.x * 1.5)), z: C.BAT_MIN_Z };
    return { x: hit.x, z: hit.z };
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
    // Bats: tilt with sideways speed.
    const y = m.yourBat;
    this.yourBat.position.set(y.x, y.y + 0.03, y.z);
    this.yourBat.rotation.set(-0.25 + Math.max(-0.4, Math.min(0.4, y.vz * 0.05)), 0, Math.max(-0.6, Math.min(0.6, -y.vx * 0.08)));
    const c = m.cpuBat;
    this.cpuBat.position.set(c.x, c.y + 0.03, c.z);
    this.cpuBat.rotation.set(0.25, Math.PI, Math.max(-0.6, Math.min(0.6, c.vx * 0.08)));
    this.stepFx(dt);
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
      mat.opacity = Math.max(0, (f.kind === 'ring' ? 0.9 : 0.7) * (1 - k));
      f.mesh.scale.setScalar(1 + k * (f.kind === 'ring' ? 2.5 : 1.2));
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
function disposeTree(o: Object3D) {
  o.traverse((c) => {
    const m = c as Mesh;
    if (m.geometry) (m.geometry as BufferGeometry).dispose();
    const mat = m.material as Material | Material[] | undefined;
    const list = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const x of list) {
      const map = (x as MeshStandardMaterial).map as Texture | null;
      map?.dispose();
      x.dispose();
    }
  });
}

export function batTexture(def: BatDef): CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  g.fillStyle = def.face;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = def.accent || def.edge;
  if (def.pattern === 'stripe') for (let i = -128; i < 256; i += 36) { g.save(); g.translate(i, 0); g.rotate(0.6); g.fillRect(0, -40, 12, 260); g.restore(); }
  if (def.pattern === 'dots') for (let x = 12; x < 128; x += 26) for (let y = 12 + ((x / 26) % 2) * 13; y < 128; y += 26) { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); }
  if (def.pattern === 'ring') { g.lineWidth = 10; g.strokeStyle = def.accent || def.edge; g.beginPath(); g.arc(64, 64, 34, 0, Math.PI * 2); g.stroke(); }
  if (def.pattern === 'half') { g.fillRect(0, 64, 128, 64); }
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]): CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = 1000; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

function scatter(g: Group, geo: BufferGeometry, mat: Material, items: { x: number; y: number; z: number; s: number; sy?: number; ry?: number }[], shadow: boolean) {
  const im = new InstancedMesh(geo, mat, items.length);
  const m = new Matrix4();
  const q = new Quaternion();
  items.forEach((it, i) => {
    q.setFromAxisAngle(new Vector3(0, 1, 0), it.ry ?? 0);
    m.compose(new Vector3(it.x, it.y, it.z), q, new Vector3(it.s, it.sy ?? it.s, it.s));
    im.setMatrixAt(i, m);
  });
  im.castShadow = shadow;
  g.add(im);
  return im;
}

function rnd(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

/** Far scenery ignores fog so it keeps its colour against the sky. */
const far = (color: string) => new MeshBasicMaterial({ color, fog: false });

function clouds(g: Group, r: () => number, n: number, color: string, y0: number, zMin: number) {
  const items: { x: number; y: number; z: number; s: number; sy: number; ry: number }[] = [];
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * 70, y = y0 + r() * 6, z = zMin - r() * 18, s = 1.6 + r() * 2.2;
    for (let k = 0; k < 3; k++) items.push({ x: x + (k - 1) * s * 0.9, y: y + (k === 1 ? s * 0.25 : 0), z, s: s * (k === 1 ? 1.15 : 0.85), sy: s * 0.45, ry: r() * 3 });
  }
  scatter(g, new IcosahedronGeometry(1, 0), new MeshLambertMaterial({ color, flatShading: true, fog: false, emissive: new Color(color), emissiveIntensity: 0.55 }), items, false);
}

function hills(g: Group, r: () => number, color: string, z: number, n: number, h: number) {
  const items = Array.from({ length: n }, (_, i) => ({ x: -60 + (i + r() * 0.6) * (120 / n), y: -1, z: z - r() * 6, s: 9 + r() * 8, sy: h * (0.6 + r() * 0.6), ry: r() * 3 }));
  scatter(g, new ConeGeometry(1, 1, 5).translate(0, 0.5, 0), far(color), items, false);
}

function sailboat(g: Group, x: number, z: number, s: number, sail: string) {
  const b = new Group();
  const hull = new Mesh(new BoxGeometry(1.4, 0.35, 0.5).translate(0, 0.17, 0), far('#8a5a3c'));
  const mast = new Mesh(new BoxGeometry(0.05, 1.9, 0.05).translate(0, 1.2, 0), far('#5b3a26'));
  const tri = new Shape();
  tri.moveTo(0.04, 0.4); tri.lineTo(0.04, 2.0); tri.lineTo(0.75, 0.4); tri.closePath();
  const tri2 = new Shape();
  tri2.moveTo(-0.04, 0.5); tri2.lineTo(-0.04, 1.6); tri2.lineTo(-0.55, 0.5); tri2.closePath();
  const m1 = new Mesh(new ShapeGeometry(tri), new MeshBasicMaterial({ color: '#fffaf0', side: DoubleSide, fog: false }));
  const m2 = new Mesh(new ShapeGeometry(tri2), new MeshBasicMaterial({ color: sail, side: DoubleSide, fog: false }));
  b.add(hull, mast, m1, m2);
  b.position.set(x, -0.6, z);
  b.scale.setScalar(s);
  g.add(b);
}

function lighthouse(g: Group, x: number, z: number, s: number) {
  const l = new Group();
  const rock = new Mesh(new DodecahedronGeometry(1.3, 0).scale(1.4, 0.5, 1), far('#7d7f94'));
  rock.position.y = 0.1;
  const bands = ['#fff8ee', '#d9483b', '#fff8ee', '#d9483b'];
  bands.forEach((col, i) => {
    const seg = new Mesh(new CylinderGeometry(0.42 - i * 0.04, 0.46 - i * 0.04, 0.7, 10).translate(0, 0.7 + i * 0.7, 0), far(col));
    l.add(seg);
  });
  const lamp = new Mesh(new CylinderGeometry(0.3, 0.3, 0.4, 10).translate(0, 3.3, 0), far('#ffe58a'));
  const roof = new Mesh(new ConeGeometry(0.42, 0.55, 10).translate(0, 3.78, 0), far('#c23b30'));
  const house = new Mesh(new BoxGeometry(1.1, 0.7, 0.8).translate(0.95, 0.65, 0), far('#fff8ee'));
  const hroof = new Mesh(new ConeGeometry(0.85, 0.45, 4).rotateY(Math.PI / 4).translate(0.95, 1.22, 0), far('#c23b30'));
  l.add(rock, lamp, roof, house, hroof);
  l.position.set(x, -0.6, z);
  l.scale.setScalar(s);
  g.add(l);
}

function buildEnv(g: Group, theme: Theme, flat: boolean) {
  const c = THEMES[theme];
  const r = rnd(theme === 'garden' ? 11 : theme === 'pier' ? 23 : 37);
  const shadow = !flat;
  if (theme === 'garden') {
    const grass = canvasTex(64, 64, (x) => { x.fillStyle = c.floor; x.fillRect(0, 0, 64, 64); x.fillStyle = '#7abd63'; x.fillRect(0, 0, 32, 64); }, [20, 20]);
    const floor = new Mesh(new PlaneGeometry(90, 90), new MeshLambertMaterial({ map: grass }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = shadow;
    g.add(floor);
    const court = new Mesh(new PlaneGeometry(4.6, 7.4), new MeshLambertMaterial({ color: '#e3cfa2' }));
    court.rotation.x = -Math.PI / 2; court.position.y = 0.002; court.receiveShadow = shadow;
    g.add(court);
    const trees: { x: number; y: number; z: number; s: number }[] = [];
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + r() * 0.3;
      const d = 5.5 + r() * 7;
      const x = Math.cos(a) * d * 1.25, z = Math.sin(a) * d - 2.5;
      if (z > 3.2 && Math.abs(x) < 4) continue; // keep the camera side open
      trees.push({ x, y: 0, z, s: 0.8 + r() * 0.7 });
    }
    scatter(g, new CylinderGeometry(0.12, 0.16, 1.4, 7).translate(0, 0.7, 0), new MeshLambertMaterial({ color: '#7a5230' }), trees, shadow);
    scatter(g, new IcosahedronGeometry(0.9, 0).translate(0, 2.0, 0), new MeshLambertMaterial({ color: '#4caf50', flatShading: true }), trees, shadow);
    const hedges = [-3, -1, 1, 3].map((x) => ({ x, y: 0, z: -4.8, s: 1 }));
    scatter(g, new BoxGeometry(1.8, 0.7, 0.6).translate(0, 0.35, 0), new MeshLambertMaterial({ color: '#2f8a3e', flatShading: true }), hedges, shadow);
    const flowers = Array.from({ length: 40 }, () => ({ x: (r() - 0.5) * 9, y: 0.05, z: -5.3 + r() * 0.4, s: 1 }));
    scatter(g, new SphereGeometry(0.07, 6, 5), new MeshLambertMaterial({ color: '#ff8fab' }), flowers, false);
    hills(g, r, '#8cc79a', -42, 9, 7);
    clouds(g, r, 9, '#ffffff', 5.5, -32);
  } else if (theme === 'pier') {
    const planks = canvasTex(128, 128, (x) => {
      x.fillStyle = c.floor; x.fillRect(0, 0, 128, 128);
      x.fillStyle = '#a86f3e'; for (let i = 0; i < 128; i += 16) x.fillRect(0, i, 128, 2);
      x.fillStyle = '#d29a62'; for (let i = 8; i < 128; i += 32) x.fillRect(0, i, 128, 6);
    }, [5, 8]);
    const deck = new Mesh(new BoxGeometry(7, 0.2, 14), new MeshLambertMaterial({ map: planks }));
    deck.position.set(0, -0.1, -2);
    deck.receiveShadow = shadow;
    g.add(deck);
    const water = new Mesh(new PlaneGeometry(160, 160), new MeshLambertMaterial({ color: '#46a6c6', emissive: new Color('#2f7fa0'), emissiveIntensity: 0.25 }));
    water.rotation.x = -Math.PI / 2; water.position.y = -0.6;
    g.add(water);
    // Glints on the water.
    const glints = Array.from({ length: 40 }, () => ({ x: (r() - 0.5) * 40, y: -0.58, z: -6 - r() * 30, s: 1, sy: 1, ry: 0 }));
    scatter(g, new PlaneGeometry(1.2, 0.08).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#bfe8f2', transparent: true, opacity: 0.7 }), glints, false);
    const posts: { x: number; y: number; z: number; s: number }[] = [];
    for (let z = -8.5; z <= 4.5; z += 1.6) for (const x of [-3.5, 3.5]) posts.push({ x, y: -0.6, z, s: 1 });
    scatter(g, new CylinderGeometry(0.14, 0.14, 1.6, 8).translate(0, 0.8, 0), new MeshLambertMaterial({ color: '#8a5a33' }), posts, shadow);
    const rope = new Mesh(new BoxGeometry(0.035, 0.035, 13), new MeshLambertMaterial({ color: '#f0d9a0' }));
    for (const x of [-3.5, 3.5]) { const m = rope.clone(); m.position.set(x, 0.85, -2); g.add(m); }
    hills(g, r, '#9a8db8', -70, 8, 9);
    const sunDisc = new Mesh(new CircleGeometry(4, 40), new MeshBasicMaterial({ color: '#fff1a3', fog: false }));
    sunDisc.position.set(16, 5.5, -68);
    g.add(sunDisc);
    sailboat(g, -14, -34, 1.6, '#ffb27a');
    sailboat(g, 12, -30, 1.3, '#ffd1a1');
    lighthouse(g, 21, -48, 1.5);
    clouds(g, r, 6, '#ffe3ec', 7, -50);
  } else {
    const roof = new Mesh(new BoxGeometry(9, 0.2, 13), new MeshLambertMaterial({ color: c.floor }));
    roof.position.set(0, -0.1, -1.5);
    roof.receiveShadow = shadow;
    g.add(roof);
    const tiles = canvasTex(64, 64, (x) => { x.strokeStyle = 'rgba(120,130,190,0.35)'; x.lineWidth = 2; x.strokeRect(0, 0, 64, 64); }, [9, 13]);
    const grid = new Mesh(new PlaneGeometry(9, 13), new MeshBasicMaterial({ map: tiles, transparent: true, depthWrite: false }));
    grid.rotation.x = -Math.PI / 2; grid.position.set(0, 0.003, -1.5);
    g.add(grid);
    const wall = new MeshLambertMaterial({ color: '#2a2e48' });
    for (const [x, z, w, l] of [[-4.5, -1.5, 0.25, 13], [4.5, -1.5, 0.25, 13], [0, -8, 9, 0.25]] as const) {
      const p = new Mesh(new BoxGeometry(w, 0.6, l), wall);
      p.position.set(x, 0.3, z);
      g.add(p);
    }
    const win = canvasTex(64, 512, (x) => {
      x.fillStyle = '#272b4d'; x.fillRect(0, 0, 64, 512);
      for (let yy = 4; yy < 512; yy += 10) for (let xx = 5; xx < 64; xx += 11) { const v = r(); x.fillStyle = v < 0.4 ? '#ffd56b' : v < 0.55 ? '#8f97d8' : '#353a63'; x.fillRect(xx, yy, 5, 5); }
    });
    const bmat = new MeshBasicMaterial({ map: win, fog: false });
    const blds: { x: number; y: number; z: number; s: number; sy: number }[] = [];
    for (let i = 0; i < 22; i++) {
      const a = Math.PI * (0.06 + 0.88 * (i / 21));
      const d = 24 + r() * 12;
      blds.push({ x: -Math.cos(a) * d * 1.5, y: -14, z: -Math.sin(a) * d - 2, s: 3 + r() * 2.5, sy: 18 + r() * 16 });
    }
    scatter(g, new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), bmat, blds, false);
    // Stars.
    const n = 160;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (r() - 0.5) * 120; pos[i * 3 + 1] = 12 + r() * 30; pos[i * 3 + 2] = -40 - r() * 20; }
    const sg = new BufferGeometry();
    sg.setAttribute('position', new BufferAttribute(pos, 3));
    g.add(new Points(sg, new PointsMaterial({ color: '#dfe3ff', size: 2, sizeAttenuation: false, fog: false })));
    // Crescent moon.
    const moonTex = canvasTex(128, 128, (x) => {
      x.fillStyle = '#f4f1ff'; x.beginPath(); x.arc(64, 64, 56, 0, Math.PI * 2); x.fill();
      x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(88, 50, 50, 0, Math.PI * 2); x.fill();
    });
    const moon = new Mesh(new PlaneGeometry(6, 6), new MeshBasicMaterial({ map: moonTex, transparent: true, fog: false, depthWrite: false }));
    moon.position.set(12, 17, -50);
    g.add(moon);
    // String lights between poles, drooping across the back and down both sides.
    const poles = [[-4.3, -7.6], [4.3, -7.6], [-4.3, 2.5], [4.3, 2.5]];
    scatter(g, new CylinderGeometry(0.04, 0.05, 2.6, 6).translate(0, 1.3, 0), new MeshLambertMaterial({ color: '#1c1f36' }), poles.map(([x, z]) => ({ x, y: 0, z, s: 1 })), false);
    const bulbs: { x: number; y: number; z: number; s: number }[] = [];
    const wire = new LineBasicMaterial({ color: '#15182b' });
    const strand = (ax: number, az: number, bx: number, bz: number, sag: number, count: number) => {
      const pts: Vector3[] = [];
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const p = new Vector3(ax + (bx - ax) * t, 2.55 - Math.sin(t * Math.PI) * sag, az + (bz - az) * t);
        pts.push(p);
        if (i > 0 && i < count) bulbs.push({ x: p.x, y: p.y - 0.06, z: p.z, s: 1 });
      }
      g.add(new Line(new BufferGeometry().setFromPoints(pts), wire));
    };
    strand(-4.3, -7.6, 4.3, -7.6, 0.8, 18);
    strand(-4.3, -7.6, -4.3, 2.5, 0.6, 16);
    strand(4.3, -7.6, 4.3, 2.5, 0.6, 16);
    scatter(g, new SphereGeometry(0.06, 8, 6), new MeshBasicMaterial({ color: '#ffe9a8' }), bulbs, false);
    scatter(g, new SphereGeometry(0.17, 10, 8), new MeshBasicMaterial({ color: '#ffd56b', transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false }), bulbs, false);
  }
}
