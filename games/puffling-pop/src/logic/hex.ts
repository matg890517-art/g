// Hex grid geometry in field units. A bubble has radius 1 (diameter 2).
// Even rows hold 11 bubbles, odd rows 10, shifted right by one radius.

export const R = 1;
export const COLS = 11;
export const ROW_H = Math.sqrt(3); // vertical distance between row centres
export const FIELD_W = COLS * 2 * R; // 22
export const MIN_X = R;
export const MAX_X = FIELD_W - R;
/** Rows visible above the launcher when the board is not scrolled. */
export const VIEW_ROWS = 14;
/** Distance from the centre of the last visible row to the launcher centre. */
export const LAUNCH_GAP = 5.2;
/** Launcher y when the board is short enough to need no scroll. */
export const BASE_LAUNCH_Y = R + (VIEW_ROWS - 1) * ROW_H + LAUNCH_GAP;
export const LAUNCH_X = FIELD_W / 2;

export interface RC { r: number; c: number }

export function rowLen(r: number): number {
  return r % 2 === 0 ? COLS : COLS - 1;
}

export function valid(r: number, c: number): boolean {
  return r >= 0 && c >= 0 && c < rowLen(r);
}

export function cellX(r: number, c: number): number {
  return R + c * 2 * R + (r % 2 === 1 ? R : 0);
}

export function cellY(r: number): number {
  return R + r * ROW_H;
}

export function neighbours(r: number, c: number): RC[] {
  const odd = r % 2 === 1;
  const list: RC[] = odd
    ? [
        { r, c: c - 1 }, { r, c: c + 1 },
        { r: r - 1, c }, { r: r - 1, c: c + 1 },
        { r: r + 1, c }, { r: r + 1, c: c + 1 },
      ]
    : [
        { r, c: c - 1 }, { r, c: c + 1 },
        { r: r - 1, c: c - 1 }, { r: r - 1, c },
        { r: r + 1, c: c - 1 }, { r: r + 1, c },
      ];
  return list.filter((n) => valid(n.r, n.c));
}

/** Nearest grid cell (any, occupied or not) to a point. */
export function nearestCell(x: number, y: number): RC {
  const approx = Math.round((y - R) / ROW_H);
  let best: RC = { r: 0, c: 0 };
  let bd = Infinity;
  for (let r = Math.max(0, approx - 1); r <= approx + 1; r++) {
    const off = r % 2 === 1 ? R : 0;
    const cApprox = Math.round((x - R - off) / (2 * R));
    for (let c = cApprox - 1; c <= cApprox + 1; c++) {
      if (!valid(r, c)) continue;
      const d = (cellX(r, c) - x) ** 2 + (cellY(r) - y) ** 2;
      if (d < bd) { bd = d; best = { r, c }; }
    }
  }
  return best;
}
