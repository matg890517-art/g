// Draws a World on the 1600 × 900 canvas: the painted background, then everything that moves or changes.
import type { World, Hero } from "./sim";
import bgUrl from "../art/bg.png";
import miloUrl from "../art/milo.png";
import totoUrl from "../art/toto.png";
import stoneUrl from "../art/stone.png";
import buttonUrl from "../art/button.png";
import plankUrl from "../art/plank.png";
import keyUrl from "../art/key.png";
import starUrl from "../art/star.png";
import doorUrl from "../art/door.png";
import leverUrl from "../art/lever.png";

export const W = 1600, H = 900;
const URLS = { bg: bgUrl, milo: miloUrl, toto: totoUrl, stone: stoneUrl, button: buttonUrl, plank: plankUrl, key: keyUrl, star: starUrl, door: doorUrl, lever: leverUrl };
type Art = Record<keyof typeof URLS, HTMLImageElement>;

export async function loadArt(progress: (p: number) => void): Promise<Art> {
  const keys = Object.keys(URLS) as (keyof typeof URLS)[];
  let n = 0;
  const imgs = await Promise.all(keys.map((k) => new Promise<HTMLImageElement>((ok, bad) => {
    const im = new Image();
    im.onload = () => { progress(++n / keys.length); ok(im); };
    im.onerror = () => bad(new Error(`art ${k} failed to load`));
    im.src = URLS[k];
  })));
  return Object.fromEntries(keys.map((k, i) => [k, imgs[i]])) as Art;
}

interface Spark { x: number; y: number; vx: number; vy: number; t: number; c: string }

export class View {
  private ctx: CanvasRenderingContext2D;
  private sparks: Spark[] = [];
  private doorFade = 1;
  private gotStar: boolean[] = [];
  private keyGone = false;
  time = 0;
  constructor(private canvas: HTMLCanvasElement, private art: Art) {
    this.ctx = canvas.getContext("2d")!;
  }

  reset() { this.sparks = []; this.doorFade = 1; this.gotStar = []; this.keyGone = false; }

  private burst(x: number, y: number, c: string, n = 14) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.sparks.push({ x, y, vx: Math.cos(a) * (90 + (i % 3) * 40), vy: Math.sin(a) * (90 + (i % 3) * 40) - 40, t: 0.6, c });
    }
  }

  draw(w: World, dt: number, reduceMotion: boolean) {
    this.time += dt;
    const c = this.ctx, a = this.art, s = w.s, l = w.level, t = this.time;
    const bob = reduceMotion ? 0 : Math.sin(t * 3) * 4;
    c.clearRect(0, 0, W, H);
    c.drawImage(a.bg, 0, 0, W, H);

    // planks slide out of the mist while the button is down
    if (s.planksT > 0) {
      c.save();
      c.globalAlpha = Math.min(1, s.planksT * 1.2);
      for (const p of l.planks) c.drawImage(a.plank, p.x - 2, p.y - 4 - (1 - s.planksT) * 14, p.w + 4, (p.w + 4) * 96 / 219);
      c.restore();
    }
    // button
    { const b = l.button, bw = 46, bh = bw * 127 / 204, k = s.pressed ? 0.78 : 1;
      c.drawImage(a.button, b.x + b.w / 2 - bw / 2, b.y + b.h + 1 - bh * k, bw, bh * k); }
    // door: fades away once unlocked
    if (s.doorOpen && this.doorFade === 1) this.burst(l.door.x + l.door.w / 2, l.door.y + 60, "#ffd75a", 22);
    if (s.doorOpen) this.doorFade = Math.max(0, this.doorFade - dt * 2.5);
    if (this.doorFade > 0) { c.save(); c.globalAlpha = this.doorFade; c.drawImage(a.door, 1328, 341, 107, 107 * 220 / 245); c.restore(); }
    // lever
    { const lv = l.lever, lw = 38, lh = lw * 192 / 172;
      c.save(); c.translate(lv.x + lv.w / 2, lv.y + lv.h + 1);
      if (!s.laserOn) c.scale(-1, 1);
      c.drawImage(a.lever, -lw / 2, -lh, lw, lh); c.restore(); }
    // laser beam
    if (s.laserOn) {
      const b = l.beam, y = b.y + b.h / 2, pulse = reduceMotion ? 0.8 : 0.65 + 0.35 * Math.sin(t * 18);
      c.save();
      c.lineCap = "round";
      c.strokeStyle = `rgba(255,60,60,${0.35 * pulse})`; c.lineWidth = 12; line(c, b.x - 8, y, b.x + b.w, y);
      c.strokeStyle = `rgba(255,90,80,${pulse})`; c.lineWidth = 5; line(c, b.x - 8, y, b.x + b.w, y);
      c.strokeStyle = "rgba(255,235,230,0.95)"; c.lineWidth = 1.6; line(c, b.x - 8, y, b.x + b.w, y);
      c.restore();
    }
    // key and stars
    if (!s.keyHeld) c.drawImage(a.key, l.key.x - 21, l.key.y - 12 + bob, 42, 23);
    else if (!this.keyGone) { this.keyGone = true; this.burst(l.key.x, l.key.y, "#ffd75a"); }
    l.stars.forEach((p, i) => {
      if (!s.stars[i]) { const sw = 36 + (reduceMotion ? 0 : Math.sin(t * 4 + i) * 2); c.drawImage(a.star, p.x - sw / 2, p.y - sw * 0.48 + bob * 0.6, sw, sw * 162 / 170); }
      else if (!this.gotStar[i]) { this.gotStar[i] = true; this.burst(p.x, p.y, "#fff3a0", 18); }
    });
    // stone
    { const st = s.stone; c.drawImage(a.stone, st.x - 1, st.y - 1, st.w + 2, (st.w + 2) * 190 / 192); }
    // heroes
    for (const h of s.heroes) this.hero(h, reduceMotion);
    // sparks
    for (const p of this.sparks) {
      p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt;
      c.globalAlpha = Math.max(0, p.t / 0.6); c.fillStyle = p.c;
      c.beginPath(); c.arc(p.x, p.y, 3.5, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
    this.sparks = this.sparks.filter((p) => p.t > 0);
    this.hud(w);
  }

  private hero(h: Hero, reduceMotion: boolean) {
    const c = this.ctx, img = h.who === 0 ? this.art.milo : this.art.toto;
    const dh = h.who === 0 ? 82 : 58, dw = dh * img.width / img.height;
    let sx = 1, sy = 1, rot = 0, lift = 0;
    if (!reduceMotion) {
      if (h.climb >= 0) rot = Math.sin(h.walkT * Math.PI) * 0.06;
      else if (!h.grounded) { sy = h.vy < 0 ? 1.06 : 0.98; sx = 2 - sy; }
      else if (h.landT > 0) { const k = h.landT / 0.18; sy = 1 - 0.12 * k; sx = 1 + 0.1 * k; }
      else if (h.vx !== 0) { lift = Math.abs(Math.sin(h.walkT * Math.PI)) * 3; rot = Math.sin(h.walkT * Math.PI) * 0.05; }
      if (h.pushing) rot = 0.12 * h.face;
    }
    c.save();
    c.translate(h.x + h.w / 2, h.y + h.h + 2 - lift);
    c.rotate(rot);
    c.scale(sx * h.face, sy);
    c.drawImage(img, -dw / 2, -dh, dw, dh);
    c.restore();
  }

  private hud(w: World) {
    const c = this.ctx, a = this.art;
    c.save();
    c.fillStyle = "rgba(30,48,40,0.55)";
    roundRect(c, 18, 16, 196 + (w.s.keyHeld ? 58 : 0), 56, 18); c.fill();
    w.s.stars.forEach((got, i) => { c.globalAlpha = got ? 1 : 0.28; c.drawImage(a.star, 32 + i * 56, 22, 44, 42); });
    if (w.s.keyHeld) { c.globalAlpha = 1; c.drawImage(a.key, 202, 31, 46, 25); }
    c.restore();
  }
}

function line(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
