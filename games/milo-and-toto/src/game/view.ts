// Draws a World on the 1600 × 900 canvas: the painted background, then everything that moves or changes.
// All pictures are the owner's sprites (src/art). Animation frames come from the owner's animation sheet.
import type { World, Hero } from "./sim";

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
const DUST = ["dust-1", "dust-2", "dust-3", "dust-4", "dust-5"];
const SHINE = ["keyshine-1", "keyshine-2", "keyshine-3", "keyshine-4", "keyshine-5"];

export class View {
  private ctx: CanvasRenderingContext2D;
  private sparks: Spark[] = [];
  private fx: Fx[] = [];
  private gotStar: boolean[] = [];
  private keyGone = false;
  private doorWas = false;
  private gateWas = 0;
  private capSink = 0;
  private leverA = -0.56;
  private leverV = 0;
  private pressedAt = -1;   // time the button went down (for its glow animation)
  private slabsWere = 0;
  private landWas = [0, 0];
  private pushDust = 0;
  private keyGrab = { who: -1, at: -1 };
  time = 0;
  constructor(private canvas: HTMLCanvasElement, private art: Art) {
    this.ctx = canvas.getContext("2d")!;
  }

  reset() {
    this.sparks = []; this.fx = []; this.gotStar = []; this.keyGone = false; this.doorWas = false;
    this.pressedAt = -1; this.slabsWere = 0; this.gateWas = 0; this.capSink = 0; this.leverA = -0.56; this.leverV = 0; this.landWas = [0, 0]; this.pushDust = 0;
    this.keyGrab = { who: -1, at: -1 };
  }

  /** Draws `name` scaled so that `base` sheet pixels become `size` world pixels (keeps frames of one animation the same size). */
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
    c.drawImage(a.bg, 0, 0, W, H);

    // ---- stone slabs sliding out of their housings ----
    const p = easeOut(s.planksT);
    if (s.planksT === 1 && this.slabsWere < 1) l.planks.forEach((pl, i) => this.puff(pl.x + pl.w / 2 - l.housings[i].side * pl.w * 0.3, pl.y + 14, 64));
    this.slabsWere = s.planksT;
    l.planks.forEach((pl, i) => {
      if (s.planksT <= 0) return;
      const hs = l.housings[i], edge = hs.side > 0 ? hs.rect.x + hs.rect.w : hs.rect.x;
      const sw = pl.w + 8, sh = sw * 117 / 268;
      const hiddenX = hs.side > 0 ? edge - sw : edge;           // slab tucked inside the housing
      const outX = pl.x - 4;
      const x = hiddenX + (outX - hiddenX) * p;
      const shake = !reduceMotion && s.planksT < 1 ? Math.sin(t * 60) * 0.8 : 0;
      c.save();
      c.beginPath();
      if (hs.side > 0) c.rect(edge, 0, W, H); else c.rect(0, 0, edge, H);   // it comes out of the block, not through it
      c.clip();
      c.drawImage(a.slab, x, pl.y - 3 + shake, sw, sh);
      c.restore();
    });
    for (const hs of l.housings) c.drawImage(a.housing, hs.rect.x - 2, hs.rect.y - 2, hs.rect.w + 4, (hs.rect.w + 4) * 202 / 222);

    // ---- button (drawn in code, tools/make-svg-art.ts): the cap sinks into its socket and turns green ----
    { const b = l.button, cx = b.x + b.w / 2, sy = b.y + b.h + 1 - 12;   // socket centre: 12 px above the floor
      const target = s.pressed ? 7 : 0;
      this.capSink += (target - this.capSink) * Math.min(1, dt * 22);
      if (s.pressed && this.pressedAt < 0) this.pressedAt = t;
      if (!s.pressed) this.pressedAt = -1;
      if (s.pressed) {                                           // green light round the base while held
        const e = t - this.pressedAt, glow = Math.min(1, e / 0.25) * (reduceMotion ? 0.8 : 0.7 + 0.3 * Math.sin(t * 5));
        const g = c.createRadialGradient(cx, sy + 8, 4, cx, sy + 8, 46);
        g.addColorStop(0, `rgba(140,255,110,${0.55 * glow})`); g.addColorStop(1, "rgba(140,255,110,0)");
        c.fillStyle = g; c.fillRect(cx - 50, sy - 30, 100, 50);
        if (e < 0.35 && !reduceMotion) {                           // one ring going out as it clicks down
          c.save(); c.strokeStyle = `rgba(200,255,150,${1 - e / 0.35})`; c.lineWidth = 3;
          c.beginPath(); c.ellipse(cx, sy, 20 + e * 90, 6 + e * 26, 0, 0, Math.PI * 2); c.stroke(); c.restore();
        }
      }
      this.part("sw-button-base", cx - 28, sy - 9);
      this.part(this.capSink > 4 ? "sw-button-cap-on" : "sw-button-cap", cx - 17, sy + 1 + this.capSink - 16);
      this.part("sw-button-lip", cx - 28, sy - 9); }

    // ---- gate (drawn in code): the key unlocks it and it slides up into its frame ----
    { const d = l.door;
      if (s.doorOpen && !this.doorWas) {
        this.fx.push({ frames: ["key-burst"], x: d.x + d.w / 2, y: d.y + 56, scale: 80 / 239, t: 0, dur: 0.7, anchor: "centre", fade: true });
        this.burst(d.x + d.w / 2, d.y + 56, "#ffd75a", 22);
      }
      if (s.doorT >= 1 && this.gateWas < 1) this.puff(d.x + d.w / 2, d.y + 18, 90);      // thud as it tucks into the lintel
      if (s.doorT > 0 && this.gateWas === 0) { this.puff(d.x + 18, d.y + d.h + 2, 60); this.puff(d.x + d.w - 18, d.y + d.h + 2, 60); }
      this.doorWas = s.doorOpen; this.gateWas = s.doorT;
      const e = s.doorT < 0.5 ? 2 * s.doorT * s.doorT : 1 - (-2 * s.doorT + 2) ** 2 / 2;   // ease in and out
      const shake = !reduceMotion && s.doorT > 0 && s.doorT < 1 ? Math.sin(t * 55) * 0.9 : 0;
      this.part("gate-back", d.x, d.y, 0);
      if (s.doorT < 1) {
        c.save(); c.beginPath(); c.rect(d.x, d.y, d.w, d.h); c.clip();
        this.part("gate-panel", d.x + shake, d.y - e * (d.h - 2), 0);
        c.restore();
      }
      this.part("gate-frame", d.x - 16, d.y - 16); }

    // ---- lever (drawn in code): the arm swings left (laser on) or right (laser off) with a little bounce ----
    { const lv = l.lever, px = lv.x + lv.w / 2, py = lv.y + lv.h + 1 - 10;   // pivot
      const target = s.laserOn ? -0.56 : 0.56;
      if (reduceMotion) { this.leverA = target; this.leverV = 0; }
      else { this.leverV += ((target - this.leverA) * 520 - this.leverV * 26) * dt; this.leverA += this.leverV * dt; }
      c.save(); c.translate(px, py); c.rotate(this.leverA);
      this.part("sw-lever-arm", -10, -45);
      c.restore();
      this.part("sw-lever-base", px - 24, py - 11); }

    // ---- laser beam ----
    if (s.laserOn) {
      const b = l.beam, y = b.y + b.h / 2, pulse = reduceMotion ? 0.8 : 0.65 + 0.35 * Math.sin(t * 18);
      c.save();
      c.lineCap = "round";
      c.strokeStyle = `rgba(255,60,60,${0.35 * pulse})`; c.lineWidth = 12; line(c, b.x - 8, y, b.x + b.w, y);
      c.strokeStyle = `rgba(255,90,80,${pulse})`; c.lineWidth = 5; line(c, b.x - 8, y, b.x + b.w, y);
      c.strokeStyle = "rgba(255,235,230,0.95)"; c.lineWidth = 1.6; line(c, b.x - 8, y, b.x + b.w, y);
      c.restore();
    }

    // ---- key (shines now and then) and stars ----
    if (!s.keyHeld) {
      const cyc = reduceMotion ? 0 : (t % 2.2) / 0.55;            // a 0.55 s shine every 2.2 s
      const frame = cyc < 1 ? SHINE[Math.min(4, Math.floor(cyc * 5))] : SHINE[0];
      this.sprite(frame, l.key.x, l.key.y + bob, 42 / 138);
    } else if (!this.keyGone) {
      this.keyGone = true; this.burst(l.key.x, l.key.y, "#ffd75a");
      const d = (h: Hero) => Math.hypot(h.x + h.w / 2 - l.key.x, h.y + h.h / 2 - l.key.y);
      this.keyGrab = { who: d(s.heroes[0]) < d(s.heroes[1]) ? 0 : 1, at: t };
      this.fx.push({ frames: SHINE.slice(1), x: l.key.x, y: l.key.y, scale: 42 / 138, t: 0, dur: 0.45, anchor: "centre", fade: true });
    }
    l.stars.forEach((sp, i) => {
      if (!s.stars[i]) { const sw = 36 + (reduceMotion ? 0 : Math.sin(t * 4 + i) * 2); c.drawImage(a.star, sp.x - sw / 2, sp.y - sw * 0.48 + bob * 0.6, sw, sw * 162 / 170); }
      else if (!this.gotStar[i]) { this.gotStar[i] = true; this.burst(sp.x, sp.y, "#fff3a0", 18); }
    });

    // ---- stone and heroes: while Milo pushes, the stone goes in front of his hands ----
    const milo = s.heroes[0];
    if (!milo.pushing) this.stone(w, dt);
    for (const h of s.heroes) {
      if (h.landT > this.landWas[h.who] + 0.01) this.puff(h.x + h.w / 2, h.y + h.h + 3, h.who === 0 ? 74 : 54);
      this.landWas[h.who] = h.landT;
      this.hero(h, s.status === "won", reduceMotion);
    }
    if (milo.pushing) this.stone(w, dt);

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

  private stone(w: World, dt: number) {
    const st = w.s.stone, milo = w.s.heroes[0], c = this.ctx;
    c.drawImage(this.art.stone, st.x - 3, st.y + st.h - (st.w + 6) * 203 / 210 + 2, st.w + 6, (st.w + 6) * 203 / 210);
    if (milo.pushing) { this.pushDust -= dt; if (this.pushDust <= 0) { this.pushDust = 0.22; this.puff(milo.face > 0 ? st.x + 4 : st.x + st.w - 4, st.y + st.h + 2, 40); } }
    else this.pushDust = 0;
  }

  /** Picks the hero's animation frame from what the game says he is doing. */
  private frame(h: Hero, won: boolean): string {
    const p = h.who === 0 ? "milo" : "toto", t = this.time;
    if (won) return `${p}-cheer`;
    if (h.climb >= 0) return `${p}-climb-${1 + (Math.floor(h.walkT * 4) % 16)}`;   // back view, hand over hand: one frame per 10 px climbed
    if (!h.grounded) return `${p}-jump`;
    if (h.who === 1 && this.keyGrab.who === 1 && t - this.keyGrab.at < 0.55) return "toto-key";
    if (h.landT > 0) return `${p}-land`;
    if (h.pushing) return `milo-push-${1 + (Math.floor(t * 4) % 2)}`;
    if (h.vx !== 0) return `${p}-${h.who === 0 ? "walk" : "run"}-${1 + (Math.floor(h.walkT * 2) % 4)}`;
    const k = (t + h.who * 1.3) % 3.2;                    // idle: a blink now and then
    return `${p}-idle-${k < 2.5 ? 1 : k < 2.65 ? 3 : k < 2.95 ? 2 : 4}`;
  }

  private hero(h: Hero, won: boolean, reduceMotion: boolean) {
    const c = this.ctx, name = this.frame(h, won), img = this.art[name];
    const k = h.who === 0 ? 82 / 222 : 58 / 216;          // one scale for every frame of a hero
    // the push frames show a block in front of Milo's hands: line that edge up with the stone
    const anchorX = name.startsWith("milo-push") ? 83 : img.width / 2;
    const back = h.climb >= 0;                            // the climb frames show the hero's back: never mirrored
    c.save();
    c.translate(h.x + h.w / 2, h.y + h.h + 2);
    c.scale(k * (back ? 1 : h.face), k);
    c.drawImage(img, -anchorX, -img.height);
    c.restore();
  }

  private hud(w: World) {
    const c = this.ctx, a = this.art;
    c.save();
    c.fillStyle = "rgba(30,48,40,0.55)";
    roundRect(c, 18, 16, 196 + (w.s.keyHeld ? 62 : 0), 56, 18); c.fill();
    w.s.stars.forEach((got, i) => { c.globalAlpha = got ? 1 : 0.28; c.drawImage(a.star, 32 + i * 56, 22, 44, 42); });
    if (w.s.keyHeld) { c.globalAlpha = 1; c.drawImage(a.key, 202, 30, 50, 29); }
    c.restore();
  }
}

function line(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
