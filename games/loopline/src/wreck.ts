import { Vector3 } from 'three';

const SLIDE_DRAG = 2.65;
const SPIN_DRAG = 4.2;
const RESTITUTION = .68;
const INERTIA = .15;

export interface Wreck {
  position: Vector3;
  velocity: Vector3;
  yaw: number;
  pitch: number;
  spin: number;
}

function dampedTravel(seconds: number, drag: number) {
  return -Math.expm1(-seconds * drag) / drag;
}

export function sampleWreck(wreck: Wreck, seconds: number, position: Vector3, forward: Vector3) {
  position.copy(wreck.position).addScaledVector(wreck.velocity, dampedTravel(seconds, SLIDE_DRAG));
  const yaw = wreck.yaw + wreck.spin * dampedTravel(seconds, SPIN_DRAG);
  const horizontal = Math.cos(wreck.pitch);
  forward.set(Math.sin(yaw) * horizontal, Math.sin(wreck.pitch), Math.cos(yaw) * horizontal);
}

export function stepWreck(wreck: Wreck, seconds: number) {
  wreck.position.addScaledVector(wreck.velocity, dampedTravel(seconds, SLIDE_DRAG));
  wreck.yaw += wreck.spin * dampedTravel(seconds, SPIN_DRAG);
  wreck.velocity.multiplyScalar(Math.exp(-seconds * SLIDE_DRAG));
  wreck.spin *= Math.exp(-seconds * SPIN_DRAG);
  if (wreck.velocity.lengthSq() < .0025) wreck.velocity.set(0, 0, 0);
  if (Math.abs(wreck.spin) < .05) wreck.spin = 0;
}

export function bounce(a: Wreck, b: Wreck, normal: Vector3, point: Vector3, depth: number) {
  // Both toy cars have unit mass. Only the collision-normal component receives an impulse.
  const closing = a.velocity.dot(normal) - b.velocity.dot(normal);
  if (closing > 0) {
    const impulse = closing * (1 + RESTITUTION) / 2;
    a.velocity.addScaledVector(normal, -impulse);
    b.velocity.addScaledVector(normal, impulse);
    for (const [wreck, sign] of [[a, -1], [b, 1]] as const) {
      const dx = point.x - wreck.position.x;
      const dz = point.z - wreck.position.z;
      const torque = (dz * normal.x - dx * normal.z) * impulse * sign;
      wreck.spin = Math.max(-5, Math.min(5, wreck.spin + torque / INERTIA));
    }
  }

  // A small separation keeps the same contact from firing on the next sample.
  const separation = (Math.max(0, depth) + .003) / 2;
  a.position.addScaledVector(normal, -separation);
  b.position.addScaledVector(normal, separation);
}
