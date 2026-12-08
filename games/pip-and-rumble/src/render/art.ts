// Sprites from the ChatGPT art (public/art, prepared by tools/art.py). WorldView uses this layer
// when the textures are loaded; otherwise it draws its plain shapes.
import Phaser from "phaser";
import type { World } from "../sim/world";
import { TILE, type CharState } from "../sim/types";
import { Rig, hasRigs, preloadRigs, RIG_POINTS } from "./rig";
import { PipAnim, RumbleAnim, GuardAnim, type CharCtx } from "./anim";

export const ART_KEYS = [
  "pip-idle", "pip-run", "pip-jump", "rumble-idle", "rumble-run", "rumble-jump", "rumble-kick",
  "watchman-walk", "watchman-look", "watchman-asleep", "crate", "crate-big", "carton-wall", "gate", "lift",
  "button-light", "button-heavy", "exit", "star", "tile-wall", "tile-shelf", "background",
];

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

    // background: cover the level, cut top and bottom evenly
    if (!flat) {
      const bg = img("background").setOrigin(0, 0);
      const k = world.W / bg.width;
      const visH = world.H / k;
      const cut = (bg.height - visH) / 2;
      bg.setScale(k).setCrop(0, cut, bg.width, visH).setY(-cut * k);
      this.back.add(bg);
    } else {
      this.back.add(s.add.rectangle(0, 0, world.W, world.H, 0x1b2140).setOrigin(0));
    }

    // walls and shelves (a run of shelf tiles is one plank)
    const tg = s.add.graphics();
    for (let ty = 0; ty < world.rows; ty++) {
      let runStart = -1;
      for (let tx = 0; tx <= world.cols; tx++) {
        const v = tx < world.cols ? world.tileAt(tx, ty) : 0;
        if (v === 1) {
          this.back.add(img("tile-wall", tx * TILE, ty * TILE).setOrigin(0).setDisplaySize(TILE, TILE));
          if (ty > 0 && world.tileAt(tx, ty - 1) !== 1) { tg.fillStyle(0x6d7bb0, 0.9); tg.fillRect(tx * TILE, ty * TILE, TILE, 3); }
        }
        if (v === 2 && runStart < 0) runStart = tx;
        if (v !== 2 && runStart >= 0) {
          const w = (tx - runStart) * TILE;
          this.back.add(img("tile-shelf", runStart * TILE - 2, ty * TILE - 1).setOrigin(0).setDisplaySize(w + 4, Math.max(9, Math.min(14, w / 6))));
          runStart = -1;
        }
      }
    }
    this.back.add(tg);

    const e = lv.exit;
    const ew = e.w * TILE + 10;
    this.exit = img("exit", e.x * TILE + (e.w * TILE) / 2, (e.y + e.h) * TILE).setOrigin(0.5, 1);
    this.exit.setDisplaySize(ew, ew / (this.exit.width / this.exit.height));
    this.mid.add(this.exit);

    this.buttons = (lv.buttons ?? []).map((b) => img(b.heavy ? "button-heavy" : "button-light", b.x * TILE + TILE / 2, (b.y + 1) * TILE).setOrigin(0.5, 1));
    this.doors = world.s.doors.map((d) => img("gate", d.x + d.w / 2, d.y).setOrigin(0.5, 1));
    this.breaks = world.s.breaks.map((b) => {
      const i = img("carton-wall", b.x + b.w / 2, b.y).setOrigin(0.5, 0);
      i.setDisplaySize(b.h * (i.width / i.height), b.h);
      return i;
    });
    this.lifts = world.s.lifts.map(() => img("lift").setOrigin(0, 0));
    this.boxes = world.s.boxes.map((b) => img(b.big ? "crate-big" : "crate").setOrigin(0, 0).setDisplaySize(b.w, b.h));
    this.stars = lv.stars.map(() => img("star").setDisplaySize(24, 23));
    this.guards = world.s.guards.map(() => img("watchman-walk").setScale(this.kGuard));
    this.rumble = img("rumble-idle").setScale(this.kRumble);
    this.pip = img("pip-idle").setScale(this.kPip);
    this.mid.add([...this.buttons, ...this.doors, ...this.breaks, ...this.lifts, ...this.boxes, ...this.stars, ...this.guards, this.rumble, this.pip]);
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
    (lv.buttons ?? []).forEach((b, i) => this.buttons[i].setDisplaySize(30, s.pressed[i] ? 4 : 8));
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
