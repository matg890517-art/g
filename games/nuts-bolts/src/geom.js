// Geometry shared by the game, the renderer and the level tools.
// All sizes are board pixels. The board is BOARD_W x BOARD_H with a hole grid every GRID px.

export const BOARD_W = 600;
export const BOARD_H = 720;
export const GRID = 60;
export const COLS = 9;           // grid columns 0..8  -> x 60..540
export const ROWS = 11;          // grid rows    0..10 -> y 60..660
export const PLANK_R = 21;       // half the thickness of a plank
export const SCREW_R = 17;       // screw head radius (physics + hit test)
export const HOLE_R = 15;        // board hole radius
export const PHOLE_R = 15;       // hole cut in a plank: leaves 6 px of wood (PLANK_R - PHOLE_R) around it
export const ALIGN = 2;          // a plank hole lines up with a board hole within +-2 px on each axis
export const KILL_Y = BOARD_H + 160;   // a plank whose centre drops below this is destroyed (the game also drops planks that leave the visible frame)
export const TAP_R = 36;         // invisible hit area around screws and holes

export const gx = c => GRID + c * GRID;
export const gy = r => GRID + r * GRID;

// ---- local shape description -------------------------------------------------------------
// A plank shape is { type, pts, R } in world coordinates at creation time:
//   line: polyline through pts (a bar is 2 points, an L is 3), thickness 2*PLANK_R
//   poly: convex polygon through pts, inflated by PLANK_R (squares, triangles)
//   disc: circle centred on pts[0] with radius R

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const L2 = dx * dx + dy * dy;
  let t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + t * dx - px, qy = ay + t * dy - py;
  return Math.sqrt(qx * qx + qy * qy);
}

function insideConvex(px, py, pts) {
  let sign = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    const c = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
    if (c !== 0) { const s = c > 0 ? 1 : -1; if (sign === 0) sign = s; else if (s !== sign) return false; }
  }
  return true;
}

// Signed distance from a point to a shape given in the same coordinates (negative = inside).
export function shapeDist(shape, px, py) {
  const p = shape.pts;
  if (shape.type === 'disc') return Math.hypot(px - p[0][0], py - p[0][1]) - shape.R;
  let d = Infinity;
  const n = p.length;
  const segs = shape.type === 'poly' ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = p[i], b = p[(i + 1) % n];
    d = Math.min(d, segDist(px, py, a[0], a[1], b[0], b[1]));
  }
  if (shape.type === 'poly' && insideConvex(px, py, p)) return -d - PLANK_R;
  return d - PLANK_R;
}

// World point -> plank-local point, given the body transform and the local origin.
export function toLocal(x, y, pos, angle) {
  const c = Math.cos(-angle), s = Math.sin(-angle);
  const dx = x - pos.x, dy = y - pos.y;
  return [dx * c - dy * s, dx * s + dy * c];
}
export function toWorld(lx, ly, pos, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [pos.x + lx * c - ly * s, pos.y + lx * s + ly * c];
}

// Grid points that a shape covers (the screw / hole candidates on it) and the ones it nearly touches.
export function gridClassify(shape) {
  const inside = [], edge = [];
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    const d = shapeDist(shape, gx(c), gy(r));
    if (d <= -PLANK_R + 0.5) inside.push([c, r]);          // on the centre line / well inside
    else if (d < SCREW_R + 4) edge.push([c, r]);           // within 4 px of a plank: never put a screw or hole here
  }
  return { inside, edge };
}
