// World scenery: one builder per theme, plus the shared helpers. Everything is built in code (no models or images).
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry,
  DoubleSide, Euler, Group, IcosahedronGeometry, InstancedMesh, Line, LineBasicMaterial, Material, Matrix4, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, MeshStandardMaterial, Object3D, OctahedronGeometry, PlaneGeometry, Points, PointsMaterial, Quaternion, Shape,
  ShapeGeometry, SphereGeometry, SRGBColorSpace, Texture, TorusGeometry, Vector3, AdditiveBlending,
} from 'three';
import type { ThemeId } from '../core/content';
import { THEMES } from './palette';

export type Theme = ThemeId;

export function disposeTree(o: Object3D) {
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

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]): CanvasTexture {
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
  const hull = new Mesh(new BoxGeometry(1.4, 0.35, 0.5).translate(0, 0.17, 0), far('#825838'));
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

type ThemeColors = (typeof THEMES)[Theme];
/** Builds one world's scenery into g. c = its palette, r = seeded random, shadow = cast/receive shadows (off with ?bg=flat). */
type Builder = (g: Group, c: ThemeColors, r: () => number, shadow: boolean) => void;

const SEEDS: Record<Theme, number> = { garden: 11, pier: 23, rooftop: 37, snow: 41, desert: 53, beach: 61, autumn: 71, neon: 83, moon: 97, stadium: 101 };

export function buildEnv(g: Group, theme: Theme, flat: boolean) {
  BUILDERS[theme](g, THEMES[theme], rnd(SEEDS[theme]), !flat);
}

const BUILDERS: Record<Theme, Builder> = {
  garden: buildGarden,
  pier: (g, c, r, shadow) => buildClassic(g, 'pier', c, r, shadow),
  rooftop: (g, c, r, shadow) => buildClassic(g, 'rooftop', c, r, shadow),
  snow: (g, c, r, shadow) => buildSnow(g, c, r, shadow),
  desert: (g, c, r, shadow) => buildDesert(g, c, r, shadow),
  beach: (g, c, r, shadow) => buildBeach(g, c, r, shadow),
  autumn: (g, c, r, shadow) => buildAutumn(g, c, r, shadow),
  neon: (g, c, r, shadow) => buildNeon(g, c, r, shadow),
  moon: (g, c, r, shadow) => buildMoon(g, c, r, shadow),
  stadium: (g, c, r, shadow) => buildStadium(g, c, r, shadow),
};

function buildGarden(g: Group, c: ThemeColors, r: () => number, shadow: boolean) {
  addFloor(g, new MeshLambertMaterial({ color: c.floor }), 85, 85, shadow);
  const paving = canvasTex(128, 128, (x) => {
    x.fillStyle = '#d8c6b3'; x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#ad9f92'; x.fillRect(0, 0, 128, 2); x.fillRect(0, 0, 2, 128);
    for (let i = 0; i < 850; i++) {
      x.fillStyle = i % 2 ? '#705a3815' : '#ffffff26';
      x.fillRect(r() * 128, r() * 128, 1 + r() * 2, 1);
    }
  }, [9, 10]);
  addFloor(g, new MeshLambertMaterial({ map: paving }), 6.6, 7.6, shadow, 0, 0.003, -0.8);

  const kit = new Kit();
  const box = new BoxGeometry(1, 1, 1);
  const concrete = '#b9b5b0', steel = '#24485a';
  kit.add(box, concrete, 0, .37, -3.28, [6.35, .74, .18]);
  kit.add(box, '#e0d8c9', 0, .755, -3.28, [6.4, .04, .24]);
  for (const side of [-1, 1]) {
    kit.add(box, concrete, side * 3.09, .35, -.98, [.2, .7, 4.7]);
    kit.add(box, '#e0d8c9', side * 3.09, .715, -.98, [.25, .04, 4.7]);
    kit.add(box, concrete, side * 2.66, .27, -.64, [.67, .54, .76]);
    kit.add(box, '#ef711d', side * 2.66, .24, -.252, [.15, .5, .013], 0, 0, -.27);
    bench(kit, side * 2.1, -2.62, side * -.22);
    for (let j = 0; j < 43; j++) {
      kit.add(box, steel, side * 3.08, 1.09, -3.27 + j * .107, [.017, .69, .017]);
    }
    for (let j = 0; j < 8; j++) {
      kit.add(box, steel, side * 3.08, .76 + j * .098, -.99, [.02, .021, 4.58]);
    }
  }
  for (let j = 0; j < 60; j++) kit.add(box, steel, -3.13 + j * .106, 1.09, -3.27, [.019, .69, .018]);
  for (let j = 0; j < 8; j++) kit.add(box, steel, 0, .76 + j * .098, -3.27, [6.3, .024, .023]);
  for (const x of [-3.1, -1.6, 0, 1.6, 3.1]) kit.add(box, steel, x, 1.11, -3.26, [.062, .8, .062]);

  rod(kit, [2.05, 0, -2.72], [2.05, 2.04, -2.72], .026, '#273b45');
  const banner = new PlaneGeometry(.46, 1.03);
  const flag = canvasTex(64, 128, (x) => {
    x.fillStyle = '#ef580b'; x.fillRect(0, 0, 64, 128);
    x.fillStyle = '#ff7825'; x.fillRect(0, 0, 12, 128);
    x.fillStyle = '#fff1d8';
    x.save(); x.translate(32, 66); x.rotate(.42);
    x.beginPath(); x.ellipse(0, -7, 13, 17, 0, 0, Math.PI * 2); x.fill();
    x.fillRect(-3, 5, 6, 19); x.restore();
    x.beginPath(); x.arc(47, 37, 4, 0, Math.PI * 2); x.fill();
  });
  const flagMesh = new Mesh(banner, new MeshLambertMaterial({ map: flag, side: DoubleSide }));
  flagMesh.position.set(1.81, 1.48, -2.72);
  g.add(flagMesh);
  kit.mesh(g, litVC(), shadow).receiveShadow = shadow;
  box.dispose();

  const trees: Item[] = [{x: -3.48, y: 0, z: -2.4, s: 1.7}, {x: 3.35, y: 0, z: -2.65, s: 1.6}];
  for (let i = 0; i < 26; i++) trees.push({ x: (r() - .5) * 20, y: 0, z: -4.5 - r() * 11, s: .55 + r() * .78 });
  scatter(g, new CylinderGeometry(.095, .15, 1.65, 7).translate(0, .825, 0), new MeshLambertMaterial({ color: '#775037' }), trees, shadow);
  const canopy = trees.flatMap((t) => Array.from({length: 6}, () => ({
    x: t.x + (r() - .5) * t.s * 1.3, y: t.s * (1.55 + r() * .45), z: t.z + (r() - .5) * t.s, s: t.s * (.4 + r() * .4),
  })));
  tint(scatter(g, new IcosahedronGeometry(.83, 1), new MeshLambertMaterial({ flatShading: true }), canopy, shadow), ['#468a29', '#6aa52c', '#8cbf32', '#acd441'], r);
  const leaves: Item[] = [];
  for (const [x, y, z] of [[-2.67, .57, -.66], [2.67, .57, -.66], [-1.03, .76, -3.18], [1.15, .76, -3.18], [-2.58, .76, -3.19], [2.62, .76, -3.19]]) {
    for (let i = 0; i < 26; i++) leaves.push({ x: x + (r() - .5) * .63, y: y - .12 + r() * .34, z: z + (r() - .5) * .42, s: .7 + r() * .56, ry: r() * Math.PI });
  }
  tint(scatter(g, new IcosahedronGeometry(.13, 0).scale(.85, 1.5, .7), new MeshLambertMaterial({ flatShading: true }), leaves, shadow), ['#49762a', '#759b31', '#a1b642'], r);
  const skyline = new Kit();
  for (let i = 0; i < 19; i++) {
    const h = 1.3 + r() * 3.5;
    skyline.add(new BoxGeometry(.6 + r() * .85, h, .75), i % 2 ? '#a3b8cd' : '#bccdde', -14 + i * 1.55, h / 2, -19 - r() * 4);
  }
  skyline.mesh(g, litVC());
  clouds(g, r, 9, '#ffffff', 4.6, -28);
}

/** Harbour Pier and Night Rooftop scenery. */
function buildClassic(g: Group, theme: 'pier' | 'rooftop', c: ThemeColors, r: () => number, shadow: boolean) {
  if (theme === 'pier') {
    const planks = canvasTex(128, 128, (x) => {
      x.fillStyle = c.floor; x.fillRect(0, 0, 128, 128);
      x.fillStyle = '#a86f3e'; for (let i = 0; i < 128; i += 16) x.fillRect(0, i, 128, 2);
      x.fillStyle = '#d29a62'; for (let i = 8; i < 128; i += 32) x.fillRect(0, i, 128, 6);
    }, [5, 8]);
    const deck = new Mesh(new BoxGeometry(7, 0.2, 14), new MeshLambertMaterial({ map: planks }));
    deck.position.set(0, -0.1, -2);
    deck.receiveShadow = shadow;
    g.add(deck);
    const water = new Mesh(new PlaneGeometry(160, 160), new MeshLambertMaterial({ color: '#299ade', emissive: new Color('#1169be'), emissiveIntensity: 0.42 }));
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
    const island = new Mesh(new SphereGeometry(1, 12, 6), far('#64a951'));
    island.scale.set(6.7, 0.95, 3.5);
    island.position.set(-6.6, -0.54, -14.8);
    g.add(island);
    lighthouse(g, -6.2, -14.4, 1.35);
    sailboat(g, 5.1, -15.3, 1.15, '#ffffff');
    sailboat(g, 14, -31, 1.3, '#e6fbff');
    clouds(g, r, 9, '#ffffff', 1.8, -45);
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
      blds.push({ x: -Math.cos(a) * d * 1.5, y: -14, z: -Math.sin(a) * d - 2, s: 3 + r() * 2.5, sy: 16 + r() * 11 });
    }
    scatter(g, new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), bmat, blds, false);
    // Stars.
    const n = 160;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (r() - 0.5) * 120; pos[i * 3 + 1] = 12 + r() * 30; pos[i * 3 + 2] = -40 - r() * 20; }
    const sg = new BufferGeometry();
    sg.setAttribute('position', new BufferAttribute(pos, 3));
    g.add(new Points(sg, new PointsMaterial({ color: '#dfe3ff', size: 2, sizeAttenuation: false, fog: false })));
    // A full moon and its craters sit above the skyline.
    const moonTex = canvasTex(128, 128, (x) => {
      x.fillStyle = '#f4f1ff'; x.beginPath(); x.arc(64, 64, 56, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#d5e4ff';
      for (const [px, py, radius] of [[42, 71, 12], [79, 51, 16], [75, 88, 8], [49, 38, 6]]) {
        x.beginPath(); x.arc(px, py, radius, 0, Math.PI * 2); x.fill();
      }
    });
    const moon = new Mesh(new PlaneGeometry(2.9, 2.9), new MeshBasicMaterial({ map: moonTex, transparent: true, fog: false, depthWrite: false }));
    moon.position.set(6.5, 2.4, -22);
    const rails = new Kit();
    for (const side of [-1, 1]) {
      rails.add(new BoxGeometry(.055, .055, 11.5), '#f768ff', side * 4.32, .63, -2.2);
      rails.add(new BoxGeometry(.065, .065, 11.5), '#4ea3ff', side * 4.32, .48, -2.2);
    }
    rails.mesh(g, glowVC(false));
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

// ---------- Shared parts for worlds 4–10 ----------
// The camera sits low behind your end, so only things below about 1.7 m + 0.11 × distance show (landscape):
// scenery is kept low near the table and gets taller further back. Nothing taller than 0.3 m stands in
// |x| < 3, -2.5 < z < 6 (the camera's view of the table).

type Vec = [number, number, number];
type Item = { x: number; y: number; z: number; s: number; sy?: number; ry?: number };

/**
 * Many small parts, each with its own flat colour, merged into one geometry with vertex colours,
 * so a whole cabin, a row of arcade cabinets or a stadium stand costs one draw call.
 */
class Kit {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private static mat = new Matrix4();
  private static q = new Quaternion();
  private static e = new Euler();
  private static c = new Color();

  /**
   * Adds geo scaled by s (one number or [x, y, z]), turned (rz, then rx, then ry) and moved to (x, y, z).
   * color null keeps geo's own vertex colours. fade > 0 darkens the colour to black at that distance from
   * the part's own centre (soft glows with additive blending).
   */
  add(geo: BufferGeometry, color: string | null, x = 0, y = 0, z = 0, s: number | Vec = 1, ry = 0, rx = 0, rz = 0, fade = 0): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const p = g.getAttribute('position');
    const own = color ? null : g.getAttribute('color');
    if (color) Kit.c.set(color);
    for (let i = 0; i < p.count; i++) {
      const f = fade > 0 ? Math.max(0, 1 - Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) / fade) : 1;
      if (own) this.col.push(own.getX(i) * f, own.getY(i) * f, own.getZ(i) * f);
      else this.col.push(Kit.c.r * f, Kit.c.g * f, Kit.c.b * f);
    }
    const sc = typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(s[0], s[1], s[2]);
    g.applyMatrix4(Kit.mat.compose(new Vector3(x, y, z), Kit.q.setFromEuler(Kit.e.set(rx, ry, rz, 'YXZ')), sc));
    const n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      if (n) this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      else this.nor.push(0, 1, 0);
    }
    g.dispose();
    return this;
  }

  /** One flat triangle (both faces when twoSided). */
  tri(a: Vec, b: Vec, c: Vec, color: string, twoSided = false): this {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(twoSided ? [...a, ...b, ...c, ...a, ...c, ...b] : [...a, ...b, ...c]), 3));
    geo.computeVertexNormals();
    return this.add(geo, color);
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    return g;
  }

  mesh(g: Group, mat: Material, shadow = false): Mesh {
    const m = new Mesh(this.geometry(), mat);
    m.castShadow = shadow;
    g.add(m);
    return m;
  }
}

const litVC = (fog = true) => new MeshLambertMaterial({ vertexColors: true, flatShading: true, fog });
const glowVC = (fog = true) => new MeshBasicMaterial({ vertexColors: true, fog });
const haloVC = (opacity: number) => new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, fog: false });

/** A round rod from a to b. */
function rod(k: Kit, a: Vec, b: Vec, radius: number, color: string, seg = 6): Kit {
  const va = new Vector3(...a), vb = new Vector3(...b);
  const geo = new CylinderGeometry(radius, radius, va.distanceTo(vb), seg);
  geo.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), vb.clone().sub(va).normalize()));
  const m = va.add(vb).multiplyScalar(0.5);
  return k.add(geo, color, m.x, m.y, m.z);
}

function addFloor(g: Group, mat: Material, w: number, d: number, shadow: boolean, x = 0, y = 0, z = 0): Mesh {
  const m = new Mesh(new PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = shadow;
  g.add(m);
  return m;
}

/** A soft-edged tint on the floor under the table (trodden snow, packed sand). */
function addPatch(g: Group, w: number, d: number, color: string, shadow: boolean) {
  const tex = canvasTex(64, 128, (x) => { x.shadowColor = color; x.shadowBlur = 14; x.fillStyle = color; x.fillRect(12, 12, 40, 104); });
  addFloor(g, new MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false }), w, d, shadow, 0, 0.003, 0);
}

/** Soft ellipses drawn so the texture still tiles. */
function blobs(x: CanvasRenderingContext2D, r: () => number, n: number, color: (i: number) => string, w0: number, w1: number, h0: number, h1: number, tilt: number, size = 128) {
  for (let i = 0; i < n; i++) {
    const px = r() * size, py = r() * size, w = w0 + r() * (w1 - w0), h = h0 + r() * (h1 - h0), a = (r() - 0.5) * tilt;
    x.fillStyle = color(i);
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) { x.beginPath(); x.ellipse(px + dx, py + dy, w, h, a, 0, Math.PI * 2); x.fill(); }
  }
}

function tint(im: InstancedMesh, colors: string[], r: () => number) {
  const c = new Color();
  for (let i = 0; i < im.count; i++) im.setColorAt(i, c.set(colors[Math.floor(r() * colors.length)]));
}

const dotTex = () => canvasTex(32, 32, (x) => {
  const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 32, 32);
});

/** A row of far mountains (unlit, no fog), with a second colour on the peaks when cap is given. */
function peaks(g: Group, r: () => number, z: number, n: number, h: number, body: string, cap: string | null) {
  const k = new Kit();
  for (let i = 0; i < n; i++) {
    const x = -70 + (i + r() * 0.6) * (140 / n), zz = z - r() * 8, s = 10 + r() * 9, sy = h * (0.6 + r() * 0.6), ry = r() * 3;
    k.add(new ConeGeometry(1, 1, 6).translate(0, 0.5, 0), body, x, -1, zz, [s, sy, s * 0.7], ry);
    if (cap) k.add(new ConeGeometry(1, 1, 6).translate(0, 0.5, 0), cap, x, -1 + sy * 0.62, zz, [s * 0.4, sy * 0.385, s * 0.28], ry);
  }
  k.mesh(g, glowVC(false));
}

/** A sun disc with a soft glow behind it. */
function sunDisc(g: Group, x: number, y: number, z: number, rad: number, color: string, glowColor: string) {
  const s = new Mesh(new CircleGeometry(rad, 32), far(color));
  s.position.set(x, y, z);
  g.add(s);
  new Kit().add(new CircleGeometry(rad * 3.2, 32), glowColor, x, y, z - 0.5, 1, 0, 0, 0, rad * 3.2).mesh(g, haloVC(0.45));
}

/** A gable roof on walls of half-size W × D that end at `top`: the two gable triangles and two slabs. */
function gableRoof(k: Kit, W: number, D: number, top: number, ridge: number, roof: string, gable: string, over: number, snow?: string) {
  k.tri([-W, top, D], [W, top, D], [0, ridge, D], gable);
  k.tri([W, top, -D], [-W, top, -D], [0, ridge, -D], gable);
  const p = Math.atan2(ridge - top, W), L = (W + over) / Math.cos(p);
  for (const sx of [-1, 1]) {
    const nx = sx * Math.sin(p), ny = Math.cos(p), cx = (sx * Math.cos(p) * L) / 2, cy = ridge - (Math.sin(p) * L) / 2;
    k.add(new BoxGeometry(L, 0.14, 2 * D + 2 * over), roof, cx + nx * 0.08, cy + ny * 0.08, 0, 1, 0, 0, -sx * p);
    if (snow) k.add(new BoxGeometry(L + 0.08, 0.14, 2 * D + 2 * over + 0.1), snow, cx + nx * 0.2, cy + ny * 0.2, 0, 1, 0, 0, -sx * p);
  }
}

// ---------- World 4: Snowy Lodge ----------
function buildSnow(g: Group, c: ThemeColors, r: () => number, shadow: boolean) {
  const snowTex = canvasTex(128, 128, (x) => {
    x.fillStyle = c.floor; x.fillRect(0, 0, 128, 128);
    blobs(x, r, 26, (i) => (i % 2 ? 'rgba(150,168,214,0.16)' : 'rgba(255,255,255,0.8)'), 10, 28, 3, 7, 0.4);
  }, [16, 16]);
  addFloor(g, new MeshLambertMaterial({ map: snowTex }), 120, 120, shadow);
  addPatch(g, 5.2, 8.8, 'rgba(176,194,226,0.45)', shadow);

  // Snow-dusted pines all round (one instanced mesh), the camera side left open.
  const pine = new Kit().add(new CylinderGeometry(0.12, 0.17, 0.9, 6).translate(0, 0.45, 0), '#6b4a34');
  for (let k = 0; k < 3; k++) {
    const rad = 1.15 - k * 0.3, y = 0.8 + k * 0.62, h = 1.2, ry = k * 0.45, a = k < 2 ? 0.28 : 0.5, b = k < 2 ? 0.62 : h;
    pine.add(new ConeGeometry(rad, h, 7).translate(0, h / 2, 0), k === 1 ? '#2f6b4e' : '#285d45', 0, y, 0, 1, ry);
    pine.add(new CylinderGeometry(rad * (1 - b / h) * 1.06, rad * (1 - a / h) * 1.06, b - a, 7).translate(0, (a + b) / 2, 0), '#f4f7ff', 0, y, 0, 1, ry);
  }
  const CAB = { x: -4.4, z: -15.5 }, MAN = { x: 2.8, z: -6.4 };
  const trees: Item[] = [];
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + r() * 0.25, d = 6.5 + r() * 9;
    const x = Math.cos(a) * d * 1.35, z = Math.sin(a) * d - 4;
    if ((z > -5.5 && Math.abs(x) < 5.5) || Math.hypot(x - CAB.x, z - CAB.z) < 4.5 || Math.hypot(x - MAN.x, z - MAN.z) < 1.6) continue;
    trees.push({ x, y: 0, z, s: 0.75 + r() * 0.6, ry: r() * 6 });
  }
  for (let i = 0; i < 24; i++) trees.push({ x: -42 + i * 3.6 + r() * 2, y: 0, z: -25 - r() * 9, s: 1.1 + r() * 0.8, ry: r() * 6 });
  scatter(g, pine.geometry(), litVC(), trees, false);

  const lit = new Kit(), glow = new Kit();
  // The log cabin, turned a little toward the table, with a lit window.
  const [cab, win] = cabin();
  lit.add(cab.geometry(), null, CAB.x, 0, CAB.z, 0.85, -0.25);
  glow.add(win.geometry(), null, CAB.x, 0, CAB.z, 0.85, -0.25);
  // Split-rail fence behind the court, snow on the rails.
  for (let i = 0; i <= 10; i++) {
    const x = -9 + i * 1.8;
    lit.add(new BoxGeometry(0.14, 1.05, 0.14), '#5e4130', x, 0.52, -8.6, 1, (r() - 0.5) * 0.2);
    lit.add(new BoxGeometry(0.2, 0.1, 0.2), '#f4f7ff', x, 1.08, -8.6);
  }
  for (const y of [0.45, 0.85]) {
    lit.add(new BoxGeometry(18.2, 0.09, 0.07), '#6b4a36', 0, y, -8.52);
    lit.add(new BoxGeometry(18.2, 0.05, 0.1), '#f4f7ff', 0, y + 0.07, -8.52);
  }
  snowman(lit, MAN.x, MAN.z, Math.atan2(-MAN.x, 3.1 - MAN.z));
  // Two lanterns either side of the court.
  for (const sx of [-1, 1]) {
    const x = sx * 4.3, z = -7.6;
    rod(lit, [x, 0, z], [x, 1.9, z], 0.05, '#3b2c22');
    lit.add(new BoxGeometry(0.26, 0.05, 0.26), '#3b2c22', x, 1.9, z).add(new ConeGeometry(0.2, 0.16, 4), '#3b2c22', x, 2.25, z, 1, Math.PI / 4)
      .add(new BoxGeometry(0.2, 0.06, 0.2), '#f4f7ff', x, 2.35, z);
    glow.add(new BoxGeometry(0.17, 0.24, 0.17), '#ffd88a', x, 2.05, z);
  }
  // Drifts.
  for (let i = 0; i < 12; i++) {
    const x = (r() < 0.5 ? -1 : 1) * (4.5 + r() * 8), z = -6 - r() * 10;
    lit.add(new SphereGeometry(1, 14, 8), '#f6f9fd', x, 0, z, [0.6 + r() * 1.0, 0.14 + r() * 0.16, 0.4 + r() * 0.6], r() * 3);
  }
  lit.mesh(g, litVC());
  glow.mesh(g, glowVC());

  peaks(g, r, -52, 9, 14.6, '#719bca', '#f7fbff');
  hills(g, r, '#eef2fb', -38, 10, 4.5);
  sunDisc(g, 15, 7, -66, 2.1, '#f4faff', '#9ad4ff');
  snowfall(g, r);
}

function cabin(): [Kit, Kit] {
  const k = new Kit(), w = new Kit(), W = 2, D = 1.6;
  for (let i = 0; i < 8; i++) {
    const y = 0.15 + i * 0.29, col = i % 2 ? '#8a5a3a' : '#7a4c30';
    for (const sz of [-1, 1]) k.add(new CylinderGeometry(0.15, 0.15, 2 * W + 0.5, 6), col, 0, y, sz * D, 1, 0, 0, Math.PI / 2);
    for (const sx of [-1, 1]) k.add(new CylinderGeometry(0.15, 0.15, 2 * D + 0.5, 6), col, sx * W, y, 0, 1, 0, Math.PI / 2);
  }
  gableRoof(k, W, D + 0.12, 2.28, 3.65, '#5a3826', '#7a4c30', 0.4, '#f6f9ff');
  // Chimney with a puff of smoke.
  k.add(new BoxGeometry(0.55, 2.0, 0.55), '#8d8a94', 1.15, 3.0, -0.5).add(new BoxGeometry(0.66, 0.12, 0.66), '#f6f9ff', 1.15, 4.06, -0.5);
  k.add(new IcosahedronGeometry(0.26, 0), '#e7e5ee', 1.2, 4.45, -0.5).add(new IcosahedronGeometry(0.34, 0), '#e7e5ee', 1.45, 4.85, -0.55)
    .add(new IcosahedronGeometry(0.42, 0), '#e7e5ee', 1.85, 5.25, -0.6);
  // Door, step, a glowing window with a snowy sill, a lantern; a second window on the side facing the table.
  k.add(new BoxGeometry(0.8, 1.7, 0.08), '#4a2e20', 0.75, 0.85, D + 0.17).add(new BoxGeometry(1.2, 0.18, 0.55), '#6b4632', 0.75, 0.09, D + 0.4);
  w.add(new BoxGeometry(0.8, 0.62, 0.05), '#ffd27a', -0.8, 1.35, D + 0.16);
  k.add(new BoxGeometry(0.06, 0.62, 0.06), '#3a2618', -0.8, 1.35, D + 0.2).add(new BoxGeometry(0.8, 0.06, 0.06), '#3a2618', -0.8, 1.35, D + 0.2)
    .add(new BoxGeometry(0.96, 0.08, 0.16), '#f6f9ff', -0.8, 1.0, D + 0.22);
  w.add(new BoxGeometry(0.05, 0.6, 0.75), '#ffd27a', W + 0.16, 1.35, -0.2);
  k.add(new BoxGeometry(0.06, 0.06, 0.75), '#3a2618', W + 0.19, 1.35, -0.2).add(new BoxGeometry(0.06, 0.6, 0.06), '#3a2618', W + 0.19, 1.35, -0.2);
  w.add(new BoxGeometry(0.14, 0.2, 0.14), '#ffe2a0', 1.4, 1.75, D + 0.24);
  // Firewood stacked by the side wall, drifts against the walls.
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) {
    k.add(new CylinderGeometry(0.1, 0.1, 0.9, 6), (i + j) % 2 ? '#8b5e3c' : '#a3714a', W + 0.42 + i * 0.2 + j * 0.1, 0.1 + j * 0.17, 0.75, 1, 0, Math.PI / 2);
  }
  k.add(new BoxGeometry(0.85, 0.06, 0.95), '#f6f9ff', W + 0.72, 0.57, 0.75);
  for (const [x, z, sx, sz] of [[-1.6, D + 0.3, 1.0, 0.45], [1.9, D + 0.25, 0.7, 0.4], [-W - 0.2, 0.4, 0.45, 1.3]]) {
    k.add(new SphereGeometry(1, 10, 6), '#f4f7fd', x, 0, z, [sx, 0.32, sz]);
  }
  return [k, w];
}

function snowman(k: Kit, x: number, z: number, ry: number) {
  const s = new Kit(), white = '#f6f8fc', coal = '#22252e';
  s.add(new SphereGeometry(0.42, 12, 8), white, 0, 0.36, 0).add(new SphereGeometry(0.31, 12, 8), white, 0, 0.95, 0).add(new SphereGeometry(0.22, 12, 8), white, 0, 1.4, 0);
  for (const sx of [-1, 1]) s.add(new SphereGeometry(0.03, 5, 4), coal, sx * 0.075, 1.45, 0.19);
  s.add(new ConeGeometry(0.04, 0.22, 6), '#f07a2a', 0, 1.39, 0.31, 1, 0, Math.PI / 2);
  for (const [y, zz] of [[0.85, 0.29], [0.95, 0.31], [1.05, 0.29]]) s.add(new SphereGeometry(0.035, 5, 4), coal, 0, y, zz);
  s.add(new TorusGeometry(0.2, 0.05, 6, 16), '#d6334a', 0, 1.2, 0, 1, 0, Math.PI / 2).add(new BoxGeometry(0.1, 0.32, 0.04), '#d6334a', 0.12, 1.06, 0.2, 1, 0, 0, 0.2);
  s.add(new CylinderGeometry(0.25, 0.25, 0.04, 14), coal, 0, 1.58, 0).add(new CylinderGeometry(0.16, 0.17, 0.26, 14), coal, 0, 1.72, 0);
  for (const sx of [-1, 1]) rod(s, [sx * 0.28, 1.0, 0], [sx * 0.72, 1.32, 0.05], 0.025, '#5b3b25', 4);
  k.add(s.geometry(), null, x, 0, z, 1, ry);
}

function snowfall(g: Group, r: () => number) {
  const n = 380, H = 7, pos = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const side = i % 4 === 0;
    const x = side ? (r() < 0.5 ? -1 : 1) * (3.8 + r() * 6) : (r() - 0.5) * 30;
    const z = side ? -3 + r() * 5 : -3.5 - r() * 20;
    const y = r() * H;
    pos.set([x, y, z, x, y + H, z], i * 6);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  const flakes = new Points(geo, new PointsMaterial({ color: '#ffffff', size: 0.075, map: dotTex(), transparent: true, depthWrite: false }));
  flakes.frustumCulled = false;
  flakes.onBeforeRender = () => { flakes.position.y = -(((performance.now() / 1000) * 0.5) % H); };
  g.add(flakes);
}

// ---------- World 5: Canyon Ranch ----------
function buildDesert(g: Group, c: ThemeColors, r: () => number, shadow: boolean) {
  const sand = canvasTex(128, 128, (x) => {
    x.fillStyle = c.floor; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(184,136,88,0.18)'; x.lineWidth = 2;
    for (let y = 4; y < 128; y += 8) { x.beginPath(); for (let xx = 0; xx <= 128; xx += 8) x.lineTo(xx, y + Math.sin((xx / 64) * Math.PI * 2 + y * 0.7) * 2.2); x.stroke(); }
    blobs(x, r, 34, (i) => (i % 3 ? 'rgba(150,100,64,0.28)' : 'rgba(255,250,236,0.6)'), 1, 2.4, 1, 2.2, 0);
  }, [18, 18]);
  addFloor(g, new MeshLambertMaterial({ map: sand }), 120, 120, shadow);
  addPatch(g, 5.2, 8.8, 'rgba(255,248,232,0.5)', shadow);

  const rocks: Item[] = [];
  for (let i = 0; i < 28; i++) {
    const x = (r() - 0.5) * 36, z = 2 - r() * 30;
    if (Math.abs(x) < 4.5 && z > -8.5) continue;
    rocks.push({ x, y: 0.05, z, s: 0.25 + r() * 0.7, sy: 0.2 + r() * 0.4, ry: r() * 6 });
  }
  scatter(g, new DodecahedronGeometry(1, 0), new MeshLambertMaterial({ color: '#b8674a', flatShading: true }), rocks, false);

  // Saguaros (one instanced mesh).
  const cactus = new Kit(), cg = '#4d8b50';
  cactus.add(new CylinderGeometry(0.2, 0.23, 2.4, 8).translate(0, 1.2, 0), cg).add(new SphereGeometry(0.2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), cg, 0, 2.4, 0);
  for (const [sx, y0, len, up] of [[1, 1.0, 0.42, 0.8], [-1, 0.75, 0.36, 0.6]]) {
    const vx = sx * (0.2 + len);
    cactus.add(new CylinderGeometry(0.13, 0.13, len, 8), cg, sx * (0.2 + len / 2), y0, 0, 1, 0, 0, Math.PI / 2)
      .add(new SphereGeometry(0.13, 8, 6), cg, vx, y0, 0)
      .add(new CylinderGeometry(0.13, 0.13, up, 8).translate(0, up / 2, 0), cg, vx, y0, 0)
      .add(new SphereGeometry(0.13, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), cg, vx, y0 + up, 0);
  }
  const cacti: Item[] = [{ x: -4.8, y: 0, z: -4.5, s: 0.8, ry: 0.6 }, { x: 5.2, y: 0, z: -5.5, s: 0.95, ry: 2.4 }];
  for (let i = 0; i < 18; i++) {
    const x = (r() - 0.5) * 44, z = -9 - r() * 20;
    if (Math.abs(x) < 3 && z > -13) continue;
    cacti.push({ x, y: 0, z, s: 0.65 + r() * 0.5, ry: r() * 6 });
  }
  scatter(g, cactus.geometry(), litVC(), cacti, false);

  const lit = new Kit();
  // Ranch fence behind the court, a wagon wheel leaning on it.
  const FZ = -7.4;
  for (let i = 0; i <= 8; i++) {
    const x = -10 + i * 2.5;
    lit.add(new BoxGeometry(0.16, 1.35, 0.16), '#6a4830', x, 0.67, FZ, 1, (r() - 0.5) * 0.4);
    if (i < 8) for (const y of [0.42, 0.8, 1.15]) lit.add(new BoxGeometry(2.6, 0.1, 0.06), r() < 0.5 ? '#7d5839' : '#8a6442', x + 1.25, y + (r() - 0.5) * 0.06, FZ + 0.1, 1, 0, 0, (r() - 0.5) * 0.05);
  }
  const wheel = new Kit().add(new TorusGeometry(0.52, 0.045, 6, 24), '#5a3c28').add(new CylinderGeometry(0.09, 0.09, 0.14, 8), '#4a3020', 0, 0, 0, 1, 0, Math.PI / 2);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; rod(wheel, [0, 0, 0], [Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0], 0.025, '#6a4830', 5); }
  lit.add(wheel.geometry(), null, -3.3, 0.56, FZ + 0.32, 1, 0.15, -0.22);
  // Small cacti by the fence.
  lit.add(new SphereGeometry(0.28, 8, 6), '#5d9a55', 4.3, 0.3, FZ + 0.9, [1, 1.25, 1]).add(new SphereGeometry(0.06, 5, 4), '#ff7fb0', 4.3, 0.66, FZ + 0.9);
  for (const [px, py, a] of [[-5.2, 0.28, 0], [-5.0, 0.62, 0.5], [-5.42, 0.6, -0.6], [-4.85, 0.92, 0.2]]) {
    lit.add(new SphereGeometry(1, 8, 6), '#6aa35a', px, py, FZ + 1.1, [0.22, 0.28, 0.06], 0.3, 0, a);
  }
  // Red barn with hay bales, and a water-pump windmill further back.
  barn(lit, -10.5, -19.5, 0.5);
  for (const [x, y, z] of [[-7.6, 0.45, -18], [-6.6, 0.45, -18.4], [-7.1, 1.3, -18.2]]) lit.add(new CylinderGeometry(0.45, 0.45, 1.0, 10), '#d6b35e', x, y, z, 1, 0.3, 0, Math.PI / 2);
  const WM = { x: 9.5, z: -25, ry: -0.35 }, H = 4.4;
  const tw = new Kit(), legs: Vec[] = [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]];
  for (const [sx, , sz] of legs) rod(tw, [sx * 0.8, 0, sz * 0.8], [sx * 0.18, H, sz * 0.18], 0.05, '#8d8f96', 5);
  for (const t of [0.3, 0.62]) {
    const w = 0.8 - 0.62 * t, h = H * t;
    for (let i = 0; i < 4; i++) { const a = legs[i], b = legs[(i + 1) % 4]; rod(tw, [a[0] * w, h, a[2] * w], [b[0] * w, h, b[2] * w], 0.03, '#8d8f96', 4); }
  }
  tw.add(new BoxGeometry(0.6, 0.1, 0.6), '#6d6f76', 0, H, 0).add(new BoxGeometry(0.22, 0.26, 0.9), '#8d8f96', 0, H + 0.25, -0.15)
    .add(new BoxGeometry(0.04, 0.55, 0.9), '#b8503d', 0, H + 0.3, -0.95);
  lit.add(tw.geometry(), null, WM.x, 0, WM.z, 1, WM.ry);
  lit.add(new BoxGeometry(1.6, 0.5, 0.6), '#7b7d84', WM.x - 1.9, 0.25, WM.z + 1.2).add(new BoxGeometry(1.45, 0.02, 0.45), '#4f9cc0', WM.x - 1.9, 0.49, WM.z + 1.2);
  lit.mesh(g, litVC());
  // The windmill's fan turns slowly.
  const fan = new Kit().add(new TorusGeometry(0.88, 0.025, 4, 28), '#b9b3a8').add(new CylinderGeometry(0.1, 0.1, 0.12, 8), '#6d6f76', 0, 0, 0, 1, 0, Math.PI / 2);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; fan.add(new BoxGeometry(0.17, 0.72, 0.02), i % 2 ? '#d8d2c6' : '#c4bdb0', Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0, 1, 0, 0, a - Math.PI / 2); }
  const fm = fan.mesh(g, litVC());
  fm.position.set(WM.x + Math.sin(WM.ry) * 0.42, H + 0.25, WM.z + Math.cos(WM.ry) * 0.42);
  fm.rotation.y = WM.ry;
  fm.onBeforeRender = () => { fm.rotation.z = (performance.now() / 1000) * 1.4; };

  // Banded red mesas and buttes on the horizon (lit but no fog).
  const mk = new Kit(), bands = ['#c4623f', '#d77b4d', '#b9573a', '#cf6f46', '#dc8657'];
  const mesa = (x: number, z: number, rx: number, rz: number, h: number, ry: number) => {
    mk.add(new CylinderGeometry(1, 1.45, 1, 8).translate(0, 0.5, 0), '#c97b52', x, -1, z, [rx, h * 0.28, rz], ry);
    bands.forEach((col, i) => {
      const t0 = i / bands.length, t1 = (i + 1) / bands.length;
      mk.add(new CylinderGeometry(1 - 0.07 * t1, 1 - 0.07 * t0, 1, 8).translate(0, 0.5, 0), col, x, -1 + h * (0.28 + 0.72 * t0), z, [rx, (h * 0.72) / bands.length, rz], ry);
    });
  };
  mesa(-25, -56, 11, 5, 8, 0.2); mesa(-48, -64, 9, 4, 6.5, 0.5); mesa(8, -52, 2.6, 2.2, 8.5, 0.3); mesa(30, -60, 10, 5, 7, -0.3);
  mesa(-8, -63, 2, 1.8, 7.5, 0); mesa(50, -68, 10, 5, 6, 0); mesa(17, -70, 8, 4, 5.5, 0);
  mk.mesh(g, litVC(false));
  sunDisc(g, -3, 5.4, -76, 2.2, '#fff4d2', '#ffcf8f');
  clouds(g, r, 5, '#ffe9cc', 7, -48);
}

function barn(k: Kit, x: number, z: number, ry: number) {
  const b = new Kit(), W = 2.0, D = 1.5, top = 2.2, trim = '#f3e9dc', fz = D + 0.03;
  b.add(new BoxGeometry(2 * W, top, 2 * D), '#a3402f', 0, top / 2, 0);
  gableRoof(b, W, D, top, 3.3, '#5b3328', '#a3402f', 0.3);
  b.add(new BoxGeometry(1.6, 1.6, 0.04), '#7e2f23', 0, 0.8, fz)
    .add(new BoxGeometry(1.75, 0.09, 0.05), trim, 0, 1.62, fz + 0.01)
    .add(new BoxGeometry(0.09, 1.62, 0.05), trim, -0.83, 0.81, fz + 0.01)
    .add(new BoxGeometry(0.09, 1.62, 0.05), trim, 0.83, 0.81, fz + 0.01)
    .add(new BoxGeometry(2.2, 0.08, 0.05), trim, 0, 0.8, fz + 0.01, 1, 0, 0, Math.PI / 4)
    .add(new BoxGeometry(2.2, 0.08, 0.05), trim, 0, 0.8, fz + 0.01, 1, 0, 0, -Math.PI / 4)
    .add(new BoxGeometry(0.6, 0.55, 0.04), '#3a2018', 0, 2.6, fz)
    .add(new BoxGeometry(0.72, 0.07, 0.05), trim, 0, 2.9, fz + 0.01)
    .add(new BoxGeometry(0.72, 0.07, 0.05), trim, 0, 2.3, fz + 0.01);
  k.add(b.geometry(), null, x, 0, z, 1, ry);
}

// ---------- World 6: Palm Beach ----------
function buildBeach(g: Group, c: ThemeColors, r: () => number, shadow: boolean) {
  // The shoreline passes (0, SZ) turned by SRY: sea on the left and at the back, the beach running off to the right.
  const SZ = -7, SRY = 0.52;
  const shore = (x: number) => SZ - Math.tan(SRY) * x;
  const sandTex = canvasTex(128, 128, (x) => {
    x.fillStyle = c.floor; x.fillRect(0, 0, 128, 128);
    blobs(x, r, 40, (i) => (i % 2 ? 'rgba(196,160,104,0.22)' : 'rgba(255,252,240,0.55)'), 1, 2.2, 1, 2, 0);
    blobs(x, r, 8, () => 'rgba(255,255,255,0.22)', 14, 26, 4, 8, 0.6);
  }, [25, 15]);
  const sand = new Mesh(new PlaneGeometry(200, 120).rotateX(-Math.PI / 2).translate(0, 0, 60), new MeshLambertMaterial({ map: sandTex }));
  sand.rotation.y = SRY;
  sand.position.set(0, 0, SZ);
  sand.receiveShadow = shadow;
  g.add(sand);
  const seaTex = canvasTex(4, 256, (x) => {
    const gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#1d7cc4'); gr.addColorStop(0.7, '#25a3cf'); gr.addColorStop(1, '#43cfd3');
    x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
  });
  const sea = new Mesh(new PlaneGeometry(240, 150), new MeshLambertMaterial({ map: seaTex, emissive: new Color('#167a9a'), emissiveIntensity: 0.3 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -0.05, -60);
  g.add(sea);
  const glints: Item[] = [];
  for (let i = 0; i < 80; i++) {
    const x = (r() - 0.5) * 50, z = -6 - r() * 40;
    if (z < shore(x) - 1.5) glints.push({ x, y: -0.04, z, s: 0.6 + r() * 0.8, ry: 0 });
  }
  const gm = scatter(g, new PlaneGeometry(1.1, 0.07).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#e8fbff', transparent: true, opacity: 0.7 }), glints, false);
  gm.onBeforeRender = () => { (gm.material as MeshBasicMaterial).opacity = 0.45 + 0.3 * Math.sin(performance.now() / 600); };

  // Palms on the beach to the right (one instanced mesh); they lean away from the court.
  const palms: Item[] = [[5.0, -5.6, 0.85, 0.2], [8.6, -9.4, 1.0, -0.2], [11.5, -12.4, 0.95, 0.4], [14.5, -10.5, 1.1, 0], [17.5, -15.2, 0.9, 0.3], [21, -14, 1.05, -0.3]]
    .map(([x, z, s, ry]) => ({ x, y: 0, z, s, ry }));
  scatter(g, palmGeo(), litVC(), palms, false);

  const lit = new Kit();
  const wet = new Kit()
    .add(new PlaneGeometry(200, 1.8).rotateX(-Math.PI / 2), '#dcc08e', 0, 0.004, 0.9)
    .add(new PlaneGeometry(200, 0.35).rotateX(-Math.PI / 2), '#fbfdff', 0, 0.008, 0.15)
    .add(new PlaneGeometry(200, 0.22).rotateX(-Math.PI / 2), '#e6fbff', 0, -0.03, -1.7)
    .add(new PlaneGeometry(200, 0.16).rotateX(-Math.PI / 2), '#d9f6fb', 0, -0.03, -4.2);
  lit.add(wet.geometry(), null, 0, 0, SZ, 1, SRY);
  umbrella(lit, 3.95, -4.6, ['#e8483d', '#fff8ee'], 0.1);
  umbrella(lit, 7.2, -7.2, ['#2a9fd6', '#fff8ee'], -0.08);
  umbrella(lit, -4.0, -3.6, ['#33c29a', '#fff3d1'], 0.12);
  towel(lit, 3.5, -3.1, 0.3, ['#ff7aa8', '#ffffff', '#ff7aa8', '#ffffff', '#ff7aa8']);
  towel(lit, 6.1, -5.4, -0.25, ['#2b7de0', '#ffe66b', '#2b7de0', '#ffe66b']);
  towel(lit, -3.7, -2.2, 0.1, ['#7c5ce0', '#ffffff', '#7c5ce0']);
  // Lifeguard hut with a ladder and flag; surfboards stuck in the sand.
  const lg = new Kit();
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) rod(lg, [sx * 0.62, 0, sz * 0.62], [sx * 0.46, 1.6, sz * 0.46], 0.05, '#f4f4f0', 6);
  lg.add(new BoxGeometry(1.4, 0.1, 1.4), '#d9d4c8', 0, 1.6, 0).add(new BoxGeometry(1.1, 0.85, 1.0), '#e8473b', 0, 2.08, 0).add(new BoxGeometry(1.12, 0.14, 1.02), '#fff8ee', 0, 1.78, 0)
    .add(new BoxGeometry(0.6, 0.3, 0.04), '#38506b', 0, 2.2, 0.51).add(new BoxGeometry(1.5, 0.08, 1.4), '#fff8ee', 0, 2.56, 0, 1, 0, 0.08);
  for (const sx of [-0.25, 0.25]) rod(lg, [sx, 0, 1.5], [sx, 1.6, 0.7], 0.035, '#d9d4c8', 5);
  for (let i = 1; i < 6; i++) { const t = i / 6; rod(lg, [-0.25, 1.6 * t, 1.5 - 0.8 * t], [0.25, 1.6 * t, 1.5 - 0.8 * t], 0.025, '#d9d4c8', 4); }
  rod(lg, [0.5, 2.6, -0.4], [0.5, 3.4, -0.4], 0.02, '#f4f4f0', 4);
  lg.tri([0.5, 3.4, -0.4], [0.5, 3.1, -0.4], [0.95, 3.25, -0.4], '#e8473b', true);
  lit.add(lg.geometry(), null, 7.2, 0, -10.4, 1, -0.5);
  for (const [x, z, col, rz] of [[8.9, -8.9, '#ff6b8b', 0.08], [9.4, -9.2, '#38b6e8', -0.05], [9.9, -9.0, '#ffd84d', 0.12]] as const) {
    lit.add(new SphereGeometry(1, 12, 6), col, x, 0.85, z, [0.26, 1.0, 0.06], -0.4, 0, rz);
  }
  // A sandcastle and a few shells.
  const sc = new Kit().add(new BoxGeometry(0.62, 0.2, 0.62), '#e7cf98', 0, 0.1, 0);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) sc.add(new CylinderGeometry(0.08, 0.09, 0.3, 8), '#e2c88f', sx * 0.3, 0.15, sz * 0.3).add(new ConeGeometry(0.09, 0.1, 8), '#d9bd82', sx * 0.3, 0.35, sz * 0.3);
  sc.add(new CylinderGeometry(0.13, 0.15, 0.42, 8), '#e2c88f', 0, 0.21, 0).add(new ConeGeometry(0.15, 0.14, 8), '#d9bd82', 0, 0.49, 0);
  lit.add(sc.geometry(), null, 3.3, 0, -6.2, 1, 0.4);
  for (let i = 0; i < 10; i++) {
    const x = (r() < 0.5 ? -1 : 1) * (3.2 + r() * 4), z = 2 - r() * 7;
    if (z < shore(x) + 0.5) continue;
    lit.add(new SphereGeometry(0.06, 6, 4), r() < 0.5 ? '#ffd9e1' : '#fff5e6', x, 0.01, z, [1, 0.35, 0.8], r() * 3);
  }
  lit.mesh(g, litVC());

  // Far: islands with palms and two sailboats.
  const fk = new Kit();
  island(fk, -18, -56, 3.4); island(fk, -36, -66, 2.2); island(fk, 34, -74, 2.6);
  boat(fk, -7, -42, 1.4, '#ff8fa3'); boat(fk, 12, -58, 1.2, '#7fd1ff');
  fk.mesh(g, litVC(false));
  clouds(g, r, 7, '#ffffff', 6, -38);
}

function palmGeo(): BufferGeometry {
  const k = new Kit(), seg = 0.46;
  let x = 0, y = 0;
  for (let i = 0; i < 7; i++) {
    const lean = 0.05 + i * 0.045, r0 = 0.16 - i * 0.009, dx = Math.sin(lean) * seg, dy = Math.cos(lean) * seg;
    k.add(new CylinderGeometry(r0 - 0.009, r0, seg * 1.1, 7), i % 2 ? '#a07a52' : '#8c6842', x + dx / 2, y + dy / 2, 0, 1, 0, 0, -lean);
    x += dx; y += dy;
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.15, p1 = 0.35 + (i % 3) * 0.08, p2 = -0.5 - (i % 2) * 0.2, L1 = 0.62, L2 = 0.6;
    const d1: Vec = [Math.cos(p1) * Math.cos(a), Math.sin(p1), -Math.cos(p1) * Math.sin(a)];
    const d2: Vec = [Math.cos(p2) * Math.cos(a), Math.sin(p2), -Math.cos(p2) * Math.sin(a)];
    k.add(new OctahedronGeometry(1, 0), '#3f9b4c', x + d1[0] * L1, y + d1[1] * L1, d1[2] * L1, [L1, 0.05, 0.2], a, 0, p1);
    const ex = x + d1[0] * 2 * L1, ey = y + d1[1] * 2 * L1, ez = d1[2] * 2 * L1;
    k.add(new OctahedronGeometry(1, 0), '#2f8742', ex + d2[0] * L2, ey + d2[1] * L2, ez + d2[2] * L2, [L2, 0.045, 0.17], a, 0, p2);
  }
  for (let i = 0; i < 3; i++) { const b = (i / 3) * Math.PI * 2; k.add(new SphereGeometry(0.1, 6, 5), '#6b4a2b', x + Math.cos(b) * 0.13, y - 0.12, Math.sin(b) * 0.13); }
  return k.geometry();
}

function umbrella(k: Kit, x: number, z: number, cols: [string, string], tilt: number) {
  const u = new Kit(), R = 0.95, top = 2.3, rim = 1.95, n = 12;
  rod(u, [0, 0, 0], [0, 2.25, 0], 0.03, '#f4f1ea');
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
    const p0: Vec = [R * Math.cos(a0), rim, R * Math.sin(a0)], p1: Vec = [R * Math.cos(a1), rim, R * Math.sin(a1)];
    u.tri([0, top, 0], p0, p1, cols[i % 2], true);
    u.tri(p0, p1, [R * Math.cos(am), rim - 0.12, R * Math.sin(am)], cols[i % 2], true);
  }
  u.add(new SphereGeometry(0.05, 6, 4), '#f4f1ea', 0, top + 0.03, 0);
  k.add(u.geometry(), null, x, 0, z, 1, 0, tilt, tilt * 0.5);
}

function towel(k: Kit, x: number, z: number, ry: number, cols: string[]) {
  const t = new Kit(), w = 0.85 / cols.length;
  cols.forEach((col, i) => t.add(new BoxGeometry(w, 0.015, 1.7), col, (i - (cols.length - 1) / 2) * w, 0.008, 0));
  k.add(t.geometry(), null, x, 0, z, 1, ry);
}

function island(k: Kit, x: number, z: number, s: number) {
  k.add(new CylinderGeometry(1, 1.12, 0.3, 16), '#f0dba8', x, -0.2, z, [s * 2.6, 1, s * 1.1]);
  k.add(new SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#4f9e56', x - s * 0.3, -0.1, z, [s * 2.1, s * 0.95, s * 0.9]);
  for (const dx of [-0.9, 0.5, 1.4]) {
    const px = x + dx * s, h = s * (dx > 1 ? 1.1 : 1.5), base = dx > 1 ? 0 : s * 0.6;
    rod(k, [px, base, z + s * 0.4], [px + 0.25 * s, base + h, z + s * 0.4], 0.06 * s, '#7a5a3a', 5);
    k.add(new IcosahedronGeometry(1, 0), '#2f8742', px + 0.25 * s, base + h, z + s * 0.4, [0.55 * s, 0.18 * s, 0.55 * s]);
  }
}

function boat(k: Kit, x: number, z: number, s: number, sail: string) {
  const b = new Kit().add(new BoxGeometry(1.4, 0.35, 0.5).translate(0, 0.17, 0), '#8a5a3c').add(new BoxGeometry(0.05, 1.9, 0.05).translate(0, 1.2, 0), '#5b3a26')
    .tri([0.04, 0.4, 0], [0.04, 2.0, 0], [0.75, 0.4, 0], '#fffaf0', true).tri([-0.04, 0.5, 0], [-0.04, 1.6, 0], [-0.55, 0.5, 0], sail, true);
  k.add(b.geometry(), null, x, -0.35, z, s, 0.3);
}

// ---------- World 7: Maple Park ----------
function buildAutumn(g: Group, c: ThemeColors, r: () => number, shadow: boolean) {
  const leafCols = ['#f06ea6', '#f6a4cb', '#ffc3df', '#d95082', '#fff0f5'];
  const grass = canvasTex(64, 64, (x) => {
    x.fillStyle = c.floor; x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#a6bb66'; x.fillRect(0, 0, 32, 64);
    for (let i = 0; i < 12; i++) { x.fillStyle = leafCols[i % leafCols.length]; x.fillRect(Math.floor(r() * 62), Math.floor(r() * 62), 2, 2); }
  }, [22, 22]);
  addFloor(g, new MeshLambertMaterial({ map: grass }), 90, 90, shadow);
  const pave = (rep: [number, number]) => canvasTex(64, 64, (x) => {
    x.fillStyle = '#d8cdb6'; x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#c3b597';
    x.fillRect(0, 0, 64, 2); x.fillRect(0, 32, 64, 2); x.fillRect(0, 0, 2, 32); x.fillRect(32, 32, 2, 32);
  }, rep);
  // A paved path runs under the table into the distance, crossed by a second one behind the court.
  addFloor(g, new MeshLambertMaterial({ map: pave([3, 39]) }), 4.4, 58, shadow, 0, 0.002, -21);
  addFloor(g, new MeshLambertMaterial({ map: pave([40, 2]) }), 60, 2.4, shadow, 0, 0.006, -9.5);

  // Fallen leaves (one instanced mesh, coloured per leaf); fewer right behind the far end, where the ball flies.
  const leaves: Item[] = [];
  for (let i = 0; i < 560; i++) {
    const x = (r() - 0.5) * 30, z = 1.5 - r() * 24;
    if (Math.abs(x) < 3 && z < -1 && z > -13 && r() < 0.75) continue;
    leaves.push({ x, y: 0.012, z, s: 0.7 + r() * 0.5, ry: r() * 6.3 });
  }
  const lm = scatter(g, new CircleGeometry(0.075, 5).rotateX(-Math.PI / 2).scale(1.4, 1, 1), new MeshLambertMaterial({ color: '#ffffff' }), leaves, false);
  lm.receiveShadow = shadow;
  tint(lm, leafCols, r);

  // Round trees in autumn colours: trunks and crowns are two instanced meshes, crowns coloured per tree.
  const trees: Item[] = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + r() * 0.3, d = 6 + r() * 8;
    const x = Math.cos(a) * d * 1.35, z = Math.sin(a) * d - 4;
    if ((z > -5 && Math.abs(x) < 5.2) || Math.abs(x) < 3.2 || Math.abs(z + 9.5) < 2 || Math.hypot(x - 8.5, z + 15) < 3.5 || Math.hypot(x + 8.5, z + 17) < 3) continue;
    trees.push({ x, y: 0, z, s: 0.85 + r() * 0.5, ry: r() * 6 });
  }
  for (let i = 0; i < 22; i++) { const x = -40 + i * 3.8 + r() * 2; if (Math.abs(x) > 3) trees.push({ x, y: 0, z: -22 - r() * 10, s: 1.1 + r() * 0.6, ry: r() * 6 }); }
  scatter(g, new CylinderGeometry(0.13, 0.2, 1.9, 7).translate(0, 0.95, 0), new MeshLambertMaterial({ color: '#6b4a33' }), trees, false);
  const crown = new Kit().add(new IcosahedronGeometry(1.15, 1), '#ffffff', 0, 2.55, 0).add(new IcosahedronGeometry(0.8, 0), '#e6e6e6', 0.75, 2.15, 0.25)
    .add(new IcosahedronGeometry(0.75, 0), '#f0f0f0', -0.65, 2.3, -0.3);
  tint(scatter(g, crown.geometry(), litVC(), trees, false), ['#ec67b0', '#ffa6d7', '#ffd3e8', '#dd569f', '#ff93ca'], r);

  const lit = new Kit();
  bench(lit, 4.3, -3.8, -Math.PI / 2); bench(lit, -4.3, -3.8, Math.PI / 2);
  for (const x of [-9, -4.4, 4.4, 9]) bench(lit, x, -11.2, 0);
  for (const [x, z] of [[-3, -11.3], [3, -11.3], [-11, -11.3], [11, -11.3], [-5.2, -6.6], [5.2, -6.6]]) lamp(lit, x, z);
  for (const [x, z] of [[-5.3, -3.6], [5.3, -3.6]]) lit.add(new CylinderGeometry(0.22, 0.2, 0.6, 10).translate(0, 0.3, 0), '#3e6b4a', x, 0, z).add(new CylinderGeometry(0.24, 0.24, 0.05, 10), '#2d333d', x, 0.62, z);
  // Leaf piles.
  for (let i = 0; i < 9; i++) {
    const t = trees[Math.floor(r() * Math.min(trees.length, 20))];
    if (!t) break;
    lit.add(new IcosahedronGeometry(0.5, 0), leafCols[i % 3], t.x + 0.8, 0, t.z + 0.6, [1 + r() * 0.6, 0.35 + r() * 0.2, 0.8 + r() * 0.4], r() * 3);
  }
  // Duck pond on the right, a bandstand on the left.
  const P = { x: 8.5, z: -15 };
  lit.add(new CylinderGeometry(1, 1, 0.04, 22), '#79acc8', P.x, 0.02, P.z, [2.6, 1, 1.5]).add(new TorusGeometry(1, 0.1, 5, 22), '#a39d90', P.x, 0.03, P.z, [2.65, 1.55, 1], 0, Math.PI / 2);
  for (const [dx, dz] of [[-1.2, 0.3], [0.8, -0.5], [1.6, 0.4]]) lit.add(new CylinderGeometry(0.22, 0.22, 0.02, 8), '#5f9a4a', P.x + dx, 0.05, P.z + dz);
  for (const [dx, dz, ry] of [[-0.3, 0.2, 0.4], [0.5, 0.5, 2.6]]) {
    const d = new Kit().add(new SphereGeometry(0.16, 8, 6), '#fbfbf7', 0, 0.1, 0, [1.4, 0.8, 0.9]).add(new SphereGeometry(0.08, 8, 6), '#2f6b46', 0.18, 0.25, 0)
      .add(new ConeGeometry(0.035, 0.1, 6), '#f2a33a', 0.28, 0.24, 0, 1, 0, 0, -Math.PI / 2);
    lit.add(d.geometry(), null, P.x + dx, 0.02, P.z + dz, 1, ry);
  }
  const B = { x: -8.5, z: -17 };
  lit.add(new CylinderGeometry(1.8, 1.95, 0.3, 8).translate(0, 0.15, 0), '#d8cfc0', B.x, 0, B.z).add(new ConeGeometry(2.25, 1.0, 8), '#8a3b32', B.x, 2.95, B.z)
    .add(new SphereGeometry(0.12, 6, 5), '#e9c46a', B.x, 3.5, B.z).add(new CylinderGeometry(2.0, 2.0, 0.15, 8), '#f3efe6', B.x, 2.42, B.z);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; rod(lit, [B.x + Math.cos(a) * 1.65, 0.3, B.z + Math.sin(a) * 1.65], [B.x + Math.cos(a) * 1.65, 2.42, B.z + Math.sin(a) * 1.65], 0.06, '#f3efe6'); }
  // The blossom garden has a red bridge and a tiered pavilion in the far scenery.
  for (let i = 0; i < 3; i++) {
    const size = 2.9 - i * 0.66, y = 1.25 + i * 0.95;
    lit.add(new BoxGeometry(size * .66, .78, size * .64), '#b74648', 2.1, y, -13.8);
    lit.add(new ConeGeometry(size, .62, 4), '#71314e', 2.1, y + .59, -13.8, 1, Math.PI / 4);
  }
  lit.add(new ConeGeometry(.13, .6, 6), '#ffcf65', 2.1, 4.15, -13.8);
  for (const z of [-10.8, -11.5]) {
    for (let i = 0; i < 9; i++) {
      const x = -4.1 + i * .43;
      const height = .42 + Math.sin(i / 8 * Math.PI) * .5;
      lit.add(new BoxGeometry(.09, height, .09), '#c63852', x, height / 2, z);
      if (i < 8) {
        const next = .42 + Math.sin((i + 1) / 8 * Math.PI) * .5;
        rod(lit, [x, height, z], [x + .43, next, z], .056, '#f36663');
      }
    }
  }
  lit.mesh(g, litVC());

  hills(g, r, '#c6ad78', -40, 9, 6);
  clouds(g, r, 7, '#ffffff', 6, -34);
}

function bench(k: Kit, x: number, z: number, ry: number) {
  const b = new Kit(), wood = '#a0663a', iron = '#2f343c';
  for (let i = 0; i < 3; i++) b.add(new BoxGeometry(1.6, 0.05, 0.11), wood, 0, 0.45, 0.14 - i * 0.13);
  for (let i = 0; i < 2; i++) b.add(new BoxGeometry(1.6, 0.11, 0.04), wood, 0, 0.62 + i * 0.16, -0.21 - i * 0.025, 1, 0, -0.15);
  for (const sx of [-0.7, 0.7]) {
    b.add(new BoxGeometry(0.06, 0.45, 0.06), iron, sx, 0.22, 0.12).add(new BoxGeometry(0.06, 0.9, 0.06), iron, sx, 0.45, -0.19, 1, 0, -0.15)
      .add(new BoxGeometry(0.06, 0.05, 0.42), iron, sx, 0.62, 0);
  }
  k.add(b.geometry(), null, x, 0, z, 1, ry);
}

function lamp(k: Kit, x: number, z: number) {
  const dark = '#2d333d';
  k.add(new CylinderGeometry(0.05, 0.08, 2.3, 7).translate(0, 1.15, 0), dark, x, 0, z).add(new CylinderGeometry(0.14, 0.18, 0.12, 8), dark, x, 0.06, z)
    .add(new BoxGeometry(0.3, 0.04, 0.3), dark, x, 2.3, z).add(new BoxGeometry(0.26, 0.32, 0.26), '#fff0c0', x, 2.48, z)
    .add(new ConeGeometry(0.24, 0.22, 4), dark, x, 2.75, z, 1, Math.PI / 4);
}

// ---------- World 8: Neon Arcade ----------
function buildNeon(g: Group, c: ThemeColors, r: () => number, shadow: boolean) {
  // Dark floor with a glowing grid (the grid texture is also the glow map).
  const grid = canvasTex(128, 128, (x) => {
    x.fillStyle = c.floor; x.fillRect(0, 0, 128, 128);
    x.shadowBlur = 10;
    x.shadowColor = '#ff3fc8'; x.fillStyle = '#ff6ad6'; x.fillRect(0, 62, 128, 4);
    x.shadowColor = '#3fe6ff'; x.fillStyle = '#6ff0ff'; x.fillRect(62, 0, 4, 128);
  }, [60, 60]);
  addFloor(g, new MeshLambertMaterial({ map: grid, emissive: new Color('#ffffff'), emissiveMap: grid, emissiveIntensity: 0.65 }), 60, 60, shadow);

  const lit = new Kit(), neon = new Kit(), halo = new Kit();
  const WZ = -13, SZ = WZ + 0.32, PINK = '#ff4fd8', CYAN = '#3fe6ff', PURPLE = '#b45cff';
  // Back wall with pilasters.
  lit.add(new BoxGeometry(32, 6, 0.4), '#1a1335', 0, 3, WZ - 0.2).add(new BoxGeometry(32, 0.3, 0.3), '#120d27', 0, 0.15, WZ + 0.1);
  for (let i = 0; i < 10; i++) lit.add(new BoxGeometry(0.5, 6, 0.3), '#251a48', -15.75 + i * 3.5, 3, WZ + 0.1);
  // Neon tubes: a thin bright core plus a wide additive glow.
  const tube = (pts: Vec[], col: string, closed = false) => {
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      rod(neon, a, b, 0.035, col, 6);
      rod(halo, a, b, 0.12, col, 6);
    }
    for (const p of pts) neon.add(new SphereGeometry(0.035, 6, 4), col, ...p);
  };
  const ring = (x: number, y: number, R: number, col: string) => {
    neon.add(new TorusGeometry(R, 0.035, 6, 40), col, x, y, SZ);
    halo.add(new TorusGeometry(R, 0.12, 6, 40), col, x, y, SZ);
  };
  const at = (pts: [number, number][]): Vec[] => pts.map(([x, y]) => [x, y, SZ]);
  // Centre: a paddle hitting a ball.
  ring(0, 2.6, 0.6, PINK);
  tube(at([[-0.13, 2.02], [-0.13, 1.45], [0.13, 1.45], [0.13, 2.02]]), PINK);
  ring(0.95, 3.15, 0.14, CYAN);
  for (const [y, l] of [[3.27, 0.35], [3.15, 0.5], [3.03, 0.35]]) tube(at([[1.18, y], [1.18 + l, y]]), CYAN);
  // A star, a triangle, a lightning bolt, a wave, chevrons and a target.
  const star: [number, number][] = [];
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI * 2, R = i % 2 ? 0.3 : 0.72; star.push([-3.6 + Math.cos(a) * R, 2.45 + Math.sin(a) * R]); }
  tube(at(star), PURPLE, true);
  tube(at([[3.6, 3.15], [2.95, 1.85], [4.25, 1.85]]), CYAN, true);
  tube(at([[3.6, 2.75], [3.3, 2.1], [3.9, 2.1]]), PINK, true);
  tube(at([[-6.8, 3.3], [-7.2, 2.65], [-6.92, 2.65], [-7.25, 2.0], [-6.55, 2.85], [-6.85, 2.85], [-6.55, 3.3]]), PINK, true);
  const wave: [number, number][] = [];
  for (let i = 0; i <= 12; i++) wave.push([6.2 + i * 0.14, 2.45 + Math.sin(i * 0.9) * 0.32]);
  tube(at(wave), CYAN);
  tube(at([[-10.4, 2.9], [-9.9, 2.45], [-10.4, 2.0]]), CYAN);
  tube(at([[-9.9, 2.9], [-9.4, 2.45], [-9.9, 2.0]]), PURPLE);
  ring(9.9, 2.45, 0.5, PINK); ring(9.9, 2.45, 0.25, PURPLE);
  // Fountain-like jets and a neon basin echo the illuminated plaza in the artwork.
  const fountainZ = -9.6;
  neon.add(new TorusGeometry(1.12, .038, 7, 32), CYAN, 0, .15, fountainZ, 1, 0, Math.PI / 2);
  halo.add(new TorusGeometry(1.12, .14, 7, 32), PINK, 0, .15, fountainZ, 1, 0, Math.PI / 2);
  for (let i = -4; i <= 4; i++) {
    const height = 1.72 - Math.abs(i) * .27;
    rod(neon, [i * .2, .19, fountainZ], [i * .09, height, fountainZ], .021, i % 2 ? PINK : CYAN);
    rod(halo, [i * .2, .19, fountainZ], [i * .09, height, fountainZ], .068, PURPLE);
  }
  // Long tubes along the wall, short purple ones up the pilasters.
  tube(at([[-16, 3.45], [16, 3.45]]), CYAN);
  tube(at([[-16, 1.2], [16, 1.2]]), PINK);
  for (let i = 0; i < 10; i++) { const x = -15.75 + i * 3.5; tube([[x, 1.3, WZ + 0.3], [x, 3.35, WZ + 0.3]], PURPLE); }
  // Arcade cabinets along the back wall and down both sides.
  const screens = ['#45e3ff', '#7dff9a', '#b47bff', '#ff6fd8'], accents = [PINK, CYAN, PURPLE];
  let n = 0;
  const cab = (x: number, z: number, ry: number) => { cabinet(lit, neon, x, z, ry, accents[n % 3], screens[(n * 7) % 4]); n++; };
  for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) cab(sx * (4.2 + i * 0.9), WZ + 0.55, 0);
  for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) cab(sx * 6.3, -6.5 - i * 0.9, -sx * Math.PI / 2);
  // Glowing strips framing the play area, and pools of coloured light on the floor.
  for (const sx of [-1, 1]) neon.add(new BoxGeometry(0.05, 0.02, 12), PINK, sx * 3.4, 0.012, -1);
  neon.add(new BoxGeometry(6.85, 0.02, 0.05), CYAN, 0, 0.012, -7);
  for (const [x, z, col] of [[-5.6, -11.2, PINK], [5.6, -11.2, CYAN], [0, -11.6, PURPLE], [-5.0, -8.4, CYAN], [5.0, -8.4, PINK]] as const) {
    halo.add(new CircleGeometry(1.7, 24).rotateX(-Math.PI / 2), col, x, 0.015, z, 1, 0, 0, 0, 1.7);
  }
  lit.mesh(g, litVC());
  neon.mesh(g, glowVC(false));
  const hm = halo.mesh(g, haloVC(0.3));
  hm.onBeforeRender = () => { (hm.material as MeshBasicMaterial).opacity = 0.3 + 0.06 * Math.sin(performance.now() / 380); };
}

function cabinet(lit: Kit, glow: Kit, x: number, z: number, ry: number, accent: string, screen: string) {
  const L = new Kit(), G = new Kit();
  L.add(new BoxGeometry(0.78, 1.9, 0.72), '#211a44', 0, 0.95, 0);
  for (const sx of [-1, 1]) L.add(new BoxGeometry(0.03, 1.5, 0.5), accent, sx * 0.405, 1.0, 0.05);
  L.add(new BoxGeometry(0.8, 0.1, 0.36), '#2e2560', 0, 1.0, 0.45, 1, 0, 0.3);
  G.add(new BoxGeometry(0.58, 0.46, 0.03), screen, 0, 1.38, 0.37, 1, 0, -0.18).add(new BoxGeometry(0.72, 0.2, 0.05), accent, 0, 1.78, 0.37)
    .add(new BoxGeometry(0.6, 0.04, 0.02), accent, 0, 0.3, 0.37);
  for (const [bx, col] of [[-0.18, '#ff5a7a'], [0.08, '#ffe45a'], [0.2, '#5affc8']] as const) G.add(new CylinderGeometry(0.03, 0.03, 0.03, 8), col, bx, 1.08, 0.5);
  lit.add(L.geometry(), null, x, 0, z, 1, ry);
  glow.add(G.geometry(), null, x, 0, z, 1, ry);
}

// ---------- World 9: Moon Base ----------
function buildMoon(g: Group, c: ThemeColors, r: () => number, shadow: boolean) {
  const dust = canvasTex(256, 256, (x) => {
    x.fillStyle = c.floor; x.fillRect(0, 0, 256, 256);
    blobs(x, r, 140, (i) => (i % 2 ? 'rgba(60,62,72,0.2)' : 'rgba(205,207,214,0.2)'), 1, 3, 1, 3, 3, 256);
    for (let i = 0; i < 16; i++) {
      const px = r() * 256, py = r() * 256, rad = 5 + r() * 22;
      for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
        x.fillStyle = 'rgba(55,57,66,0.28)'; x.beginPath(); x.arc(px + dx, py + dy, rad, 0, Math.PI * 2); x.fill();
        x.strokeStyle = 'rgba(215,217,224,0.45)'; x.lineWidth = Math.max(1.5, rad * 0.18);
        x.beginPath(); x.arc(px + dx, py + dy, rad, Math.PI * 0.1, Math.PI * 1.1); x.stroke();
      }
    }
  }, [12, 12]);
  addFloor(g, new MeshLambertMaterial({ map: dust }), 160, 160, shadow);

  const HAB = { x: -5.2, z: -15 }, LND = { x: 9.5, z: -19 };
  const away = (x: number, z: number) => !(Math.abs(x) < 4.5 && z > -6.5) && Math.hypot(x - HAB.x, z - HAB.z) > 4 && Math.hypot(x - LND.x, z - LND.z) > 3.5;
  const craters: Item[] = [];
  for (let i = 0; i < 40 && craters.length < 16; i++) {
    const x = (r() - 0.5) * 44, z = 3 - r() * 36, s = 0.7 + r() * 2.4;
    if (away(x, z)) craters.push({ x, y: 0, z, s, sy: s * 0.6, ry: r() * 3 });
  }
  const crater = new Kit().add(new TorusGeometry(1, 0.2, 5, 18), '#9c9ea6', 0, 0, 0, [1, 1, 0.45], 0, Math.PI / 2)
    .add(new CircleGeometry(0.98, 18).rotateX(-Math.PI / 2), '#6e7079', 0, 0.01, 0);
  scatter(g, crater.geometry(), litVC(), craters, false);
  const rocks: Item[] = [];
  for (let i = 0; i < 50 && rocks.length < 30; i++) {
    const x = (r() - 0.5) * 40, z = 3 - r() * 34;
    if (away(x, z)) rocks.push({ x, y: 0.03, z, s: 0.12 + r() * 0.45, sy: 0.1 + r() * 0.3, ry: r() * 6 });
  }
  scatter(g, new DodecahedronGeometry(1, 0), new MeshLambertMaterial({ color: '#8c8e96', flatShading: true }), rocks, false);

  const lit = new Kit(), glow = new Kit();
  // The habitat: a drum with a window band and a dome, a smaller module, and a tube between them.
  const hab = (x: number, z: number, R: number, h: number, windows: number) => {
    lit.add(new CylinderGeometry(R, R + 0.08, h, 20).translate(0, h / 2, 0), '#dfe3ea', x, 0, z)
      .add(new SphereGeometry(R - 0.05, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#f1f3f7', x, h, z)
      .add(new CylinderGeometry(R + 0.04, R + 0.04, 0.14, 20), '#9aa0ad', x, h + 0.02, z);
    for (let i = 0; i < windows; i++) {
      const a = -0.9 + (1.8 * i) / Math.max(1, windows - 1);
      glow.add(new BoxGeometry(0.36, 0.26, 0.05), '#8ff0ff', x + Math.sin(a) * (R + 0.05), h * 0.55, z + Math.cos(a) * (R + 0.05), 1, a);
    }
    glow.add(new SphereGeometry(0.09, 6, 5), '#ff5a5a', x, h + R - 0.02, z);
  };
  hab(HAB.x, HAB.z, 2.3, 1.1, 6);
  hab(-0.8, -17.5, 1.45, 0.85, 3);
  rod(lit, [HAB.x + 2.0, 0.55, HAB.z - 0.8], [-0.8 - 1.2, 0.48, -17.3], 0.38, '#cfd4dc', 10);
  lit.add(new BoxGeometry(0.95, 1.0, 0.9), '#cfd4dc', HAB.x + Math.sin(0.55) * 2.5, 0.5, HAB.z + Math.cos(0.55) * 2.5, 1, 0.55);
  glow.add(new BoxGeometry(0.5, 0.06, 0.04), '#8ff0ff', HAB.x + Math.sin(0.55) * 2.97, 0.85, HAB.z + Math.cos(0.55) * 2.97, 1, 0.55);
  // Antenna mast with a dish and a red beacon.
  const A = { x: 4.2, z: -13.5 };
  lit.add(new BoxGeometry(0.6, 0.25, 0.6), '#9aa0ad', A.x, 0.12, A.z);
  rod(lit, [A.x, 0, A.z], [A.x, 3.0, A.z], 0.06, '#c8ccd4');
  for (const y of [0.8, 1.6, 2.4]) rod(lit, [A.x - 0.25, y, A.z], [A.x + 0.25, y + 0.4, A.z], 0.025, '#c8ccd4', 4);
  lit.add(new CylinderGeometry(0.85, 0.25, 0.22, 14), '#eef0f4', A.x - 0.15, 2.35, A.z + 0.1, 1, -0.5, -0.9);
  rod(lit, [A.x - 0.15, 2.35, A.z + 0.1], [A.x - 0.35, 2.95, A.z + 0.55], 0.02, '#c8ccd4', 4);
  glow.add(new SphereGeometry(0.08, 6, 5), '#ff4a4a', A.x, 3.05, A.z);
  // Solar panels.
  for (let i = 0; i < 3; i++) {
    const x = 6.3 + i * 1.3, z = -10.5;
    rod(lit, [x, 0, z], [x, 0.9, z], 0.04, '#9aa0ad', 5);
    lit.add(new BoxGeometry(1.16, 0.03, 0.86), '#c9ccd4', x, 0.97, z, 1, 0, -0.6).add(new BoxGeometry(1.08, 0.04, 0.78), '#2a3f8f', x, 1.0, z + 0.02, 1, 0, -0.6);
  }
  // A lander on its pad.
  lit.add(new CylinderGeometry(2.4, 2.5, 0.06, 24), '#9a9da6', LND.x, 0.03, LND.z);
  const ld = new Kit().add(new CylinderGeometry(0.85, 0.85, 0.8, 8), '#cda85e', 0, 1.25, 0).add(new BoxGeometry(1.1, 0.8, 1.0), '#d8dbe2', 0, 2.05, 0)
    .add(new BoxGeometry(0.3, 0.22, 0.04), '#2a2f3d', 0, 2.15, 0.52).add(new CylinderGeometry(0.3, 0.45, 0.3, 8), '#6d717c', 0, 0.75, 0);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    rod(ld, [sx * 0.6, 1.0, sz * 0.6], [sx * 1.25, 0.06, sz * 1.25], 0.045, '#b9bdc6', 5);
    ld.add(new CylinderGeometry(0.2, 0.2, 0.05, 10), '#b9bdc6', sx * 1.25, 0.06, sz * 1.25);
  }
  rod(ld, [0.25, 2.45, -0.2], [0.25, 2.9, -0.2], 0.02, '#c8ccd4', 4);
  lit.add(ld.geometry(), null, LND.x, 0.06, LND.z, 1, 0.4);
  // A rover with its tracks.
  const RV = { x: -3.4, z: -7.8, ry: -0.3 };
  const rv = new Kit().add(new BoxGeometry(1.3, 0.32, 0.85), '#e8eaee', 0, 0.55, 0).add(new BoxGeometry(1.4, 0.04, 0.95), '#2c3f8a', 0, 0.74, 0);
  for (const sz of [-0.5, 0.5]) for (const sx of [-0.45, 0, 0.45]) rv.add(new CylinderGeometry(0.2, 0.2, 0.14, 10), '#3a3d46', sx, 0.2, sz, 1, 0, Math.PI / 2);
  rod(rv, [0.5, 0.74, 0], [0.5, 1.3, 0], 0.03, '#c8ccd4', 5);
  rv.add(new BoxGeometry(0.22, 0.12, 0.16), '#d8dbe2', 0.5, 1.36, 0);
  lit.add(rv.geometry(), null, RV.x, 0, RV.z, 1, RV.ry);
  glow.add(new BoxGeometry(0.03, 0.05, 0.08), '#8ff0ff', RV.x + Math.cos(RV.ry) * 0.62, 1.36, RV.z - Math.sin(RV.ry) * 0.62, 1, RV.ry);
  for (const sz of [-0.5, 0.5]) {
    lit.add(new BoxGeometry(7, 0.006, 0.16), '#6c6e76', RV.x - Math.cos(RV.ry) * 4.2 + Math.sin(RV.ry) * sz, 0.004, RV.z + Math.sin(RV.ry) * 4.2 + Math.cos(RV.ry) * sz, 1, RV.ry);
  }
  lit.mesh(g, litVC());
  glow.mesh(g, glowVC());

  hills(g, r, '#3e4049', -52, 10, 4);
  hills(g, r, '#5b5e68', -40, 9, 2.4);
  // Stars and the Earth.
  const ns = 280, pos = new Float32Array(ns * 3);
  for (let i = 0; i < ns; i++) { pos[i * 3] = (r() - 0.5) * 150; pos[i * 3 + 1] = 2 + r() * 32; pos[i * 3 + 2] = -62 - r() * 8; }
  const sg = new BufferGeometry();
  sg.setAttribute('position', new BufferAttribute(pos, 3));
  g.add(new Points(sg, new PointsMaterial({ color: '#e8ecff', size: 2, sizeAttenuation: false, fog: false })));
  const earthTex = canvasTex(256, 256, (x) => {
    const glow2 = x.createRadialGradient(128, 128, 96, 128, 128, 127);
    glow2.addColorStop(0, 'rgba(120,190,255,0.6)'); glow2.addColorStop(1, 'rgba(120,190,255,0)');
    x.fillStyle = glow2; x.fillRect(0, 0, 256, 256);
    x.save(); x.beginPath(); x.arc(128, 128, 100, 0, Math.PI * 2); x.clip();
    x.fillStyle = '#2f6fd6'; x.fillRect(0, 0, 256, 256);
    for (const [col, ex, ey, ew, eh, ea] of [['#4fae55', 78, 92, 40, 26, 0.5], ['#3f9a4a', 150, 152, 46, 30, -0.3], ['#c9b37a', 168, 72, 22, 14, 0.2], ['#4fae55', 96, 178, 26, 18, 0.8], ['#3f9a4a', 60, 140, 16, 26, 0.1]] as const) {
      x.fillStyle = col; x.beginPath(); x.ellipse(ex, ey, ew, eh, ea, 0, Math.PI * 2); x.fill();
    }
    x.fillStyle = 'rgba(255,255,255,0.82)';
    for (const [ex, ey, ew, eh, ea] of [[110, 70, 34, 7, -0.2], [170, 118, 28, 6, 0.3], [70, 120, 22, 5, 0.4], [130, 200, 36, 7, -0.1], [190, 180, 18, 5, 0.6]]) { x.beginPath(); x.ellipse(ex, ey, ew, eh, ea, 0, Math.PI * 2); x.fill(); }
    const sh = x.createLinearGradient(40, 0, 236, 0);
    sh.addColorStop(0, 'rgba(4,8,24,0)'); sh.addColorStop(0.55, 'rgba(4,8,24,0)'); sh.addColorStop(1, 'rgba(4,8,24,0.78)');
    x.fillStyle = sh; x.fillRect(0, 0, 256, 256);
    x.restore();
  });
  const earth = new Mesh(new PlaneGeometry(7.4, 7.4), new MeshBasicMaterial({ map: earthTex, transparent: true, fog: false, depthWrite: false }));
  earth.scale.setScalar(.62);
  earth.position.set(-10.5, 3.4, -42);
  g.add(earth);
}

// ---------- World 10: Grand Stadium ----------
function buildStadium(g: Group, c: ThemeColors, r: () => number, shadow: boolean) {
  addFloor(g, new MeshLambertMaterial({ color: c.floor }), 160, 160, shadow);
  const courtTex = canvasTex(64, 128, (x) => {
    x.fillStyle = '#706177'; x.fillRect(0, 0, 64, 128);
    x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 1.6; x.strokeRect(2.5, 2.5, 59, 123);
  });
  addFloor(g, new MeshLambertMaterial({ map: courtTex }), 7.2, 12, shadow, 0, 0.002, -0.6);

  const lit = new Kit(), glow = new Kit(), halo = new Kit();
  // Low barrier boards round the court, each with a coloured stripe.
  const stripes = ['#3fd0c9', '#ff6fae', '#ffffff', '#7f8cff'];
  let nb = 0;
  const board = (x: number, z: number, ry: number) => {
    lit.add(new BoxGeometry(1.18, 0.62, 0.06), '#1c2a5e', x, 0.31, z, 1, ry);
    lit.add(new BoxGeometry(1.0, 0.13, 0.02), stripes[nb++ % 4], x + Math.sin(ry) * 0.04, 0.36, z + Math.cos(ry) * 0.04, 1, ry);
  };
  for (let i = 0; i < 6; i++) board(-3 + i * 1.2, -6.6, 0);
  for (const sx of [-1, 1]) for (let i = 0; i < 9; i++) board(sx * 3.6, -6.0 + i * 1.2, -sx * Math.PI / 2);
  // Two TV cameras on tripods beside the court.
  for (const sx of [-1, 1]) {
    const x = sx * 4.6, z = -5.4, t = new Kit();
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; rod(t, [Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35], [0, 1.2, 0], 0.025, '#22252e', 4); }
    t.add(new BoxGeometry(0.3, 0.3, 0.55), '#2a2e3a', 0, 1.38, 0).add(new CylinderGeometry(0.1, 0.12, 0.25, 10), '#15171d', 0, 1.4, 0.38, 1, 0, Math.PI / 2);
    lit.add(t.geometry(), null, x, 0, z, 1, -sx * 0.7);
  }
  // The stand: a parapet with banners, eight stepped rows of fans, and a back wall with an LED ribbon.
  const S = { z0: -9.6, rows: 6, depth: 0.85, rise: 0.11, y0: 0.45, half: 16 };
  const back = S.z0 - S.rows * S.depth;
  lit.add(new BoxGeometry(2 * S.half, 0.75, 0.3), '#1b2350', 0, 0.375, S.z0 + 0.45);
  glow.add(new BoxGeometry(2 * S.half, 0.1, 0.04), '#3fd0c9', 0, 0.69, S.z0 + 0.62);
  const banners = [['#ff5fa2', '#ffffff'], ['#3fd0c9', '#1b2350'], ['#ffffff', '#3b6fe0'], ['#8a5ad8', '#ffffff']];
  for (let i = 0; i < 9; i++) {
    const x = -14 + i * 3.5, [a, b] = banners[i % 4];
    lit.add(new BoxGeometry(1.3, 0.5, 0.02), a, x, 0.36, S.z0 + 0.62).add(new BoxGeometry(1.3, 0.13, 0.025), b, x, 0.36, S.z0 + 0.63);
  }
  const bodies: Item[] = [], heads: Item[] = [];
  for (let i = 0; i < S.rows; i++) {
    const zf = S.z0 - i * S.depth, top = S.y0 + i * S.rise;
    lit.add(new BoxGeometry(2 * S.half, top, S.depth), i % 2 ? '#2b3d86' : '#34489a', 0, top / 2, zf - S.depth / 2);
    for (let x = -S.half + 0.4; x < S.half - 0.3; x += 0.52) {
      if (r() < 0.12) continue;
      const jx = x + (r() - 0.5) * 0.1, up = r() < 0.15 ? 1.3 : 1;
      bodies.push({ x: jx, y: top, z: zf - S.depth * 0.55, s: 1, sy: up, ry: (r() - 0.5) * 0.3 });
      heads.push({ x: jx, y: top + 0.5 * up + 0.12, z: zf - S.depth * 0.55, s: 1 });
    }
  }
  lit.add(new BoxGeometry(2 * S.half, 1.25, 0.4), '#1b2350', 0, .625, back - 0.2);
  const led = ['#3fd0c9', '#3b6fe0', '#ff6fae', '#ffffff', '#8a5ad8'];
  for (let i = 0; i < 16; i++) glow.add(new BoxGeometry(1.9, 0.26, 0.04), led[i % led.length], -15 + i * 2, 1.19, back + 0.02);
  tint(scatter(g, new BoxGeometry(0.38, 0.5, 0.28).translate(0, 0.25, 0), new MeshLambertMaterial({ color: '#ffffff' }), bodies, false),
    ['#3b6fe0', '#ffffff', '#e8475f', '#2bb3a3', '#8a5ad8', '#1f2a6b', '#f06fb0', '#5ec8f0', '#c9d3e6', '#3a9a5b'], r);
  tint(scatter(g, new IcosahedronGeometry(0.13, 0), new MeshLambertMaterial({ color: '#ffffff', flatShading: true }), heads, false),
    ['#f1c9a5', '#d9a07a', '#a8714f', '#6b4630', '#3a2a20', '#e8b98f'], r);
  // Four floodlight towers behind the stand; their lamp banks clear its top.
  for (const [x, z, h] of [[-9, -44, 5.15], [9, -44, 5.15], [-21, -40, 4.95], [21, -40, 4.95]]) {
    const ry = Math.atan2(-x, -z) * 0.6;
    lit.add(new CylinderGeometry(0.22, 0.4, h, 6).translate(0, h / 2, 0), '#4a4f63', x, 0, z).add(new BoxGeometry(3.3, 1.5, 0.3), '#2a2e3f', x, h + 0.6, z, 1, ry);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
      const lx = -1.32 + i * 0.66, ly = h + 0.25 + j * 0.68;
      glow.add(new BoxGeometry(0.56, 0.56, 0.06), '#fffbe8', x + Math.cos(ry) * lx + Math.sin(ry) * 0.18, ly, z - Math.sin(ry) * lx + Math.cos(ry) * 0.18, 1, ry);
    }
    halo.add(new CircleGeometry(4.2, 28), '#fff1cc', x, h + 0.6, z + 0.5, 1, ry, 0, 0, 4.2);
  }
  // The arena's volcanic horizon sits behind the seats and the playable court.
  const volcano = new Kit(), lava = new Kit();
  volcano.add(new CylinderGeometry(1.5, 10, 7, 9), '#532b38', 0, 3.5, -31, [1, 1, .69], .2);
  volcano.add(new CylinderGeometry(.9, 2.55, 2.1, 9), '#76353a', 0, 7.45, -31, [1, 1, .69], .2);
  for (const [x, end] of [[-.5, -5.7], [.17, .9], [.67, 5.4]] as const) {
    const ledge: Vec = [end * .52, 4.3, -26.7];
    rod(lava, [x, 8.46, -30.36], ledge, .15, '#ffb12d');
    rod(lava, ledge, [end, .7, -24.9], .18, '#ff6320');
  }
  lava.add(new SphereGeometry(1, 12, 6), '#ff9f26', 0, 8.41, -31, [1, .13, .75]);
  const ridge = volcano.mesh(g, litVC());
  const flows = lava.mesh(g, glowVC(false));
  ridge.scale.y = flows.scale.y = .46;
  lit.mesh(g, litVC());
  glow.mesh(g, glowVC(false));
  halo.mesh(g, haloVC(0.7));
}
