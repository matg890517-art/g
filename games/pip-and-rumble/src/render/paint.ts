// Level art painted in code with Canvas 2D: our own look, a toy factory at night whose walls are
// stacked giant toy blocks. One canvas per level (wall, props, lamps, block masses, shelves) plus
// small textures for gates, cracked walls, lifts, buttons and the exit. Nothing here is loaded
// from files, so it costs no download and every level gets its own picture.
import Phaser from "phaser";
import type { World } from "../sim/world";
import { TILE } from "../sim/types";

/** Outline colour of everything painted (same width and light direction, top-left, everywhere). */
export const INK = "#2a1b38";

export interface Zone {
  name: string;
  wallTop: string; wall: string; panel: string; // background wall
  block: string; blockHi: string; blockLo: string; groove: string; // toy-block masses
  lamp: string; // lamp light
  poster: string[]; // poster backgrounds
}

/** Factory halls: four of three levels (1–12), the bonus vault, then two of four levels (13–20). */
export const ZONES: Zone[] = [
  { name: "Packing hall", wallTop: "#1b1a3f", wall: "#353068", panel: "#423c7c", block: "#f2dcb3", blockHi: "#fff3d9", blockLo: "#d1ae7b", groove: "#b9966a", lamp: "#ffd98a", poster: ["#5fb3e8", "#f2795e", "#7fd08c"] },
  { name: "Paint shop", wallTop: "#0f2433", wall: "#1d4757", panel: "#255869", block: "#bfe8d2", blockHi: "#e8fff3", blockLo: "#88c2a6", groove: "#76ad93", lamp: "#c8fff0", poster: ["#f2b84b", "#e86f9a", "#8f7ae8"] },
  { name: "Assembly line", wallTop: "#22122e", wall: "#472857", panel: "#563268", block: "#f6cad6", blockHi: "#ffe8ef", blockLo: "#d496a8", groove: "#c3889a", lamp: "#ffd3e2", poster: ["#55c7c0", "#f6c34a", "#6f9cf0"] },
  { name: "Night store", wallTop: "#0f1632", wall: "#21315c", panel: "#2a3d6e", block: "#cadcf4", blockHi: "#eef5ff", blockLo: "#93acd4", groove: "#859fc7", lamp: "#e2edff", poster: ["#f08a5d", "#7fd08c", "#f2c94c"] },
  { name: "Vault", wallTop: "#24141c", wall: "#4a2c30", panel: "#58363a", block: "#f7d77e", blockHi: "#fff2bd", blockLo: "#d2a845", groove: "#bf973c", lamp: "#ffe9a8", poster: ["#5fb3e8", "#e86f9a", "#7fd08c"] },
  { name: "Glass works", wallTop: "#2a1610", wall: "#5b3326", panel: "#6b3e2e", block: "#ffd2ad", blockHi: "#fff0e2", blockLo: "#e0a173", groove: "#c98d60", lamp: "#ffd0a0", poster: ["#5fb3e8", "#7fd08c", "#e86f9a"] },
  { name: "Loading dock", wallTop: "#13200f", wall: "#2c4628", panel: "#365532", block: "#d9f0a6", blockHi: "#f5ffda", blockLo: "#a9c872", groove: "#95b361", lamp: "#f0ffcc", poster: ["#f08a5d", "#8f7ae8", "#f2c94c"] },
];

/** Hall of a level: L01–L03 → 0, … L10–L12 → 3, L13–L16 → glass works, L17–L20 → loading dock; the bonus level → the vault. */
export function zoneOf(id: string, bonus?: boolean): Zone {
  if (bonus) return ZONES[4];
  const n = parseInt(id.replace(/\D/g, ""), 10);
  if (!Number.isFinite(n) || n <= 0) return ZONES[0];
  if (n <= 12) return ZONES[Math.floor((n - 1) / 3)];
  return ZONES[n <= 16 ? 5 : 6];
}

// ---------------------------------------------------------------- helpers
type Ctx = CanvasRenderingContext2D;

/** Small seeded random numbers, so a level always gets the same picture. */
export function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hex(c: string): [number, number, number] { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
/** Mixes a colour toward white (f > 0) or black (f < 0). */
export function shade(c: string, f: number) {
  const [r, g, b] = hex(c);
  const m = (v: number) => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}
export function rgba(c: string, a: number) { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; }

export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y);
  c.closePath();
}
/** Fill + ink outline of the current path. */
function ink(c: Ctx, fill: string | CanvasGradient, w = 2.5) { c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = w; c.stroke(); }

export function canvas(w: number, h: number, k: number): [HTMLCanvasElement, Ctx] {
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.ceil(w * k)); cv.height = Math.max(1, Math.ceil(h * k));
  const c = cv.getContext("2d")!;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.lineJoin = "round"; c.lineCap = "round";
  return [cv, c];
}

/** Adds (or replaces) a canvas as a Phaser texture. */
export function toTexture(scene: Phaser.Scene, key: string, cv: HTMLCanvasElement) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, cv);
  return key;
}

/** Paint resolution: sharp on high-DPI screens, capped to keep the texture small. */
export function paintScale(scene: Phaser.Scene, levelW: number, levelH: number) {
  const fit = Math.min(scene.scale.width / levelW, scene.scale.height / levelH);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  return Phaser.Math.Clamp(Math.max(fit, 0.75) * dpr, 1, 2);
}

// ---------------------------------------------------------------- the level picture

/** Paints the whole level: wall, props and lamps (unless flat), block masses and shelves. */
export function paintLevel(world: World, z: Zone, k: number, flat = false): { cv: HTMLCanvasElement; lamps: [number, number][] } {
  const W = world.W, H = world.H;
  let lamps: [number, number][] = [];
  const [cv, c] = canvas(W, H, k);
  const R = rng(world.lv.id + world.lv.name);
  paintWall(c, W, H, z, R, flat);
  if (!flat) {
    const used = reserve(world);
    paintCables(c, world, R, used);
    placeProps(c, world, z, R, k, used);
    lamps = paintLamps(c, world, z, R, used);
    // vignette
    const v = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
    v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(8,4,20,0.4)");
    c.fillStyle = v; c.fillRect(0, 0, W, H);
  }
  paintMasses(c, world, z, R, k);
  paintGlass(c, world);
  paintShelves(c, world);
  return { cv, lamps };
}

/** Soft white glow (tinted and added on top for lamps, stars and the exit). */
export function paintGlow(): HTMLCanvasElement {
  const [cv, c] = canvas(128, 128, 1);
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,0.9)"); g.addColorStop(0.35, "rgba(255,255,255,0.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  return cv;
}

function paintWall(c: Ctx, W: number, H: number, z: Zone, R: () => number, flat: boolean) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, z.wallTop); g.addColorStop(1, z.wall);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  if (flat) return;
  // big wall panels (4 × 3 tiles), every other row shifted
  for (let py = 0, row = 0; py < H; py += 96, row++) {
    for (let px = row % 2 ? -64 : 0; px < W; px += 128) {
      rr(c, px + 4, py + 4, 120, 88, 8);
      c.fillStyle = rgba(z.panel, 0.55); c.fill();
      c.strokeStyle = "rgba(0,0,0,0.22)"; c.lineWidth = 3; c.stroke();
      c.strokeStyle = "rgba(255,255,255,0.05)"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(px + 10, py + 88); c.lineTo(px + 10, py + 10); c.lineTo(px + 118, py + 10); c.stroke();
      c.fillStyle = "rgba(0,0,0,0.3)";
      for (const [rx, ry] of [[12, 12], [116, 12], [12, 84], [116, 84]]) { c.beginPath(); c.arc(px + rx, py + ry, 2.2, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = "rgba(255,255,255,0.12)";
      for (const [rx, ry] of [[12, 12], [116, 12], [12, 84], [116, 84]]) { c.beginPath(); c.arc(px + rx - 0.6, py + ry - 0.6, 1, 0, Math.PI * 2); c.fill(); }
    }
  }
  // stains and scuffs
  for (let i = 0; i < 10; i++) {
    const x = R() * W, y = R() * H, r = 30 + R() * 70;
    const s = c.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(0, `rgba(0,0,0,${0.08 + R() * 0.1})`); s.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = s; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // a few hairline cracks
  c.strokeStyle = "rgba(10,5,25,0.35)"; c.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    let x = R() * W, y = R() * H;
    c.beginPath(); c.moveTo(x, y);
    for (let s = 0; s < 5; s++) { x += (R() - 0.3) * 18; y += (R() - 0.5) * 16; c.lineTo(x, y); }
    c.stroke();
  }
}

/** Cells props must keep clear of: solid tiles, the exit, doors, lifts, cracked walls, posters. */
function reserve(world: World) {
  const { cols, rows, lv } = world;
  const used = new Uint8Array(cols * rows);
  const mark = (x0: number, y0: number, w: number, h: number) => {
    for (let y = Math.max(0, y0); y < Math.min(rows, y0 + h); y++) for (let x = Math.max(0, x0); x < Math.min(cols, x0 + w); x++) used[y * cols + x] = 1;
  };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (world.tileAt(x, y) !== 0) used[y * cols + x] = 1;
  const e = lv.exit; mark(e.x - 1, e.y - 2, e.w + 2, e.h + 2);
  for (const d of lv.doors ?? []) mark(d.x - 1, d.y - 1, 3, d.h + 1);
  for (const b of lv.breaks ?? []) mark(b.x - 1, b.y, 3, b.h);
  for (const L of lv.lifts ?? []) mark(L.x, Math.min(L.y, L.y2) - 1, L.w, Math.abs(L.y2 - L.y) + 2);
  for (const p of lv.posters ?? []) mark(p.x - 1, p.y - 1, 4, 3);
  return used;
}

function isFree(world: World, used: Uint8Array, x0: number, y0: number, w: number, h: number) {
  if (x0 < 0 || y0 < 0 || x0 + w > world.cols || y0 + h > world.rows) return false;
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (used[y * world.cols + x]) return false;
  return true;
}
function take(world: World, used: Uint8Array, x0: number, y0: number, w: number, h: number) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) used[y * world.cols + x] = 1;
}

type PropFn = (c: Ctx, w: number, h: number, z: Zone, R: () => number) => void;
interface PropSpec { name: string; tw: number; th: number; n: number; floor?: boolean; top?: boolean; dim: number; draw: PropFn }

const PROPS: PropSpec[] = [
  { name: "window", tw: 2, th: 3, n: 2, top: true, dim: 0.12, draw: drawWindow },
  { name: "poster", tw: 2, th: 2, n: 3, dim: 0.1, draw: drawPoster },
  { name: "shelf", tw: 3, th: 2, n: 1, dim: 0.22, draw: drawToyShelf },
  { name: "vent", tw: 2, th: 1, n: 2, dim: 0.2, draw: drawVent },
  { name: "clock", tw: 1, th: 1, n: 1, top: true, dim: 0.1, draw: drawClock },
  { name: "fuse", tw: 1, th: 2, n: 1, dim: 0.18, draw: drawFuseBox },
  { name: "crates", tw: 2, th: 2, n: 2, floor: true, dim: 0.35, draw: drawBgCrates },
  { name: "bin", tw: 1, th: 1, n: 2, floor: true, dim: 0.25, draw: drawBin },
  { name: "sign", tw: 1, th: 1, n: 1, dim: 0.15, draw: drawSign },
];

function placeProps(c: Ctx, world: World, z: Zone, R: () => number, k: number, used: Uint8Array) {
  // long pipes first: they run along an empty row between two walls
  paintPipes(c, world, R, used);
  for (const p of PROPS) {
    let placed = 0;
    for (let tries = 0; tries < 60 && placed < p.n; tries++) {
      const x = Math.floor(R() * (world.cols - p.tw + 1));
      let y = Math.floor(R() * (world.rows - p.th + 1));
      if (p.floor) {
        // drop onto the floor below
        while (y + p.th < world.rows && world.tileAt(x, y + p.th) === 0 && world.tileAt(x + p.tw - 1, y + p.th) === 0) y++;
        if (y + p.th >= world.rows || world.tileAt(x, y + p.th) !== 1 || world.tileAt(x + p.tw - 1, y + p.th) !== 1) continue;
      }
      if (p.top && y > 6) continue;
      // keep one free cell around (or the floor) so props don't touch each other or the walls
      if (!isFree(world, used, x, y, p.tw, p.th)) continue;
      if (!p.floor && !isFree(world, used, x - 1, y, p.tw + 2, p.th) && !isFree(world, used, x, y - 1, p.tw, p.th + 2)) continue;
      take(world, used, x, y, p.tw, p.th);
      const w = p.tw * TILE, h = p.th * TILE;
      const [pc, pctx] = canvas(w, h, k);
      p.draw(pctx, w, h, z, R);
      if (p.dim > 0) { pctx.globalCompositeOperation = "source-atop"; pctx.fillStyle = rgba(z.wallTop, p.dim); pctx.fillRect(0, 0, w, h); }
      c.drawImage(pc, x * TILE, y * TILE, w, h);
      placed++;
    }
  }
}

function paintPipes(c: Ctx, world: World, R: () => number, used: Uint8Array) {
  const { cols, rows } = world;
  let made = 0;
  const order = Array.from({ length: rows - 6 }, (_, i) => i + 2).sort(() => R() - 0.5);
  for (const y of order) {
    if (made >= 2) break;
    // longest free run in this row
    let best = [0, 0], start = -1;
    for (let x = 0; x <= cols; x++) {
      const free = x < cols && !used[y * cols + x];
      if (free && start < 0) start = x;
      if (!free && start >= 0) { if (x - start > best[1] - best[0]) best = [start, x]; start = -1; }
    }
    if (best[1] - best[0] < 7) continue;
    const x0 = best[0] * TILE, x1 = best[1] * TILE, py = y * TILE + 12 + R() * 8;
    const col = "#7d88a8";
    // the pipe enters the walls on both ends (or ends in a cap)
    const capL = world.tileAt(best[0] - 1, y) !== 1, capR = world.tileAt(best[1], y) !== 1;
    const a = x0 + (capL ? 8 : -6), b = x1 - (capR ? 8 : -6);
    rr(c, a, py - 5, b - a, 10, 4); ink(c, col, 2.5);
    c.fillStyle = "rgba(255,255,255,0.28)"; c.fillRect(a + 3, py - 3, b - a - 6, 2);
    for (let x = a + 40 + R() * 30; x < b - 20; x += 80 + R() * 60) { rr(c, x - 4, py - 7, 8, 14, 2); ink(c, shade(col, -0.2), 2); }
    // a red valve wheel
    const vx = a + (b - a) * (0.3 + R() * 0.4);
    c.beginPath(); c.arc(vx, py - 12, 7, 0, Math.PI * 2); c.strokeStyle = INK; c.lineWidth = 5; c.stroke();
    c.strokeStyle = "#d9534f"; c.lineWidth = 2.5; c.stroke();
    c.beginPath(); c.moveTo(vx - 7, py - 12); c.lineTo(vx + 7, py - 12); c.moveTo(vx, py - 19); c.lineTo(vx, py - 5); c.strokeStyle = "#d9534f"; c.lineWidth = 2; c.stroke();
    for (let x = best[0]; x < best[1]; x++) used[y * cols + x] = 1;
    made++;
  }
}

function paintCables(c: Ctx, world: World, R: () => number, used: Uint8Array) {
  // drooping cables under the ceiling, between two points where the ceiling is solid
  const { cols } = world;
  for (let i = 0; i < 3; i++) {
    const x0 = Math.floor(R() * (cols - 6)) + 1, len = 3 + Math.floor(R() * 4);
    let y0 = 1;
    while (y0 < 6 && world.tileAt(x0, y0) === 1) y0++;
    if (world.tileAt(x0, y0 - 1) !== 1 || world.tileAt(x0 + len, y0 - 1) !== 1 || world.tileAt(x0 + len, y0) !== 0) continue;
    if (used[y0 * cols + x0] || used[y0 * cols + x0 + len]) continue;
    const ax = x0 * TILE + 8, bx = (x0 + len) * TILE + 20, ay = y0 * TILE;
    c.strokeStyle = "rgba(12,6,24,0.75)"; c.lineWidth = 3;
    c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo((ax + bx) / 2, ay + 26 + R() * 20, bx, ay); c.stroke();
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(ax + 6, ay); c.quadraticCurveTo((ax + bx) / 2 + 10, ay + 16 + R() * 14, bx - 4, ay); c.stroke();
  }
}

function paintLamps(c: Ctx, world: World, z: Zone, R: () => number, used: Uint8Array): [number, number][] {
  const out: [number, number][] = [];
  // hanging lamps where the ceiling is solid above an open column; a soft cone of light under each
  const { cols, rows } = world;
  const spots: [number, number][] = [];
  for (let x = 2; x < cols - 2; x++) {
    let y = 0;
    while (y < rows && world.tileAt(x, y) === 1) y++;
    if (y === 0 || y > 7 || world.tileAt(x, y) !== 0 || world.tileAt(x, y + 1) !== 0) continue;
    spots.push([x, y]);
  }
  spots.sort(() => R() - 0.5);
  const lamps: [number, number][] = [];
  for (const s of spots) { if (lamps.length < 4 && lamps.every((l) => Math.abs(l[0] - s[0]) >= 6)) lamps.push(s); }
  for (const [tx, ty] of lamps) {
    const x = tx * TILE + 16, top = ty * TILE, drop = 10 + Math.floor(R() * 2) * 12;
    let floor = ty;
    while (floor < rows && world.tileAt(tx, floor) === 0) floor++;
    const ly = top + drop + 12, fy = floor * TILE;
    // the cone
    c.save();
    c.globalCompositeOperation = "lighter";
    const g = c.createLinearGradient(0, ly, 0, fy);
    g.addColorStop(0, rgba(z.lamp, 0.2)); g.addColorStop(1, rgba(z.lamp, 0.02));
    c.fillStyle = g;
    c.beginPath(); c.moveTo(x - 12, ly); c.lineTo(x + 12, ly); c.lineTo(x + 70, fy); c.lineTo(x - 70, fy); c.closePath(); c.fill();
    const pool = c.createRadialGradient(x, fy, 0, x, fy, 80);
    pool.addColorStop(0, rgba(z.lamp, 0.16)); pool.addColorStop(1, rgba(z.lamp, 0));
    c.fillStyle = pool; c.fillRect(x - 80, fy - 80, 160, 80);
    const halo = c.createRadialGradient(x, ly, 0, x, ly, 34);
    halo.addColorStop(0, rgba(z.lamp, 0.45)); halo.addColorStop(1, rgba(z.lamp, 0));
    c.fillStyle = halo; c.fillRect(x - 34, ly - 34, 68, 68);
    c.restore();
    // cord and shade
    c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(x, top); c.lineTo(x, top + drop); c.stroke();
    c.beginPath(); c.moveTo(x - 5, top + drop); c.lineTo(x + 5, top + drop); c.lineTo(x + 14, ly); c.lineTo(x - 14, ly); c.closePath();
    ink(c, "#4b5676", 2.5);
    c.fillStyle = "rgba(255,255,255,0.25)"; c.fillRect(x - 3, top + drop + 2, 3, 7);
    c.beginPath(); c.ellipse(x, ly + 1, 6, 3, 0, 0, Math.PI); ink(c, z.lamp, 1.5);
    used[ty * cols + tx] = 1;
    out.push([x, ly]);
  }
  return out;
}

// ---------------------------------------------------------------- toy-block masses

/** Solid cells; outside the level counts as wall, except under open bottom cells (pits). */
function solidAt(world: World, x: number, y: number) {
  if (x < 0 || x >= world.cols || y < 0) return true;
  if (y >= world.rows) return world.tileAt(x, world.rows - 1) === 1;
  return world.tileAt(x, y) === 1;
}

function paintMasses(c: Ctx, world: World, z: Zone, R: () => number, k: number) {
  const { cols, rows, W, H } = world;
  // soft shadow of the masses on the wall behind
  const [mask, m] = canvas(W, H, k);
  m.fillStyle = "#000";
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (world.tileAt(x, y) === 1) m.fillRect(x * TILE, y * TILE, TILE, TILE);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.shadowColor = "rgba(6,2,18,0.6)"; c.shadowBlur = 12 * k; c.shadowOffsetX = 3 * k; c.shadowOffsetY = 7 * k;
  c.drawImage(mask, 0, 0);
  c.restore();

  // blocks: rows of 2-wide toy blocks, every other row shifted by one; singles where a pair doesn't fit
  for (let y = 0; y < rows; y++) {
    const off = y % 2;
    for (let x = -off; x < cols; x += 2) {
      const a = x >= 0 && world.tileAt(x, y) === 1, b = x + 1 < cols && world.tileAt(x + 1, y) === 1;
      if (a && b) block(c, x * TILE, y * TILE, 2 * TILE, z, R);
      else { if (a) block(c, x * TILE, y * TILE, TILE, z, R); if (b) block(c, (x + 1) * TILE, y * TILE, TILE, z, R); }
    }
  }
  // edges where a mass meets open space: an ink line, a light cap on top, a darker underside
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (world.tileAt(x, y) !== 1) continue;
    const px = x * TILE, py = y * TILE;
    const up = !solidAt(world, x, y - 1), dn = !solidAt(world, x, y + 1), lf = !solidAt(world, x - 1, y), rt = !solidAt(world, x + 1, y);
    if (dn) { c.fillStyle = rgba(z.blockLo, 0.95); c.fillRect(px, py + TILE - 9, TILE, 6); c.fillStyle = INK; c.fillRect(px, py + TILE - 3, TILE, 3); }
    if (up) {
      c.fillStyle = z.blockHi; c.fillRect(px, py + 3, TILE, 4);
      c.fillStyle = INK; c.fillRect(px, py, TILE, 3);
    }
    if (lf) { c.fillStyle = INK; c.fillRect(px, py, 3, TILE); }
    if (rt) { c.fillStyle = INK; c.fillRect(px + TILE - 3, py, 3, TILE); }
    // inner corners: close the little notch between two edge lines
    if (!up && !lf && !solidAt(world, x - 1, y - 1)) { c.fillStyle = INK; c.fillRect(px, py, 3, 3); }
    if (!up && !rt && !solidAt(world, x + 1, y - 1)) { c.fillStyle = INK; c.fillRect(px + TILE - 3, py, 3, 3); }
    if (!dn && !lf && !solidAt(world, x - 1, y + 1)) { c.fillStyle = INK; c.fillRect(px, py + TILE - 3, 3, 3); }
    if (!dn && !rt && !solidAt(world, x + 1, y + 1)) { c.fillStyle = INK; c.fillRect(px + TILE - 3, py + TILE - 3, 3, 3); }
  }
}

/** One toy block: bevel (light top-left), a groove around it, sometimes an embossed shape. */
export function block(c: Ctx, x: number, y: number, w: number, z: Zone, R: () => number, emboss = true) {
  const h = TILE;
  c.fillStyle = shade(z.block, (R() - 0.5) * 0.08); c.fillRect(x, y, w, h);
  c.fillStyle = rgba(z.blockHi, 0.9); c.fillRect(x + 2, y + 2, w - 4, 3); c.fillRect(x + 2, y + 2, 3, h - 4);
  c.fillStyle = rgba(z.blockLo, 0.85); c.fillRect(x + 2, y + h - 6, w - 4, 4); c.fillRect(x + w - 6, y + 2, 4, h - 4);
  c.fillStyle = z.groove; c.fillRect(x, y, w, 1.5); c.fillRect(x, y, 1.5, h); c.fillRect(x, y + h - 1.5, w, 1.5); c.fillRect(x + w - 1.5, y, 1.5, h);
  if (!emboss || R() > 0.22) return;
  const cx = x + w / 2, cy = y + h / 2 - 1, s = 7;
  const shape = Math.floor(R() * 4);
  const path = () => {
    c.beginPath();
    if (shape === 0) c.arc(cx, cy, s, 0, Math.PI * 2);
    else if (shape === 1) { c.moveTo(cx, cy - s); c.lineTo(cx + s, cy + s * 0.8); c.lineTo(cx - s, cy + s * 0.8); c.closePath(); }
    else if (shape === 2) { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? s * 0.45 : s * 1.05; c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } c.closePath(); }
    else { const q = s * 0.8; c.rect(cx - q, cy - q, q * 2, q * 2); }
  };
  c.save(); c.translate(1, 1); path(); c.fillStyle = rgba(z.blockHi, 0.9); c.fill(); c.restore();
  path(); c.fillStyle = rgba(z.blockLo, 0.75); c.fill();
}

function paintShelves(c: Ctx, world: World) {
  const { cols, rows } = world;
  for (let y = 0; y < rows; y++) {
    let start = -1;
    for (let x = 0; x <= cols; x++) {
      const v = x < cols ? world.tileAt(x, y) : 0;
      if (v === 2 && start < 0) start = x;
      if (v !== 2 && start >= 0) { plank(c, start * TILE, y * TILE, (x - start) * TILE); start = -1; }
    }
  }
}

/** Glass panes ('%'): pale blue, diagonal glints, ink edge where the pane meets open air. */
function paintGlass(c: Ctx, world: World) {
  const { cols, rows } = world;
  const isGlass = (x: number, y: number) => x >= 0 && y >= 0 && x < cols && y < rows && world.tileAt(x, y) === 3;
  const open = (x: number, y: number) => { if (x < 0 || x >= cols || y < 0) return false; if (y >= rows) return true; const v = world.tileAt(x, y); return v === 0 || v === 2; };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (!isGlass(x, y)) continue;
    const px = x * TILE, py = y * TILE;
    const g = c.createLinearGradient(px, py, px + TILE, py + TILE);
    g.addColorStop(0, "rgba(214,240,255,0.42)"); g.addColorStop(1, "rgba(150,205,240,0.30)");
    c.fillStyle = g; c.fillRect(px, py, TILE, TILE);
    // glints run across neighbouring panes as one streak
    c.save(); c.beginPath(); c.rect(px, py, TILE, TILE); c.clip();
    for (let k = Math.floor((px + py) / 56) * 56; k < px + py + 2 * TILE + 56; k += 56) {
      c.strokeStyle = "rgba(255,255,255,0.22)"; c.lineWidth = 7;
      c.beginPath(); c.moveTo(k - (py + TILE), py + TILE); c.lineTo(k - py, py); c.stroke();
      c.strokeStyle = "rgba(255,255,255,0.55)"; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(k + 11 - (py + TILE), py + TILE); c.lineTo(k + 11 - py, py); c.stroke();
    }
    c.restore();
  }
  // edges: ink outside, a bright rim inside
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (!isGlass(x, y)) continue;
    const px = x * TILE, py = y * TILE;
    const sides: [boolean, number, number, number, number][] = [
      [open(x, y - 1), px, py, px + TILE, py], [open(x, y + 1), px, py + TILE, px + TILE, py + TILE],
      [open(x - 1, y), px, py, px, py + TILE], [open(x + 1, y), px + TILE, py, px + TILE, py + TILE],
    ];
    for (const [on, x0, y0, x1, y1] of sides) {
      if (!on) continue;
      c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    }
    for (const [on, x0, y0, x1, y1] of sides) {
      if (!on) continue;
      const ix = x0 === x1 ? (x0 === px ? 2.5 : -2.5) : 0, iy = y0 === y1 ? (y0 === py ? 2.5 : -2.5) : 0;
      c.strokeStyle = "rgba(240,252,255,0.85)"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x0 + ix, y0 + iy); c.lineTo(x1 + ix, y1 + iy); c.stroke();
    }
  }
}

/** A wooden plank (one-way floor) with metal brackets. */
function plank(c: Ctx, x: number, y: number, w: number) {
  const wood = "#c98a4b";
  for (const bx of [x + 10, x + w - 22]) {
    c.beginPath(); c.moveTo(bx, y + 9); c.lineTo(bx + 12, y + 9); c.lineTo(bx + 12, y + 13); c.lineTo(bx + 4, y + 22); c.lineTo(bx, y + 22); c.closePath();
    ink(c, "#6d7896", 2);
  }
  rr(c, x - 2, y, w + 4, 11, 3); ink(c, wood, 2.5);
  c.fillStyle = "#e8b070"; c.fillRect(x + 1, y + 2, w - 2, 2.5);
  c.fillStyle = "rgba(90,50,20,0.35)";
  for (let gx = x + 18; gx < x + w - 6; gx += 41) c.fillRect(gx, y + 5, 12, 1.5);
  c.fillStyle = INK;
  for (const nx of [x + 4, x + w - 5]) { c.beginPath(); c.arc(nx, y + 6, 1.3, 0, Math.PI * 2); c.fill(); }
}

// ---------------------------------------------------------------- props (background only)

function drawWindow(c: Ctx, w: number, h: number, _z: Zone, R: () => number) {
  const frame = "#5a5c8c";
  const arch = () => { c.beginPath(); c.moveTo(6, h - 10); c.lineTo(6, 30); c.arc(w / 2, 30, w / 2 - 6, Math.PI, 0); c.lineTo(w - 6, h - 10); c.closePath(); };
  arch(); ink(c, frame, 3);
  c.save(); c.translate(w / 2, 0); c.scale(0.8, 1); c.translate(-w / 2, 4);
  c.beginPath(); c.moveTo(8, h - 16); c.lineTo(8, 30); c.arc(w / 2, 30, w / 2 - 8, Math.PI, 0); c.lineTo(w - 8, h - 16); c.closePath();
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#1c2558"); sky.addColorStop(1, "#4b6fa3");
  c.fillStyle = sky; c.fill();
  c.restore();
  c.fillStyle = "rgba(255,255,255,0.85)";
  for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(14 + R() * (w - 28), 18 + R() * (h - 50), 0.6 + R() * 0.9, 0, Math.PI * 2); c.fill(); }
  if (R() < 0.45) { c.fillStyle = "#f6f0c8"; c.beginPath(); c.arc(w * 0.62, 30, 7, 0, Math.PI * 2); c.fill(); c.fillStyle = "#2a3870"; c.beginPath(); c.arc(w * 0.62 + 4, 28, 6, 0, Math.PI * 2); c.fill(); }
  // panes
  c.strokeStyle = frame; c.lineWidth = 4;
  c.beginPath(); c.moveTo(w / 2, 10); c.lineTo(w / 2, h - 14); c.moveTo(10, 46); c.lineTo(w - 10, 46); c.moveTo(10, 68); c.lineTo(w - 10, 68); c.stroke();
  c.fillStyle = "rgba(255,255,255,0.12)"; c.beginPath(); c.moveTo(14, 60); c.lineTo(26, 30); c.lineTo(30, 30); c.lineTo(18, 60); c.fill();
  rr(c, 2, h - 14, w - 4, 9, 2); ink(c, shade(frame, 0.15), 2.5);
}

const TOYS = ["rocket", "ball", "top", "duck", "car", "boat", "bear", "kite"] as const;
function drawPoster(c: Ctx, w: number, h: number, z: Zone, R: () => number) {
  c.save();
  c.translate(w / 2, h / 2); c.rotate((R() - 0.5) * 0.12); c.translate(-w / 2, -h / 2);
  rr(c, 6, 4, w - 12, h - 8, 3); ink(c, "#efe4c8", 2.5);
  const bg = z.poster[Math.floor(R() * z.poster.length)];
  rr(c, 11, 9, w - 22, h - 26, 2); c.fillStyle = bg; c.fill();
  // stripes on the poster background
  c.save(); rr(c, 11, 9, w - 22, h - 26, 2); c.clip();
  c.fillStyle = "rgba(255,255,255,0.15)";
  for (let i = -2; i < 6; i++) { c.beginPath(); c.moveTo(11 + i * 14, 9); c.lineTo(19 + i * 14, 9); c.lineTo(i * 14 - 5, h); c.lineTo(i * 14 - 13, h); c.fill(); }
  c.restore();
  toy(c, TOYS[Math.floor(R() * TOYS.length)], w / 2, (h - 16) / 2 + 6, 13);
  // two lines of "writing" under the picture
  c.fillStyle = "rgba(42,27,56,0.45)"; c.fillRect(16, h - 15, w - 32, 2.5); c.fillRect(20, h - 10.5, w - 40, 2);
  // tape
  c.fillStyle = "rgba(255,250,230,0.7)";
  c.save(); c.translate(w / 2, 5); c.rotate(-0.08); c.fillRect(-8, -3, 16, 7); c.restore();
  c.restore();
}

/** Small toy pictures for posters and shelves (our own simple drawings). */
export function toy(c: Ctx, kind: (typeof TOYS)[number], x: number, y: number, s: number) {
  c.save(); c.translate(x, y); c.lineWidth = 2;
  const lw = Math.max(1.5, s / 7);
  const o = (fill: string) => ink(c, fill, lw);
  if (kind === "rocket") {
    c.beginPath(); c.moveTo(0, -s); c.quadraticCurveTo(s * 0.55, -s * 0.4, s * 0.38, s * 0.55); c.lineTo(-s * 0.38, s * 0.55); c.quadraticCurveTo(-s * 0.55, -s * 0.4, 0, -s); o("#f4f1ea");
    c.beginPath(); c.moveTo(-s * 0.38, s * 0.2); c.lineTo(-s * 0.75, s * 0.8); c.lineTo(-s * 0.3, s * 0.6); o("#e8574a");
    c.beginPath(); c.moveTo(s * 0.38, s * 0.2); c.lineTo(s * 0.75, s * 0.8); c.lineTo(s * 0.3, s * 0.6); o("#e8574a");
    c.beginPath(); c.arc(0, -s * 0.2, s * 0.2, 0, Math.PI * 2); o("#6fc3ff");
  } else if (kind === "ball") {
    c.beginPath(); c.arc(0, 0, s * 0.8, 0, Math.PI * 2); o("#f4f1ea");
    c.save(); c.beginPath(); c.arc(0, 0, s * 0.8, 0, Math.PI * 2); c.clip();
    c.fillStyle = "#e8574a"; c.fillRect(-s, -s * 0.25, s * 2, s * 0.5);
    c.fillStyle = "#4a8fe8"; c.fillRect(-s * 0.25, -s, s * 0.5, s * 2);
    c.restore();
    c.beginPath(); c.arc(0, 0, s * 0.8, 0, Math.PI * 2); c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
  } else if (kind === "top") {
    c.beginPath(); c.moveTo(-s * 0.85, -s * 0.15); c.quadraticCurveTo(0, -s * 0.75, s * 0.85, -s * 0.15); c.lineTo(0, s * 0.9); c.closePath(); o("#f2c94c");
    c.fillStyle = "#e8574a"; c.fillRect(-s * 0.55, -s * 0.2, s * 1.1, s * 0.18);
    c.beginPath(); c.rect(-s * 0.1, -s * 0.95, s * 0.2, s * 0.5); o("#8d6e63");
  } else if (kind === "duck") {
    c.beginPath(); c.ellipse(0, s * 0.25, s * 0.8, s * 0.5, 0, 0, Math.PI * 2); o("#f7d74a");
    c.beginPath(); c.arc(s * 0.35, -s * 0.35, s * 0.38, 0, Math.PI * 2); o("#f7d74a");
    c.beginPath(); c.moveTo(s * 0.7, -s * 0.38); c.lineTo(s, -s * 0.25); c.lineTo(s * 0.7, -s * 0.15); o("#f08a3c");
    c.fillStyle = INK; c.beginPath(); c.arc(s * 0.42, -s * 0.42, s * 0.07 + 0.5, 0, Math.PI * 2); c.fill();
  } else if (kind === "car") {
    rr(c, -s * 0.9, -s * 0.1, s * 1.8, s * 0.55, s * 0.15); o("#4a8fe8");
    rr(c, -s * 0.5, -s * 0.5, s * 0.95, s * 0.45, s * 0.15); o("#4a8fe8");
    c.fillStyle = "#cfe9ff"; c.fillRect(-s * 0.35, -s * 0.38, s * 0.3, s * 0.25); c.fillRect(0.05 * s, -s * 0.38, s * 0.28, s * 0.25);
    for (const wx of [-s * 0.5, s * 0.5]) { c.beginPath(); c.arc(wx, s * 0.5, s * 0.22, 0, Math.PI * 2); o("#3a3550"); }
  } else if (kind === "boat") {
    c.beginPath(); c.moveTo(-s * 0.9, s * 0.2); c.lineTo(s * 0.9, s * 0.2); c.lineTo(s * 0.6, s * 0.7); c.lineTo(-s * 0.6, s * 0.7); c.closePath(); o("#e8574a");
    c.beginPath(); c.moveTo(0, -s * 0.9); c.lineTo(s * 0.7, s * 0.1); c.lineTo(0, s * 0.1); c.closePath(); o("#f4f1ea");
    c.beginPath(); c.moveTo(-s * 0.08, -s * 0.7); c.lineTo(-s * 0.6, s * 0.1); c.lineTo(-s * 0.08, s * 0.1); c.closePath(); o("#6fc3ff");
  } else if (kind === "bear") {
    for (const ex of [-s * 0.5, s * 0.5]) { c.beginPath(); c.arc(ex, -s * 0.5, s * 0.25, 0, Math.PI * 2); o("#b97a4a"); }
    c.beginPath(); c.arc(0, 0, s * 0.65, 0, Math.PI * 2); o("#b97a4a");
    c.beginPath(); c.ellipse(0, s * 0.2, s * 0.3, s * 0.22, 0, 0, Math.PI * 2); o("#e8c49a");
    c.fillStyle = INK; for (const ex of [-s * 0.25, s * 0.25]) { c.beginPath(); c.arc(ex, -s * 0.1, s * 0.08 + 0.4, 0, Math.PI * 2); c.fill(); }
    c.beginPath(); c.arc(0, s * 0.12, s * 0.08 + 0.4, 0, Math.PI * 2); c.fill();
  } else {
    c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.65, 0); c.lineTo(0, s * 0.7); c.lineTo(-s * 0.65, 0); c.closePath(); o("#8f7ae8");
    c.strokeStyle = INK; c.lineWidth = lw * 0.7; c.beginPath(); c.moveTo(0, -s); c.lineTo(0, s * 0.7); c.moveTo(-s * 0.65, 0); c.lineTo(s * 0.65, 0); c.stroke();
    c.beginPath(); c.moveTo(0, s * 0.7); c.quadraticCurveTo(s * 0.3, s, -s * 0.1, s * 1.2); c.stroke();
  }
  c.restore();
}

function drawToyShelf(c: Ctx, w: number, h: number, _z: Zone, R: () => number) {
  for (const sy of [h / 2 - 2, h - 8]) {
    // things on the shelf
    let x = 8;
    while (x < w - 14) {
      const kind = R();
      if (kind < 0.5) { const bw = 12 + R() * 10, bh = 10 + R() * 10; rr(c, x, sy - bh, bw, bh, 1.5); ink(c, ["#e8574a", "#4a8fe8", "#f2c94c", "#7fd08c"][Math.floor(R() * 4)], 2); c.fillStyle = "rgba(255,255,255,0.5)"; c.fillRect(x + 2, sy - bh + 3, bw - 4, 2); x += bw + 3; }
      else if (kind < 0.75) { c.beginPath(); c.arc(x + 6, sy - 6, 6, 0, Math.PI * 2); ink(c, ["#e86f9a", "#55c7c0"][Math.floor(R() * 2)], 2); x += 15; }
      else { toy(c, TOYS[Math.floor(R() * TOYS.length)], x + 8, sy - 8, 7); x += 18; }
    }
    rr(c, 2, sy, w - 4, 6, 2); ink(c, "#8d6a4a", 2.5);
  }
}

function drawVent(c: Ctx, w: number, h: number) {
  rr(c, 4, 3, w - 8, h - 6, 4); ink(c, "#69708e", 2.5);
  c.strokeStyle = "#2c2d44"; c.lineWidth = 2.5;
  for (let x = 13; x < w - 10; x += 7) { c.beginPath(); c.moveTo(x, 8); c.lineTo(x, h - 8); c.stroke(); }
  c.fillStyle = INK; for (const [sx, sy] of [[8, 7], [w - 8, 7], [8, h - 7], [w - 8, h - 7]]) { c.beginPath(); c.arc(sx, sy, 1.3, 0, Math.PI * 2); c.fill(); }
}

function drawClock(c: Ctx, w: number, h: number, _z: Zone, R: () => number) {
  const cx = w / 2, cy = h / 2, r = 12;
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); ink(c, "#c0504d", 2.5);
  c.beginPath(); c.arc(cx, cy, r - 3.5, 0, Math.PI * 2); c.fillStyle = "#f4efe2"; c.fill();
  c.fillStyle = INK;
  for (let i = 0; i < 12; i += 3) { const a = (i / 12) * Math.PI * 2; c.fillRect(cx + Math.cos(a) * 6.5 - 0.8, cy + Math.sin(a) * 6.5 - 0.8, 1.6, 1.6); }
  const ah = R() * Math.PI * 2, am = R() * Math.PI * 2;
  c.strokeStyle = INK; c.lineWidth = 2;
  c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(ah) * 4.5, cy + Math.sin(ah) * 4.5); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(am) * 7, cy + Math.sin(am) * 7); c.stroke();
}

function drawFuseBox(c: Ctx, w: number, h: number) {
  rr(c, 4, 6, w - 8, h - 14, 3); ink(c, "#6f7a8e", 2.5);
  c.strokeStyle = "rgba(42,27,56,0.6)"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(7, 16); c.lineTo(w - 7, 16); c.stroke();
  c.beginPath(); c.moveTo(w / 2, 22); c.lineTo(w / 2 + 6, 22); c.lineTo(w / 2 - 2, 34); c.lineTo(w / 2 + 2, 34); c.lineTo(w / 2 - 6, 46); c.lineTo(w / 2 - 1, 32); c.lineTo(w / 2 - 5, 32); c.closePath();
  ink(c, "#f2c94c", 1.5);
  c.strokeStyle = "rgba(12,6,24,0.75)"; c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2, h - 8); c.lineTo(w / 2, h); c.stroke();
}

function drawBgCrates(c: Ctx, w: number, h: number, _z: Zone, R: () => number) {
  const one = (x: number, y: number, s: number) => {
    rr(c, x, y, s, s, 2); ink(c, "#a8743f", 2.5);
    c.strokeStyle = "#7a4f28"; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x + 4, y + 4); c.lineTo(x + s - 4, y + s - 4); c.stroke();
    c.strokeRect(x + 4, y + 4, s - 8, s - 8);
  };
  const big = 30 + Math.floor(R() * 4);
  one(4, h - big, big);
  if (R() < 0.6) one(4 + big + 2, h - 24, 24);
  if (R() < 0.6) one(10, h - big - 22, 22);
}

function drawBin(c: Ctx, w: number, h: number, _z: Zone, R: () => number) {
  // toy parts sticking out of a bin
  c.beginPath(); c.arc(w / 2 - 5, h - 18, 5, 0, Math.PI * 2); ink(c, "#e8574a", 2);
  rr(c, w / 2 + 1, h - 26, 6, 10, 1.5); ink(c, "#f2c94c", 2);
  c.beginPath(); c.moveTo(4, h - 17); c.lineTo(w - 4, h - 17); c.lineTo(w - 7, h - 1); c.lineTo(7, h - 1); c.closePath();
  ink(c, R() < 0.5 ? "#4a8fe8" : "#55b58a", 2.5);
  c.fillStyle = "rgba(255,255,255,0.3)"; c.fillRect(8, h - 14, 3, 10);
}

function drawSign(c: Ctx, w: number, h: number) {
  c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w - 4, h - 5); c.lineTo(4, h - 5); c.closePath(); ink(c, "#f2c94c", 2.5);
  c.fillStyle = INK; rr(c, w / 2 - 1.7, 11, 3.4, 9, 1.5); c.fill(); c.beginPath(); c.arc(w / 2, h - 9.5, 1.9, 0, Math.PI * 2); c.fill();
}

// ---------------------------------------------------------------- moving parts

/** Margin pattern: the same blocks, for the area around the level when the screen is wider or taller. */
export function paintBlockTile(z: Zone, k: number): HTMLCanvasElement {
  const [cv, c] = canvas(64, 64, k);
  const R = rng("margin");
  block(c, 0, 0, 64, z, R, false);
  block(c, -32, 32, 64, z, R, false); block(c, 32, 32, 64, z, R, false);
  return cv;
}

/** Rolling shutter gate (w × h px); hazard stripes on its lower edge. */
export function paintGate(w: number, h: number, k: number): HTMLCanvasElement {
  const [cv, c] = canvas(w, h, k);
  rr(c, 1.5, 1.5, w - 3, h - 3, 3); ink(c, "#8e98b8", 3);
  c.strokeStyle = "rgba(42,27,56,0.55)"; c.lineWidth = 1.5;
  for (let y = 10; y < h - 12; y += 8) { c.beginPath(); c.moveTo(5, y); c.lineTo(w - 5, y); c.stroke(); }
  c.fillStyle = "rgba(255,255,255,0.25)";
  for (let y = 6; y < h - 12; y += 8) c.fillRect(5, y, w - 10, 1.5);
  // stripes at the bottom
  c.save(); rr(c, 3, h - 12, w - 6, 9, 2); c.clip();
  c.fillStyle = "#f2c94c"; c.fillRect(0, h - 12, w, 10);
  c.fillStyle = INK;
  for (let x = -10; x < w; x += 10) { c.beginPath(); c.moveTo(x, h - 3); c.lineTo(x + 5, h - 3); c.lineTo(x + 10, h - 12); c.lineTo(x + 5, h - 12); c.fill(); }
  c.restore();
  c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.moveTo(2, h - 12); c.lineTo(w - 2, h - 12); c.stroke();
  return cv;
}

/** Cracked wall Rumble can kick down: the hall's blocks, cracked through. */
export function paintCracked(w: number, h: number, z: Zone, k: number, seed: string): HTMLCanvasElement {
  const [cv, c] = canvas(w, h, k);
  const R = rng(seed);
  for (let y = 0; y < h; y += TILE) block(c, 0, y, w, z, R, false);
  c.fillStyle = "rgba(42,27,56,0.16)"; c.fillRect(0, 0, w, h);
  // big crack through all blocks
  c.strokeStyle = INK; c.lineWidth = 3;
  c.beginPath();
  let x = w * 0.55, y = 2;
  c.moveTo(x, y);
  while (y < h - 4) { x = Phaser.Math.Clamp(x + (R() - 0.5) * 14, 6, w - 6); y += 6 + R() * 8; c.lineTo(x, y); }
  c.stroke();
  for (let i = 0; i < 3; i++) {
    const sy = 8 + R() * (h - 16), sx = w * 0.5;
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + (R() < 0.5 ? -1 : 1) * (6 + R() * 8), sy + 4 + R() * 6); c.stroke();
  }
  // chipped corners
  c.fillStyle = INK; c.beginPath(); c.moveTo(w - 3, 0); c.lineTo(w, 0); c.lineTo(w, 7); c.closePath(); c.fill();
  c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(1.5, 1.5, w - 3, h - 3);
  return cv;
}

/** Lift platform: steel top, hazard stripes on the front. */
export function paintLift(w: number, h: number, k: number): HTMLCanvasElement {
  const [cv, c] = canvas(w, h, k);
  rr(c, 1.5, 1.5, w - 3, h - 3, 3); ink(c, "#9aa6c4", 3);
  c.fillStyle = "rgba(255,255,255,0.45)"; c.fillRect(5, 4, w - 10, 2);
  c.save(); rr(c, 4, h - 9, w - 8, 6, 1.5); c.clip();
  c.fillStyle = "#f2c94c"; c.fillRect(0, h - 10, w, 8); c.fillStyle = INK;
  for (let x = -8; x < w; x += 10) { c.beginPath(); c.moveTo(x, h - 3); c.lineTo(x + 5, h - 3); c.lineTo(x + 10, h - 10); c.lineTo(x + 5, h - 10); c.fill(); }
  c.restore();
  return cv;
}

/** Floor button: light (blue) or heavy (orange, only Rumble or a big crate presses it). */
export const BUTTON = { baseW: 34, baseH: 12, capW: 24, heavyW: 28, capH: 12 };
export function paintButton(heavy: boolean, k: number): [HTMLCanvasElement, HTMLCanvasElement] {
  const [b, bc] = canvas(BUTTON.baseW, BUTTON.baseH, k);
  rr(bc, 1.5, 4, BUTTON.baseW - 3, BUTTON.baseH - 5.5, 3); ink(bc, "#5b6584", 2.5);
  bc.fillStyle = "rgba(255,255,255,0.3)"; bc.fillRect(4, 6, BUTTON.baseW - 8, 1.5);
  const cw = heavy ? BUTTON.heavyW : BUTTON.capW;
  const [capCv, cc] = canvas(cw, BUTTON.capH, k);
  rr(cc, 1.5, 1.5, cw - 3, BUTTON.capH - 2, 4.5); ink(cc, heavy ? "#ff8a3d" : "#4aa8ff", 2.5);
  cc.fillStyle = "rgba(255,255,255,0.55)"; cc.fillRect(6, 4, cw - 12, 2);
  if (heavy) { cc.fillStyle = INK; rr(cc, cw / 2 - 5, 6.5, 10, 3, 1); cc.fill(); }
  return [b, capCv];
}

/** The way out: a door open onto the night outside, with a green arrow sign above. */
export function paintExit(w: number, h: number, k: number): HTMLCanvasElement {
  const [cv, c] = canvas(w, h, k);
  const signH = 20, top = signH + 4;
  // sign
  rr(c, w / 2 - 22, 2, 44, signH - 4, 4); ink(c, "#2fbf6e", 2.5);
  c.fillStyle = "#ffffff";
  c.beginPath(); c.moveTo(w / 2 - 11, 8); c.lineTo(w / 2 + 2, 8); c.lineTo(w / 2 + 2, 4.5); c.lineTo(w / 2 + 12, 10); c.lineTo(w / 2 + 2, 15.5); c.lineTo(w / 2 + 2, 12); c.lineTo(w / 2 - 11, 12); c.closePath(); c.fill();
  c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(w / 2, signH - 2); c.lineTo(w / 2, top); c.stroke();
  // frame
  rr(c, 2, top, w - 4, h - top - 2, 5); ink(c, "#45507a", 3);
  // outside: night sky, moon, hills
  const ix = 9, iy = top + 7, iw = w - 18, ih = h - top - 9;
  c.save(); c.beginPath(); c.rect(ix, iy, iw, ih); c.clip();
  const sky = c.createLinearGradient(0, iy, 0, iy + ih);
  sky.addColorStop(0, "#22306e"); sky.addColorStop(1, "#5d86c4");
  c.fillStyle = sky; c.fillRect(ix, iy, iw, ih);
  c.fillStyle = "rgba(255,255,255,0.9)";
  for (const [sx, sy] of [[0.2, 0.18], [0.45, 0.1], [0.7, 0.3], [0.85, 0.14], [0.32, 0.4]]) { c.beginPath(); c.arc(ix + sx * iw, iy + sy * ih, 0.9, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = "#fff6c8"; c.beginPath(); c.arc(ix + iw * 0.72, iy + ih * 0.28, 6, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#2a4a3a"; c.beginPath(); c.moveTo(ix, iy + ih); c.quadraticCurveTo(ix + iw * 0.3, iy + ih * 0.5, ix + iw * 0.6, iy + ih * 0.8); c.quadraticCurveTo(ix + iw * 0.8, iy + ih * 0.6, ix + iw, iy + ih * 0.75); c.lineTo(ix + iw, iy + ih); c.fill();
  // open sliding doors on both sides
  c.fillStyle = "rgba(160,190,230,0.55)"; c.fillRect(ix, iy, iw * 0.16, ih); c.fillRect(ix + iw * 0.84, iy, iw * 0.16, ih);
  c.restore();
  c.strokeStyle = INK; c.lineWidth = 2;
  c.strokeRect(ix, iy, iw * 0.16, ih); c.strokeRect(ix + iw * 0.84, iy, iw * 0.16, ih);
  c.strokeStyle = INK; c.lineWidth = 2.5; c.strokeRect(ix, iy, iw, ih);
  // threshold
  rr(c, 0, h - 6, w, 6, 2); ink(c, "#6d7896", 2);
  return cv;
}
