import {
  BALL_R, BOUNCE_FRICTION, BOUNCE_KEEP, GRAVITY, HALF_L, HALF_W, NET_CLEARANCE, NET_H, NET_OVERHANG, TABLE_Y,
} from './constants';

export interface Vec3 { x: number; y: number; z: number }
export interface Ball {
  p: Vec3;
  v: Vec3;
  /** Sideways kick (m/s) added at the next table bounce (CPU sidespin). */
  kick: number;
  /** Serve: at the first bounce, the ball is re-aimed at this point. */
  steer: { x: number; z: number; speed: number } | null;
  /** Ball is off the table and below its edge, or on the floor. */
  dead: boolean;
}

export type BallEvent =
  | { kind: 'bounce'; side: 1 | -1; x: number; z: number }
  | { kind: 'net' }
  | { kind: 'floor' };

export function newBall(): Ball {
  return { p: { x: 0, y: TABLE_Y + 0.3, z: 0 }, v: { x: 0, y: 0, z: 0 }, kick: 0, steer: null, dead: false };
}

export function cloneBall(b: Ball): Ball {
  return { p: { ...b.p }, v: { ...b.v }, kick: b.kick, steer: b.steer ? { ...b.steer } : null, dead: b.dead };
}

export function onTable(x: number, z: number): boolean {
  return Math.abs(x) <= HALF_W && Math.abs(z) <= HALF_L;
}

/** Moves the ball one step and reports what it touched. */
export function stepBall(b: Ball, dt: number, out: BallEvent[]): void {
  const py = b.p.y;
  const pz = b.p.z;
  b.v.y -= GRAVITY * dt;
  b.p.x += b.v.x * dt;
  b.p.y += b.v.y * dt;
  b.p.z += b.v.z * dt;

  // Net: the ball crosses the net plane below the top of the net.
  if ((pz > 0) !== (b.p.z > 0) && pz !== 0) {
    const t = pz / (pz - b.p.z);
    const yAt = py + (b.p.y - py) * t;
    if (yAt < TABLE_Y + NET_H + BALL_R && yAt > TABLE_Y - 0.02 && Math.abs(b.p.x) < HALF_W + NET_OVERHANG) {
      b.p.z = pz > 0 ? BALL_R : -BALL_R;
      b.v.z *= -0.15;
      b.v.x *= 0.5;
      b.v.y *= 0.2;
      out.push({ kind: 'net' });
    }
  }

  // Table bounce.
  if (b.v.y < 0 && b.p.y - BALL_R <= TABLE_Y && py - BALL_R >= TABLE_Y - 0.03 && onTable(b.p.x, b.p.z)) {
    b.p.y = TABLE_Y + BALL_R;
    b.v.y = -b.v.y * BOUNCE_KEEP;
    b.v.x = b.v.x * BOUNCE_FRICTION + b.kick;
    b.v.z *= BOUNCE_FRICTION;
    b.kick = 0;
    const side: 1 | -1 = b.p.z >= 0 ? 1 : -1;
    out.push({ kind: 'bounce', side, x: b.p.x, z: b.p.z });
    if (b.steer) {
      const s = b.steer;
      b.steer = null;
      const v = aimShot(b.p, s.x, s.z, s.speed);
      b.v.x = v.x; b.v.y = v.y; b.v.z = v.z;
    }
  }

  // Floor: bounce for looks; the ball is dead.
  if (b.p.y - BALL_R <= 0 && b.v.y < 0) {
    b.p.y = BALL_R;
    b.v.y = -b.v.y * 0.55;
    b.v.x *= 0.8;
    b.v.z *= 0.8;
    if (!b.dead) out.push({ kind: 'floor' });
    b.dead = true;
  }
}

/**
 * Velocity that sends a ball from p to land at (x, z) on the table with the given horizontal speed.
 * The flight is slowed (higher arc) until it clears the net by NET_CLEARANCE.
 */
export function aimShot(p: Vec3, x: number, z: number, speed: number): Vec3 {
  const dx = x - p.x;
  const dz = z - p.z;
  const d = Math.hypot(dx, dz) || 0.001;
  const landY = TABLE_Y + BALL_R;
  const crosses = (p.z > 0) !== (z > 0);
  let T = d / speed;
  let vy = 0;
  for (let i = 0; i < 80; i++) {
    vy = (landY - p.y + 0.5 * GRAVITY * T * T) / T;
    if (!crosses) break;
    const t0 = (0 - p.z) / (dz / T);
    const yNet = p.y + vy * t0 - 0.5 * GRAVITY * t0 * t0;
    if (yNet >= TABLE_Y + NET_H + BALL_R + NET_CLEARANCE) break;
    T *= 1.04;
  }
  return { x: dx / T, y: vy, z: dz / T };
}

/** Steps a copy of the ball until `stop` says so (or maxT runs out). Returns the copy and the time. */
export function predict(
  b: Ball, stop: (c: Ball, t: number, ev: BallEvent[]) => boolean, dt: number, maxT = 3,
): { ball: Ball; t: number; hit: boolean } {
  const c = cloneBall(b);
  const ev: BallEvent[] = [];
  let t = 0;
  while (t < maxT) {
    ev.length = 0;
    stepBall(c, dt, ev);
    t += dt;
    if (stop(c, t, ev)) return { ball: c, t, hit: true };
    if (c.dead) break;
  }
  return { ball: c, t, hit: false };
}
