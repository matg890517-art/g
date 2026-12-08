// Sprites from the ChatGPT art (public/art, prepared by tools/art.py). WorldView uses this layer
// when the textures are loaded; otherwise it draws its plain shapes.
import Phaser from "phaser";
import type { World } from "../sim/world";
import { TILE, type CharState } from "../sim/types";
import { Rig, hasRigs, preloadRigs, RIG_POINTS } from "./rig";
import { PipAnim, RumbleAnim, GuardAnim, type CharCtx } from "./anim";
import { zoneOf, paintScale, paintLevel, paintBlockTile, paintGate, paintCracked, paintLift, paintButton, paintExit, paintGlow, toTexture, BUTTON } from "./paint";

export const ART_KEYS = [
  "pip-idle", "pip-run", "pip-jump", "rumble-idle", "rumble-run", "rumble-jump", "rumble-kick",
  "watchman-walk", "watchman-look", "watchman-asleep", "crate", "crate-big", "star",
];
// Walls, background, gates, cracked walls, lifts, buttons and the exit are painted in code (paint.ts).
let paintId = 0;

/** Loads every picture (relative path, works in any folder DareHop serves the build from). */
export function preloadArt(scene: Phaser.Scene) {
  for (const k of ART_KEYS) scene.load.image(k, `art/${k}.png`);
  preloadRigs(scene);
}
export function hasArt(scene: Phaser.Scene) { return ART_KEYS.every((k) => scene.textures.exists(k)); }

// On-screen heights in level pixels; all poses of one character share one scale.
const PIP_H = 32, RUMBLE_H = 62, GUARD_H = 62;
/** Where the flashlight lens is in the watchman pictures, relative to his feet (for drawing the beam). */
export const LENS = { dx: 26, dy: -28 };

type Img = Phaser.GameObjects.Image;

export class ArtLayer {
  readonly back: Phaser.GameObjects.Container; // background + tiles
  readonly mid: Phaser.GameObjects.Container; // objects and characters
  private exit!: Img;
  private buttons: Img[] = [];
  private caps: Img[] = [];
  private lamps: Img[] = [];
  private halos: Img[] = [];
  private exitGlow!: Img;
  private shadows!: Phaser.GameObjects.Graphics;
  private motes: { x: number; y: number; vx: number; vy: number; a: number; r: number }[] = [];
  private moteG!: Phaser.GameObjects.Graphics;
  private painted: string[] = [];
  private doors: Img[] = [];
  private breaks: Img[] = [];
  private lifts: Img[] = [];
  private boxes: Img[] = [];
  private stars: Img[] = [];
  private guards: Img[] = [];
  private pip!: Img;
  private rumble!: Img;
  // SVG rigs (used when loaded): animated characters
  private rigs: { pip: Rig; rumble: Rig; guards: { awake: Rig; asleep: Rig; anim: GuardAnim }[]; pipA: PipAnim; rumA: RumbleAnim } | null = null;
  private blinks: { rig: Rig; amount: number }[] = [];
  /** Dust puffs asked for by the animation this frame (level px). */
  dust: { x: number; y: number; n: number; big?: boolean }[] = [];
  private kPip: number;
  private kRumble: number;
  private kGuard: number;

  constructor(private scene: Phaser.Scene) {
    this.back = scene.add.container(0, 0);
    this.mid = scene.add.container(0, 0);
    const h = (k: string) => scene.textures.get(k).getSourceImage().height;
    this.kPip = PIP_H / h("pip-idle");
    this.kRumble = RUMBLE_H / h("rumble-idle");
    this.kGuard = GUARD_H / h("watchman-walk");
  }

  /** Builds the static picture and one sprite per object of the level. */
  build(world: World, flat: boolean) {
    this.back.removeAll(true);
    this.mid.removeAll(true);
    const s = this.scene, lv = world.lv;
    const img = (key: string, x = 0, y = 0) => s.add.image(x, y, key);

    // the painted level (wall, props, lamps, block masses, shelves) and the blocks around it
    for (const key of this.painted) if (s.textures.exists(key)) s.textures.remove(key);
    this.painted = [];
    const z = zoneOf(lv.id, lv.bonus);
    const k = paintScale(s, world.W, world.H);
    const tex = (cv: HTMLCanvasElement) => { const key = `paint-${++paintId}`; this.painted.push(key); return toTexture(s, key, cv); };
    const M = 24 * TILE;
    const blocks = tex(paintBlockTile(z, k));
    for (const [x, y, w, h] of [[-M, -M, M, world.H + 2 * M], [world.W, -M, M, world.H + 2 * M], [0, -M, world.W, M], [0, world.H, world.W, M]]) {
      this.back.add(s.add.tileSprite(x, y, w, h, blocks).setOrigin(0).setTileScale(1 / k));
    }
    // open bottom cells (pits) fall away into the dark below the level
    const pit = s.add.graphics();
    for (let x = 0; x < world.cols; x++) if (world.tileAt(x, world.rows - 1) !== 1) {
      pit.fillGradientStyle(0x150b24, 0x150b24, 0x07030d, 0x07030d, 1); pit.fillRect(x * TILE, world.H, TILE, M);
      pit.fillStyle(0x2a1b38, 1);
      if (world.tileAt(x - 1, world.rows - 1) === 1) pit.fillRect(x * TILE, world.H, 3, M);
      if (world.tileAt(x + 1, world.rows - 1) === 1) pit.fillRect((x + 1) * TILE - 3, world.H, 3, M);
    }
    this.back.add(pit);
    const pic = paintLevel(world, z, k, flat);
    this.back.add(img(tex(pic.cv)).setOrigin(0).setDisplaySize(world.W, world.H));
    // lamp glows flicker a little; dust drifts through the light
    if (!s.textures.exists("glow")) toTexture(s, "glow", paintGlow());
    const lampTint = parseInt(z.lamp.slice(1), 16);
    this.lamps = pic.lamps.map(([x, y]) => img("glow", x, y + 4).setDisplaySize(70, 70).setTint(lampTint).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5));
    this.back.add(this.lamps);
    this.moteG = s.add.graphics();
    this.back.add(this.moteG);
    const R = Phaser.Math.RND;
    this.motes = flat ? [] : Array.from({ length: 34 }, () => ({ x: R.between(0, world.W), y: R.between(0, world.H), vx: R.realInRange(-6, 6), vy: R.realInRange(-9, -3), a: R.realInRange(0.15, 0.45), r: R.realInRange(0.8, 1.8) }));

    const e = lv.exit;
    const ew = e.w * TILE + 10, eh = e.h * TILE + 24;
    this.exit = img(tex(paintExit(ew, eh, k)), e.x * TILE + (e.w * TILE) / 2, (e.y + e.h) * TILE).setOrigin(0.5, 1).setDisplaySize(ew, eh);
    this.exitGlow = img("glow", e.x * TILE + (e.w * TILE) / 2, (e.y + e.h / 2) * TILE + 6).setDisplaySize(ew * 1.6, eh * 1.4).setTint(0x7fe8ff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.25);
    this.mid.add([this.exitGlow, this.exit]);

    const btnTex = [false, true].map((heavy) => paintButton(heavy, k).map(tex));
    this.caps = (lv.buttons ?? []).map((b) => img(btnTex[b.heavy ? 1 : 0][1], b.x * TILE + TILE / 2, (b.y + 1) * TILE).setOrigin(0.5, 1).setDisplaySize(b.heavy ? BUTTON.heavyW : BUTTON.capW, BUTTON.capH));
    this.buttons = (lv.buttons ?? []).map((b) => img(btnTex[b.heavy ? 1 : 0][0], b.x * TILE + TILE / 2, (b.y + 1) * TILE).setOrigin(0.5, 1).setDisplaySize(BUTTON.baseW, BUTTON.baseH));
    this.doors = world.s.doors.map((d) => img(tex(paintGate(TILE - 4, d.h, k)), d.x + d.w / 2, d.y).setOrigin(0.5, 1));
    this.breaks = world.s.breaks.map((b, i) => img(tex(paintCracked(b.w, b.h, z, k, `${lv.id}-${i}`)), b.x + b.w / 2, b.y).setOrigin(0.5, 0).setDisplaySize(b.w, b.h));
    this.lifts = world.s.lifts.map((L) => img(tex(paintLift(L.w, L.h + 4, k))).setOrigin(0, 0).setDisplaySize(L.w, L.h + 4));
    this.boxes = world.s.boxes.map((b) => img(b.big ? "crate-big" : "crate").setOrigin(0, 0).setDisplaySize(b.w, b.h));
    this.halos = lv.stars.map((st) => img("glow", st.x * TILE + 16, st.y * TILE + 16).setDisplaySize(56, 56).setTint(0xffd23f).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.45));
    this.stars = lv.stars.map(() => img("star").setDisplaySize(26, 25));
    this.shadows = s.add.graphics();
    this.guards = world.s.guards.map(() => img("watchman-walk").setScale(this.kGuard));
    this.rumble = img("rumble-idle").setScale(this.kRumble);
    this.pip = img("pip-idle").setScale(this.kPip);
    this.mid.add([...this.caps, ...this.buttons, ...this.doors, ...this.breaks, ...this.lifts, ...this.boxes, ...this.halos, ...this.stars, this.shadows, ...this.guards, this.rumble, this.pip]);
    this.rigs = null;
    if (hasRigs(s)) {
      const guards = world.s.guards.map(() => ({ awake: new Rig(s, "watchman"), asleep: new Rig(s, "watchmanAsleep"), anim: new GuardAnim() }));
      const rumble = new Rig(s, "rumble"), pip = new Rig(s, "pip");
      for (const gr of guards) this.mid.add([gr.asleep.holder, gr.awake.holder]);
      this.mid.add([rumble.holder, pip.holder]);
      this.rigs = { pip, rumble, guards, pipA: new PipAnim(), rumA: new RumbleAnim() };
      this.guards.forEach((i) => i.setVisible(false)); this.rumble.setVisible(false); this.pip.setVisible(false);
    }
  }

  update(world: World, t: number) {
    const s = world.s, lv = world.lv;
    (lv.buttons ?? []).forEach((b, i) => this.caps[i].setY((b.y + 1) * TILE - (s.pressed[i] ? 2 : 6)));
    this.lamps.forEach((l, i) => l.setAlpha(0.42 + 0.06 * Math.sin(t * 7 + i * 2.1) + (Math.sin(t * 23 + i) > 0.985 ? -0.25 : 0)));
    lv.stars.forEach((st, i) => this.halos[i].setVisible(!s.stars[i]).setAlpha(0.35 + 0.15 * Math.sin(t * 4 + i)).setY(st.y * TILE + 16 + Math.sin(t * 3 + i) * 2));
    const inside = s.chars.filter((c) => c.inExit).length;
    this.exitGlow.setAlpha(0.22 + 0.05 * Math.sin(t * 3) + inside * 0.18);
    // dust in the air
    const dt = 1 / 60;
    this.moteG.clear();
    for (const m of this.motes) {
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.y < -4) { m.y = world.H + 4; m.x = Math.random() * world.W; }
      if (m.x < -4) m.x = world.W + 4; else if (m.x > world.W + 4) m.x = -4;
      this.moteG.fillStyle(0xfff4d6, m.a * (0.7 + 0.3 * Math.sin(t * 2 + m.x)));
      this.moteG.fillCircle(m.x, m.y, m.r);
    }
    // soft shadows under the toys and watchmen
    const sh = this.shadows; sh.clear();
    const shadow = (cx: number, feet: number, w: number, grounded: boolean) => {
      let fy = feet, k = 1;
      if (!grounded) {
        const tx = Math.floor(cx / TILE);
        let ty = Math.floor(feet / TILE);
        while (ty < world.rows && world.tileAt(tx, ty) === 0) ty++;
        fy = ty * TILE; k = Math.max(0, 1 - (fy - feet) / 160);
      }
      if (k <= 0 || fy >= world.H) return;
      sh.fillStyle(0x0a0418, 0.32 * k); sh.fillEllipse(cx, fy, w * (0.6 + 0.4 * k), 7 * k);
    };
    if (!this.hideToys) for (const c of s.chars) shadow(c.x + c.w / 2, c.y + c.h, c.w * 1.4, c.grounded);
    for (const g of s.guards) shadow(g.x, g.feet, 40, true);
    s.doors.forEach((d, i) => {
      const im = this.doors[i];
      const cur = Math.ceil(d.h - d.open);
      if (cur <= 0) { im.setVisible(false); return; }
      // the gate slides up into the ceiling: show only its lower part, bottom edge at the current height
      im.setVisible(true);
      const texH = im.height, texW = im.width;
      im.setScale((TILE - 4) / texW, d.h / texH);
      im.setPosition(d.x + d.w / 2, d.y + cur);
      im.setCrop(0, texH * (1 - cur / d.h), texW, texH * (cur / d.h));
    });
    s.breaks.forEach((b, i) => this.breaks[i].setVisible(!b.broken));
    s.lifts.forEach((L, i) => this.lifts[i].setPosition(L.x, L.y - 2).setDisplaySize(L.w, L.h + 4));
    s.boxes.forEach((b, i) => this.boxes[i].setVisible(!b.gone).setPosition(b.x, b.y));
    lv.stars.forEach((st, i) => this.stars[i].setVisible(!s.stars[i]).setPosition(st.x * TILE + 16, st.y * TILE + 16 + Math.sin(t * 3 + i) * 2).setAngle(Math.sin(t * 2 + i) * 6));

    if (this.rigs) { this.updateRigs(world, t); return; }
    s.guards.forEach((g, i) => {
      const im = this.guards[i];
      const walking = g.mode === "walk" && g.x1 !== g.x2; // a watchman who only turns stands still
      const key = g.mode === "ko" ? "watchman-asleep" : walking ? (Math.floor(t * 4 + i) % 2 ? "watchman-walk" : "watchman-look") : "watchman-look";
      if (im.texture.key !== key) im.setTexture(key);
      const ox = key === "watchman-asleep" ? 0.5 : 0.45;
      im.setFlipX(g.face < 0).setOrigin(g.face > 0 ? ox : 1 - ox, 1);
      const bob = walking ? Math.abs(Math.sin(t * 8)) * 1.5 : 0;
      im.setPosition(g.x, g.feet - bob);
    });

    const ch = (c: (typeof s.chars)[number], im: Img, who: "pip" | "rumble") => {
      const moving = c.grounded && Math.abs(c.vx) > 20;
      let key = `${who}-idle`;
      if (who === "rumble" && c.kickT > 0) key = "rumble-kick";
      else if (!c.grounded && c.vy !== 0) key = `${who}-jump`; // vy 0 before the first step (editor, level start)
      else if (moving) key = Math.floor(t * (who === "pip" ? 12 : 8)) % 2 ? `${who}-run` : `${who}-idle`;
      if (im.texture.key !== key) im.setTexture(key);
      const ox = key === "rumble-kick" ? 0.44 : 0.5;
      im.setFlipX(c.face < 0).setOrigin(c.face > 0 ? ox : 1 - ox, 1);
      const bob = moving ? Math.abs(Math.sin(t * (who === "pip" ? 18 : 12))) * (who === "pip" ? 1.5 : 2) : 0;
      // a little squash on landing and stretch while rising
      const k = who === "pip" ? this.kPip : this.kRumble;
      const st = !c.grounded ? Math.min(0.08, Math.abs(c.vy) / 6000) : 0;
      im.setScale(k * (1 - st), k * (1 + st));
      im.setPosition(c.x + c.w / 2, c.y + c.h + 1 - bob);
    };
    ch(s.chars[1], this.rumble, "rumble");
    ch(s.chars[0], this.pip, "pip");
  }

  private lastT = 0;
  private wonT = -1;
  hideToys = false;
  private updateRigs(world: World, t: number) {
    const R = this.rigs!, s = world.s;
    const dt = Math.min(0.05, Math.max(0, t - this.lastT)); this.lastT = t;
    this.wonT = s.status === "won" ? (this.wonT < 0 ? 0 : this.wonT + dt) : -1;
    this.dust = []; this.blinks = [];
    const ctx = (c: CharState, other: CharState): CharCtx => {
      const loaded = s.chars.some((o) => o !== c && o.y + o.h === c.y && o.x < c.x + c.w && c.x < o.x + o.w)
        || s.boxes.some((b) => !b.gone && b.y + b.h === c.y && b.x < c.x + c.w && c.x < b.x + b.w);
      const onOther = c.y + c.h === other.y && c.x < other.x + other.w && other.x < c.x + c.w;
      let edge = 0;
      if (c.grounded) {
        const probe = (x: number) => world.blockedBelow({ x, y: c.y, w: 2, h: c.h, rx: 0, ry: 0, vx: 0, vy: 0, grounded: false });
        if (!probe(c.x + c.w / 2 - 1)) edge = probe(c.x) ? 1 : -1;
      }
      return { c, other, s, world, t, dt, loaded, rideMoving: onOther && Math.abs(other.vx) > 20, edge };
    };
    let [pc, rc] = s.chars;
    // level won: both toys walk into the middle of the exit, cheer, and go through it
    let alpha = 1;
    if (this.wonT >= 0) {
      const e = world.lv.exit, mid = (e.x + e.w / 2) * TILE;
      const walk = (c: CharState, off: number): CharState => {
        const x0 = c.x + c.w / 2, tx = mid + off;
        const k = Math.min(1, this.wonT / 0.55);
        const x = x0 + (tx - x0) * k;
        const moving = k < 1 && Math.abs(tx - x0) > 2;
        return { ...c, x: x - c.w / 2, vx: moving ? Math.sign(tx - x0) * 90 : 0, face: moving ? (Math.sign(tx - x0) as 1 | -1) || c.face : 1 };
      };
      pc = walk(pc, 14); rc = walk(rc, -10);
      alpha = this.wonT < 1.0 ? 1 : Math.max(0, 1 - (this.wonT - 1.0) / 0.35);
    }
    const rp = R.rumA.pose(ctx(rc, pc));
    R.rumble.apply(rp.pose); R.rumble.place(rc.x + rc.w / 2, rc.y + rc.h + 1, rc.face, rp.fx.flip, alpha);
    const pp = R.pipA.pose(ctx(pc, rc));
    R.pip.apply(pp.pose); R.pip.place(pc.x + pc.w / 2, pc.y + pc.h + 1, pc.face, pp.fx.flip, alpha);
    this.dust.push(...(rp.fx.dust ?? []), ...(pp.fx.dust ?? []));
    if (this.hideToys) { R.rumble.setVisible(false); R.pip.setVisible(false); this.dust = []; this.blinks = []; }
    this.blinks.push({ rig: R.rumble, amount: rp.fx.blink }, { rig: R.pip, amount: pp.fx.blink });
    s.guards.forEach((g, i) => {
      const gr = R.guards[i];
      const spotted = s.status === "caught" && s.caught?.guard === i;
      const r = gr.anim.pose(g, spotted, t, dt);
      if (r.fx.asleep) {
        gr.awake.setVisible(false); gr.asleep.setVisible(true);
        gr.asleep.apply(r.pose); gr.asleep.place(g.x, g.feet + 1, g.face, 1, r.fx.alpha ?? 1);
      } else {
        gr.asleep.setVisible(false); gr.awake.setVisible(true);
        gr.awake.apply(r.pose); gr.awake.place(g.x, g.feet + 1, g.face, r.fx.flip, r.fx.alpha ?? 1);
        this.blinks.push({ rig: gr.awake, amount: r.fx.blink });
      }
    });
  }

  /** Where the beam starts: the lamp in the watchman's hand (rig), or the fixed offset (sprites). */
  lens(world: World, i: number): [number, number] {
    const g = world.s.guards[i];
    if (this.rigs) { const L = RIG_POINTS.watchman.lens; return this.rigs.guards[i].awake.point("armLamp", L[0], L[1]); }
    return [g.x + g.face * LENS.dx, g.feet + LENS.dy];
  }

  /** Eyelids for blinking (drawn over the rigs' heads). */
  drawLids(g: Phaser.GameObjects.Graphics) {
    for (const { rig, amount } of this.blinks) {
      if (amount <= 0.05) continue;
      const P = RIG_POINTS[rig.name];
      for (const [ex, ey, rx, ry] of P.eyes) {
        const [x, y] = rig.point("head", ex, ey);
        const k = rig.scaleOf("head");
        const h = ry * 2 * k * Math.min(1, amount * 1.6);
        g.fillStyle(P.lid, 1);
        g.fillEllipse(x, y - ry * k + h / 2, rx * 2.15 * k, h);
      }
    }
  }
}
