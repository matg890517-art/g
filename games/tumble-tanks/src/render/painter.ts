/**
 * Battle drawing with the production art: tanks (TankRig), shells, debris, crates, shields,
 * enemy health bars and effects (explosion frames, muzzle flash, smoke, sparks, floating numbers).
 * Every sprite follows a physics body; nothing here changes the game.
 */
import { dpr } from "../ui/dpr";
import Phaser from "phaser";
import { Vec2 } from "planck";
import { PPM } from "../shared/physics/world";
import type { Battle, Crate, Debris, Enemy, Shell } from "../core/battle";
import type { Tank } from "../core/tank";
import { TankRig } from "../art/tankRig";
import { size } from "../art/art";
import { FONT } from "../ui/kit";

const DEBRIS = ["battle/debris_plate_01", "battle/debris_plate_02", "battle/debris_plate_03", "battle/debris_plate_04", "battle/debris_gear", "battle/debris_bolt"];

export class BattleView {
  private rigs = new Map<Tank, TankRig>();
  private shells = new Map<Shell, Phaser.GameObjects.Image>();
  private debris = new Map<Debris, Phaser.GameObjects.Image>();
  private crates = new Map<Crate, Phaser.GameObjects.Image>();
  private shields = new Map<Tank, Phaser.GameObjects.Image>();
  private bars = new Map<Enemy, { frame: Phaser.GameObjects.Image; fill: Phaser.GameObjects.Image }>();
  private debrisN = 0;
  private mineG: Phaser.GameObjects.Graphics;

  constructor(
    private s: Phaser.Scene,
    private b: Battle,
    private night: boolean,
  ) {
    this.mineG = s.add.graphics().setDepth(9);
  }

  /** Mine Toss mines of the local player's team are "ours" (green light). */
  private ours(team: string | undefined): boolean {
    return !!team && team === this.b.hero.team;
  }

  update(): void {
    const b = this.b;
    this.drawMines();
    // tanks
    const alive = new Set<Tank>([...b.heroes.map((h) => h.tank), ...b.enemies.filter((e) => e.tank.alive).map((e) => e.tank)]);
    for (const [t, rig] of this.rigs)
      if (!alive.has(t)) {
        rig.destroy();
        this.rigs.delete(t);
      }
    for (const t of alive) {
      let rig = this.rigs.get(t);
      const en = t.ref as Enemy | null;
      if (!rig) {
        rig = new TankRig(this.s, t, en ? en.def.kind : (b.heroOf(t)?.tankId ?? this.playerArt()), this.night);
        this.rigs.set(t, rig);
      }
      if (b.mode === "duel") rig.setTone(t.team === b.hero.team ? null : this.night ? 0xe8a8b0 : 0xffb0a4);
      rig.update(en ? false : b.mode === "journey" ? b.state === "down" || b.state === "lost" : !!b.heroOf(t)?.down);
      this.shield(t);
    }
    for (const [t, img] of this.shields)
      if (!alive.has(t)) {
        img.destroy();
        this.shields.delete(t);
      }
    // enemy bars
    for (const en of b.enemies) this.bar(en);
    if (b.mode !== "journey") this.tags();
    // shells
    this.sync(
      this.shells,
      b.shells,
      (sh) => {
        const key = sh.big ? "battle/big_shell" : sh.team === "player" ? "battle/player_shell" : "battle/enemy_shell";
        const len = Math.max(0.55, sh.r * 4.4) * PPM;
        const sz = size(key);
        const img = this.s.add.image(0, 0, key).setDepth(20).setDisplaySize(len, (len * sz.h) / sz.w);
        if (sh.burn > 0) img.setTint(0xff9a50); // Hot Shell
        else if (sh.seek > 0) img.setTint(0xffa0d8); // Seeker
        return img;
      },
      (sh, img) => {
        const p = sh.body.getPosition();
        const v = sh.body.getLinearVelocity();
        img.setPosition(p.x * PPM, p.y * PPM).setRotation(Math.atan2(v.y, v.x));
      },
    );
    // debris
    this.sync(
      this.debris,
      b.debris,
      (d) => {
        const key = DEBRIS[this.debrisN++ % DEBRIS.length];
        const m = Math.max(d.w, d.h) * 1.25 * PPM;
        const sz = size(key);
        const img = this.s.add.image(0, 0, key).setDepth(16).setDisplaySize(m, (m * sz.h) / sz.w);
        if (this.night) img.setTint(0xb8c0e8);
        return img;
      },
      (d, img) => {
        const p = d.body.getPosition();
        img.setPosition(p.x * PPM, p.y * PPM).setRotation(d.body.getAngle()).setAlpha(Math.min(1, 2.6 - d.age));
      },
    );
    // crates
    this.sync(
      this.crates,
      b.crates.filter((c) => !c.taken),
      () => this.s.add.image(0, 0, "battle/repair_crate").setDepth(16).setDisplaySize(0.95 * PPM, (0.95 * PPM * 85) / 96),
      (c, img) => {
        const p = c.body.getPosition();
        img.setPosition(p.x * PPM, p.y * PPM).setRotation(c.body.getAngle());
      },
    );
  }

  /** Land mines: a low steel dome with studs and a blinking red light (drawn in code; no kit art). */
  private drawMines(): void {
    const g = this.mineG;
    g.clear();
    const blink = Math.floor(this.s.time.now / 450) % 2 === 0;
    for (const m of this.b.mines) {
      if (!m.live) continue;
      const x = m.x * PPM;
      const y = m.y * PPM + 3;
      const w = 1.25 * PPM;
      const h = 0.46 * PPM;
      const cos = Math.cos(m.angle);
      const sin = Math.sin(m.angle);
      const P = (lx: number, ly: number) => ({ x: x + lx * cos - ly * sin, y: y + lx * sin + ly * cos });
      const dome: { x: number; y: number }[] = [];
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI + (i / 12) * Math.PI;
        dome.push(P((Math.cos(a) * w) / 2, Math.sin(a) * h));
      }
      const ours = this.ours(m.team); // Mine Toss: olive with a green light
      g.fillStyle(0x1a2240, 1).fillPoints(dome.map((p) => ({ x: p.x + (p.x - x) * 0.08, y: p.y + (p.y - y) * 0.12 + 1 })), true);
      g.fillStyle(ours ? (this.night ? 0x4f5f22 : 0x6f8a2e) : this.night ? 0x3a3f5a : 0x4d5574, 1).fillPoints(dome, true);
      const hi = P(-w * 0.18, -h * 0.62);
      g.fillStyle(0xffffff, 0.28).fillEllipse(hi.x, hi.y, w * 0.28, h * 0.22);
      for (const sx of [-0.32, 0.32]) {
        const st = P(sx * w, -h * 0.35);
        g.fillStyle(0x1a2240, 1).fillCircle(st.x, st.y, 3.2);
        g.fillStyle(0x9aa0b4, 1).fillCircle(st.x, st.y, 2);
      }
      const l = P(0, -h * 0.98);
      g.fillStyle(0x1a2240, 1).fillCircle(l.x, l.y, 5.5);
      g.fillStyle(ours ? (blink ? 0x5aff6a : 0x1a6a24) : blink ? 0xff3a2a : 0x6a1a14, 1).fillCircle(l.x, l.y, 3.8);
      if (blink) g.fillStyle(ours ? 0x8aff9a : 0xff6a4a, 0.35).fillCircle(l.x, l.y, 9);
    }
  }

  private playerArt(): string {
    return this.b.tankId;
  }

  /** Co-op and duel: a name and a health bar over every player tank (green = my team, red = the other). */
  private tagG: Phaser.GameObjects.Graphics | null = null;
  private tagT = new Map<number, Phaser.GameObjects.Text>();
  private tags(): void {
    const b = this.b;
    const g = (this.tagG ??= this.s.add.graphics().setDepth(31));
    g.clear();
    // the camera is zoomed out: keep names and bars readable on screen
    const k = Math.max(1, Math.min(2.4, (0.9 * dpr()) / this.s.cameras.main.zoom));
    for (const h of b.heroes) {
      let t = this.tagT.get(h.index);
      if (!t) {
        t = this.s.add.text(0, 0, h.index === b.me ? "You" : h.name.slice(0, 14), { fontFamily: FONT, fontSize: "20px", fontStyle: "800", color: "#ffffff" }).setOrigin(0.5, 1).setDepth(32).setStroke("#1a2240", 5);
        this.tagT.set(h.index, t);
      }
      const x = h.tank.x * PPM;
      const y = (h.tank.y - h.tank.spec.h - 1.55) * PPM;
      const mate = h.team === b.hero.team;
      t.setScale(k).setPosition(x, y - 9 * k).setAlpha(h.down ? 0.45 : 1).setColor(h.index === b.me ? "#ffe066" : mate ? "#bfffc6" : "#ffb3a6");
      if (h.down) continue;
      const w = 76 * k;
      const hp = Math.max(0, Math.min(1, h.tank.hp / h.tank.maxHp));
      g.fillStyle(0x1a2240, 1).fillRoundedRect(x - w / 2 - 2 * k, y - 5 * k, w + 4 * k, 12 * k, 5 * k);
      g.fillStyle(mate ? 0x58d06a : 0xff5a4a, 1).fillRoundedRect(x - w / 2, y - 3 * k, Math.max(2, w * hp), 8 * k, 3 * k);
    }
  }

  private sync<T>(map: Map<T, Phaser.GameObjects.Image>, list: readonly T[], make: (o: T) => Phaser.GameObjects.Image, place: (o: T, img: Phaser.GameObjects.Image) => void): void {
    const live = new Set(list);
    for (const [o, img] of map)
      if (!live.has(o)) {
        img.destroy();
        map.delete(o);
      }
    for (const o of list) {
      let img = map.get(o);
      if (!img) {
        img = make(o);
        map.set(o, img);
      }
      place(o, img);
    }
  }

  private shield(t: Tank): void {
    let img = this.shields.get(t);
    const on = t.shield > 0 && !(t === this.b.player && (this.b.state === "down" || this.b.state === "lost")) && !this.b.heroOf(t)?.down;
    if (!on) {
      img?.setVisible(false);
      return;
    }
    if (!img) {
      const w = (t.spec.w * 1.45 + 0.4) * PPM;
      const sz = size("battle/shield_bubble");
      img = this.s.add.image(0, 0, "battle/shield_bubble").setDepth(18).setOrigin(0.5, 0.92).setDisplaySize(w, (w * sz.h) / sz.w * 1.15);
      this.shields.set(t, img);
    }
    const blink = t.shield < 0.8 && Math.floor(t.shield * 10) % 2 === 0;
    const c = t.hull.getWorldPoint(new Vec2(0, t.spec.h / 2 + t.spec.wheelR * 1.4));
    img.setVisible(!blink).setAlpha(0.8).setPosition(c.x * PPM, c.y * PPM).setRotation(t.angle);
  }

  private bar(en: Enemy): void {
    const t = en.tank;
    let bar = this.bars.get(en);
    const show = t.alive && !en.def.boss && (en.awake || t.hp < t.maxHp);
    if (!show) {
      if (bar) {
        bar.frame.destroy();
        bar.fill.destroy();
        this.bars.delete(en);
      }
      return;
    }
    if (!bar) {
      const fr = this.s.add.image(0, 0, "battle/enemy_health_bar").setDepth(30).setDisplaySize(72, 12);
      const fi = this.s.add.image(0, 0, "battle/enemy_health_fill_red").setDepth(31).setOrigin(0, 0.5).setDisplaySize(64.8, 4.3);
      bar = { frame: fr, fill: fi };
      this.bars.set(en, bar);
    }
    const p = t.hull.getPosition();
    const x = p.x * PPM;
    const y = (p.y - t.spec.h - 1.4) * PPM;
    bar.frame.setPosition(x, y);
    const k = Math.max(0, t.hp / t.maxHp);
    const fs = size("battle/enemy_health_fill_red");
    bar.fill.setPosition(x - 32.4, y).setCrop(0, 0, fs.w * k, fs.h);
  }

  destroy(): void {
    for (const r of this.rigs.values()) r.destroy();
    for (const m of [this.shells, this.debris, this.crates, this.shields]) for (const i of m.values()) i.destroy();
    for (const b of this.bars.values()) {
      b.frame.destroy();
      b.fill.destroy();
    }
    this.mineG.destroy();
    this.tagG?.destroy();
    for (const t of this.tagT.values()) t.destroy();
  }
}

// ───────────────────────────── effects

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  color: number;
  /** Gravity on the particle (px/s²); default 600. */
  g?: number;
}

export class Fx {
  private sparksList: Spark[] = [];
  private g: Phaser.GameObjects.Graphics;
  private texts: Phaser.GameObjects.Text[] = [];
  shake = 0;
  constructor(private s: Phaser.Scene) {
    this.g = s.add.graphics().setDepth(52);
  }
  /** Explosion of size (metres): the kit's 5 frames + smoke + sparks. */
  boom(xm: number, ym: number, size: number): void {
    const x = xm * PPM;
    const y = ym * PPM;
    const d = Math.max(0.9, size * 4.2) * PPM;
    // a kill is a chain of fireballs, a shell hit is one
    const balls = size >= 1.2 ? 5 : size >= 0.6 ? 3 : 1;
    for (let i = 0; i < balls; i++) {
      const k = i === 0 ? 1 : 0.55 + Math.random() * 0.35;
      const ox = i === 0 ? 0 : (Math.random() - 0.5) * d * 0.9;
      const oy = i === 0 ? 0 : -Math.random() * d * 0.6;
      this.s.time.delayedCall(i * 70, () => {
        const ex = this.s.add.sprite(x + ox, y - d * 0.25 + oy, "battle/explosion_01").setDepth(50).setDisplaySize(d * k, d * k);
        ex.play("explode");
        ex.once("animationcomplete", () => ex.destroy());
      });
    }
    const puffs = size >= 0.6 ? 3 : 1;
    for (let i = 0; i < puffs; i++) this.smoke(x + (Math.random() - 0.5) * d * 0.5, y - d * 0.2, d * 0.5, 0.25 + i * 0.1);
    const n = Math.min(12, 4 + Math.round(size * 8));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (120 + Math.random() * 260) * Math.min(1.5, size * 1.5 + 0.4);
      this.sparksList.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 140, life: 0, max: 0.35 + Math.random() * 0.25, r: 2.5 + Math.random() * 3, color: i % 2 ? 0xffa23a : 0xffe066 });
    }
    if (size >= 0.6) this.shake = Math.max(this.shake, size >= 1 ? 0.35 : 0.18);
  }
  private smoke(x: number, y: number, w: number, delay: number): void {
    const img = this.s.add.image(x, y, "battle/smoke_puff").setDepth(49).setAlpha(0);
    img.setDisplaySize(w, w * 0.83);
    const sx = img.scaleX;
    const sy = img.scaleY;
    this.s.tweens.add({
      targets: img,
      alpha: { from: 0.8, to: 0 },
      y: y - w * 0.7,
      scaleX: sx * 1.6,
      scaleY: sy * 1.6,
      delay: delay * 1000,
      duration: 900,
      onComplete: () => img.destroy(),
    });
  }
  /** Muzzle flash along the barrel direction. */
  muzzle(xm: number, ym: number, dx = 1, dy = 0): void {
    const len = 1.1 * PPM;
    const fs = size("battle/muzzle_flash");
    const f = this.s.add
      .image(xm * PPM, ym * PPM, "battle/muzzle_flash")
      .setDepth(48)
      .setOrigin(0.04, 0.53) // the bright core sits at the muzzle
      .setDisplaySize(len, (len * fs.h) / fs.w)
      .setRotation(Math.atan2(dy, dx));
    this.s.tweens.add({ targets: f, alpha: 0, duration: 110, delay: 40, onComplete: () => f.destroy() });
    this.smoke(xm * PPM + dx * len * 0.6, ym * PPM + dy * len * 0.6, 0.6 * PPM, 0.02);
  }
  /** Hot Shell flames: orange embers rising from a burning tank `w` metres wide. */
  flame(xm: number, ym: number, w: number): void {
    const x = (xm + (Math.random() - 0.5) * w * 0.7) * PPM;
    const y = ym * PPM;
    this.sparksList.push({ x, y, vx: (Math.random() - 0.5) * 40, vy: -90 - Math.random() * 80, life: 0, max: 0.45 + Math.random() * 0.3, r: 4 + Math.random() * 4, color: Math.random() < 0.5 ? 0xff7a2a : 0xffc23a, g: -60 });
  }
  sparks(xm: number, ym: number, color = 0xffffff): void {
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2;
      this.sparksList.push({ x: xm * PPM, y: ym * PPM, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230, life: 0, max: 0.25, r: 3, color });
    }
  }
  /** Floating text (damage, +HP). */
  float(xm: number, ym: number, str: string, color = "#ffffff", size = 26): void {
    const t = this.texts.find((x) => !x.active) ?? this.s.add.text(0, 0, "", { fontFamily: FONT, fontStyle: "800" }).setOrigin(0.5).setDepth(60);
    if (!this.texts.includes(t)) this.texts.push(t);
    t.setActive(true).setVisible(true).setText(str).setFontSize(size).setColor(color).setStroke("#1a2240", 5).setAlpha(1);
    t.setPosition(xm * PPM, ym * PPM);
    this.s.tweens.add({ targets: t, y: t.y - 60, alpha: 0, duration: 800, ease: "Cubic.Out", onComplete: () => t.setActive(false).setVisible(false) });
  }
  update(dt: number): void {
    const g = this.g;
    g.clear();
    for (let i = this.sparksList.length - 1; i >= 0; i--) {
      const p = this.sparksList[i];
      p.life += dt;
      if (p.life >= p.max) {
        this.sparksList.splice(i, 1);
        continue;
      }
      const k = p.life / p.max;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.g ?? 600) * dt;
      g.fillStyle(0x1a2240, 1 - k).fillCircle(p.x, p.y, p.r * (1 - k * 0.5) + 1.5);
      g.fillStyle(p.color, 1 - k).fillCircle(p.x, p.y, p.r * (1 - k * 0.5));
    }
    this.shake = Math.max(0, this.shake - dt);
  }
}

