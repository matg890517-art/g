// Board geometry from the requirements doc, section "Board".
// Coordinates are (column, row) on the 15x15 grid, (0, 0) top-left.

/** Seats in turn order (clockwise): 0 Red, 1 Green, 2 Yellow, 3 Blue. */
export type Seat = 0 | 1 | 2 | 3;
export const SEATS: readonly Seat[] = [0, 1, 2, 3];
export const COLOUR_NAMES = ['Red', 'Green', 'Yellow', 'Blue'] as const;
export const COLOUR_KEYS = ['red', 'green', 'yellow', 'blue'] as const;

export type Cell = readonly [number, number];

/** Last step of the shared loop. */
export const LAST_LOOP_STEP = 50;
/** Home column steps 51-55. */
export const FIRST_HOME_STEP = 51;
/** The finish (centre triangle). */
export const FINISH = 56;
/** A token in its base. */
export const IN_BASE = -1;
/** Step of the star square on every colour's path. */
export const STAR_STEP = 8;

/** Red's path, step 0 first (57 cells; step 56 is the entry cell of the finish triangle). */
const RED_PATH: Cell[] = [
  [6, 13], [6, 12], [6, 11], [6, 10], [6, 9], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8], [0, 7], [0, 6], [1, 6],
  [2, 6], [3, 6], [4, 6], [5, 6], [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0], [7, 0], [8, 0], [8, 1], [8, 2],
  [8, 3], [8, 4], [8, 5], [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6], [14, 7], [14, 8], [13, 8], [12, 8],
  [11, 8], [10, 8], [9, 8], [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14], [7, 14], [7, 13], [7, 12], [7, 11],
  [7, 10], [7, 9], [7, 8],
];

const RED_BASE: Cell[] = [[2, 11], [3, 11], [2, 12], [3, 12]];

/** Rotate a cell 90 degrees clockwise about the board centre: (c, r) -> (14 - r, c). */
export function rotateCW(cell: Cell, times: number): Cell {
  let [c, r] = cell;
  for (let i = 0; i < times; i++) [c, r] = [14 - r, c];
  return [c, r];
}

/** PATHS[seat][step] = cell, steps 0..56. */
export const PATHS: Cell[][] = SEATS.map((s) => RED_PATH.map((cell) => rotateCW(cell, s)));
/** BASE_SLOTS[seat][slot] = cell of the slot as given by the doc. */
export const BASE_SLOTS: Cell[][] = SEATS.map((s) => RED_BASE.map((cell) => rotateCW(cell, s)));

export const cellKey = (c: Cell) => `${c[0]},${c[1]}`;

/** The 8 safe squares: every start square (step 0) and every star square (step 8). */
export const SAFE_KEYS: ReadonlySet<string> = new Set(
  SEATS.flatMap((s) => [cellKey(PATHS[s][0]), cellKey(PATHS[s][STAR_STEP])]),
);

/** Cell a token stands on, or null when it is in base or finished. */
export function cellOf(seat: Seat, step: number): Cell | null {
  if (step < 0 || step >= FINISH) return null;
  return PATHS[seat][step];
}

export const isSafeCell = (c: Cell) => SAFE_KEYS.has(cellKey(c));
export const isLoopStep = (step: number) => step >= 0 && step <= LAST_LOOP_STEP;
export const isHomeColumnStep = (step: number) => step >= FIRST_HOME_STEP && step < FINISH;
