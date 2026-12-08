import { Board } from "./board";
import { RC, MIN_X, MAX_X, R, cellX, cellY, neighbours, valid, nearestCell, BASE_LAUNCH_Y, LAUNCH_GAP, VIEW_ROWS, ROW_H, LAUNCH_X } from "./hex";

/** Collision distance between a flying bubble and a resting one (a little under 2R so shots slip through tight gaps). */
export const HIT_DIST = 1.62;
/** Aim limits in degrees from the right-hand horizontal (90 = straight up). */
export const MIN_ANGLE = 10;
export const MAX_ANGLE = 170;
const MAX_BOUNCES = 12;

export interface Point { x: number; y: number }

export interface ShotPath {
  /** Corner points: start, each wall bounce, end. */
  points: Point[];
  /** Cell the bubble snaps into. */
  cell: RC;
  length: number;
}

/** Launcher position; it moves down with the board so tall levels scroll. */
export function launchPoint(board: Board): Point {
  const minGapY = board.lowestY() + (BASE_LAUNCH_Y - (R + (VIEW_ROWS - 1) * ROW_H));
  return { x: LAUNCH_X, y: Math.max(BASE_LAUNCH_Y, minGapY) };
}

export function clampAngle(deg: number): number {
  return Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, deg));
}

/** Bubbles that a shot can touch: those with at least one free neighbour. */
export function exposedTargets(board: Board): Point[] {
  const out: Point[] = [];
  for (const { r, c } of board.cells()) {
    if (neighbours(r, c).some((n) => !board.get(n.r, n.c))) out.push({ x: cellX(r, c), y: cellY(r) });
  }
  return out;
}

/**
 * Traces a shot from the launcher at `deg` degrees: straight lines bouncing off the side walls,
 * stopping at the first bubble it touches or at the ceiling, then snapping to the nearest free cell.
 */
export function traceShot(board: Board, deg: number, from = launchPoint(board), targets = exposedTargets(board)): ShotPath {
  const a = (clampAngle(deg) * Math.PI) / 180;
  let dx = Math.cos(a);
  const dy = -Math.sin(a);
  let x = from.x;
  let y = from.y;
  const points: Point[] = [{ x, y }];
  let length = 0;

  for (let bounce = 0; bounce <= MAX_BOUNCES; bounce++) {
    // Nearest bubble hit along this straight segment.
    let tHit = Infinity;
    let hit: Point | null = null;
    for (const p of targets) {
      const fx = x - p.x, fy = y - p.y;
      const b = fx * dx + fy * dy;
      const c = fx * fx + fy * fy - HIT_DIST * HIT_DIST;
      const disc = b * b - c;
      if (disc < 0) continue;
      const t = -b - Math.sqrt(disc);
      if (t > 1e-6 && t < tHit) { tHit = t; hit = p; }
    }
    const tWall = dx > 0 ? (MAX_X - x) / dx : dx < 0 ? (MIN_X - x) / dx : Infinity;
    const tCeil = (R - y) / dy; // dy < 0 always

    const t = Math.min(tHit, tWall, tCeil);
    x += dx * t;
    y += dy * t;
    length += t;
    points.push({ x, y });

    if (t === tHit && hit) return { points, cell: snapNear(board, { x, y }, hit), length };
    if (t === tCeil) return { points, cell: snapCeiling(board, x), length };
    dx = -dx; // wall bounce
  }
  // Should not happen; land at the ceiling.
  return { points, cell: snapCeiling(board, x), length };
}

function snapNear(board: Board, at: Point, hitCentre: Point): RC {
  const hitCell = nearestCell(hitCentre.x, hitCentre.y);
  const direct = nearestCell(at.x, at.y);
  if (!board.get(direct.r, direct.c)) return direct;
  let best: RC | null = null;
  let bd = Infinity;
  for (const n of neighbours(hitCell.r, hitCell.c)) {
    if (board.get(n.r, n.c)) continue;
    const d = (cellX(n.r, n.c) - at.x) ** 2 + (cellY(n.r) - at.y) ** 2;
    if (d < bd) { bd = d; best = n; }
  }
  if (best) return best;
  // Fallback: nearest free cell below the hit bubble.
  for (let dr = 1; dr < 4; dr++) {
    const r = hitCell.r + dr;
    for (let c = 0; c < 11; c++) if (valid(r, c) && !board.get(r, c)) return { r, c };
  }
  return { r: hitCell.r + 1, c: 0 };
}

function snapCeiling(board: Board, x: number): RC {
  let best: RC = { r: 0, c: 0 };
  let bd = Infinity;
  for (let c = 0; c < 11; c++) {
    if (board.get(0, c)) continue;
    const d = Math.abs(cellX(0, c) - x);
    if (d < bd) { bd = d; best = { r: 0, c }; }
  }
  return best;
}

/** Angle (degrees) from the launcher towards a point, clamped to the aim limits. */
export function angleTo(board: Board, p: Point): number {
  const from = launchPoint(board);
  const deg = (Math.atan2(from.y - p.y, p.x - from.x) * 180) / Math.PI;
  return clampAngle(deg);
}

export { LAUNCH_GAP };
