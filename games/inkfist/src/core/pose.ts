/**
 * Stickman skeleton and poses, in metres, y up.
 * Limb angles are measured from "straight down"; positive turns the limb toward the way the fighter faces.
 * The torso angle (lean) is measured from "straight up"; positive leans forward.
 */
export const BONE = {
  hip: 0.95,
  torso: 0.55,
  headR: 0.15,
  upperArm: 0.32,
  foreArm: 0.3,
  thigh: 0.46,
  shin: 0.46,
};

export type Limb = [number, number];
export interface Pose {
  lean: number;
  crouch: number;
  aF: Limb; // front arm (upper, lower)
  aB: Limb; // back arm
  lF: Limb; // front leg
  lB: Limb; // back leg
}

export interface Joints {
  hip: P; neck: P; head: P;
  elbowF: P; handF: P; elbowB: P; handB: P;
  kneeF: P; footF: P; kneeB: P; footB: P;
}
export interface P { x: number; y: number }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpL = (a: Limb, b: Limb, t: number): Limb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

export function mixPose(a: Pose, b: Pose, t: number): Pose {
  return {
    lean: lerp(a.lean, b.lean, t),
    crouch: lerp(a.crouch, b.crouch, t),
    aF: lerpL(a.aF, b.aF, t),
    aB: lerpL(a.aB, b.aB, t),
    lF: lerpL(a.lF, b.lF, t),
    lB: lerpL(a.lB, b.lB, t),
  };
}

export function copyPose(p: Pose): Pose {
  return { lean: p.lean, crouch: p.crouch, aF: [...p.aF] as Limb, aB: [...p.aB] as Limb, lF: [...p.lF] as Limb, lB: [...p.lB] as Limb };
}

/** World positions of every joint. (x, y) = point between the feet on the ground. */
export function joints(p: Pose, x: number, y: number, facing: number, s: number): Joints {
  const f = facing;
  const hip = { x, y: y + (BONE.hip - p.crouch) * s };
  const neck = { x: hip.x + Math.sin(p.lean) * BONE.torso * s * f, y: hip.y + Math.cos(p.lean) * BONE.torso * s };
  const head = { x: neck.x + Math.sin(p.lean) * (BONE.headR + 0.04) * s * f, y: neck.y + Math.cos(p.lean) * (BONE.headR + 0.04) * s };
  const seg = (o: P, a: number, len: number): P => ({ x: o.x + Math.sin(a) * len * s * f, y: o.y - Math.cos(a) * len * s });
  const elbowF = seg(neck, p.aF[0], BONE.upperArm);
  const handF = seg(elbowF, p.aF[1], BONE.foreArm);
  const elbowB = seg(neck, p.aB[0], BONE.upperArm);
  const handB = seg(elbowB, p.aB[1], BONE.foreArm);
  const kneeF = seg(hip, p.lF[0], BONE.thigh);
  const footF = seg(kneeF, p.lF[1], BONE.shin);
  const kneeB = seg(hip, p.lB[0], BONE.thigh);
  const footB = seg(kneeB, p.lB[1], BONE.shin);
  return { hip, neck, head, elbowF, handF, elbowB, handB, kneeF, footF, kneeB, footB };
}

// ---- Key poses -------------------------------------------------------------

export const POSE = {
  idle: { lean: 0.08, crouch: 0.05, aF: [0.75, 2.4], aB: [0.35, 2.2], lF: [0.28, 0.08], lB: [-0.26, -0.3] } as Pose,
  block: { lean: -0.05, crouch: 0.08, aF: [1.1, 2.9], aB: [0.9, 2.8], lF: [0.3, 0.05], lB: [-0.3, -0.35] } as Pose,
  jump: { lean: 0.1, crouch: 0, aF: [2.2, 2.6], aB: [-1.2, -0.4], lF: [0.9, -0.2], lB: [-0.3, -1.0] } as Pose,
  fall: { lean: 0.0, crouch: 0, aF: [2.5, 2.9], aB: [-2.0, -1.6], lF: [0.5, 0.2], lB: [-0.2, -0.4] } as Pose,
  hurt: { lean: -0.4, crouch: 0.05, aF: [-0.6, -0.2], aB: [-1.0, -0.5], lF: [0.35, 0.3], lB: [-0.15, -0.2] } as Pose,
  // hit high: head snaps back, arms fly up
  hurtHigh: { lean: -0.7, crouch: 0.0, aF: [-1.6, -1.0], aB: [-2.2, -1.6], lF: [0.45, 0.4], lB: [-0.05, -0.1] } as Pose,
  // hit low: knees buckle, body folds forward
  hurtLow: { lean: 0.45, crouch: 0.3, aF: [0.2, 0.6], aB: [-0.3, 0.1], lF: [0.9, -0.2], lB: [-0.7, -1.5] } as Pose,
  // bend down to pick something up
  take: { lean: 0.7, crouch: 0.32, aF: [1.0, 0.9], aB: [0.7, 0.6], lF: [0.8, -0.3], lB: [-0.5, -1.3] } as Pose,
  // walking around with no enemy near: arms loose
  relaxed: { lean: 0.03, crouch: 0.02, aF: [0.12, 0.3], aB: [-0.12, 0.05], lF: [0.12, 0.02], lB: [-0.1, -0.05] } as Pose,
  getup: { lean: 0.6, crouch: 0.4, aF: [0.4, 0.2], aB: [0.2, 0.0], lF: [1.4, 0.0], lB: [-0.3, -1.4] } as Pose,
  holdIdle: { lean: 0.0, crouch: 0.05, aF: [2.85, 3.0], aB: [2.7, 3.0], lF: [0.25, 0.05], lB: [-0.25, -0.3] } as Pose,
  draw: { lean: -0.1, crouch: 0.06, aF: [1.55, 1.55], aB: [1.35, 2.7], lF: [0.35, 0.1], lB: [-0.3, -0.3] } as Pose,
  swordIdle: { lean: 0.1, crouch: 0.07, aF: [0.9, 1.9], aB: [0.3, 1.6], lF: [0.3, 0.05], lB: [-0.3, -0.35] } as Pose,
};

/** Wind-up and strike poses for each attack id. */
export const ATTACK_POSE: Record<string, [Pose, Pose]> = {
  jab: [
    { lean: 0.0, crouch: 0.06, aF: [0.6, 2.6], aB: [0.35, 2.3], lF: [0.3, 0.05], lB: [-0.3, -0.35] },
    { lean: 0.22, crouch: 0.07, aF: [1.6, 1.6], aB: [0.4, 2.3], lF: [0.4, 0.1], lB: [-0.35, -0.4] },
  ],
  cross: [
    { lean: -0.05, crouch: 0.06, aF: [0.8, 2.6], aB: [0.0, 2.2], lF: [0.3, 0.05], lB: [-0.3, -0.35] },
    { lean: 0.35, crouch: 0.08, aF: [0.6, 2.4], aB: [1.6, 1.6], lF: [0.45, 0.1], lB: [-0.4, -0.45] },
  ],
  uppercut: [
    { lean: 0.25, crouch: 0.22, aF: [0.3, 1.2], aB: [0.5, 2.4], lF: [0.6, -0.1], lB: [-0.3, -0.7] },
    { lean: -0.1, crouch: 0.0, aF: [2.7, 3.1], aB: [0.3, 2.2], lF: [0.25, 0.1], lB: [-0.25, -0.2] },
  ],
  spin: [
    { lean: 0.3, crouch: 0.1, aF: [-0.5, 0.2], aB: [0.5, 1.4], lF: [0.1, -0.4], lB: [-0.6, -1.3] },
    { lean: -0.45, crouch: 0.02, aF: [-0.8, -0.4], aB: [-0.3, 0.3], lF: [1.65, 1.6], lB: [-0.1, -0.1] },
  ],
  sweep: [
    { lean: 0.3, crouch: 0.3, aF: [0.8, 1.8], aB: [-0.2, 0.6], lF: [0.9, -0.3], lB: [-0.6, -1.4] },
    { lean: 0.5, crouch: 0.42, aF: [1.0, 1.2], aB: [-0.6, -0.2], lF: [1.45, 1.55], lB: [-0.5, -1.6] },
  ],
  airkick: [
    { lean: -0.1, crouch: 0, aF: [1.5, 2.4], aB: [-0.8, -0.2], lF: [0.9, -0.3], lB: [-0.3, -1.0] },
    { lean: -0.3, crouch: 0, aF: [2.0, 2.4], aB: [-1.2, -0.8], lF: [1.4, 1.4], lB: [0.2, -0.8] },
  ],
  swing: [
    { lean: -0.25, crouch: 0.05, aF: [3.4, 3.6], aB: [3.2, 3.5], lF: [0.3, 0.1], lB: [-0.35, -0.4] },
    { lean: 0.45, crouch: 0.15, aF: [1.3, 1.3], aB: [1.1, 1.2], lF: [0.5, 0.1], lB: [-0.45, -0.5] },
  ],
  slash1: [
    { lean: -0.1, crouch: 0.05, aF: [3.0, 3.2], aB: [0.2, 1.2], lF: [0.3, 0.05], lB: [-0.3, -0.35] },
    { lean: 0.3, crouch: 0.1, aF: [0.9, 1.0], aB: [0.2, 1.0], lF: [0.45, 0.1], lB: [-0.4, -0.45] },
  ],
  slash2: [
    { lean: 0.2, crouch: 0.08, aF: [0.5, 0.4], aB: [0.2, 1.2], lF: [0.4, 0.05], lB: [-0.35, -0.4] },
    { lean: 0.1, crouch: 0.06, aF: [2.4, 2.6], aB: [0.2, 1.0], lF: [0.35, 0.1], lB: [-0.3, -0.4] },
  ],
  slash3: [
    { lean: -0.3, crouch: 0.15, aF: [3.3, 3.4], aB: [3.0, 3.3], lF: [0.5, -0.1], lB: [-0.4, -0.8] },
    { lean: 0.55, crouch: 0.25, aF: [1.2, 1.1], aB: [1.0, 1.0], lF: [0.7, 0.2], lB: [-0.5, -0.9] },
  ],
  shot: [POSE.draw, { lean: -0.15, crouch: 0.06, aF: [1.55, 1.55], aB: [0.9, 1.9], lF: [0.35, 0.1], lB: [-0.3, -0.3] }],
  e_punch: [
    { lean: -0.1, crouch: 0.06, aF: [0.2, 2.6], aB: [0.35, 2.3], lF: [0.3, 0.05], lB: [-0.3, -0.35] },
    { lean: 0.3, crouch: 0.08, aF: [1.6, 1.6], aB: [0.4, 2.3], lF: [0.45, 0.1], lB: [-0.4, -0.45] },
  ],
  e_shot: [POSE.draw, { lean: -0.15, crouch: 0.06, aF: [1.55, 1.55], aB: [0.9, 1.9], lF: [0.35, 0.1], lB: [-0.3, -0.3] }],
  e_bash: [
    { lean: -0.2, crouch: 0.12, aF: [0.6, 2.0], aB: [0.5, 2.0], lF: [0.4, 0.0], lB: [-0.4, -0.6] },
    { lean: 0.45, crouch: 0.1, aF: [1.5, 1.7], aB: [1.4, 1.7], lF: [0.6, 0.15], lB: [-0.5, -0.5] },
  ],
  // Brush Brute: both fists raised high, then a slow overhead smash
  e_smash: [
    { lean: -0.3, crouch: 0.06, aF: [3.2, 3.5], aB: [3.0, 3.4], lF: [0.35, 0.05], lB: [-0.35, -0.45] },
    { lean: 0.55, crouch: 0.22, aF: [1.0, 0.75], aB: [0.9, 0.65], lF: [0.6, 0.15], lB: [-0.5, -0.75] },
  ],
  b_slash: [
    { lean: -0.25, crouch: 0.08, aF: [3.1, 3.3], aB: [0.3, 1.4], lF: [0.35, 0.05], lB: [-0.35, -0.4] },
    { lean: 0.4, crouch: 0.12, aF: [1.0, 0.9], aB: [0.3, 1.2], lF: [0.5, 0.1], lB: [-0.45, -0.5] },
  ],
  b_slam: [
    { lean: 0.35, crouch: 0.35, aF: [3.0, 3.2], aB: [2.9, 3.1], lF: [0.9, -0.3], lB: [-0.5, -1.3] },
    { lean: 0.5, crouch: 0.3, aF: [0.9, 0.6], aB: [0.8, 0.5], lF: [0.8, -0.1], lB: [-0.6, -1.2] },
  ],
};

export function runPose(phase: number, holding: boolean, fight = false): Pose {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const legF: Limb = [0.75 * s, 0.75 * s - 0.55 - 0.45 * Math.max(0, -c)];
  const legB: Limb = [-0.75 * s, -0.75 * s - 0.55 - 0.45 * Math.max(0, c)];
  if (holding) {
    return { lean: 0.15, crouch: 0.08 + 0.04 * Math.abs(c), aF: [2.85, 3.0], aB: [2.7, 3.0], lF: legF, lB: legB };
  }
  if (fight) {
    // fists up while moving toward a fight
    return { lean: 0.2, crouch: 0.09 + 0.04 * Math.abs(c), aF: [0.85 + 0.1 * s, 2.35], aB: [0.45 - 0.1 * s, 2.15], lF: legF, lB: legB };
  }
  return {
    lean: 0.22,
    crouch: 0.08 + 0.05 * Math.abs(c),
    aF: [-0.8 * s + 0.3, -0.8 * s + 1.9],
    aB: [0.8 * s + 0.3, 0.8 * s + 1.9],
    lF: legF,
    lB: legB,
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
