/**
 * Animation clips: key poses over time, each key reached with its own easing (snap, slow-in, slow-out, overshoot, hold).
 * Look only: clips change how fighters are drawn and how a knocked-down body starts to fall, never hits, damage or timing.
 *
 * Attack clips are built from the attack's own timing in attacks.json / enemies.json: the key marked as the hit sits
 * exactly on `hit × dur`, so the blow you see lands on the frame the damage does (a test checks every attack).
 * Times are seconds; looping walk / run clips use one cycle (two steps) = 1.
 */
import { ATTACKS, ENEMIES, type AttackDef } from "./data";
import { ATTACK_POSE, POSE, copyPose, footOf, mixPose, plant, type Limb, type Pose } from "./pose";

export type Ease = "lin" | "in" | "out" | "inout" | "snap" | "back" | "hold";
export type AnimFace = "calm" | "fight" | "shout" | "hurt" | "ko";
/** A key pose at time t. `rest` = the pose the fighter goes back to (stance, calm, sword guard…). `e` = how this key is reached. */
export interface Key { t: number; p: Pose | "rest"; e?: Ease; face?: AnimFace }
export interface Clip { id: string; dur: number; loop?: boolean; keys: Key[]; hit?: number }

export const EASE: Record<Ease, (u: number) => number> = {
  lin: (u) => u,
  in: (u) => u * u * u, // slow start, then snaps into the key (strikes)
  out: (u) => 1 - (1 - u) ** 3, // fast start, settles (wind-ups, recoveries)
  inout: (u) => u * u * (3 - 2 * u),
  snap: (u) => 1 - (1 - u) ** 5, // there almost at once (hit reactions)
  back: (u) => { const c = 1.7, v = u - 1; return 1 + (c + 1) * v * v * v + c * v * v; }, // overshoots, then settles
  hold: (u) => (u >= 1 ? 1 : 0),
};

/** The clip's pose at time t (loops wrap; others hold their last key). `out.face` gets the face of the last key passed. */
export function sampleClip(c: Clip, t: number, rest?: Pose, out?: { face?: AnimFace }): Pose {
  const ks = c.keys;
  const R = (k: Key): Pose => (k.p === "rest" ? rest ?? REST_DEFAULT : k.p);
  const tt = c.loop ? ((t % c.dur) + c.dur) % c.dur : Math.max(0, Math.min(c.dur, t));
  let i = ks.length - 1;
  while (i > 0 && ks[i].t > tt) i--;
  if (out) {
    out.face = undefined;
    for (let j = 0; j <= i; j++) if (ks[j].face) out.face = ks[j].face;
  }
  const a = ks[i];
  let b: Key | undefined = ks[i + 1];
  let span: number;
  if (b) span = b.t - a.t;
  else if (c.loop) { b = ks[0]; span = c.dur - a.t; }
  else return copyPose(R(a));
  const u = span > 1e-6 ? Math.min(1, Math.max(0, (tt - a.t) / span)) : 1;
  return mixPose(R(a), R(b), EASE[b.e ?? "inout"](u));
}

/** Clip time for attack progress p (0–1), so the clip's hit key falls on the attack's hit moment even if the attack is sped up. */
export function attackTime(c: Clip, p: number, hit: number): number {
  const h = c.hit ?? hit * c.dur;
  if (hit >= 1) return p * h;
  return p < hit ? (p / hit) * h : h + ((p - hit) / (1 - hit)) * (c.dur - h);
}

/** Cross-fades between motions: whenever the motion id changes (or restarts), blends from the pose shown then. */
export class Blender {
  id = "";
  private from: Pose | null = null;
  private w = 1;
  private dur = 0.1;
  step(id: string, target: Pose, dt: number, fade: number, shown: Pose, restart = false): Pose {
    if (id !== this.id || restart) {
      this.id = id;
      this.from = copyPose(shown);
      this.w = 0;
      this.dur = Math.max(0.001, fade);
    }
    if (!this.from) return target;
    this.w += dt / this.dur;
    if (this.w >= 1) { this.from = null; return target; }
    return mixPose(this.from, target, EASE.inout(this.w));
  }
}

// ---- building blocks -----------------------------------------------------------

type X = Partial<Pose>;
const P = (lean: number, crouch: number, aF: Limb, aB: Limb, lF: Limb, lB: Limb, bend = 0, tilt = 0, x: X = {}): Pose =>
  ({ lean, crouch, aF, aB, lF, lB, bend, tilt, ...x });
const W = (p: Pose, x: X): Pose => ({ ...copyPose(p), ...x });
/** The pose with both feet planted where they stand now (on the ground). */
const planted = (p: Pose): Pose => {
  const c = copyPose(p);
  c.fF = [footOf(p, true)[0], 0];
  c.fB = [footOf(p, false)[0], 0];
  return plant(c);
};
function clip(id: string, dur: number, keys: Key[], o: { loop?: boolean; hit?: number } = {}): Clip {
  return { id, dur, keys: keys.map((k) => (k.p === "rest" ? k : { ...k, p: k.p.fF || k.p.fB ? plant(copyPose(k.p)) : k.p })), ...o };
}
/** A gentle loop: base → base changed by d → base. */
function breathe(id: string, base: Pose, period: number, d: X): Clip {
  const b = planted(base);
  return clip(id, period, [{ t: 0, p: b }, { t: period / 2, p: plant(W(b, d)) }], { loop: true });
}
/** Walk / run: the first half of the cycle; the second half is the same with the legs and arms swapped. */
function cycle(id: string, half: [number, Pose][]): Clip {
  const swap = (p: Pose): Pose => ({ ...copyPose(p), aF: p.aB, aB: p.aF, lF: p.lB, lB: p.lF });
  return clip(id, 1, [...half.map(([t, p]) => ({ t, p })), ...half.map(([t, p]) => ({ t: t + 0.5, p: swap(p) }))], { loop: true });
}

/** Where the feet stand in the fighting stance (metres from the fighter's centre). */
export const STANCE_FEET = { fF: [0.17, 0] as [number, number], fB: [-0.26, 0] as [number, number] };
const GUARD = plant(P(0.08, 0.06, [0.75, 2.4], [0.35, 2.2], [0, 0], [0, 0], 0.12, 0.12, { ...STANCE_FEET }));
const RELAX = P(0.03, 0.04, [0.12, 0.3], [-0.12, 0.05], [0.12, 0.02], [-0.1, -0.05], 0.04, 0);
const REST_DEFAULT = GUARD;

// ---- clips -----------------------------------------------------------------------

export const CLIPS: Record<string, Clip> = {};
const add = (c: Clip) => (CLIPS[c.id] = c);

// standing
add(breathe("stance", GUARD, 1.0, { crouch: 0.1, hx: 0.02, lean: 0.1, aF: [0.8, 2.45], aB: [0.4, 2.28], tilt: 0.14 }));
add(breathe("calm", RELAX, 3.2, { crouch: 0.055, aF: [0.16, 0.34], aB: [-0.16, 0.08], bend: 0.06, tilt: -0.03 }));
add(breathe("swordIdle", POSE.swordIdle, 1.2, { crouch: 0.11, aF: [0.95, 1.95], tilt: 0.12 }));
add(breathe("block", POSE.block, 1.4, { crouch: 0.11, aF: [1.15, 2.95], aB: [0.95, 2.85] }));
add(breathe("holdIdle", POSE.holdIdle, 0.9, { crouch: 0.08, aF: [2.8, 2.95], aB: [2.65, 2.95] }));

// moving (phase: one cycle = two steps)
add(cycle("walk", [
  [0, P(0.12, 0.06, [-0.35, -0.1], [0.35, 0.8], [0.45, 0.25], [-0.35, -0.6], 0.08, 0)], // heel down
  [0.125, P(0.13, 0.1, [-0.2, 0.1], [0.25, 0.6], [0.4, -0.35], [-0.4, -1.1], 0.1, 0)], // weight on it
  [0.25, P(0.1, 0.03, [0.0, 0.3], [0.0, 0.3], [-0.1, -0.15], [0.5, -0.3], 0.08, 0)], // passing
  [0.375, P(0.11, 0.07, [0.25, 0.65], [-0.25, -0.05], [-0.3, -0.45], [0.6, 0.35], 0.08, 0)], // reaching
]));
add(cycle("run", [
  [0, P(0.25, 0.1, [-0.6, 0.3], [0.9, 2.2], [0.55, 0.25], [-0.45, -1.0], 0.12, -0.05)], // foot strikes
  [0.125, P(0.27, 0.16, [-0.25, 0.8], [0.55, 2.0], [0.55, -0.55], [-0.4, -1.6], 0.16, -0.03)], // sinks, heel up behind
  [0.25, P(0.24, 0.08, [0.25, 1.5], [0.15, 1.6], [-0.15, -0.35], [1.0, -0.1], 0.12, -0.05)], // knee drives through
  [0.375, P(0.22, 0.04, [0.75, 2.1], [-0.5, 0.4], [-0.45, -0.6], [0.85, 0.3], 0.1, -0.06)], // push off, in the air
]));
/** Metres travelled per walk / run cycle (sets how fast the legs turn over). */
export const STRIDE = { walk: 1.6, run: 2.3 };

// in the air: time = how far through the jump (0 take-off … 0.5 top … 1 falling fast)
add(clip("air", 1, [
  { t: 0, p: P(0.05, 0, [2.6, 2.9], [2.2, 2.6], [0.15, 0.05], [-0.25, -0.35], -0.1, -0.15) }, // take-off: stretched, arms up
  { t: 0.25, p: P(0.15, 0, [1.6, 2.4], [-0.6, 0.2], [1.2, 0.1], [0.6, -0.4], 0.15, 0.05), e: "out" }, // knees tuck
  { t: 0.5, p: P(0.2, 0, [1.2, 2.3], [-0.2, 1.0], [1.3, 0.2], [0.8, -0.3], 0.2, 0.05) }, // top
  { t: 0.75, p: P(0.05, 0, [2.0, 2.5], [-1.4, -1.0], [0.6, 0.2], [-0.1, -0.5], 0.05, 0.1) }, // legs open
  { t: 1, p: P(0.0, 0, [2.4, 2.8], [-2.0, -1.7], [0.35, 0.15], [-0.15, -0.3], 0.1, 0.1) }, // reaching for the ground
]));
add(clip("land", 0.22, [
  { t: 0, p: P(0.3, 0.26, [0.9, 1.7], [0.5, 1.3], [0, 0], [0, 0], 0.3, 0.15, { ...STANCE_FEET }) },
  { t: 0.07, p: P(0.34, 0.3, [0.95, 1.6], [0.55, 1.2], [0, 0], [0, 0], 0.34, 0.18, { ...STANCE_FEET }), e: "out" },
  { t: 0.22, p: "rest" },
]));

// hit reactions (snap in, ease off a little while stunned)
for (const [id, p] of [["hurt", POSE.hurt], ["hurtHigh", POSE.hurtHigh], ["hurtLow", POSE.hurtLow]] as [string, Pose][]) {
  const q = planted(p);
  add(clip(id, 0.3, [{ t: 0, p: q }, { t: 0.3, p: mixPose(q, GUARD, 0.25), e: "out" }]));
}
add(clip("getup", 0.42, [{ t: 0, p: POSE.getup }, { t: 0.42, p: "rest", e: "inout" }]));

// ---- attacks ----------------------------------------------------------------------

const ALL_ATTACKS: AttackDef[] = [
  ...ATTACKS.fist, ATTACKS.sweep, ATTACKS.air, ATTACKS.prop, ...ATTACKS.sword, ATTACKS.bow,
  ...Object.values(ENEMIES).flatMap((e) => (e.slam ? [e.attack, e.slam] : [e.attack])),
];
export const ATTACK_DEFS: Record<string, AttackDef> = Object.fromEntries(ALL_ATTACKS.map((a) => [a.id, a]));

/**
 * An attack clip: keys at times given relative to the attack's own timing (h = hit moment, d = length).
 * It starts from the rest pose and reaches the wind-up (the key written at 0) a moment later, so no attack pops.
 */
function attack(id: string, keys: (h: number, d: number) => Key[]): Clip {
  const a = ATTACK_DEFS[id];
  const h = a.hit * a.dur, d = a.dur;
  const wind = Math.min(0.4 * h, 0.1);
  const ks = keys(h, d).map((k) => (k.t === 0 ? { ...k, t: wind, e: "out" as Ease } : k));
  return clip(id, d, [{ t: 0, p: "rest", face: "fight" }, ...ks], { hit: h });
}
const F = STANCE_FEET;

// jab: hips shoot forward, front arm snaps out to 1.2× and holds, then back to guard
add(attack("jab", (h, d) => [
  { t: 0, p: P(0.02, 0.07, [0.6, 2.6], [0.35, 2.3], [0, 0], [0, 0], 0.05, 0.12, { ...F, hx: -0.02 }), face: "fight" },
  { t: h, p: P(0.25, 0.105, [1.57, 1.57], [0.45, 2.35], [0, 0], [0, 0], 0.14, 0.08, { ...F, hx: 0.09, sAF: 1.2 }), e: "in", face: "shout" },
  { t: h + 0.05, p: P(0.24, 0.105, [1.55, 1.58], [0.45, 2.35], [0, 0], [0, 0], 0.13, 0.08, { ...F, hx: 0.085, sAF: 1.15 }), e: "lin" },
  { t: d, p: "rest", e: "inout", face: "fight" },
]));
// cross: the back hand, hips and shoulders turn in, back heel lifts
add(attack("cross", (h, d) => [
  { t: 0, p: P(-0.05, 0.07, [0.8, 2.6], [0.0, 2.2], [0, 0], [0, 0], -0.05, 0.1, { ...F, hx: -0.04 }), face: "fight" },
  { t: h, p: P(0.38, 0.1, [0.6, 2.4], [1.57, 1.57], [0, 0], [0, 0], 0.2, 0.1, { fF: F.fF, fB: [-0.24, 0.05], hx: 0.18, sAB: 1.22 }), e: "in", face: "shout" },
  { t: h + 0.055, p: P(0.36, 0.1, [0.6, 2.4], [1.55, 1.58], [0, 0], [0, 0], 0.19, 0.1, { fF: F.fF, fB: [-0.24, 0.05], hx: 0.17, sAB: 1.16 }), e: "lin" },
  { t: d, p: "rest", e: "inout", face: "fight" },
]));
// uppercut: dips low, then drives up through the legs, fist straight up, back heel off the ground
add(attack("uppercut", (h, d) => [
  { t: 0, p: P(0.1, 0.1, [0.6, 2.2], [0.4, 2.3], [0, 0], [0, 0], 0.15, 0.12, { ...F }), face: "fight" },
  { t: h * 0.55, p: P(0.28, 0.24, [0.3, 1.1], [0.5, 2.4], [0, 0], [0, 0], 0.35, 0.2, { ...F }), e: "out" },
  { t: h, p: P(-0.12, 0.03, [2.75, 3.1], [0.3, 2.2], [0, 0], [0, 0], -0.3, -0.25, { fF: F.fF, fB: [-0.22, 0.08], hx: 0.1, sAF: 1.12 }), e: "in", face: "shout" },
  { t: h + 0.07, p: P(-0.1, 0.035, [2.72, 3.08], [0.3, 2.2], [0, 0], [0, 0], -0.28, -0.22, { fF: F.fF, fB: [-0.22, 0.07], hx: 0.09, sAF: 1.08 }), e: "lin" },
  { t: d, p: "rest", e: "inout", face: "fight" },
]));
// spin kick: turns away, chambers the knee, then the whole leg snaps out (1.32×) while the body leans far back
add(attack("spin", (h, d) => [
  { t: 0, p: planted(ATTACK_POSE.spin[0]), face: "fight" },
  { t: h * 0.5, p: P(0.1, 0.06, [-1.2, -0.6], [0.9, 1.8], [1.4, -0.2], [-0.1, -0.15], 0.05, -0.05), e: "out" },
  { t: h, p: P(-0.5, 0.02, [-0.9, -0.4], [-0.4, 0.3], [1.62, 1.58], [-0.12, -0.15], -0.35, -0.15, { hx: -0.05, sLF: 1.32 }), e: "in", face: "shout" },
  { t: h + 0.08, p: P(-0.48, 0.03, [-0.9, -0.4], [-0.4, 0.3], [1.6, 1.56], [-0.12, -0.15], -0.33, -0.14, { hx: -0.05, sLF: 1.26 }), e: "lin" },
  { t: d, p: "rest", e: "inout", face: "fight" },
]));
// sweep: drops to one knee and the straight leg slices along the floor
add(attack("sweep", (h, d) => [
  { t: 0, p: planted(ATTACK_POSE.sweep[0]), face: "fight" },
  { t: h * 0.5, p: P(0.45, 0.45, [1.0, 1.3], [-0.5, 0.0], [0, 0], [0, 0], 0.38, 0.18, { fF: [0.28, 0], fB: [-0.55, 0.03] }), e: "out" }, // deep squat, back knee down
  { t: h, p: P(0.5, 0.44, [1.0, 1.2], [-0.6, -0.2], [1.1, 1.2], [-0.2, -1.5], 0.4, 0.2, { sLF: 1.25, fF: [1.05, 0.04], fB: [-0.55, 0.03] }), e: "in", face: "shout" },
  { t: h + 0.06, p: P(0.5, 0.44, [1.0, 1.2], [-0.6, -0.2], [1.12, 1.22], [-0.2, -1.5], 0.4, 0.2, { sLF: 1.2, fF: [1.03, 0.04], fB: [-0.55, 0.03] }), e: "lin" },
  { t: d, p: "rest", e: "inout", face: "fight" },
]));
// air kick: knee up, then the leg shoots out (1.3×), arms thrown back for balance
add(attack("airkick", (h, d) => [
  { t: 0, p: P(-0.1, 0, [1.5, 2.4], [-0.8, -0.2], [1.2, -0.3], [-0.3, -1.0], 0.1, 0.05), face: "fight" },
  { t: h, p: P(-0.35, 0, [2.0, 2.4], [-1.3, -0.9], [1.35, 1.35], [0.3, -0.7], -0.25, -0.1, { sLF: 1.3 }), e: "in", face: "shout" },
  { t: h + 0.08, p: P(-0.33, 0, [2.0, 2.4], [-1.3, -0.9], [1.33, 1.33], [0.3, -0.7], -0.23, -0.1, { sLF: 1.25 }), e: "lin" },
  { t: d, p: "rest", e: "inout", face: "fight" },
]));
// everything else keeps its two poses for now (step 3 redoes them): wind-up, snap to the strike, hold, back to rest
for (const id of Object.keys(ATTACK_DEFS)) {
  if (CLIPS[id] || !ATTACK_POSE[id]) continue;
  const [wind, strike] = ATTACK_POSE[id].map(planted); // old poses: put both feet on the floor
  add(attack(id, (h, d) => [
    { t: 0, p: wind, face: "fight" },
    { t: h, p: strike, e: "in", face: "shout" },
    ...(h < d ? [{ t: Math.min(d, h + 0.18 * d), p: strike, e: "lin" as Ease }, { t: d, p: "rest" as const, e: "inout" as Ease, face: "fight" as AnimFace }] : []),
  ]));
}

/** Upper body while moving: fists up near a fight, a prop held over the head. Changes p. */
export function moveUpper(p: Pose, kind: "plain" | "fight" | "hold", phase: number): Pose {
  if (kind === "plain") return p;
  const sw = Math.sin(phase * Math.PI * 2);
  if (kind === "hold") {
    p.aF = [2.85, 3.0]; p.aB = [2.7, 3.0];
    p.lean = 0.15; p.bend = -0.05; p.tilt = 0;
  } else {
    p.aF = [0.85 + 0.12 * sw, 2.35]; p.aB = [0.45 - 0.12 * sw, 2.15];
    p.bend = (p.bend ?? 0) + 0.04; p.tilt = 0.1;
  }
  return p;
}

/** Walk-to-run blend at a speed (m/s): 0 = walk, 1 = run. */
export function runWeight(speed: number): number {
  const u = Math.max(0, Math.min(1, (speed - 2.8) / 1.8));
  return u * u * (3 - 2 * u);
}

/** The walk / run pose at a cycle phase and speed. */
export function locoPose(phase: number, speed: number, kind: "plain" | "fight" | "hold"): Pose {
  const w = runWeight(speed);
  const p = w <= 0 ? sampleClip(CLIPS.walk, phase) : w >= 1 ? sampleClip(CLIPS.run, phase) : mixPose(sampleClip(CLIPS.walk, phase), sampleClip(CLIPS.run, phase), w);
  return moveUpper(p, kind, phase);
}

/** How far through a jump (0–1) a vertical speed is. */
export function airPhase(vy: number, jumpSpeed: number): number {
  return Math.max(0, Math.min(1, 0.5 - vy / (2 * jumpSpeed)));
}
