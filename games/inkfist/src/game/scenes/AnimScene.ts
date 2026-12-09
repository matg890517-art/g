import Phaser from "phaser";
import { ATTACK_DEFS, Blender, CLIPS, STRIDE, STRIKE_LIMB, airPhase, attackTime, locoPose, runWeight, sampleClip, sampleMove, type AnimFace } from "../../core/anim";
import { HERO, ENEMIES, PROPS } from "../../core/data";
import { copyPose, HERO_ARM_SCALE, joints, type Pose } from "../../core/pose";
import { DT } from "../../core/sim";
import { COL, enemyLook, holdFrame, penOf } from "../draw";
import { Fx, limbTip, swooshTip } from "../fx";
import { INK, disc, drawAxe, drawBow, drawStickman, drawSword, heroLook, tube, type Look, type Pen, type View } from "../stickman";
import { txt } from "../ui";

/**
 * One piece of a demo: stand in a loop, walk / run on the spot (act: a one-off move over it), attack,
 * jump (with a kick), get hit, get up, or play one clip by its own time (over: the standing loop under it; fly: leap speed).
 */
type Seg =
  | { stand: string; dur: number }
  | { move: number; kind: "plain" | "fight" | "hold"; dur: number; act?: string }
  | { attack: string }
  | { jump: true; kick?: string }
  | { hurt: "hurt" | "hurtHigh" | "hurtLow"; dur: number }
  | { getup: true }
  | { clip: string; dur?: number; over?: string; fly?: number };
/** sword / bow: drawn the whole demo; prop: a crate shows while it is held. */
interface Demo { label: string; segs: Seg[]; sword?: boolean; axe?: boolean; bow?: boolean; prop?: boolean }
type Limb = "handF" | "handB" | "footF" | "sword";

const G = 26; // gravity, as in the game
const AIR_T = (2 * HERO.jumpSpeed) / G;
const SLAM_UP = 10.5; // the Warlord's leap speed (sim stepSlam)
const ST = (dur = 0.45): Seg => ({ stand: "stance", dur });
const atk = (...ids: string[]): Seg[] => [ST(0.5), ...ids.map((attack) => ({ attack })), ST(0.4)];
const NO_PEN: Pen = { tri() {} };

function segLen(s: Seg): number {
  if ("stand" in s || "move" in s || "hurt" in s) return s.dur;
  if ("attack" in s) return ATTACK_DEFS[s.attack].dur;
  if ("jump" in s) return AIR_T + CLIPS.land.dur;
  if ("clip" in s) return s.dur ?? CLIPS[s.clip].dur;
  return CLIPS.getup.dur + 0.2;
}

/** Plays one demo with the game's own clips and cross-fades, at the game's 60 steps a second. */
class Runner {
  blend = new Blender();
  pose: Pose = sampleClip(CLIPS.stance, 0);
  face: AnimFace = "fight";
  t = 0; // time inside the demo
  simT = 0; // time played in total
  y = 0; // height off the ground (jumps)
  dist = 0; // ground travelled (walk / run)
  phase = 0;
  hit = 0; // time left on the hit marker
  hitLimb: Limb = "handF";
  hitNow = false; // the blow landed this step (splash)
  landNow = false; // feet touched down this step (dust)
  strike: { id: string; ct: number } | null = null; // attack in progress (swoosh)
  bow = -1;
  holding = false;
  fx = new Fx();
  readonly len: number;
  constructor(readonly demo: Demo) {
    this.len = demo.segs.reduce((n, s) => n + segLen(s), 0);
  }

  reset() {
    this.blend = new Blender();
    this.pose = sampleClip(CLIPS.stance, 0);
    this.t = this.simT = this.y = this.dist = this.phase = this.hit = 0;
    this.bow = -1;
    this.fx = new Fx();
  }

  /** Moves on one game step (1/60 s) and works out the pose for the new moment. */
  step() {
    this.simT += DT;
    this.t += DT;
    if (this.t >= this.len) this.t -= this.len;
    const prevT = this.t - DT; // where the last step was, to catch the hit moment
    let s0 = 0, i = 0;
    while (i < this.demo.segs.length - 1 && this.t >= s0 + segLen(this.demo.segs[i])) s0 += segLen(this.demo.segs[i++]);
    const seg = this.demo.segs[i];
    const local = this.t - s0, prevLocal = prevT - s0;
    const stance = sampleClip(CLIPS[this.demo.sword ? "swordIdle" : this.demo.axe ? "axeIdle" : "stance"], this.simT);
    let id = `seg${i}`, fade = 0.12, target: Pose;
    this.y = 0;
    this.bow = -1;
    this.face = "fight";
    this.strike = null;
    this.holding = false;
    this.hit = Math.max(0, this.hit - DT);
    this.fx.update(DT, () => 0);
    const strike = (aid: string, p: number, prevP: number, rest: Pose) => {
      const def = ATTACK_DEFS[aid], c = CLIPS[aid];
      const out: { face?: AnimFace } = {};
      const ct = attackTime(c, p, def.hit);
      const pose = sampleMove(c, ct, rest, out);
      this.face = out.face ?? "fight";
      this.strike = { id: aid, ct };
      if (prevP < def.hit && p >= def.hit) { this.hit = 0.2; this.hitLimb = STRIKE_LIMB[aid] ?? "handF"; this.hitNow = true; }
      // the string comes back to the cheek, then lets go on the hit frame
      if (aid === "shot" || aid === "e_shot") this.bow = p < def.hit ? Math.min(1, p / (def.hit * 0.75)) : 0;
      return pose;
    };
    if ("stand" in seg) {
      target = sampleClip(CLIPS[seg.stand], this.simT);
      if (seg.stand === "calm") this.face = "calm";
      this.holding = seg.stand === "holdIdle";
    } else if ("move" in seg) {
      this.dist += seg.move * DT;
      this.phase = (this.phase + (seg.move * DT) / (STRIDE.walk + (STRIDE.run - STRIDE.walk) * runWeight(seg.move))) % 1;
      target = locoPose(this.phase, seg.move, seg.kind);
      id = "move";
      if (seg.kind === "plain") this.face = "calm";
      this.holding = seg.kind === "hold";
      const c = seg.act ? CLIPS[seg.act] : null;
      if (c && local < c.dur) {
        const out: { face?: AnimFace } = {};
        target = sampleMove(c, local, target, out);
        this.face = out.face ?? this.face;
        id = "act:" + seg.act;
        fade = 0.04;
      }
    } else if ("attack" in seg) {
      const d = ATTACK_DEFS[seg.attack].dur;
      target = strike(seg.attack, local / d, Math.max(0, prevLocal) / d, stance);
      fade = 0.05;
      this.holding = seg.attack === "swing";
    } else if ("jump" in seg) {
      if (local < AIR_T) {
        const vy = HERO.jumpSpeed - G * local;
        this.y = HERO.jumpSpeed * local - (G / 2) * local * local;
        const air = sampleClip(CLIPS.air, airPhase(vy, HERO.jumpSpeed));
        const kd = seg.kick ? ATTACK_DEFS[seg.kick].dur : 0, k0 = 0.12;
        if (seg.kick && local >= k0 && local < k0 + kd) {
          target = strike(seg.kick, (local - k0) / kd, Math.max(0, prevLocal - k0) / kd, air);
          id = "kick";
          fade = 0.05;
        } else { target = air; id = "air"; fade = 0.06; }
      } else {
        if (prevLocal < AIR_T) this.landNow = true;
        target = sampleClip(CLIPS.land, local - AIR_T, stance); id = "land"; fade = 0.04;
      }
    } else if ("hurt" in seg) {
      target = sampleClip(CLIPS[seg.hurt], local);
      fade = 0.04;
      this.face = "hurt";
    } else if ("clip" in seg) {
      const c = CLIPS[seg.clip];
      const out: { face?: AnimFace } = {};
      target = sampleMove(c, local, seg.over ? sampleClip(CLIPS[seg.over], this.simT) : stance, out);
      this.face = out.face ?? "fight";
      id = "clip:" + seg.clip;
      fade = seg.clip === "slamHit" ? 0.03 : 0.05;
      if (seg.fly) this.y = Math.max(0, seg.fly * local - (G / 2) * local * local);
      if (seg.clip === "slamHit" && prevLocal <= 0) this.landNow = true;
      if (seg.clip === "bowDraw") this.bow = Math.min(1, local / c.dur);
      this.holding = seg.clip === "pickup" && local > 0.12;
    } else {
      target = local < CLIPS.getup.dur ? sampleClip(CLIPS.getup, local, stance) : stance;
      if (local < CLIPS.getup.dur) this.face = "hurt";
      if (prevLocal <= 0) this.pose = copyPose(CLIPS.getup.keys[0].p as Pose);
      fade = 0.05;
    }
    if (this.demo.bow && this.bow < 0) this.bow = 0;
    if (!this.demo.prop) this.holding = false;
    this.pose = this.blend.step(id, target, DT, fade, this.pose);
  }
}

const HERO_DEMOS: Demo[] = [
  { label: "calm", segs: [{ stand: "calm", dur: 3.2 }] },
  { label: "fight stance", segs: [ST(2)] },
  { label: "walk (fists up)", segs: [{ move: 2.6, kind: "fight", dur: 3 }] },
  { label: "run", segs: [{ move: HERO.runSpeed, kind: "plain", dur: 3 }] },
  { label: "run (fists up)", segs: [{ move: HERO.runSpeed, kind: "fight", dur: 3 }] },
  { label: "jump + land", segs: [ST(0.5), { jump: true }, ST(0.5)] },
  { label: "jab", segs: atk("jab") },
  { label: "cross", segs: atk("cross") },
  { label: "high kick", segs: atk("highkick") },
  { label: "uppercut", segs: atk("uppercut") },
  { label: "spin kick", segs: atk("spin") },
  { label: "sweep", segs: atk("sweep") },
  { label: "low kick", segs: atk("lowkick") },
  { label: "air punch (J)", segs: [ST(0.5), { jump: true, kick: "airpunch" }, ST(0.4)] },
  { label: "dive kick (K)", segs: [ST(0.5), { jump: true, kick: "divekick" }, ST(0.4)] },
  { label: "J: punches", segs: atk("jab", "cross", "uppercut") },
  { label: "K: kicks", segs: atk("lowkick", "highkick", "spin") },
];
const WEAPON_DEMOS: Demo[] = [
  { label: "sword 1-2-3", segs: [{ stand: "swordIdle", dur: 0.5 }, { attack: "slash1" }, { attack: "slash2" }, { attack: "slash3" }, { stand: "swordIdle", dur: 0.4 }], sword: true },
  { label: "axe 1-2", segs: [{ stand: "axeIdle", dur: 0.5 }, { attack: "axe1" }, { attack: "axe2" }, { stand: "axeIdle", dur: 0.4 }], axe: true },
  { label: "swing a prop", segs: [{ stand: "holdIdle", dur: 0.5 }, { attack: "swing" }, ST(0.4)], prop: true },
  { label: "pick up, carry, throw", segs: [ST(0.4), { clip: "pickup" }, { stand: "holdIdle", dur: 0.5 }, { move: 2.6, kind: "hold", dur: 1 }, { clip: "throw" }, ST(0.4)], prop: true },
  { label: "throw while walking", segs: [{ move: 2.6, kind: "fight", dur: 0.6 }, { move: 2.6, kind: "fight", dur: 0.8, act: "throw" }] },
  { label: "bow shot", segs: atk("shot"), bow: true },
  { label: "block", segs: [ST(0.5), { clip: "blockHit" }, ST(0.3), { clip: "blockHit" }, ST(0.4)] },
  { label: "grab + toss", segs: [ST(0.4), { clip: "toss" }, ST(0.5)] },
];
const OTHER_DEMOS: Demo[] = [
  { label: "hurt (body, head, legs)", segs: [ST(0.4), { hurt: "hurt", dur: 0.3 }, ST(0.4), { hurt: "hurtHigh", dur: 0.3 }, ST(0.4), { hurt: "hurtLow", dur: 0.3 }, ST(0.4)] },
  { label: "get up", segs: [{ getup: true }, ST(0.6)] },
  { label: "enemy punch", segs: atk("e_punch") },
  { label: "Quill draw + shot", segs: [ST(0.4), { clip: "bowDraw" }, { clip: "bowRelease" }, ST(0.4)], bow: true },
  { label: "guard bash + block", segs: [{ stand: "block", dur: 0.5 }, { attack: "e_bash" }, { stand: "block", dur: 0.4 }, { clip: "blockHit", over: "block" }, { stand: "block", dur: 0.4 }] },
  { label: "Brute smash", segs: atk("e_smash") },
  { label: "Warlord slash", segs: [{ stand: "swordIdle", dur: 0.5 }, { attack: "b_slash" }, { stand: "swordIdle", dur: 0.4 }], sword: true },
  { label: "Warlord slam", segs: [{ stand: "swordIdle", dur: 0.4 }, { clip: "slamWind" }, { clip: "slamAir", dur: (2 * SLAM_UP) / G, fly: SLAM_UP }, { clip: "slamHit" }, { stand: "swordIdle", dur: 0.4 }], sword: true },
];
const SKINS = ["hero", "brawler", "archer", "guard", "brute", "warlord"];
const SPEEDS = [1, 0.5, 0.25, 0.1];

/**
 * Test page (?anim): every animation playing on the hero or an enemy colour, with slow motion and frame stepping.
 * A red ring marks the frame each blow lands (the same frame the game deals the damage), with the game's
 * swoosh trail, ink splash and dust.
 */
export class AnimScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private rows: { label: string; runners: Runner[] }[] = [];
  private shown: { label: string; runners: Runner[] }[] = [];
  private clock = 0;
  private speed = 0;
  private paused = false;
  private skin = 0;
  private bar!: Phaser.GameObjects.Text;
  private help!: Phaser.GameObjects.Text;

  constructor() {
    super("anim");
  }

  create() {
    this.cameras.main.setBackgroundColor(COL.paper);
    this.g = this.add.graphics();
    const all = [
      { label: "fists, moving, jumping", runners: HERO_DEMOS.map((d) => new Runner(d)) },
      { label: "weapons and one-off moves", runners: WEAPON_DEMOS.map((d) => new Runner(d)) },
      { label: "hit reactions and enemies", runners: OTHER_DEMOS.map((d) => new Runner(d)) },
    ];
    const q = new URLSearchParams(location.search);
    const only = Number(q.get("anim"));
    // &at=1.25 starts paused at that moment (to look at one frame); &one=7 shows the 7th figure alone
    if (q.has("at")) { this.clock = Math.max(0, Number(q.get("at")) || 0); this.paused = true; }
    this.rows = only >= 1 && only <= all.length ? [all[only - 1]] : all;
    this.shown = this.rows;
    const one = Number(q.get("one")), flat = this.rows.flatMap((r) => r.runners);
    if (one >= 1 && one <= flat.length) this.shown = [{ label: "", runners: [flat[one - 1]] }];
    this.bar = txt(this, 8, 4, "", 14, "#1d1b22").setOrigin(0, 0);
    this.help = txt(this, 8, 22, "Space pause · → one frame · S speed · C colour · R restart · tap a figure · Esc menu", 11, "#6b6255").setOrigin(0, 0);
    this.layout();
    const kb = this.input.keyboard;
    kb?.on("keydown-SPACE", () => (this.paused = !this.paused));
    kb?.on("keydown-RIGHT", () => { this.paused = true; this.clock += DT; });
    kb?.on("keydown-S", () => (this.speed = (this.speed + 1) % SPEEDS.length));
    kb?.on("keydown-C", () => (this.skin = (this.skin + 1) % SKINS.length));
    kb?.on("keydown-R", () => this.restart());
    kb?.on("keydown-ESC", () => this.scene.start("menu"));
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (p.y < 40) { this.tapBar(p.x); return; }
      if (this.shown !== this.rows) { this.shown = this.rows; this.layout(); return; }
      const hit = this.slots.find((s) => p.x >= s.x && p.x < s.x + s.w && p.y >= s.y && p.y < s.y + s.h);
      if (hit) { this.shown = [{ label: "", runners: [hit.r] }]; this.layout(); }
    });
    this.scale.on("resize", () => this.layout());
  }

  /** The top bar's buttons, left to right: speed, pause, +1 frame, colour, restart. */
  private buttons: { x0: number; x1: number; act: () => void }[] = [];
  private tapBar(x: number) {
    this.buttons.find((b) => x >= b.x0 && x < b.x1)?.act();
  }

  private restart() {
    this.clock = 0;
    for (const row of this.rows) for (const r of row.runners) r.reset();
  }

  private labels: Phaser.GameObjects.Text[] = [];
  private slots: { x: number; y: number; w: number; h: number; r: Runner }[] = [];
  private k = 40;

  private layout() {
    for (const l of this.labels) l.destroy();
    this.labels = [];
    for (const b of this.btnTexts) b.destroy();
    this.btnTexts = [];
    const W = this.scale.width, H = this.scale.height - 42;
    const rows = this.shown;
    const longest = Math.max(...rows.map((r) => r.runners.length));
    let best = { k: 0, cols: longest };
    for (let cols = 1; cols <= longest; cols++) {
      const lines = rows.reduce((n, r) => n + Math.ceil(r.runners.length / cols), 0);
      const k = Math.min(W / cols / 2.2, (H / lines - 20) / 3.6);
      if (k > best.k) best = { k, cols };
    }
    const cols = best.cols;
    const lines = rows.reduce((n, r) => n + Math.ceil(r.runners.length / cols), 0);
    const cw = W / cols, ch = H / lines;
    this.k = best.k;
    this.slots = [];
    let line = 0;
    for (const row of rows) {
      row.runners.forEach((r, i) => this.slots.push({ x: (i % cols) * cw, y: 42 + (line + Math.floor(i / cols)) * ch, w: cw, h: ch, r }));
      line += Math.ceil(row.runners.length / cols);
    }
    for (const s of this.slots) this.labels.push(txt(this, s.x + s.w / 2, s.y + s.h - 2, s.r.demo.label, 12, "#1d1b22").setOrigin(0.5, 1));
    // buttons
    const names: [string, () => void][] = [
      ["speed", () => (this.speed = (this.speed + 1) % SPEEDS.length)],
      ["pause", () => (this.paused = !this.paused)],
      ["+1 frame", () => { this.paused = true; this.clock += DT; }],
      ["colour", () => (this.skin = (this.skin + 1) % SKINS.length)],
      ["restart", () => this.restart()],
    ];
    // narrow screens (phones held upright): buttons get the second line, the key help is hidden
    const narrow = W < 640;
    this.help.setVisible(!narrow);
    this.buttons = [];
    let x = W;
    for (let i = names.length - 1; i >= 0; i--) {
      const t = txt(this, x - 8, narrow ? 22 : 4, `[ ${names[i][0]} ]`, 14, "#a3322a").setOrigin(1, 0);
      this.btnTexts.push(t);
      this.buttons.push({ x0: x - 8 - t.width - 4, x1: x - 4, act: names[i][1] });
      x -= t.width + 10;
    }
  }
  private btnTexts: Phaser.GameObjects.Text[] = [];

  private look(face: AnimFace, wind: number, t: number): Look {
    const id = SKINS[this.skin];
    if (id === "hero") return heroLook({ face, time: t, wind, blink: (face === "fight" || face === "calm") && t % 3.4 < 0.12 });
    return enemyLook(ENEMIES[id], { face, time: t });
  }

  update(_t: number, delta: number) {
    if (!this.paused) this.clock += Math.min(0.1, delta / 1000) * SPEEDS[this.speed];
    for (const row of this.rows) for (const r of row.runners) while (r.simT + DT / 2 < this.clock) r.step();
    const skin = SKINS[this.skin];
    this.bar.setText(`?anim  ${SPEEDS[this.speed]}×${this.paused ? "  paused" : ""}  ·  ${skin}  ·  ${this.clock.toFixed(2)} s`);
    const g = this.g;
    g.clear();
    const pen = penOf(g);
    const scale = skin === "hero" ? 1 : ENEMIES[skin].scale;
    for (const s of this.slots) {
      const r = s.r;
      const k = this.k / Math.max(1, scale * 0.95);
      const ox = s.x + s.w / 2, oy = s.y + s.h - 22;
      // ground: dashes slide by at the walking / running speed, so sliding feet show
      g.fillStyle(0xd9ccb0, 1);
      g.fillRect(s.x + 6, oy, s.w - 12, 3);
      const off = (r.dist * k) % 24;
      g.fillStyle(0xbfae8c, 1);
      for (let x = s.x + 6 - off + 24; x < s.x + s.w - 10; x += 24) g.fillRect(x, oy + 5, 10, 2);
      const look = this.look(r.face, r.demo.segs.some((q) => "move" in q && q.move > 4) ? 6 : 0, r.simT);
      const view = { ox, oy, k };
      const J = joints(r.pose, 0, r.y, 1, look.scale, look.mark === "hero" ? HERO_ARM_SCALE : 1);
      const boss = skin === "warlord";
      // effects the game draws: the swoosh behind the strike, ink where it lands, dust on landing
      if (r.strike) {
        const tip = swooshTip(r.strike.id, r.strike.ct, J, boss);
        if (tip) r.fx.trailTo(0, tip, boss ? 0x8a1f17 : look.line, (STRIKE_LIMB[r.strike.id] === "sword" ? 0.16 : 0.12) * look.scale);
      }
      if (r.hitNow) {
        r.hitNow = false;
        const tip = limbTip(J, r.hitLimb, boss);
        r.fx.splash(tip.x + 0.1, tip.y, 1, INK, r.strike?.id === "slash3" || r.strike?.id === "spin" ? 1.6 : 1);
        if (r.strike?.id === "sweep") r.fx.dust(0.7 * look.scale, 0, 6, 0.9, 1);
      }
      if (r.landNow) { r.landNow = false; r.fx.dust(0, 0, boss ? 12 : 4, boss ? 2.4 : 0.5); }
      drawStickman(pen, J, look, view);
      r.fx.draw(NO_PEN, view, pen); // trails over the figure, under the sword (as in the game)
      if (r.demo.sword) drawSword(pen, view, J.handF, J.elbowF, boss ? 1.5 : 0.95, look.scale);
      if (r.demo.axe) drawAxe(pen, view, J.handF, J.elbowF, look.scale);
      if (r.bow >= 0) drawBow(pen, view, J.handF, 1, r.bow, look.scale, look.line);
      if (r.holding) drawCrate(pen, view, J);
      r.fx.draw(pen, view, NO_PEN);
      if (r.hit > 0) {
        const p = limbTip(J, r.hitLimb, boss);
        const c = { x: view.ox + p.x * k, y: view.oy - p.y * k };
        const a = r.hit / 0.2;
        disc(pen, c, (0.16 + 0.12 * (1 - a)) * k, 0xd6402f, 0.55 * a);
        disc(pen, c, 0.07 * k, 0xd6402f, a);
      }
    }
  }
}

/** A crate in both hands, the way the game holds props (the art is a picture in the game; a drawn box here). */
function drawCrate(pen: Pen, v: View, J: ReturnType<typeof joints>) {
  const { w, h } = PROPS.crate;
  const f = holdFrame(J, h);
  const ux = Math.cos(f.a), uy = Math.sin(f.a); // along the forearms ("up" for the crate)
  const S = (a: number, b: number) => ({ x: v.ox + (f.x + uy * a + ux * b) * v.k, y: v.oy - (f.y - ux * a + uy * b) * v.k });
  const c = [S(-w / 2, -h / 2), S(w / 2, -h / 2), S(w / 2, h / 2), S(-w / 2, h / 2)];
  const edge = [...c, c[0]];
  pen.tri(c[0].x, c[0].y, c[1].x, c[1].y, c[2].x, c[2].y, 0xb98a55);
  pen.tri(c[0].x, c[0].y, c[2].x, c[2].y, c[3].x, c[3].y, 0xb98a55);
  const lw = 0.035 * v.k;
  tube(pen, edge, edge.map(() => lw), INK);
  tube(pen, [c[0], c[2]], [lw * 0.8, lw * 0.8], INK);
}
