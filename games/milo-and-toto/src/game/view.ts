// Draws a World on the 1600 × 900 canvas: the painted background, then everything that moves or changes.
// The pictures are the owner's sprites and animation sheets (src/art), plus the parts drawn in code by
// tools/make-svg-art.ts (button, switches, gate, coconut).
import { CELL, TOP, COLS, ROWS, LEVELS, type LevelDef } from "./level";
const LEVEL_NUMBER = (id: string) => LEVELS.findIndex((q) => q.id === id) + 1 || id;
import { BLOCK, SMASH_TIME, type World, type Hero } from "./sim";

export const W = 1600, H = 900;
const files = import.meta.glob("../art/*.png", { eager: true, import: "default" }) as Record<string, string>;
const URLS: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) URLS[path.replace(/^.*\/(.*)\.png$/, "$1")] = url;
type Art = Record<string, HTMLImageElement>;

export async function loadArt(progress: (p: number) => void): Promise<Art> {
  const keys = Object.keys(URLS);
  let n = 0;
  const imgs = await Promise.all(keys.map((k) => new Promise<HTMLImageElement>((ok, bad) => {
    const im = new Image();
    im.onload = () => { progress(++n / keys.length); ok(im); };
    im.onerror = () => bad(new Error(`art ${k} failed to load`));
    im.src = URLS[k];
  })));
  return Object.fromEntries(keys.map((k, i) => [k, imgs[i]]));
}

/** A one-shot sprite animation (dust puff, key burst) somewhere in the world. */
interface Fx { frames: string[]; x: number; y: number; scale: number; t: number; dur: number; anchor: "centre" | "bottom"; fade?: boolean }
interface Spark { x: number; y: number; vx: number; vy: number; t: number; c: string }

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const DUST = ["dust-1", "dust-2", "dust-3", "dust-4", "dust-5"];
// Sizes follow one block of 40 px: Milo is 2 blocks tall, Toto 1.5, Toto crawling 1 block.
const MILO_K = (2 * BLOCK) / 222, TOTO_K = (1.5 * BLOCK) / 216;   // sheet pixels → world pixels, one scale per hero
// where Milo's body centre is in each frame that has more than Milo in it (sheet pixels from the left)
const ANCHOR: Record<string, number> = {
  "milo-push-1": 83, "milo-push-2": 83,
  "milo-smash-1": 125, "milo-smash-2": 135, "milo-smash-3": 175, "milo-smash-4": 140,
  "milo-smash-5": 160, "milo-smash-6": 150, "milo-smash-7": 140, "milo-smash-8": 130,
  "milo-throw": 75,
};
// when both heroes reach the chest it bursts open; the card waits a moment so the gold can be seen
export const ENDING_TIME = 1.6;
const SCALE: Record<string, number> = {
  "milo-smash-1": (2 * BLOCK) / 383, "milo-smash-2": (2 * BLOCK) / 383, "milo-smash-3": (2 * BLOCK) / 383, "milo-smash-4": (2 * BLOCK) / 383,
  "milo-smash-5": (2 * BLOCK) / 383, "milo-smash-6": (2 * BLOCK) / 383, "milo-smash-7": (2 * BLOCK) / 383, "milo-smash-8": (2 * BLOCK) / 383,
  "toto-fly-1": 0.44, "toto-fly-2": 0.44, "toto-fly-3": 0.44,
  "toto-crawl-1": BLOCK / 150, "toto-crawl-2": BLOCK / 150, "toto-crawl-3": BLOCK / 150,   // on all fours: one block
};

// One hero standing on the other: the owner's five balance poses (steady, shift, centre, shift, reset), cut into the one
// on top ("stand") and the one below ("hold") so each stays where his hero is.
const DUO_TIMES = [0.5, 0.3, 0.3, 0.3, 0.3], DUO_LOOP = DUO_TIMES.reduce((p, q) => p + q);
const HOLD_K = [0.2 / 0.55, 0.238 / 0.55];                       // Milo, Toto: these sheets' pixels → world pixels
const HOLD_TOP = [[216, 216, 216, 214, 216], [124, 116, 123, 125, 123]];   // how high the upper hero's feet are over the floor, per pose (sheet pixels)
for (const i of [1, 2, 3, 4, 5]) for (const pose of ["stand", "hold"]) { SCALE[`milo-${pose}-${i}`] = HOLD_K[0]; SCALE[`toto-${pose}-${i}`] = HOLD_K[1]; }

export class View {
  private ctx: CanvasRenderingContext2D;
  private sparks: Spark[] = [];
  private fx: Fx[] = [];
  private gotStar: boolean[] = [];
  private gateWas: number[] = [];
  private slabWas: number[] = [];
  private brokeWas: number[] = [];
  private capSink: number[] = [];
  private pressedAt: number[] = [];  // time each button went down (for its glow)
  private leverA: number[] = [];
  private leverV: number[] = [];
  private landWas = [0, 0];
  private pushDust = 0;
  private duo: { top: 0 | 1; pose: number } | null = null;   // who stands on whom, and in which balance pose
  private duoT = 0;
  private coco: { x: number; y: number } | null = null;
  private cocoSpin = 0;
  private endT = 0;
  private gotKey: boolean[] = [];
  private terrain: { id: string; canvas: HTMLCanvasElement } | null = null;
  time = 0;
  constructor(private canvas: HTMLCanvasElement, private art: Art) {
    this.ctx = canvas.getContext("2d")!;
  }

  reset() {
    this.sparks = []; this.fx = []; this.gotStar = []; this.gateWas = []; this.slabWas = []; this.brokeWas = [];
    this.capSink = []; this.pressedAt = []; this.leverA = []; this.leverV = []; this.landWas = [0, 0]; this.pushDust = 0; this.coco = null; this.endT = 0; this.gotKey = []; this.duo = null; this.duoT = 0;
  }

  /** The level's stone, drawn once: the owner's brick tile in every solid block, moss along every top edge, then the ladders. */
  private terrainFor(l: LevelDef): HTMLCanvasElement {
    if (this.terrain?.id === l.id) return this.terrain.canvas;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, a = this.art;
    const solid = (col: number, row: number) => row >= 0 && row < ROWS && col >= 0 && col < COLS && "#=".includes(l.grid[row][col]);
    for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) {
      if (!solid(q, r)) continue;
      c.drawImage(a["wall-brick"], q * CELL - 1, TOP + r * CELL - 1, CELL + 2, CELL + 2);
      if (!solid(q, r - 1) || !solid(q - 1, r) || !solid(q + 1, r)) continue;
      if (r > 0 && solid(q, r - 1) && solid(q, r - 2)) { c.fillStyle = "rgba(40,24,10,0.10)"; c.fillRect(q * CELL, TOP + r * CELL, CELL, CELL); }   // deeper inside: a little darker
    }
    const mh = CELL * a["moss-top"].height / a["moss-top"].width;
    for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) {
      if (solid(q, r) && !solid(q, r - 1)) c.drawImage(a["moss-top"], q * CELL - 3, TOP + r * CELL - mh * 0.35, CELL + 6, mh);
    }
    for (const ld of l.ladders) {
      if (!ld.rope) {
        // the owner's wooden ladder: its top (caps and first rung) pokes above the ledge, then the middle piece (one rung) repeats
        // down to the floor, cut off there rather than squashed, so it keeps its shape at any height
        const top = a["ladder-top"], mid = a["ladder-mid"], lw = top.width / 3, x = ld.x - lw / 2, y0 = ld.top - 14;
        c.drawImage(top, x, y0, lw, top.height / 3);
        c.save(); c.beginPath(); c.rect(x - 2, y0, lw + 4, ld.bottom - y0); c.clip();
        for (let y = y0 + top.height / 3; y < ld.bottom; y += mid.height / 3 - 0.5) c.drawImage(mid, x, y, lw, mid.height / 3);
        c.restore();
        continue;
      }
      // a rope: a twisted brown line tied round the block it hangs from, with a knot at the end
      const y0 = ld.top - 4, y1 = ld.bottom - 10;
      c.lineCap = "round";
      c.strokeStyle = "#4a2e17"; c.lineWidth = 9; c.beginPath(); c.moveTo(ld.x, y0); c.lineTo(ld.x, y1); c.stroke();
      c.strokeStyle = "#c8955a"; c.lineWidth = 6; c.beginPath(); c.moveTo(ld.x, y0); c.lineTo(ld.x, y1); c.stroke();
      c.strokeStyle = "#8a5a2e"; c.lineWidth = 2;
      for (let y = y0 + 4; y < y1 - 2; y += 7) { c.beginPath(); c.moveTo(ld.x - 3, y); c.lineTo(ld.x + 3, y + 4); c.stroke(); }
      c.fillStyle = "#c8955a"; c.strokeStyle = "#4a2e17"; c.lineWidth = 2;
      c.beginPath(); c.ellipse(ld.x, y1 + 3, 7, 6, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(ld.x, ld.top + 6, 9, 5, 0, 0, Math.PI * 2); c.fill(); c.stroke();   // tied on
    }
    this.terrain = { id: l.id, canvas: cv };
    return cv;
  }

    this.capSink = []; this.pressedAt = []; this.leverA = []; this.leverV = []; this.landWas = [0, 0]; this.pushDust = 0; this.coco = null; this.endT = 0; this.gotKey = [];
  }

  /** The level's stone, drawn once: the owner's brick tile in every solid block, moss along every top edge, then the ladders. */
  private terrainFor(l: LevelDef): HTMLCanvasElement {
    if (this.terrain?.id === l.id) return this.terrain.canvas;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, a = this.art;
    const solid = (col: number, row: number) => row >= 0 && row < ROWS && col >= 0 && col < COLS && "#=".includes(l.grid[row][col]);
    for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) {
      if (!solid(q, r)) continue;
      c.drawImage(a["wall-brick"], q * CELL - 1, TOP + r * CELL - 1, CELL + 2, CELL + 2);
      if (!solid(q, r - 1) || !solid(q - 1, r) || !solid(q + 1, r)) continue;
      if (r > 0 && solid(q, r - 1) && solid(q, r - 2)) { c.fillStyle = "rgba(40,24,10,0.10)"; c.fillRect(q * CELL, TOP + r * CELL, CELL, CELL); }   // deeper inside: a little darker
    }
    const mh = CELL * a["moss-top"].height / a["moss-top"].width;
    for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) {
      if (solid(q, r) && !solid(q, r - 1)) c.drawImage(a["moss-top"], q * CELL - 3, TOP + r * CELL - mh * 0.35, CELL + 6, mh);
    }
    for (const ld of l.ladders) {
      if (!ld.rope) {
        // the owner's wooden ladder: its top (caps and first rung) pokes above the ledge, then the middle piece (one rung) repeats
        // down to the floor, cut off there rather than squashed, so it keeps its shape at any height
        const top = a["ladder-top"], mid = a["ladder-mid"], lw = top.width / 3, x = ld.x - lw / 2, y0 = ld.top - 14;
        c.drawImage(top, x, y0, lw, top.height / 3);
        c.save(); c.beginPath(); c.rect(x - 2, y0, lw + 4, ld.bottom - y0); c.clip();
        for (let y = y0 + top.height / 3; y < ld.bottom; y += mid.height / 3 - 0.5) c.drawImage(mid, x, y, lw, mid.height / 3);
        c.restore();
        continue;
      }
      // a rope: a twisted brown line tied round the block it hangs from, with a knot at the end
      const y0 = ld.top - 4, y1 = ld.bottom - 10;
      c.lineCap = "round";
      c.strokeStyle = "#4a2e17"; c.lineWidth = 9; c.beginPath(); c.moveTo(ld.x, y0); c.lineTo(ld.x, y1); c.stroke();
      c.strokeStyle = "#c8955a"; c.lineWidth = 6; c.beginPath(); c.moveTo(ld.x, y0); c.lineTo(ld.x, y1); c.stroke();
      c.strokeStyle = "#8a5a2e"; c.lineWidth = 2;
      for (let y = y0 + 4; y < y1 - 2; y += 7) { c.beginPath(); c.moveTo(ld.x - 3, y); c.lineTo(ld.x + 3, y + 4); c.stroke(); }
      c.fillStyle = "#c8955a"; c.strokeStyle = "#4a2e17"; c.lineWidth = 2;
      c.beginPath(); c.ellipse(ld.x, y1 + 3, 7, 6, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(ld.x, ld.top + 6, 9, 5, 0, 0, Math.PI * 2); c.fill(); c.stroke();   // tied on
    }
    this.terrain = { id: l.id, canvas: cv };
    return cv;
  }

  /** Draws `name` scaled by `scale`, centred on x, with y its centre or its bottom. */
  private sprite(name: string, x: number, y: number, scale: number, anchor: "centre" | "bottom" = "centre", alpha = 1) {
    const im = this.art[name], w = im.width * scale, h = im.height * scale, c = this.ctx;
    if (alpha < 1) { c.save(); c.globalAlpha = alpha; }
    c.drawImage(im, x - w / 2, anchor === "centre" ? y - h / 2 : y - h, w, h);
    if (alpha < 1) c.restore();
  }

  /** Draws a code-drawn part (rendered at 3x) with its top-left at x, y in world pixels; pad is its clear border. */
  private part(name: string, x: number, y: number, pad = 2) {
    const im = this.art[name];
    this.ctx.drawImage(im, x - pad, y - pad, im.width / 3, im.height / 3);
  }

  private burst(x: number, y: number, c: string, n = 14) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, v = 90 + (i % 3) * 40;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0.6, c });
    }
  }
  private puff(x: number, y: number, size = 70) { this.fx.push({ frames: DUST, x, y, scale: size / 246, t: 0, dur: 0.42, anchor: "bottom" }); }

  draw(w: World, dt: number, reduceMotion: boolean) {
    this.time += dt;
    const c = this.ctx, a = this.art, s = w.s, l = w.level, t = this.time;
    const bob = reduceMotion ? 0 : Math.sin(t * 3) * 4;
    c.clearRect(0, 0, W, H);
    c.drawImage(a[`bg-ch${l.chapter}`] ?? a["bg-ch1"], 0, 0, W, H);
    c.drawImage(this.terrainFor(l), 0, 0);

    // ---- plain stone walls (the owner's brick tile) ----
    for (const r of l.walls) this.tiles(r);

    // ---- stone slabs sliding out of their housings ----
    l.slabs.forEach((sl, i) => {
      const T = s.slabT[i], pl = sl.rect, hs = sl.housing;
      if (T === 1 && (this.slabWas[i] ?? 0) < 1) this.puff(pl.x + pl.w / 2 - sl.side * pl.w * 0.3, pl.y + 14, 64);
      this.slabWas[i] = T;
      if (T > 0) {
        const edge = sl.side > 0 ? hs.x + hs.w : hs.x;
        const sw = pl.w + 8, sh = sw * 117 / 268;
        const hiddenX = sl.side > 0 ? edge - sw : edge;           // slab tucked inside the housing
        const x = hiddenX + (pl.x - 4 - hiddenX) * easeOut(T);
        const shake = !reduceMotion && T < 1 ? Math.sin(t * 60) * 0.8 : 0;
        c.save(); c.beginPath();
        if (sl.side > 0) c.rect(edge, 0, W, H); else c.rect(0, 0, edge, H);   // it comes out of the block, not through it
        c.clip();
        c.drawImage(a.slab, x, pl.y - 3 + shake, sw, sh);
        c.restore();
      }
      c.drawImage(a.housing, hs.x - 2, hs.y - 2, hs.w + 4, (hs.w + 4) * 202 / 222);
    });

    // ---- cracked walls: two cracked blocks; Milo's hammer crumbles them ----
    l.cracked.forEach((r, i) => {
      const b = s.broken[i];
      if (b >= 0 && (this.brokeWas[i] ?? -1) < 0) {
        this.puff(r.x + r.w / 2, r.y + r.h + 2, 110); this.puff(r.x + r.w / 2, r.y + r.h * 0.5, 90);
        this.burst(r.x + r.w / 2, r.y + r.h / 2, "#c89a5c", 20);
      }
      this.brokeWas[i] = b;
      if (b > 0.5) return;
      const frame = b < 0 ? "wall-crack-1" : b < 0.07 ? "wall-crack-2" : b < 0.2 ? "wall-crack-3" : "wall-crack-4";
      const alpha = b < 0.2 ? 1 : 1 - (b - 0.2) / 0.3;
      const rows = Math.round(r.h / r.w), bh = r.h / rows, k = r.w / 314;   // one picture per block
      for (let j = 0; j < rows; j++) {
        c.save(); c.globalAlpha = alpha;
        c.drawImage(a[frame], r.x - 14 * k, r.y + j * bh - 16 * k + (b > 0 ? j * 3 * Math.min(1, b * 6) : 0), 340 * k, 350 * k * (bh / (317 * k)));
        c.restore();
      }
    });

    // ---- buttons (drawn in code, tools/make-svg-art.ts): the cap sinks into its socket and turns green ----
    l.buttons.forEach((b, i) => {
      const cx = b.x + b.w / 2, sy = b.y + b.h + 1 - 12;   // socket centre: 12 px above the floor
      const on = s.pressed[i];
      this.capSink[i] = (this.capSink[i] ?? 0) + ((on ? 7 : 0) - (this.capSink[i] ?? 0)) * Math.min(1, dt * 22);
      if (on && (this.pressedAt[i] ?? -1) < 0) this.pressedAt[i] = t;
      if (!on) this.pressedAt[i] = -1;
      if (on) {                                                 // green light round the base while held
        const e = t - this.pressedAt[i], glow = Math.min(1, e / 0.25) * (reduceMotion ? 0.8 : 0.7 + 0.3 * Math.sin(t * 5));
        const g = c.createRadialGradient(cx, sy + 8, 4, cx, sy + 8, 46);
        g.addColorStop(0, `rgba(140,255,110,${0.55 * glow})`); g.addColorStop(1, "rgba(140,255,110,0)");
        c.fillStyle = g; c.fillRect(cx - 50, sy - 30, 100, 50);
        if (e < 0.35 && !reduceMotion) {                         // one ring going out as it clicks down
          c.save(); c.strokeStyle = `rgba(200,255,150,${1 - e / 0.35})`; c.lineWidth = 3;
          c.beginPath(); c.ellipse(cx, sy, 20 + e * 90, 6 + e * 26, 0, 0, Math.PI * 2); c.stroke(); c.restore();
        }
      }
      this.part("sw-button-base", cx - 28, sy - 9);
      this.part(this.capSink[i] > 4 ? "sw-button-cap-on" : "sw-button-cap", cx - 17, sy + 1 + this.capSink[i] - 16);
      this.part("sw-button-lip", cx - 28, sy - 9);
    });

    // ---- gates (drawn in code): slide up into their frame while their control is on ----
    l.gates.forEach((g, i) => {
      const d = g.rect, T = s.gateT[i], was = this.gateWas[i] ?? 0;
      if (T > 0 && was === 0) { this.puff(d.x + 18, d.y + d.h + 2, 60); this.puff(d.x + d.w - 18, d.y + d.h + 2, 60); }
      if (T >= 1 && was < 1) this.puff(d.x + d.w / 2, d.y + 18, 90);      // thud as it tucks into the lintel
      if (T === 0 && was > 0) this.puff(d.x + d.w / 2, d.y + d.h + 2, 110); // and as it lands again
      this.gateWas[i] = T;
      const shake = !reduceMotion && T > 0 && T < 1 ? Math.sin(t * 55) * 0.9 : 0;
      if (g.trap) {
        // a trapdoor: the owner's plank, one per two blocks; each plank is two halves hinged at its ends that swing down
        const im = a.trapdoor, pw = 2 * CELL, ph = pw * im.height / im.width, ang = easeInOut(T) * Math.PI * 0.47;
        for (let x0 = d.x; x0 < d.x + d.w; x0 += pw) for (const side of [0, 1]) {
          c.save(); c.translate(side ? x0 + pw : x0, d.y - 2); c.rotate(side ? -ang : ang);
          c.drawImage(im, side * im.width / 2, 0, im.width / 2, im.height, side ? -pw / 2 : 0, 0, pw / 2, ph);
          c.restore();
        }
        return;
      }
      const sfx = d.w < 60 ? "-narrow" : "";   // each doorway size has its own art, drawn at that size (never stretched)
      c.save(); c.translate(d.x, d.y);
      if (T < 1) {
        c.save(); c.beginPath(); c.rect(0, 0, d.w, d.h); c.clip();
        this.part("gate-panel" + sfx, shake, -easeInOut(T) * (d.h - 2), 0);
        c.restore();
      }
      this.part("gate-frame" + sfx, -8, -16);
      c.restore();
    });

    // ---- moving stones: the owner's floating stone, stretched to the platform's width ----
    l.movers.forEach((_, i) => {
      const r = w.moverRect(i), im = a.mover, iw = r.w + 8, ih = iw * im.height / im.width;
      c.drawImage(im, r.x - 4, r.y - 4, iw, Math.min(ih, 56));
    });

    // ---- switches (drawn in code): the arm swings over with a little bounce on every flip ----
    l.switches.forEach((sw, i) => {
      const r = sw.rect, target = s.switchOn[i] ? 0.56 : -0.56;
      if (this.leverA[i] === undefined) { this.leverA[i] = target; this.leverV[i] = 0; }
      if (reduceMotion) { this.leverA[i] = target; this.leverV[i] = 0; }
      else { this.leverV[i] += ((target - this.leverA[i]) * 520 - this.leverV[i] * 26) * dt; this.leverA[i] += this.leverV[i] * dt; }
      if (sw.mount) c.drawImage(a.bracket, sw.mount.x - 2, sw.mount.y - (sw.hang ? 2 : 4), sw.mount.w + 4, sw.mount.h + 6);
      const floor = sw.hang ? r.y : r.y + r.h;
      c.save();
      c.translate(r.x + r.w / 2, floor);
      if (sw.hang) c.scale(1, -1);                          // hanging under its bracket
      c.save(); c.translate(0, -10); c.rotate(this.leverA[i]); this.part("sw-lever-arm", -10, -45); c.restore();
      this.part("sw-lever-base", -24, -21);
      c.restore();
    });

    // ---- stars ----
    l.stars.forEach((sp, i) => {
      if (!s.stars[i]) { const sw = 36 + (reduceMotion ? 0 : Math.sin(t * 4 + i) * 2); c.drawImage(a.star, sp.x - sw / 2, sp.y - sw * 0.48 + bob * 0.6, sw, sw * 162 / 170); }
      else if (!this.gotStar[i]) { this.gotStar[i] = true; this.burst(sp.x, sp.y, "#fff3a0", 18); }
    });

    // ---- keys: the owner's key pictures (one plain key, or a green and an orange one for a two-lock chest) ----
    l.keys.forEach((kp, i) => {
      if (!s.keys[i]) {
        const name = l.keys.length === 1 ? "key" : i === 0 ? "key-green" : "key-orange", im = a[name];
        const kw = 46, kh = kw * im.height / im.width, tilt = reduceMotion ? 0 : Math.sin(t * 2.4 + i) * 0.12;
        const g = c.createRadialGradient(kp.x, kp.y + bob * 0.6, 2, kp.x, kp.y + bob * 0.6, 34);
        g.addColorStop(0, "rgba(255,236,150,0.45)"); g.addColorStop(1, "rgba(255,236,150,0)");
        c.fillStyle = g; c.fillRect(kp.x - 36, kp.y - 36 + bob * 0.6, 72, 72);
        c.save(); c.translate(kp.x, kp.y + bob * 0.6); c.rotate(tilt); c.drawImage(im, -kw / 2, -kh / 2, kw, kh); c.restore();
      } else if (!this.gotKey[i]) { this.gotKey[i] = true; this.burst(kp.x, kp.y, "#ffd75a", 22); this.burst(kp.x, kp.y, "#fff3a0", 10); }
    });

    // ---- the treasure chest; when both heroes reach it, the owner's ending plays in their place ----
    const won = s.status === "won";
    this.chest(w, dt, won, reduceMotion);

    // ---- stone and heroes: while Milo pushes, the stone goes in front of his hands ----
    const milo = s.heroes[0];
    if (!milo.pushing) this.stone(w, dt);
    this.balance(w, dt, won, reduceMotion);
    for (const h of this.duo?.top === 0 ? [s.heroes[1], s.heroes[0]] : s.heroes) {   // the one on top is drawn last: his feet are in front
      if (h.landT > this.landWas[h.who] + 0.01) this.puff(h.x + h.w / 2, h.y + h.h + 3, h.who === 0 ? 74 : 54);
      this.landWas[h.who] = h.landT;
      this.hero(h, w, won);
    }
    if (milo.pushing) this.stone(w, dt);

    // ---- Toto's coconut ----
    if (s.coco) {
      this.cocoSpin += dt * 14;
      c.save(); c.translate(s.coco.x, s.coco.y); c.rotate(this.cocoSpin); this.part("coconut", -11, -11); c.restore();
      this.coco = { x: s.coco.x, y: s.coco.y };
    } else if (this.coco) {
      this.burst(this.coco.x, this.coco.y, "#7a4a22", 10); this.burst(this.coco.x, this.coco.y, "#fff6e0", 6);
      this.coco = null;
    }

    // ---- effects ----
    for (const f of this.fx) {
      f.t += dt;
      const k = Math.min(0.999, f.t / f.dur), name = f.frames[Math.floor(k * f.frames.length)];
      this.sprite(name, f.x, f.y, f.scale, f.anchor, f.fade ? 1 - k : 1);
    }
    this.fx = this.fx.filter((f) => f.t < f.dur);
    for (const sp of this.sparks) {
      sp.t -= dt; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vy += 300 * dt;
      c.globalAlpha = Math.max(0, sp.t / 0.6); c.fillStyle = sp.c;
      c.beginPath(); c.arc(sp.x, sp.y, 3.5, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
    this.sparks = this.sparks.filter((sp) => sp.t > 0);
    this.hud(w);
  }

  /** The owner's treasure chest: closed (one padlock) until both heroes reach it, then it pops open, glowing with gold. */
  private chest(w: World, dt: number, won: boolean, reduceMotion: boolean) {
    const c = this.ctx, ch = w.level.chest, cx = ch.x + ch.w / 2, floor = ch.y + ch.h + 2;
    const k = (ch.w + 8) / 260;                                  // both pictures are cut to the same scale (closed one 260 px wide)
    const two = w.level.keys.length > 1;                         // two keys: the double-lock chest
    if (!won) { const im = this.art[two ? "chest2" : "chest"]; c.drawImage(im, cx - im.width * k / 2, floor - im.height * k, im.width * k, im.height * k); return; }
    const first = this.endT === 0;
    this.endT += dt;
    if (first) {
      this.burst(cx, ch.y + 10, "#ffd75a", 26); this.burst(cx, ch.y + 4, "#fff3a0", 14);
    }
    const e = this.endT, pop = reduceMotion ? 1 : e < 0.12 ? 1.12 - e : 1 + Math.max(0, 0.06 * Math.sin(e * 18) * Math.exp(-e * 5));
    const glow = Math.min(1, e / 0.2) * (reduceMotion ? 0.8 : 0.75 + 0.25 * Math.sin(e * 6));
    const g = c.createRadialGradient(cx, ch.y + 8, 6, cx, ch.y + 8, 110);
    g.addColorStop(0, `rgba(255,226,120,${0.6 * glow})`); g.addColorStop(1, "rgba(255,226,120,0)");
    c.fillStyle = g; c.fillRect(cx - 120, ch.y - 110, 240, 230);
    const im = this.art[two ? "chest2-open" : "chest-open"], iw = im.width * k * pop, ih = im.height * k * pop;
    c.drawImage(im, cx - iw / 2, floor - ih, iw, ih);
    if (!reduceMotion && Math.floor(e * 5) !== Math.floor((e - dt) * 5)) this.burst(cx + Math.sin(e * 7) * 18, ch.y - 4, "#fff3a0", 4);   // a few rising sparkles
  }

  /** A wall filled with the owner's brick tile, in near-square tiles. */
  private tiles(r: { x: number; y: number; w: number; h: number }) {
    const cols = Math.max(1, Math.round(r.w / BLOCK)), rows = Math.max(1, Math.round(r.h / BLOCK));
    const tw = r.w / cols, th = r.h / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) this.ctx.drawImage(this.art["wall-brick"], r.x + i * tw - 1, r.y + j * th - 1, tw + 2, th + 2);
  }

  private stone(w: World, dt: number) {
    const c = this.ctx;
    for (const st of w.s.stones) c.drawImage(this.art.stone, st.x - 3, st.y + st.h - (st.w + 6) * 203 / 210 + 2, st.w + 6, (st.w + 6) * 203 / 210);
    // dust where a hero is pushing a cube
    const push = w.s.heroes.map((h) => ({ h, st: h.pushing ? w.s.stones.find((q) => Math.abs(h.face > 0 ? q.x - h.x - h.w : h.x - q.x - q.w) < 2 && h.y < q.y + q.h && h.y + h.h > q.y) : undefined })).find((q) => q.st);
    const on = w.s.heroes.find((h) => h.pushing && w.cubeUnder(h) >= 0);   // sliding a cube out from under his feet
    if (push?.st) { const { h, st } = push; this.pushDust -= dt; if (this.pushDust <= 0) { this.pushDust = 0.22; this.puff(h.face > 0 ? st.x + 4 : st.x + st.w - 4, st.y + st.h + 2, 40); } }
    else if (on) { const st = w.s.stones[w.cubeUnder(on)]; this.pushDust -= dt; if (this.pushDust <= 0) { this.pushDust = 0.22; this.puff(on.face > 0 ? st.x + st.w - 4 : st.x + 4, st.y + st.h + 2, 40); } }
    else this.pushDust = 0;
  }

  /** Are both heroes standing still, one on the other's head? Only then do the balance poses play. */
  private balance(w: World, dt: number, won: boolean, reduceMotion: boolean) {
    const still = (h: Hero) => h.grounded && h.vx === 0 && h.climb < 0 && !h.crawl && !h.pushing && !h.fly && !h.act;
    const on = (a: Hero, b: Hero) => Math.abs(a.y + a.h - b.y) < 1.5 && a.x < b.x + b.w && a.x + a.w > b.x;
    const [m, t] = w.s.heroes, ok = !won && !w.s.toss && still(m) && still(t);
    const top = ok && on(t, m) ? 1 : ok && on(m, t) ? 0 : null;
    if (top === null) { this.duo = null; this.duoT = 0; return; }
    let k = reduceMotion ? 0 : this.duoT % DUO_LOOP, pose = 0;
    while (pose < 4 && k >= DUO_TIMES[pose]) k -= DUO_TIMES[pose++];
    this.duo = { top, pose }; this.duoT += dt;
  }

  /** Picks the hero's animation frame from what the game says he is doing. */
  private frame(h: Hero, w: World, won: boolean): string {
    const p = h.who === 0 ? "milo" : "toto", t = this.time, s = w.s;
    if (won) return `${p}-cheer`;
    if (this.duo) return `${p}-${h.who === this.duo.top ? "stand" : "hold"}-${this.duo.pose + 1}`;
    if (h.climb >= 0) return `${p}-climb-${1 + (Math.floor(h.walkT * 4) % 16)}`;   // back view, hand over hand: one frame per 10 px climbed
    if (h.who === 0) {
      if (h.act === "smash") return `milo-smash-${1 + Math.min(7, Math.floor((h.actT / SMASH_TIME) * 8))}`;
      if (h.act === "throw") return "milo-throw";
    } else {
      if (h.act === "coco" && h.actT < 0.25) return "toto-cheer";
      if (h.fly || s.toss) return `toto-fly-${1 + (Math.floor(t * 10) % 3)}`;
      if (h.crawl) return h.vx !== 0 ? `toto-crawl-${1 + (Math.floor(h.walkT * 2.5) % 3)}` : "toto-crawl-1";
    }
    if (!h.grounded) return `${p}-jump`;
    if (h.landT > 0) return `${p}-land`;
    if (h.pushing) return h.who === 0 ? `milo-push-${1 + (Math.floor(t * 4) % 2)}` : `toto-run-${1 + (Math.floor(t * 6) % 4)}`;   // Toto pushing: short steps
    if (h.vx !== 0) return `${p}-${h.who === 0 ? "walk" : "run"}-${1 + (Math.floor(h.walkT * 2) % 4)}`;
    const k = (t + h.who * 1.3) % 3.2;                    // idle: a blink now and then
    return `${p}-idle-${k < 2.5 ? 1 : k < 2.65 ? 3 : k < 2.95 ? 2 : 4}`;
  }

  private hero(h: Hero, w: World, won: boolean) {
    const c = this.ctx, name = this.frame(h, w, won), img = this.art[name];
    const k = SCALE[name] ?? (h.who === 0 ? MILO_K : TOTO_K);
    const anchorX = ANCHOR[name] ?? img.width / 2;
    const back = h.climb >= 0;                            // the climb frames show the hero's back: never mirrored
    const fly = name.startsWith("toto-fly");
    let feet = h.y + h.h + 2;
    if (this.duo?.top === h.who) {                        // on the other's head: his feet follow it down and up
      const b = w.s.heroes[1 - h.who];
      feet = b.y + b.h + 2 - HOLD_TOP[b.who][this.duo.pose] * HOLD_K[b.who];
    }
    c.save();
    c.translate(h.x + h.w / 2, fly ? h.y + h.h / 2 + img.height * k / 2 : feet);
    c.save();
    c.translate(h.x + h.w / 2, fly ? h.y + h.h / 2 + img.height * k / 2 : h.y + h.h + 2);
    c.scale(k * (back ? 1 : h.face), k);
    c.drawImage(img, -anchorX, -img.height);
    c.restore();
  }

  private hud(w: World) {
    const c = this.ctx, a = this.art;
    c.save();
    // the level's number and name, always on screen
    const l = w.level, n = LEVEL_NUMBER(l.id);
    c.textBaseline = "top"; c.lineJoin = "round";
    const x0 = 18 + 196 + 14 + l.keys.length * 56 + 22;
    c.font = "700 30px Fredoka, system-ui, sans-serif";
    c.lineWidth = 7; c.strokeStyle = "rgba(24,38,32,0.9)"; c.strokeText(`Level ${n}:`, x0, 14); c.fillStyle = "#ffd84a"; c.fillText(`Level ${n}:`, x0, 14);
    c.font = "600 24px Fredoka, system-ui, sans-serif";
    c.lineWidth = 6; c.strokeText(l.name, x0, 46); c.fillStyle = "#fff8e6"; c.fillText(l.name, x0, 46);
    const nk = w.level.keys.length;
    c.fillStyle = "rgba(24,38,32,0.78)";
    roundRect(c, 18, 16, 196 + 14 + nk * 56, 56, 18); c.fill();
    w.s.stars.forEach((got, i) => { c.globalAlpha = got ? 1 : 0.32; c.drawImage(a.star, 32 + i * 56, 22, 44, 42); });
    w.level.keys.forEach((_, i) => {
      const im = a[nk === 1 ? "key" : i === 0 ? "key-green" : "key-orange"], kw = 46, kh = kw * im.height / im.width;
      c.globalAlpha = w.s.keys[i] ? 1 : 0.32; c.drawImage(im, 222 + i * 56, 44 - kh / 2, kw, kh);
    });
    c.restore();
  }
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
