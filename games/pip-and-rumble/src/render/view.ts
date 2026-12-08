// Draws a World: sprites from the ChatGPT art (src/render/art.ts) when they are loaded, plain shapes
// otherwise. Flashlight beams, link lights, the selection marker, "zzz" and particles are drawn in code.
import Phaser from "phaser";
import { ArtLayer, hasArt } from "./art";
import { World, T, guardRect } from "../sim/world";
import { TILE, type CharState, type GuardState } from "../sim/types";
import { zoneOf } from "./paint";

const INK = 0x2a1b38;

export const COLORS = {
  bgTop: 0x141a33, bgBottom: 0x22294a, wall: 0x2e3656, wallTop: 0x4a5684, wallLine: 0x252c48,
  shelf: 0x9a6a3c, pip: 0x39c6bf, pipDark: 0x1f8c86, ear: 0xff9fbf, rumble: 0xf08a2c, rumbleDark: 0xb85f12,
  eye: 0xffe066, guard: 0x2c3e7a, skin: 0xf2c9a0, beam: 0xffd84a, beamCaught: 0xff4d4d,
  crate: 0xc98d4f, crateDark: 0x8a5a2b, bigCrate: 0x7a4d28, steel: 0x9aa3b5, gate: 0x7d8599, stripeY: 0xffcc33, stripeK: 0x222222,
  carton: 0xc49a62, tape: 0xe8d6a8, exit: 0x3ddc84, star: 0xffd23f, white: 0xffffff,
};
// One colour per link id, shared by a button and the door or lift it moves.
const LINK_COLORS = [0x4fc3ff, 0xff6fb5, 0xb6ff5c, 0xffa94d, 0xc58bff];

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number; size: number }

export class WorldView {
  readonly root: Phaser.GameObjects.Container;
  private bg: Phaser.GameObjects.Graphics;
  private tiles: Phaser.GameObjects.Graphics;
  private dyn: Phaser.GameObjects.Graphics;
  private posters: Phaser.GameObjects.Graphics;
  private front: Phaser.GameObjects.Graphics;
  private fx: Phaser.GameObjects.Graphics;
  private art: ArtLayer | null;
  private texts: Phaser.GameObjects.GameObject[] = [];
  private parts: Particle[] = [];
  private linkColor = new Map<string, number>();
  private blockColor: number = COLORS.carton;
  private swAngle: number[] = [];
  private t = 0;
  selected: 0 | 1 | null = null;
  showSelect = false;
  /** Menus show a level as backdrop without its toys. */
  set hideToys(v: boolean) { if (this.art) this.art.hideToys = v; }

  constructor(private scene: Phaser.Scene, public world: World, private flat = false) {
    this.root = scene.add.container(0, 0);
    this.bg = scene.add.graphics();
    this.tiles = scene.add.graphics();
    this.dyn = scene.add.graphics();
    this.posters = scene.add.graphics();
    this.front = scene.add.graphics();
    this.fx = scene.add.graphics();
    this.art = hasArt(scene) ? new ArtLayer(scene) : null;
    this.root.add([this.bg, this.tiles]);
    if (this.art) this.root.add(this.art.back);
    this.root.add([this.posters, this.dyn]);
    if (this.art) this.root.add(this.art.mid);
    this.root.add([this.front, this.fx]);
    this.rebuild();
  }

  /** Redraws the static parts (after loading a level or editing it). */
  rebuild() {
    const w = this.world;
    const lv = w.lv;
    this.linkColor.clear();
    const ids = [...(lv.doors ?? []).map((d) => d.id), ...(lv.lifts ?? []).map((l) => l.id)];
    ids.forEach((id, i) => this.linkColor.set(id, LINK_COLORS[i % LINK_COLORS.length]));
    this.blockColor = parseInt(zoneOf(lv.id, lv.bonus).block.slice(1), 16);
    this.swAngle = (lv.switches ?? []).map((sw) => (sw.on ? 1 : -1));
    this.texts.forEach((t) => t.destroy());
    this.texts = [];

    const g = this.bg; g.clear();
    const tg = this.tiles; tg.clear();
    const pg = this.posters; pg.clear();
    if (this.art) this.art.build(w, this.flat);
    // background
    if (this.art) { /* drawn by the art layer */ }
    else if (this.flat) { g.fillStyle(0x1b2140); g.fillRect(0, 0, w.W, w.H); }
    else {
      g.fillGradientStyle(COLORS.bgTop, COLORS.bgTop, COLORS.bgBottom, COLORS.bgBottom, 1);
      g.fillRect(0, 0, w.W, w.H);
      // tall factory windows with moonlight
      for (let i = 0; i < 5; i++) {
        const x = 90 + i * 190, y = 70;
        g.fillStyle(0x2b3a6b, 0.55); g.fillRoundedRect(x, y, 70, 150, { tl: 35, tr: 35, bl: 4, br: 4 });
        g.lineStyle(3, 0x1a2140, 0.6); g.lineBetween(x + 35, y, x + 35, y + 150); g.lineBetween(x, y + 75, x + 70, y + 75);
      }
      g.fillStyle(0xfff3c4, 0.5); g.fillCircle(820, 95, 16);
      // distant shelves
      g.fillStyle(0x1d2444, 0.8);
      for (let i = 0; i < 6; i++) g.fillRect(40 + i * 160, 300, 120, 6);
    }

    // tiles
    if (!this.art) for (let ty = 0; ty < w.rows; ty++) for (let tx = 0; tx < w.cols; tx++) {
      const v = w.tileAt(tx, ty);
      const x = tx * TILE, y = ty * TILE;
      if (v === 1) {
        tg.fillStyle(COLORS.wall); tg.fillRect(x, y, TILE, TILE);
        if (!this.flat) { tg.lineStyle(1, COLORS.wallLine, 1); tg.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1); tg.lineBetween(x, y + 16, x + TILE, y + 16); tg.lineBetween(x + ((ty % 2) ? 8 : 24), y, x + ((ty % 2) ? 8 : 24), y + 16); }
        if (ty > 0 && w.tileAt(tx, ty - 1) !== 1) { tg.fillStyle(COLORS.wallTop); tg.fillRect(x, y, TILE, 4); }
      } else if (v === 3) {
        tg.fillStyle(0xbfe6ff, 0.28); tg.fillRect(x, y, TILE, TILE);
        tg.lineStyle(2, 0xe8f7ff, 0.7); tg.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2); tg.lineBetween(x + 8, y + 24, x + 24, y + 8);
      } else if (v === 2) {
        tg.fillStyle(COLORS.shelf); tg.fillRect(x, y, TILE, 7);
        tg.fillStyle(0x6b4524); tg.fillRect(x, y + 6, TILE, 2); tg.fillRect(x + 12, y + 7, 4, 7);
      }
    }
    // posters with the keys (level 1): paper cards with key caps
    for (const p of lv.posters ?? []) {
      const x = p.x * TILE, y = p.y * TILE;
      const col = p.who ? COLORS.rumble : COLORS.pip;
      pg.fillStyle(0x000000, 0.3); pg.fillRoundedRect(x - 24, y - 16, 84, 70, 8);
      pg.fillStyle(INK, 1); pg.fillRoundedRect(x - 29, y - 25, 90, 76, 10);
      pg.fillStyle(0xf6ecd4, 1); pg.fillRoundedRect(x - 26, y - 22, 84, 70, 8);
      pg.fillStyle(col, 1); pg.fillRoundedRect(x - 26, y - 22, 84, 8, { tl: 8, tr: 8, bl: 0, br: 0 });
      const keys = p.who === 0 ? [["W", 16, -10], ["A", -4, 12], ["D", 36, 12]] : [["↑", 16, -10], ["←", -6, 12], ["↓", 16, 12], ["→", 38, 12]];
      for (const [k, dx, dy] of keys as [string, number, number][]) {
        const kx = x + dx - 4, ky = y + dy - 2;
        pg.fillStyle(INK, 1); pg.fillRoundedRect(kx - 2, ky - 2, 24, 25, 6);
        pg.fillStyle(0x4b4578, 1); pg.fillRoundedRect(kx, ky, 20, 21, 5);
        pg.fillStyle(0x6c64a8, 1); pg.fillRoundedRect(kx, ky, 20, 17, 5);
        const t = this.scene.add.text(kx + 10, ky + 8, k, { fontFamily: "Fredoka", fontSize: "13px", color: "#ffffff", fontStyle: "700" }).setOrigin(0.5);
        this.root.add(t); this.texts.push(t);
      }
      if (p.who) {
        const label = this.scene.add.text(x + 16, y + 39, "↓ kicks", { fontFamily: "Fredoka", fontSize: "11px", color: "#2a1b38", fontStyle: "600" }).setOrigin(0.5);
        this.root.add(label); this.texts.push(label);
      }
    }
  }

  /** Sound and effect cues from the last step. */
  cue(events: string[]) {
    const s = this.world.s;
    for (const e of events) {
      if (e === "break") for (const b of s.breaks) if (b.broken && b.t <= 1) { this.burst(b.x + b.w / 2, b.y + b.h / 2, this.blockColor, 22, 240); this.burst(b.x + b.w / 2, b.y + b.h / 2, INK, 8, 200); }
      if (e === "kick-box" || e === "kick") { const r = s.chars[1]; this.burst(r.x + (r.face > 0 ? r.w + 8 : -8), r.y + r.h - 18, 0xdddddd, 5, 80); }
      if (e === "star") for (let i = 0; i < s.stars.length; i++) { const st = this.world.lv.stars[i]; if (s.stars[i]) this.burstOnce(`star${i}`, st.x * TILE + 16, st.y * TILE + 16, COLORS.star); }
      if (e === "ko") for (const gd of s.guards) if (gd.mode === "ko" && gd.t <= 1) this.burst(gd.x, gd.feet - 40, COLORS.white, 8, 120);
    }
  }
  private done = new Set<string>();
  private burstOnce(key: string, x: number, y: number, c: number) { if (this.done.has(key)) return; this.done.add(key); this.burst(x, y, c, 14, 160); }
  resetFx() { this.done.clear(); this.parts = []; }

  private burst(x: number, y: number, color: number, n: number, speed: number, ground = false) {
    for (let i = 0; i < n; i++) {
      const a = ground ? Math.PI + (i / Math.max(1, n - 1)) * Math.PI + (Math.random() - 0.5) * 0.3 : (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, life: 0, max: 0.5 + Math.random() * 0.3, color, size: 2 + Math.random() * 3 });
    }
  }

  // ======================= per frame =======================
  draw(dt: number) {
    this.t += dt;
    const w = this.world, s = w.s, g = this.dyn;
    g.clear();
    this.front.clear();
    if (this.art) { this.drawArt(dt); return; }
    this.drawExit(g);
    for (let i = 0; i < s.lifts.length; i++) this.drawLiftRail(g, i);
    (w.lv.buttons ?? []).forEach((b, i) => this.drawButton(g, i));
    this.drawSwitches(g, dt);
    this.drawBells(g);
    for (let i = 0; i < s.guards.length; i++) this.drawBeam(g, i);
    s.doors.forEach((d) => this.drawDoor(g, d));
    s.breaks.forEach((b) => this.drawBreak(g, b));
    s.lifts.forEach((L) => this.drawLift(g, L));
    s.boxes.forEach((b) => { if (!b.gone) this.drawBox(g, b); });
    w.lv.stars.forEach((st, i) => { if (!s.stars[i]) this.drawStar(g, st.x * TILE + 16, st.y * TILE + 16 + Math.sin(this.t * 3 + i) * 2, 10); });
    s.guards.forEach((gd, i) => this.drawGuard(g, gd, s.caught?.guard === i));
    s.guards.forEach((gd) => this.drawAlarmMark(g, gd));
    this.drawRumble(g, s.chars[1]);
    this.drawPip(g, s.chars[0]);
    if (this.showSelect && this.selected !== null) this.drawMarker(g, s.chars[this.selected]);

    // particles
    const f = this.fx; f.clear();
    this.parts = this.parts.filter((p) => (p.life += dt) < p.max);
    for (const p of this.parts) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt;
      f.fillStyle(p.color, 1 - p.life / p.max); f.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }

  /** Art mode: sprites + the parts drawn in code. */
  private drawArt(_dt: number) {
    const w = this.world, s = w.s, g = this.dyn, f = this.front;
    this.art!.update(w, this.t);
    for (const d of this.art!.dust) this.burst(d.x, d.y - 2, 0xd9d4e8, d.n, d.big ? 90 : 60, true);
    for (let i = 0; i < s.lifts.length; i++) this.drawLiftRail(g, i);
    this.drawSwitches(g, _dt);
    this.drawBells(g);
    for (let i = 0; i < s.guards.length; i++) this.drawBeam(g, i, true);
    for (const c of s.chars) if (c.inExit) { g.fillStyle(COLORS.exit, 0.35); g.fillCircle(c.x + c.w / 2, c.y + c.h / 2, c.who ? 36 : 20); }
    // exit: brighter while toys are inside, bouncing arrow
    const e = w.lv.exit, ex = e.x * TILE, ey = e.y * TILE, ew = e.w * TILE;
    const inside = s.chars.filter((c) => c.inExit).length;
    if (inside) { f.lineStyle(3, COLORS.exit, 0.5 + 0.3 * Math.sin(this.t * 6)); f.strokeRoundedRect(ex - 3, ey - 14, ew + 6, e.h * TILE + 14, 6); }
    f.fillStyle(COLORS.white, 0.9);
    const ax = ex + ew / 2, ay = ey - 40 + Math.sin(this.t * 5) * 3;
    f.fillStyle(INK, 1); f.fillTriangle(ax - 12, ay - 8, ax + 12, ay - 8, ax, ay + 8);
    f.fillStyle(COLORS.white, 1); f.fillTriangle(ax - 8, ay - 5.5, ax + 8, ay - 5.5, ax, ay + 4);
    // link lights: under each button, on top of each gate frame, on each lift
    (w.lv.buttons ?? []).forEach((b, i) => b.links.forEach((id, k) => { f.fillStyle(this.linkColor.get(id) ?? 0xffffff, s.pressed[i] ? 1 : 0.5); f.fillCircle(b.x * TILE + 10 + k * 8, (b.y + 1) * TILE + 6, 3); }));
    s.doors.forEach((d, i) => {
      f.fillStyle(INK); f.fillRoundedRect(d.x - 5, d.y - 8, d.w + 10, 10, 3);
      f.fillStyle(0x6d7896); f.fillRoundedRect(d.x - 3, d.y - 6, d.w + 6, 6, 2);
      f.fillStyle(INK); f.fillCircle(d.x + d.w / 2, d.y - 3, 4.5);
      f.fillStyle(this.linkColor.get(d.id) ?? 0xffffff); f.fillCircle(d.x + d.w / 2, d.y - 3, 3);
      // a reversed gate (open until its link is on) has a dark dot in its light
      if (w.lv.doors?.[i]?.inv) { f.fillStyle(INK); f.fillCircle(d.x + d.w / 2, d.y - 3, 1.4); }
    });
    for (const L of s.lifts) { f.fillStyle(INK); f.fillCircle(L.x + L.w / 2, L.y + 5, 4.5); f.fillStyle(this.linkColor.get(L.id) ?? 0xffffff); f.fillCircle(L.x + L.w / 2, L.y + 5, 3); }
    s.breaks.forEach((b) => { if (b.broken && b.t < 40) { f.fillStyle(this.blockColor, 1 - b.t / 40); f.fillRoundedRect(b.x - 6, b.y + b.h - 8, b.w + 12, 8, 3); } });
    s.guards.forEach((gd, i) => this.drawGuardFx(f, gd, s.caught?.guard === i));
    s.guards.forEach((gd) => this.drawAlarmMark(f, gd));
    this.art!.drawLids(f);
    if (this.showSelect && this.selected !== null) this.drawMarker(f, s.chars[this.selected]);
    this.drawParticles(_dt);
  }

  private drawGuardFx(g: Phaser.GameObjects.Graphics, gd: GuardState, caught: boolean) {
    if (gd.mode === "ko") {
      g.lineStyle(2, COLORS.white, 0.85);
      for (let k = 0; k < 3; k++) {
        const zt = (this.t * 0.8 + k / 3) % 1;
        const zx = gd.x + 12 + zt * 14, zy = gd.feet - 56 - zt * 26, sz = 4 + k;
        g.beginPath(); g.moveTo(zx, zy); g.lineTo(zx + sz, zy); g.lineTo(zx, zy + sz); g.lineTo(zx + sz, zy + sz); g.strokePath();
      }
    } else if (caught) {
      const y = gd.feet - T.guard.h - 30;
      g.fillStyle(0xff4d4d); g.fillRoundedRect(gd.x - 5, y, 10, 18, 3); g.fillCircle(gd.x, y + 23, 3);
    }
  }

  /** Floor switches: a plate with a lever that leans left (off, red) or right (on, green). */
  private drawSwitches(g: Phaser.GameObjects.Graphics, dt: number) {
    const lv = this.world.lv, s = this.world.s;
    (lv.switches ?? []).forEach((sw, i) => {
      const on = s.switched[i];
      const a = (this.swAngle[i] ??= on ? 1 : -1);
      this.swAngle[i] = a + Math.max(-dt * 9, Math.min(dt * 9, (on ? 1 : -1) - a));
      const cx = sw.x * TILE + TILE / 2, floor = (sw.y + 1) * TILE;
      const ang = this.swAngle[i] * 0.6, len = 17;
      const tx = cx + Math.sin(ang) * len, ty = floor - 6 - Math.cos(ang) * len;
      g.lineStyle(6, INK, 1); g.lineBetween(cx, floor - 5, tx, ty);
      g.lineStyle(3, 0xb9c0d6, 1); g.lineBetween(cx, floor - 5, tx, ty);
      g.fillStyle(INK); g.fillCircle(tx, ty, 6.5);
      // the knob shows whether its gate is switched on (green) or off (red); the lever shows the switch's own side
      const lit = sw.links.length ? this.world.linkActive(sw.links[0]) : on;
      g.fillStyle(lit ? 0x3ccf6e : 0xff5a5a); g.fillCircle(tx, ty, 4.5);
      g.fillStyle(0xffffff, 0.7); g.fillCircle(tx - 1.5, ty - 1.5, 1.4);
      g.fillStyle(INK); g.fillRoundedRect(cx - 15, floor - 8, 30, 8, { tl: 4, tr: 4, bl: 0, br: 0 });
      g.fillStyle(0x6d7896); g.fillRoundedRect(cx - 13, floor - 6, 26, 6, { tl: 3, tr: 3, bl: 0, br: 0 });
      g.fillStyle(INK); g.fillCircle(cx, floor - 5, 3.5);
      sw.links.forEach((id, k) => { g.fillStyle(this.linkColor.get(id) ?? 0xffffff, lit ? 1 : 0.5); g.fillCircle(cx - 6 + k * 8, floor + 6, 3); });
    });
  }

  /** Alarm bells on the wall; the one that rang shakes. */
  private drawBells(g: Phaser.GameObjects.Graphics) {
    const s = this.world.s;
    s.guards.forEach((gd, i) => {
      if (gd.bell === undefined) return;
      const ringing = s.caught?.alarm && s.caught.guard === i;
      const sh = ringing ? Math.sin(this.t * 45) * 2.5 : 0;
      const x = gd.bell, y = gd.feet - 78;
      g.fillStyle(INK); g.fillRoundedRect(x - 13, y - 4, 26, 30, 6);
      g.fillStyle(0x8d96b3); g.fillRoundedRect(x - 10, y - 1, 20, 24, 4);
      g.fillStyle(INK); g.fillCircle(x + sh, y + 21, 4);
      g.fillStyle(INK); g.fillCircle(x + sh, y + 10, 12.5);
      g.fillStyle(0xe8413f); g.fillCircle(x + sh, y + 10, 10);
      g.fillStyle(0xff8a80); g.fillCircle(x + sh - 4, y + 6, 3.2);
      g.fillStyle(INK); g.fillCircle(x + sh, y + 10, 2.2);
      if (ringing) {
        g.lineStyle(2.5, 0xffe066, 0.9);
        for (const d of [1, -1]) for (const r of [18, 25]) { g.beginPath(); g.arc(x, y + 10, r, d > 0 ? -0.6 : Math.PI - 0.6, d > 0 ? 0.6 : Math.PI + 0.6); g.strokePath(); }
      }
    });
  }

  /** An alarm watchman wears a little bell over his head; running for the real one, a "!". */
  private drawAlarmMark(g: Phaser.GameObjects.Graphics, gd: GuardState) {
    if (gd.bell === undefined || gd.mode === "ko") return;
    const x = gd.x, y = gd.feet - 84 + Math.sin(this.t * 4) * 2;
    if (gd.mode === "run") {
      g.fillStyle(INK); g.fillRoundedRect(x - 9, y - 14, 18, 28, 7);
      g.fillStyle(0xe8413f); g.fillRoundedRect(x - 6.5, y - 11.5, 13, 23, 5);
      g.fillStyle(0xffffff); g.fillRoundedRect(x - 2, y - 8, 4, 11, 2); g.fillCircle(x, y + 7, 2.2);
      return;
    }
    g.fillStyle(INK); g.fillCircle(x, y, 9); g.fillCircle(x, y + 8, 3.5);
    g.fillStyle(0xe8413f); g.fillCircle(x, y, 6.8);
    g.fillStyle(0xff8a80); g.fillCircle(x - 2.4, y - 2.4, 2);
    g.fillStyle(INK); g.fillRect(x - 9, y + 3, 18, 3);
  }

  private drawParticles(dt: number) {
    const f = this.fx; f.clear();
    this.parts = this.parts.filter((p) => (p.life += dt) < p.max);
    for (const p of this.parts) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt;
      f.fillStyle(p.color, 1 - p.life / p.max); f.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }

  private drawExit(g: Phaser.GameObjects.Graphics) {
    const e = this.world.lv.exit;
    const x = e.x * TILE, y = e.y * TILE, w = e.w * TILE, h = e.h * TILE;
    const inside = this.world.s.chars.filter((c) => c.inExit).length;
    const pulse = 0.25 + 0.1 * Math.sin(this.t * 4) + inside * 0.15;
    g.fillStyle(COLORS.exit, pulse); g.fillRect(x, y - 10, w, h + 10);
    g.lineStyle(4, COLORS.exit, 0.9); g.strokeRect(x + 2, y - 8, w - 4, h + 8);
    // arrow
    g.fillStyle(COLORS.white, 0.85);
    const ax = x + w / 2, ay = y - 22 + Math.sin(this.t * 5) * 3;
    g.fillTriangle(ax - 9, ay - 6, ax + 9, ay - 6, ax, ay + 6);
  }

  private drawButton(g: Phaser.GameObjects.Graphics, i: number) {
    const b = this.world.lv.buttons![i];
    const on = this.world.s.pressed[i];
    const x = b.x * TILE + 4, floor = (b.y + 1) * TILE;
    const h = on ? 3 : 7;
    g.fillStyle(0x30364d); g.fillRect(x - 2, floor - 3, TILE - 4, 3);
    g.fillStyle(b.heavy ? 0xff8a3d : 0x4aa8ff); g.fillRoundedRect(x, floor - h, TILE - 8, h, 2);
    if (b.heavy) { g.fillStyle(0x222222); g.fillCircle(x + 12, floor - h - 4, 4); g.fillRect(x + 9, floor - h - 9, 6, 3); }
    // link lights
    b.links.forEach((id, k) => { g.fillStyle(this.linkColor.get(id) ?? 0xffffff, on ? 1 : 0.45); g.fillCircle(x + 4 + k * 8, floor + 6, 3); });
  }

  private drawDoor(g: Phaser.GameObjects.Graphics, d: { id: string; x: number; y: number; w: number; h: number; open: number }) {
    const h = Math.ceil(d.h - d.open);
    g.fillStyle(0x1a1f33); g.fillRect(d.x - 3, d.y - 6, d.w + 6, 6);
    g.fillStyle(this.linkColor.get(d.id) ?? 0xffffff, 1); g.fillCircle(d.x + d.w / 2, d.y - 3, 3);
    if (h <= 0) return;
    g.fillStyle(COLORS.gate); g.fillRect(d.x, d.y, d.w, h);
    g.lineStyle(1, 0x5d6478, 1);
    for (let yy = d.y + 6; yy < d.y + h - 4; yy += 8) g.lineBetween(d.x + 3, yy, d.x + d.w - 3, yy);
    for (let k = 0; k < 3; k++) { g.fillStyle(k % 2 ? COLORS.stripeK : COLORS.stripeY); g.fillRect(d.x + (k * d.w) / 3, d.y + h - 6, d.w / 3, 6); }
  }

  private drawBreak(g: Phaser.GameObjects.Graphics, b: { x: number; y: number; w: number; h: number; broken: boolean; t: number }) {
    if (b.broken) {
      if (b.t > 40) return;
      g.fillStyle(COLORS.carton, 1 - b.t / 40); g.fillRect(b.x - 6, b.y + b.h - 8, b.w + 12, 8);
      return;
    }
    const n = Math.round(b.h / TILE);
    for (let k = 0; k < n; k++) {
      const y = b.y + k * TILE;
      g.fillStyle(COLORS.carton); g.fillRect(b.x + (k % 2 ? 1 : -1), y + 1, b.w, TILE - 2);
      g.fillStyle(COLORS.tape); g.fillRect(b.x + (k % 2 ? 1 : -1), y + 12, b.w, 5);
      g.lineStyle(1, 0x8a6638, 1); g.strokeRect(b.x + (k % 2 ? 1 : -1), y + 1, b.w, TILE - 2);
    }
    // crack mark so players know it can be kicked
    g.lineStyle(2, 0x5a3d1c, 1); g.beginPath(); g.moveTo(b.x + 6, b.y + b.h - 20); g.lineTo(b.x + 12, b.y + b.h - 30); g.lineTo(b.x + 8, b.y + b.h - 38); g.lineTo(b.x + 16, b.y + b.h - 46); g.strokePath();
  }

  private drawLiftRail(g: Phaser.GameObjects.Graphics, i: number) {
    const L = this.world.s.lifts[i];
    const top = Math.min(L.y1, L.y2), bot = Math.max(L.y1, L.y2) + L.h;
    g.fillStyle(INK, 0.75); g.fillRect(L.x + 5, top, 6, bot - top); g.fillRect(L.x + L.w - 11, top, 6, bot - top);
    g.fillStyle(0x7d88a8, 0.8); g.fillRect(L.x + 7, top, 2, bot - top); g.fillRect(L.x + L.w - 9, top, 2, bot - top);
  }
  private drawLift(g: Phaser.GameObjects.Graphics, L: { id: string; x: number; y: number; w: number; h: number }) {
    g.fillStyle(COLORS.steel); g.fillRect(L.x, L.y, L.w, L.h);
    for (let x = L.x; x < L.x + L.w; x += 16) { g.fillStyle(COLORS.stripeY); g.fillRect(x, L.y + L.h - 6, 8, 6); g.fillStyle(COLORS.stripeK); g.fillRect(x + 8, L.y + L.h - 6, 8, 6); }
    g.fillStyle(this.linkColor.get(L.id) ?? 0xffffff); g.fillCircle(L.x + L.w / 2, L.y + 5, 3);
  }

  private drawBox(g: Phaser.GameObjects.Graphics, b: { x: number; y: number; w: number; h: number; big: boolean }) {
    g.fillStyle(b.big ? COLORS.bigCrate : COLORS.crate); g.fillRect(b.x, b.y, b.w, b.h);
    g.lineStyle(2, b.big ? 0x4a2d14 : COLORS.crateDark, 1); g.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    const step = b.big ? 16 : 10;
    g.lineStyle(1, b.big ? 0x4a2d14 : COLORS.crateDark, 0.7);
    for (let y = b.y + step; y < b.y + b.h - 2; y += step) g.lineBetween(b.x + 2, y, b.x + b.w - 2, y);
    if (b.big) { g.fillStyle(COLORS.steel); for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.fillRect(b.x + cx * (b.w - 10), b.y + cy * (b.h - 10), 10, 10); }
    else { g.lineStyle(2, COLORS.crateDark, 1); g.lineBetween(b.x + 3, b.y + 3, b.x + b.w - 3, b.y + b.h - 3); }
  }

  drawStar(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, color = COLORS.star) {
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.45 : r; pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr }); }
    g.fillStyle(0x8a5a00, 0.5); g.fillPoints(pts.map((p) => ({ x: p.x + 1, y: p.y + 2 })) as Phaser.Math.Vector2[], true);
    g.fillStyle(color); g.fillPoints(pts as Phaser.Math.Vector2[], true);
    g.fillStyle(0xffffff, 0.7); g.fillCircle(cx - r * 0.25, cy - r * 0.25, r * 0.18);
  }

  private drawBeam(g: Phaser.GameObjects.Graphics, i: number, fromLens = false) {
    const gd = this.world.s.guards[i];
    if (gd.mode === "ko" || gd.mode === "run") return;
    const k = this.world.cone(i);
    const caught = this.world.s.caught?.guard === i;
    // with art the beam starts at the lamp; its far end is exactly where the watchman can see
    const [lx, ly] = fromLens && this.art ? this.art.lens(this.world, i) : [k.ex, k.ey];
    const pts = fromLens ? [{ x: lx, y: ly + 3 }, { x: lx, y: ly - 3 }] : [{ x: k.ex, y: k.ey }];
    for (let sI = -1; sI <= 1; sI += 0.25) { const [x, y] = this.world.beamEnd(i, sI); pts.push({ x, y }); }
    g.fillStyle(caught ? COLORS.beamCaught : COLORS.beam, caught ? 0.42 : 0.26 + 0.04 * Math.sin(this.t * 6));
    g.fillPoints(pts as Phaser.Math.Vector2[], true);
  }

  private drawGuard(g: Phaser.GameObjects.Graphics, gd: GuardState, caught: boolean) {
    const r = guardRect(gd);
    const f = gd.face;
    const cx = gd.x;
    if (gd.mode === "ko") {
      // sitting asleep
      g.fillStyle(COLORS.guard); g.fillRoundedRect(cx - 16, gd.feet - 26, 32, 26, 8);
      g.fillStyle(COLORS.skin); g.fillCircle(cx + f * 4, gd.feet - 32, 9);
      g.fillStyle(0x1b2450); g.fillRect(cx + f * 4 - 10, gd.feet - 42, 20, 6);
      g.lineStyle(2, COLORS.white, 0.8);
      for (let k = 0; k < 3; k++) {
        const zt = (this.t * 0.8 + k / 3) % 1;
        const zx = cx + 10 + zt * 14, zy = gd.feet - 48 - zt * 26, s = 4 + k;
        g.beginPath(); g.moveTo(zx, zy); g.lineTo(zx + s, zy); g.lineTo(zx, zy + s); g.lineTo(zx + s, zy + s); g.strokePath();
      }
      return;
    }
    const bob = gd.mode === "walk" ? Math.abs(Math.sin(this.t * 6)) * 2 : 0;
    // legs
    g.fillStyle(0x1b2450); g.fillRect(cx - 9, r.y + 38, 7, 16); g.fillRect(cx + 2, r.y + 38, 7, 16);
    // body
    g.fillStyle(COLORS.guard); g.fillRoundedRect(cx - 13, r.y + 16 - bob, 26, 26, 8);
    // head, cap, moustache
    g.fillStyle(COLORS.skin); g.fillCircle(cx + f * 2, r.y + 10 - bob, 9);
    g.fillStyle(0x1b2450); g.fillRect(cx - 9 + f * 2, r.y - bob, 18, 6); g.fillRect(cx + f * 6, r.y + 3 - bob, f * 8, 3);
    g.fillStyle(0x5a3a22); g.fillRect(cx + f * 3 - 4, r.y + 13 - bob, 9, 3);
    g.fillStyle(0x000000); g.fillCircle(cx + f * 6, r.y + 8 - bob, 1.6);
    // flashlight
    g.fillStyle(COLORS.stripeY); g.fillRect(cx + (f > 0 ? 6 : -16), r.y + 8 + T.guard.h - T.guard.eyeUp - 10 - bob, 10, 6);
    if (caught) {
      g.fillStyle(0xff4d4d); g.fillRoundedRect(cx - 5, r.y - 30, 10, 18, 3); g.fillCircle(cx, r.y - 7, 3);
    }
  }

  private drawPip(g: Phaser.GameObjects.Graphics, c: CharState) {
    const f = c.face;
    const run = c.grounded && Math.abs(c.vx) > 20;
    const bob = run ? Math.abs(Math.sin(this.t * 18)) * 2 : 0;
    const sq = !c.grounded ? Math.min(3, Math.abs(c.vy) / 200) : 0;
    const cx = c.x + c.w / 2, by = c.y + c.h;
    if (c.inExit) { g.fillStyle(COLORS.exit, 0.35); g.fillCircle(cx, by - 13, 18); }
    // tail
    g.lineStyle(2, COLORS.pipDark, 1); g.lineBetween(cx - f * 9, by - 9, cx - f * 16, by - 14 - bob);
    // feet
    g.fillStyle(COLORS.pipDark); g.fillEllipse(cx - 5 + (run ? Math.sin(this.t * 18) * 3 : 0), by - 2, 7, 4); g.fillEllipse(cx + 5 - (run ? Math.sin(this.t * 18) * 3 : 0), by - 2, 7, 4);
    // body
    g.fillStyle(COLORS.pip); g.fillEllipse(cx, by - 11 - bob, 24 - sq, 19 + sq);
    // wind-up key
    g.fillStyle(0xd9a93a); g.fillRect(cx - f * 13 - 1, by - 16 - bob, 3, 6); g.fillCircle(cx - f * 15, by - 18 - bob + Math.sin(this.t * 10), 3);
    // ears
    g.fillStyle(COLORS.ear); g.fillCircle(cx - f * 2, by - 22 - bob, 5); g.fillCircle(cx + f * 5, by - 23 - bob, 5.5);
    // eye, nose
    g.fillStyle(0x111111); g.fillCircle(cx + f * 6, by - 14 - bob, 2.3);
    g.fillStyle(COLORS.ear); g.fillCircle(cx + f * 12, by - 10 - bob, 2);
  }

  private drawRumble(g: Phaser.GameObjects.Graphics, c: CharState) {
    const f = c.face;
    const run = c.grounded && Math.abs(c.vx) > 20;
    const step = run ? Math.sin(this.t * 12) : 0;
    const kicking = c.kickT > 0;
    const x = c.x, y = c.y, cx = x + c.w / 2;
    if (c.inExit) { g.fillStyle(COLORS.exit, 0.35); g.fillCircle(cx, y + 28, 34); }
    // legs
    g.fillStyle(COLORS.rumbleDark);
    if (kicking) {
      g.fillRect(cx - 10 - f * 2, y + 42, 9, 14);
      const kx = f > 0 ? x + c.w - 6 : x - 16;
      g.fillRect(kx, y + 40, 22, 9); g.fillRect(f > 0 ? kx + 18 : kx - 2, y + 37, 6, 14);
    } else {
      g.fillRect(cx - 12, y + 42 + Math.max(0, step) * 3, 9, 14 - Math.max(0, step) * 3);
      g.fillRect(cx + 3, y + 42 + Math.max(0, -step) * 3, 9, 14 - Math.max(0, -step) * 3);
    }
    // body
    g.fillStyle(COLORS.rumble); g.fillRoundedRect(x + 2, y + 14, c.w - 4, 30, 5);
    g.fillStyle(COLORS.rumbleDark); for (const rx of [x + 7, x + c.w - 9]) for (const ry of [y + 18, y + 38]) g.fillCircle(rx, ry, 1.6);
    g.fillStyle(0xffd08a, 0.8); g.fillRect(cx - 7, y + 22, 14, 10);
    // head
    g.fillStyle(COLORS.rumble); g.fillRoundedRect(cx - 10 + f * 2, y + 1, 20, 14, 4);
    g.lineStyle(2, COLORS.rumbleDark, 1); g.lineBetween(cx + f * 2, y + 1, cx + f * 2, y - 5); g.fillStyle(0xff5050); g.fillCircle(cx + f * 2, y - 6, 2.5);
    g.fillStyle(COLORS.eye); g.fillCircle(cx + f * 4, y + 8, 3.2); g.fillCircle(cx + f * 11, y + 8, 2.6);
    g.fillStyle(0x222222); g.fillCircle(cx + f * 5, y + 8, 1.3); g.fillCircle(cx + f * 11.5, y + 8, 1.1);
    // fists
    g.fillStyle(COLORS.rumbleDark);
    const sw = run ? step * 4 : 0;
    g.fillCircle(x + (f > 0 ? c.w + 1 : -1) + (kicking ? -f * 6 : 0), y + 30 + sw, 6);
    g.fillCircle(x + (f > 0 ? -1 : c.w + 1), y + 30 - sw, 6);
  }

  private drawMarker(g: Phaser.GameObjects.Graphics, c: CharState) {
    const cx = c.x + c.w / 2, y = c.y - 12 + Math.sin(this.t * 6) * 3;
    g.fillStyle(COLORS.white, 0.95); g.fillTriangle(cx - 7, y - 8, cx + 7, y - 8, cx, y);
  }
}
