/** Shot paths in plain math: used by the aim preview, the hint, the enemy aim and ?autoplay. */
import { DT, ELEV_MAX, ELEV_MIN, GRAVITY, MAX_FLIGHT_TIME, MUZZLE_FORWARD, MUZZLE_HEIGHT, SHELL_SPEED, YAW_MAX } from "./constants";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const DEG = Math.PI / 180;

/** Unit firing direction. facing = +1 (player, shoots towards +z) or -1 (enemy). */
export function aimDir(elev: number, yaw: number, facing: number): Vec3 {
  const e = elev * DEG;
  const y = yaw * DEG;
  return { x: Math.sin(y) * Math.cos(e), y: Math.sin(e), z: facing * Math.cos(y) * Math.cos(e) };
}

/** Where the shell leaves the barrel. */
export function muzzle(base: Vec3, elev: number, yaw: number, facing: number, size = 1): Vec3 {
  const d = aimDir(elev, yaw, facing);
  const h = Math.hypot(d.x, d.z) || 1;
  return {
    x: base.x + (d.x / h) * MUZZLE_FORWARD * size,
    y: base.y + MUZZLE_HEIGHT * size,
    z: base.z + (d.z / h) * MUZZLE_FORWARD * size,
  };
}

/**
 * Steps a shot with the same fixed step as the game. `stop` returns true at the point where the
 * flight ends (a hit). Returns the points (every `every` steps) and the end point.
 */
export function tracePath(
  start: Vec3,
  vel: Vec3,
  wind: number,
  stop: (p: Vec3, t: number) => boolean,
  every = 3,
  maxT = MAX_FLIGHT_TIME,
): { points: Vec3[]; end: Vec3; t: number; hit: boolean } {
  const p = { ...start };
  const v = { ...vel };
  const points: Vec3[] = [{ ...p }];
  let t = 0;
  let n = 0;
  while (t < maxT) {
    v.y -= GRAVITY * DT;
    v.z += wind * DT;
    p.x += v.x * DT;
    p.y += v.y * DT;
    p.z += v.z * DT;
    t += DT;
    n++;
    if (n % every === 0) points.push({ ...p });
    if (stop(p, t)) {
      points.push({ ...p });
      return { points, end: p, t, hit: true };
    }
  }
  return { points, end: p, t, hit: false };
}

export function velocity(elev: number, yaw: number, facing: number, speed = SHELL_SPEED): Vec3 {
  const d = aimDir(elev, yaw, facing);
  return { x: d.x * speed, y: d.y * speed, z: d.z * speed };
}

/**
 * Exact aim at a target point, ignoring obstacles: yaw from the horizontal direction, elevation by a
 * 20-step binary search on the simulated range (flat-arc solution, ELEV_MIN..45°).
 * Returns null when the target is out of reach.
 */
export function solveAim(base: Vec3, target: Vec3, facing: number, wind: number, size = 1): { elev: number; yaw: number } | null {
  const dx = target.x - base.x;
  const dz = (target.z - base.z) * facing;
  let yaw = Math.atan2(dx, dz) / DEG;
  yaw = Math.max(-YAW_MAX, Math.min(YAW_MAX, yaw));
  const along = (elev: number) => {
    const m = muzzle(base, elev, yaw, facing, size);
    const v = velocity(elev, yaw, facing);
    let reached = -1e9;
    let prevY = m.y;
    tracePath(m, v, wind, (p) => {
      // Range along the line to the target when the falling shell drops through the target height.
      const falling = p.y < prevY;
      prevY = p.y;
      if (falling && p.y <= target.y) {
        reached = (p.z - base.z) * facing * Math.cos(yaw * DEG) + (p.x - base.x) * Math.sin(yaw * DEG);
        return true;
      }
      return false;
    }, 1000);
    return reached;
  };
  const want = Math.hypot(dx, dz);
  let lo = ELEV_MIN;
  let hi = Math.min(45, ELEV_MAX);
  if (along(hi) < want) return null;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (along(mid) < want) lo = mid;
    else hi = mid;
  }
  return { elev: (lo + hi) / 2, yaw };
}
