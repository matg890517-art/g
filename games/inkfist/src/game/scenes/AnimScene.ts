import Phaser from "phaser";
import { ATTACK_DEFS, Blender, CLIPS, STRIDE, airPhase, attackTime, locoPose, runWeight, sampleClip, type AnimFace } from "../../core/anim";
import { HERO, ENEMIES } from "../../core/data";
import { copyPose, joints, type Joints, type P, type Pose } from "../../core/pose";
import { DT } from "../../core/sim";
import { COL, enemyLook, penOf } from "../draw";
import { disc, drawBow, drawStickman, drawSword, heroLook, type Look } from "../stickman";
import { txt } from "../ui";

/** One piece of a demo: stand in a loop, walk / run on the spot, attack, jump (with a kick), get hit, get up. */
type Seg =
  | { stand: string; dur: number }
  | { move: number; kind: "plain" | "fight" | "hold"; dur: number }
  | { attack: string }
  | { jump: true; kick?: string }
  | { hurt: "hurt" | "hurtHigh" | "hurtLow"; dur: number }
  | { getup: true };
interface Demo { label: string; segs: Seg[]; sword?: boolean }

const G = 26; // gravity, as in the game
const AIR_T = (2 * HERO.jumpSpeed) / G;
const ST = (dur = 0.45): Seg => ({ stand: "stance", dur });
const atk = (...ids: string[]): Seg[] => [ST(0.5), ...ids.map((attack) => ({ attack })), ST(0.4)];
/** Which hand or foot lands each blow (for the hit marker). */
const LIMB: Record<string, keyof Joints> = { cross: "handB", spin: "footF", sweep: "footF", airkick: "footF" };

function segLen(s: Seg): number {
  if ("stand" in s || "move" in s || "hurt" in s) return s.dur;
  if ("attack" in s) return ATTACK_DEFS[s.attack].dur;
  if ("jump" in s) return AIR_T + CLIPS.land.dur;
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
  hitLimb: keyof Joints = "handF";
  bow = -1;
  readonly len: number;
  constructor(readonly demo: Demo) {
    this.len = demo.segs.reduce((n, s) => n + segLen(s), 0);
  }

  reset() {
    this.blend = new Blender();
    this.pose = sampleClip(CLIPS.stance, 0);
    this.t = this.simT = this.y = this.dist = this.phase = this.hit = 0;
    this.bow = -1;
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
    const stance = sampleClip(CLIPS[this.demo.sword ? "swordIdle" : "stance"], this.simT);
    let id = `seg${i}`, fade = 0.12, target: Pose;
    this.y = 0;
    this.bow = -1;
    this.face = "fight";
    this.hit = Math.max(0, this.hit - DT);
    const strike = (aid: string, p: number, prevP: number, rest: Pose) => {
      const def = ATTACK_DEFS[aid], c = CLIPS[aid];
      const out: { face?: AnimFace } = {};
      const pose = sampleClip(c, attackTime(c, p, def.hit), rest, out);
      this.face = out.face ?? "fight";
      if (prevP < def.hit && p >= def.hit) { this.hit = 0.2; this.hitLimb = LIMB[aid] ?? "handF"; }
      if (aid === "shot" || aid === "e_shot") this.bow = Math.min(1, p / def.hit);
      return pose;
    };
    if ("stand" in seg) {
      target = sampleClip(CLIPS[seg.stand], this.simT);
      if (seg.stand === "calm") this.face = "calm";
    } else if ("move" in seg) {
      this.dist += seg.move * DT;
      this.phase = (this.phase + (seg.move * DT) / (STRIDE.walk + (STRIDE.run - STRIDE.walk) * runWeight(seg.move))) % 1;
      target = locoPose(this.phase, seg.move, seg.kind);
      id = "move";
      if (seg.kind === "plain") this.face = "calm";
    } else if ("attack" in seg) {
      const d = ATTACK_DEFS[seg.attack].dur;
      target = strike(seg.attack, local / d, Math.max(0, prevLocal) / d, stance);
      fade = 0.05;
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
      } else { target = sampleClip(CLIPS.land, local - AIR_T, stance); id = "land"; fade = 0.04; }
    } else if ("hurt" in seg) {
      target = sampleClip(CLIPS[seg.hurt], local);
      fade = 0.04;
      this.face = "hurt";
    } else {
      target = local < CLIPS.getup.dur ? sampleClip(CLIPS.getup, local, stance) : stance;
      if (local < CLIPS.getup.dur) this.face = "hurt";
      if (prevLocal <= 0) this.pose = copyPose(CLIPS.getup.keys[0].p as Pose);
      fade = 0.05;
    }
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
  { label: "uppercut", segs: atk("uppercut") },
  { label: "spin kick", segs: atk("spin") },
  { label: "sweep", segs: atk("sweep") },
  { label: "air kick", segs: [ST(0.5), { jump: true, kick: "airkick" }, ST(0.4)] },
  { label: "4-hit combo", segs: atk("jab", "cross", "uppercut", "spin") },
];
const OTHER_DEMOS: Demo[] = [
  { label: "sword 1-2-3", segs: [{ stand: "swordIdle", dur: 0.5 }, { attack: "slash1" }, { attack: "slash2" }, { attack: "slash3" }, { stand: "swordIdle", dur: 0.4 }], sword: true },
  { label: "swing a prop", segs: [{ stand: "holdIdle", dur: 0.5 }, { attack: "swing" }, ST(0.4)] },
  { label: "bow shot", segs: atk("shot") },
  { label: "hurt (body, head, legs)", segs: [ST(0.4), { hurt: "hurt", dur: 0.3 }, ST(0.4), { hurt: "hurtHigh", dur: 0.3 }, ST(0.4), { hurt: "hurtLow", dur: 0.3 }, ST(0.4)] },
  { label: "get up", segs: [{ getup: true }, ST(0.6)] },
  { label: "enemy punch", segs: atk("e_punch") },
  { label: "enemy shot", segs: atk("e_shot") },
  { label: "guard bash", segs: [{ stand: "block", dur: 0.5 }, { attack: "e_bash" }, { stand: "block", dur: 0.4 }] },
  { label: "Brute smash", segs: atk("e_smash") },
  { label: "Warlord slash", segs: [{ stand: "swordIdle", dur: 0.5 }, { attack: "b_slash" }, { stand: "swordIdle", dur: 0.4 }], sword: true },
];
const SKINS = ["hero", "brawler", "archer", "guard", "brute", "warlord"];
const SPEEDS = [1, 0.5, 0.25, 0.1];

/**
 * Test page (?anim): every animation playing on the hero or an enemy colour, with slow motion and frame stepping.
 * A red ring marks the frame each blow lands (the same frame the game deals the damage).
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
      { label: "other moves (redone in step 3)", runners: OTHER_DEMOS.map((d) => new Runner(d)) },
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
      const view = { ox, oy: oy - r.y * k, k };
      const J = joints(r.pose, 0, 0, 1, look.scale);
      drawStickman(pen, J, look, view);
      if (r.demo.sword) drawSword(pen, view, J.handF, J.elbowF, skin === "warlord" ? 1.5 : 0.95, look.scale);
      if (r.bow >= 0) drawBow(pen, view, J.handF, 1, r.bow, look.scale, look.line);
      if (r.hit > 0) {
        const p = J[r.hitLimb] as P;
        const c = { x: view.ox + p.x * k, y: view.oy - p.y * k };
        const a = r.hit / 0.2;
        disc(pen, c, (0.16 + 0.12 * (1 - a)) * k, 0xd6402f, 0.55 * a);
        disc(pen, c, 0.07 * k, 0xd6402f, a);
      }
    }
  }
}
