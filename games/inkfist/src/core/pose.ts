/**
 * Stickman skeleton and poses, in metres, y up.
 * Limb angles are measured from "straight down"; positive turns the limb toward the way the fighter faces.
 * The torso angle (lean) is measured from "straight up"; positive leans forward.
 * bend curves the torso (positive = chest further forward, a hunch; negative = arched back);
 * tilt turns the head on top of that (positive = chin down).
 * hx moves the hips forward (they lead a punch); sAF..sLB stretch a limb at the hit (1 = normal length);
 * fF / fB plant a foot on a ground spot (metres forward of the fighter's centre, up): plant() bends the leg to reach it.
 */
export const BONE = {
  hip: 0.95,
  torso: 0.55,
  headR: 0.2,
  shoulder: 0.09, // down the chest from the neck
  upperArm: 0.32,
  foreArm: 0.3,
  thigh: 0.46,
  shin: 0.46,
};

export const HERO_ARM_SCALE = 1.25;

export type Limb = [number, number];
export interface Pose {
  lean: number;
  crouch: number;
  aF: Limb; // front arm (upper, lower)
  aB: Limb; // back arm
  lF: Limb; // front leg
  lB: Limb; // back leg
  bend?: number;
  tilt?: number;
  hx?: number;
  sAF?: number; sAB?: number; sLF?: number; sLB?: number;
  fF?: [number, number]; fB?: [number, number];
}

export interface Joints {
  hip: P; mid: P; neck: P; head: P;
  /** where the arms join: a little down the chest from the neck */
  shoulder: P;
  /** head angle from straight up, positive toward the facing side */
  headAng: number;
  elbowF: P; handF: P; elbowB: P; handB: P;
  kneeF: P; footF: P; kneeB: P; footB: P;
}
export interface P { x: number; y: number }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpL = (a: Limb, b: Limb, t: number): Limb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Blend of two poses. Feet planted in both stay planted (their spots blend and the legs bend to reach them). */
export function mixPose(a: Pose, b: Pose, t: number): Pose {
  const p: Pose = {
    lean: lerp(a.lean, b.lean, t),
    crouch: lerp(a.crouch, b.crouch, t),
    aF: lerpL(a.aF, b.aF, t),
    aB: lerpL(a.aB, b.aB, t),
    lF: lerpL(a.lF, b.lF, t),
    lB: lerpL(a.lB, b.lB, t),
    bend: lerp(a.bend ?? 0, b.bend ?? 0, t),
    tilt: lerp(a.tilt ?? 0, b.tilt ?? 0, t),
  };
  if (a.hx || b.hx) p.hx = lerp(a.hx ?? 0, b.hx ?? 0, t);
  if (a.sAF || b.sAF) p.sAF = lerp(a.sAF ?? 1, b.sAF ?? 1, t);
  if (a.sAB || b.sAB) p.sAB = lerp(a.sAB ?? 1, b.sAB ?? 1, t);
  if (a.sLF || b.sLF) p.sLF = lerp(a.sLF ?? 1, b.sLF ?? 1, t);
  if (a.sLB || b.sLB) p.sLB = lerp(a.sLB ?? 1, b.sLB ?? 1, t);
  if (a.fF && b.fF) p.fF = lerpL(a.fF, b.fF, t);
  if (a.fB && b.fB) p.fB = lerpL(a.fB, b.fB, t);
  return p.fF || p.fB ? plant(p) : p;
}

export function copyPose(p: Pose): Pose {
  const c: Pose = { lean: p.lean, crouch: p.crouch, aF: [...p.aF] as Limb, aB: [...p.aB] as Limb, lF: [...p.lF] as Limb, lB: [...p.lB] as Limb, bend: p.bend ?? 0, tilt: p.tilt ?? 0 };
  if (p.hx !== undefined) c.hx = p.hx;
  if (p.sAF !== undefined) c.sAF = p.sAF;
  if (p.sAB !== undefined) c.sAB = p.sAB;
  if (p.sLF !== undefined) c.sLF = p.sLF;
  if (p.sLB !== undefined) c.sLB = p.sLB;
  if (p.fF) c.fF = [...p.fF] as Limb;
  if (p.fB) c.fB = [...p.fB] as Limb;
  return c;
}

/** The same pose with every limb at its normal length (ragdolls are built from this). */
export function unstretched(p: Pose): Pose {
  const c = copyPose(p);
  delete c.sAF; delete c.sAB; delete c.sLF; delete c.sLB;
  return c;
}

/** Leg angles (thigh, shin) that put the foot of a leg hanging from (hx, hy) on (tx, ty); the knee bends forward. */
export function legIK(hx: number, hy: number, tx: number, ty: number, l1: number, l2: number): Limb {
  let dx = tx - hx, dy = ty - hy;
  let d = Math.hypot(dx, dy);
  const max = (l1 + l2) * 0.999, min = Math.abs(l1 - l2) + 0.01;
  if (d > max) { dx *= max / d; dy *= max / d; d = max; }
  else if (d < min) { const k = min / Math.max(d, 1e-6); dx *= k; dy *= k; d = min; }
  const aim = Math.atan2(dx, -dy);
  const a1 = aim + Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const kx = hx + Math.sin(a1) * l1, ky = hy - Math.cos(a1) * l1;
  return [a1, Math.atan2(hx + dx - kx, -(hy + dy - ky))];
}

/** Bends the legs so planted feet (fF, fB) reach their spots. Changes p and returns it. */
export function plant(p: Pose): Pose {
  const hx = p.hx ?? 0, hy = BONE.hip - p.crouch;
  if (p.fF) { const k = p.sLF ?? 1; p.lF = legIK(hx, hy, p.fF[0], p.fF[1], BONE.thigh * k, BONE.shin * k); }
  if (p.fB) { const k = p.sLB ?? 1; p.lB = legIK(hx, hy, p.fB[0], p.fB[1], BONE.thigh * k, BONE.shin * k); }
  return p;
}

/** Where a foot is (metres forward of the fighter's centre, up from the ground), from the leg angles. */
export function footOf(p: Pose, front: boolean): [number, number] {
  const l = front ? p.lF : p.lB, k = (front ? p.sLF : p.sLB) ?? 1;
  return [
    (p.hx ?? 0) + (Math.sin(l[0]) * BONE.thigh + Math.sin(l[1]) * BONE.shin) * k,
    BONE.hip - p.crouch - (Math.cos(l[0]) * BONE.thigh + Math.cos(l[1]) * BONE.shin) * k,
  ];
}

/** World positions of every joint. (x, y) = point between the feet on the ground. */
export function joints(p: Pose, x: number, y: number, facing: number, s: number, armScale = 1): Joints {
  const f = facing;
  const bend = p.bend ?? 0;
  const lo = p.lean - bend / 2, hi = p.lean + bend / 2;
  const half = BONE.torso / 2;
  const hip = { x: x + (p.hx ?? 0) * s * f, y: y + (BONE.hip - p.crouch) * s };
  const mid = { x: hip.x + Math.sin(lo) * half * s * f, y: hip.y + Math.cos(lo) * half * s };
  const neck = { x: mid.x + Math.sin(hi) * half * s * f, y: mid.y + Math.cos(hi) * half * s };
  const headAng = hi + (p.tilt ?? 0);
  const head = { x: neck.x + Math.sin(headAng) * (BONE.headR + 0.04) * s * f, y: neck.y + Math.cos(headAng) * (BONE.headR + 0.04) * s };
  const seg = (o: P, a: number, len: number): P => ({ x: o.x + Math.sin(a) * len * s * f, y: o.y - Math.cos(a) * len * s });
  const shoulder = { x: neck.x - Math.sin(hi) * BONE.shoulder * s * f, y: neck.y - Math.cos(hi) * BONE.shoulder * s };
  const sAF = p.sAF ?? 1, sAB = p.sAB ?? 1, sLF = p.sLF ?? 1, sLB = p.sLB ?? 1;
  const elbowF = seg(shoulder, p.aF[0], BONE.upperArm * armScale * sAF);
  const handF = seg(elbowF, p.aF[1], BONE.foreArm * armScale * sAF);
  const elbowB = seg(shoulder, p.aB[0], BONE.upperArm * armScale * sAB);
  const handB = seg(elbowB, p.aB[1], BONE.foreArm * armScale * sAB);
  const kneeF = seg(hip, p.lF[0], BONE.thigh * sLF);
  const footF = seg(kneeF, p.lF[1], BONE.shin * sLF);
  const kneeB = seg(hip, p.lB[0], BONE.thigh * sLB);
  const footB = seg(kneeB, p.lB[1], BONE.shin * sLB);
  return { hip, mid, neck, head, headAng, shoulder, elbowF, handF, elbowB, handB, kneeF, footF, kneeB, footB };
}

// ---- Key poses -------------------------------------------------------------

export const POSE = {
  idle: { lean: 0.08, crouch: 0.05, aF: [0.75, 2.4], aB: [0.35, 2.2], lF: [0.28, 0.08], lB: [-0.26, -0.3], bend: 0.12, tilt: 0.12 } as Pose,
  block: { lean: -0.05, crouch: 0.08, aF: [1.1, 2.9], aB: [0.9, 2.8], lF: [0.3, 0.05], lB: [-0.3, -0.35], bend: 0.22, tilt: 0.2 } as Pose,
  jump: { lean: 0.1, crouch: 0, aF: [2.2, 2.6], aB: [-1.2, -0.4], lF: [0.9, -0.2], lB: [-0.3, -1.0], bend: -0.12, tilt: -0.1 } as Pose,
  fall: { lean: 0.0, crouch: 0, aF: [2.5, 2.9], aB: [-2.0, -1.6], lF: [0.5, 0.2], lB: [-0.2, -0.4], bend: 0.1, tilt: 0.05 } as Pose,
  hurt: { lean: -0.4, crouch: 0.05, aF: [-0.6, -0.2], aB: [-1.0, -0.5], lF: [0.35, 0.3], lB: [-0.15, -0.2], bend: -0.3, tilt: -0.25 } as Pose,
  // hit high: head snaps back, arms fly up
  hurtHigh: { lean: -0.7, crouch: 0.0, aF: [-1.6, -1.0], aB: [-2.2, -1.6], lF: [0.45, 0.4], lB: [-0.05, -0.1], bend: -0.3, tilt: -0.3 } as Pose,
  // hit low: knees buckle, body folds forward
  hurtLow: { lean: 0.45, crouch: 0.3, aF: [0.2, 0.6], aB: [-0.3, 0.1], lF: [0.9, -0.2], lB: [-0.7, -1.5], bend: 0.45, tilt: 0.25 } as Pose,
  // bend down to pick something up
  take: { lean: 0.7, crouch: 0.32, aF: [1.0, 0.9], aB: [0.7, 0.6], lF: [0.8, -0.3], lB: [-0.5, -1.3], bend: 0.35, tilt: 0.2 } as Pose,
  // walking around with no enemy near: arms loose
  relaxed: { lean: 0.03, crouch: 0.02, aF: [0.12, 0.3], aB: [-0.12, 0.05], lF: [0.12, 0.02], lB: [-0.1, -0.05], bend: 0.04, tilt: 0 } as Pose,
  getup: { lean: 0.6, crouch: 0.4, aF: [0.4, 0.2], aB: [0.2, 0.0], lF: [1.4, 0.0], lB: [-0.3, -1.4], bend: 0.35, tilt: 0.15 } as Pose,
  holdIdle: { lean: 0.0, crouch: 0.05, aF: [2.85, 3.0], aB: [2.7, 3.0], lF: [0.25, 0.05], lB: [-0.25, -0.3], bend: -0.05, tilt: 0 } as Pose,
  draw: { lean: -0.1, crouch: 0.06, aF: [1.55, 1.55], aB: [1.35, 2.7], lF: [0.35, 0.1], lB: [-0.3, -0.3], bend: -0.05, tilt: 0.05 } as Pose,
  swordIdle: { lean: 0.1, crouch: 0.07, aF: [0.9, 1.9], aB: [0.3, 1.6], lF: [0.3, 0.05], lB: [-0.3, -0.35], bend: 0.12, tilt: 0.1 } as Pose,
};

/** Wind-up and strike poses for each attack id. */
export const ATTACK_POSE: Record<string, [Pose, Pose]> = {
  jab: [
    { lean: 0.0, crouch: 0.06, aF: [0.6, 2.6], aB: [0.35, 2.3], lF: [0.3, 0.05], lB: [-0.3, -0.35], bend: 0.05, tilt: 0.1 },
    { lean: 0.22, crouch: 0.07, aF: [1.6, 1.6], aB: [0.4, 2.3], lF: [0.4, 0.1], lB: [-0.35, -0.4], bend: 0.12, tilt: 0.08 },
  ],
  cross: [
    { lean: -0.05, crouch: 0.06, aF: [0.8, 2.6], aB: [0.0, 2.2], lF: [0.3, 0.05], lB: [-0.3, -0.35], bend: -0.05, tilt: 0.1 },
    { lean: 0.35, crouch: 0.08, aF: [0.6, 2.4], aB: [1.6, 1.6], lF: [0.45, 0.1], lB: [-0.4, -0.45], bend: 0.18, tilt: 0.1 },
  ],
  uppercut: [
    { lean: 0.25, crouch: 0.22, aF: [0.3, 1.2], aB: [0.5, 2.4], lF: [0.6, -0.1], lB: [-0.3, -0.7], bend: 0.35, tilt: 0.2 },
    { lean: -0.1, crouch: 0.0, aF: [2.7, 3.1], aB: [0.3, 2.2], lF: [0.25, 0.1], lB: [-0.25, -0.2], bend: -0.3, tilt: -0.25 },
  ],
  spin: [
    { lean: 0.3, crouch: 0.1, aF: [-0.5, 0.2], aB: [0.5, 1.4], lF: [0.1, -0.4], lB: [-0.6, -1.3], bend: 0.25, tilt: 0.1 },
    { lean: -0.45, crouch: 0.02, aF: [-0.8, -0.4], aB: [-0.3, 0.3], lF: [1.65, 1.6], lB: [-0.1, -0.1], bend: -0.35, tilt: -0.15 },
  ],
  sweep: [
    { lean: 0.3, crouch: 0.3, aF: [0.8, 1.8], aB: [-0.2, 0.6], lF: [0.9, -0.3], lB: [-0.6, -1.4], bend: 0.3, tilt: 0.15 },
    { lean: 0.5, crouch: 0.42, aF: [1.0, 1.2], aB: [-0.6, -0.2], lF: [1.45, 1.55], lB: [-0.5, -1.6], bend: 0.4, tilt: 0.2 },
  ],
  airkick: [
    { lean: -0.1, crouch: 0, aF: [1.5, 2.4], aB: [-0.8, -0.2], lF: [0.9, -0.3], lB: [-0.3, -1.0], bend: 0.1, tilt: 0.05 },
    { lean: -0.3, crouch: 0, aF: [2.0, 2.4], aB: [-1.2, -0.8], lF: [1.4, 1.4], lB: [0.2, -0.8], bend: -0.25, tilt: -0.1 },
  ],
  swing: [
    { lean: -0.25, crouch: 0.05, aF: [3.4, 3.6], aB: [3.2, 3.5], lF: [0.3, 0.1], lB: [-0.35, -0.4], bend: -0.35, tilt: -0.2 },
    { lean: 0.45, crouch: 0.15, aF: [1.3, 1.3], aB: [1.1, 1.2], lF: [0.5, 0.1], lB: [-0.45, -0.5], bend: 0.35, tilt: 0.2 },
  ],
  slash1: [
    { lean: -0.1, crouch: 0.05, aF: [3.0, 3.2], aB: [0.2, 1.2], lF: [0.3, 0.05], lB: [-0.3, -0.35], bend: -0.15, tilt: -0.1 },
    { lean: 0.3, crouch: 0.1, aF: [0.9, 1.0], aB: [0.2, 1.0], lF: [0.45, 0.1], lB: [-0.4, -0.45], bend: 0.25, tilt: 0.15 },
  ],
  slash2: [
    { lean: 0.2, crouch: 0.08, aF: [0.5, 0.4], aB: [0.2, 1.2], lF: [0.4, 0.05], lB: [-0.35, -0.4], bend: 0.2, tilt: 0.1 },
    { lean: 0.1, crouch: 0.06, aF: [2.4, 2.6], aB: [0.2, 1.0], lF: [0.35, 0.1], lB: [-0.3, -0.4], bend: 0.05, tilt: 0.05 },
  ],
  slash3: [
    { lean: -0.3, crouch: 0.15, aF: [3.3, 3.4], aB: [3.0, 3.3], lF: [0.5, -0.1], lB: [-0.4, -0.8], bend: -0.3, tilt: -0.2 },
    { lean: 0.55, crouch: 0.25, aF: [1.2, 1.1], aB: [1.0, 1.0], lF: [0.7, 0.2], lB: [-0.5, -0.9], bend: 0.4, tilt: 0.2 },
  ],
  shot: [POSE.draw, { lean: -0.15, crouch: 0.06, aF: [1.55, 1.55], aB: [0.9, 1.9], lF: [0.35, 0.1], lB: [-0.3, -0.3] }],
  e_punch: [
    { lean: -0.1, crouch: 0.06, aF: [0.2, 2.6], aB: [0.35, 2.3], lF: [0.3, 0.05], lB: [-0.3, -0.35], bend: -0.1, tilt: 0.05 },
    { lean: 0.3, crouch: 0.08, aF: [1.6, 1.6], aB: [0.4, 2.3], lF: [0.45, 0.1], lB: [-0.4, -0.45], bend: 0.15, tilt: 0.1 },
  ],
  e_shot: [POSE.draw, { lean: -0.15, crouch: 0.06, aF: [1.55, 1.55], aB: [0.9, 1.9], lF: [0.35, 0.1], lB: [-0.3, -0.3] }],
  e_bash: [
    { lean: -0.2, crouch: 0.12, aF: [0.6, 2.0], aB: [0.5, 2.0], lF: [0.4, 0.0], lB: [-0.4, -0.6], bend: -0.2, tilt: 0 },
    { lean: 0.45, crouch: 0.1, aF: [1.5, 1.7], aB: [1.4, 1.7], lF: [0.6, 0.15], lB: [-0.5, -0.5], bend: 0.3, tilt: 0.15 },
  ],
  // Brush Brute: both fists raised high, then a slow overhead smash
  e_smash: [
    { lean: -0.3, crouch: 0.06, aF: [3.2, 3.5], aB: [3.0, 3.4], lF: [0.35, 0.05], lB: [-0.35, -0.45], bend: -0.35, tilt: -0.25 },
    { lean: 0.55, crouch: 0.22, aF: [1.0, 0.75], aB: [0.9, 0.65], lF: [0.6, 0.15], lB: [-0.5, -0.75], bend: 0.4, tilt: 0.25 },
  ],
  b_slash: [
    { lean: -0.25, crouch: 0.08, aF: [3.1, 3.3], aB: [0.3, 1.4], lF: [0.35, 0.05], lB: [-0.35, -0.4], bend: -0.25, tilt: -0.1 },
    { lean: 0.4, crouch: 0.12, aF: [1.0, 0.9], aB: [0.3, 1.2], lF: [0.5, 0.1], lB: [-0.45, -0.5], bend: 0.3, tilt: 0.15 },
  ],
  b_slam: [
    { lean: 0.35, crouch: 0.35, aF: [3.0, 3.2], aB: [2.9, 3.1], lF: [0.9, -0.3], lB: [-0.5, -1.3], bend: 0.3, tilt: 0.1 },
    { lean: 0.5, crouch: 0.3, aF: [0.9, 0.6], aB: [0.8, 0.5], lF: [0.8, -0.1], lB: [-0.6, -1.2], bend: 0.35, tilt: 0.25 },
  ],
};

export function runPose(phase: number, holding: boolean, fight = false): Pose {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const legF: Limb = [0.75 * s, 0.75 * s - 0.55 - 0.45 * Math.max(0, -c)];
  const legB: Limb = [-0.75 * s, -0.75 * s - 0.55 - 0.45 * Math.max(0, c)];
  if (holding) {
    return { lean: 0.15, crouch: 0.08 + 0.04 * Math.abs(c), aF: [2.85, 3.0], aB: [2.7, 3.0], lF: legF, lB: legB, bend: -0.05, tilt: 0 };
  }
  if (fight) {
    // fists up while moving toward a fight
    return { lean: 0.2, crouch: 0.09 + 0.04 * Math.abs(c), aF: [0.85 + 0.1 * s, 2.35], aB: [0.45 - 0.1 * s, 2.15], lF: legF, lB: legB, bend: 0.15 + 0.04 * Math.abs(c), tilt: 0.1 };
  }
  return {
    lean: 0.22,
    crouch: 0.08 + 0.05 * Math.abs(c),
    aF: [-0.8 * s + 0.3, -0.8 * s + 1.9],
    aB: [0.8 * s + 0.3, 0.8 * s + 1.9],
    lF: legF,
    lB: legB,
    bend: 0.1 + 0.05 * Math.abs(c),
    tilt: -0.05,
  };
}

export function relaxedPose(t: number): Pose {
  const p = copyPose(POSE.relaxed);
  p.crouch += 0.015 * Math.sin(t * 2.2);
  p.aF[0] += 0.04 * Math.sin(t * 2.2);
  p.aB[0] -= 0.04 * Math.sin(t * 2.2);
  return p;
}

export function idlePose(t: number): Pose {
  const p = copyPose(POSE.idle);
  p.crouch += 0.025 * Math.sin(t * 3);
  p.aF[1] += 0.06 * Math.sin(t * 3);
  return p;
}
