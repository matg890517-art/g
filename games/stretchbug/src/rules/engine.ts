/** Stretchbug rules engine — locked slide-to-fill mechanic. */

export type Dir = 'U' | 'D' | 'L' | 'R';
export const DIRS: Dir[] = ['U', 'D', 'L', 'R'];
export const DELTA: Record<Dir, [number, number]> = {
  U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1],
};

export interface LevelDef {
  id: number;
  pack: number;
  /** rows of chars: # wall, . floor, S start */
  rows: string[];
  /** shortest solution swipe count (solver-checked) */
  shortest: number;
  /** solution as direction chars, for hints */
  solution: Dir[];
}

export type CellKind = 'wall' | 'floor';

export interface Board {
  h: number;
  w: number;
  kind: CellKind[][];
  floorCount: number;
  start: { r: number; c: number };
}

export interface GameState {
  board: Board;
  filled: boolean[][];
  head: { r: number; c: number };
  filledCount: number;
  swipes: number;
  /** every completed slide in order (cells it filled, head before it), so Undo can step back any number of slides */
  history: { path: { r: number; c: number }[]; headBefore: { r: number; c: number } }[];
  won: boolean;
  stuck: boolean;
}

export function parseLevel(rows: string[]): Board {
  const h = rows.length;
  const w = rows[0].length;
  if (rows.some((r) => r.length !== w)) throw new Error('ragged rows');
  const kind: CellKind[][] = [];
  let start: { r: number; c: number } | null = null;
  let floorCount = 0;
  for (let r = 0; r < h; r++) {
    kind[r] = [];
    for (let c = 0; c < w; c++) {
      const ch = rows[r][c];
      if (ch === '#') {
        kind[r][c] = 'wall';
      } else if (ch === '.' || ch === 'S') {
        kind[r][c] = 'floor';
        floorCount++;
        if (ch === 'S') {
          if (start) throw new Error('multiple starts');
          start = { r, c };
        }
      } else {
        throw new Error(`bad cell ${ch}`);
      }
    }
  }
  if (!start) throw new Error('no start');
  return { h, w, kind, floorCount, start };
}

export function freshState(board: Board): GameState {
  const filled = board.kind.map((row) => row.map(() => false));
  filled[board.start.r][board.start.c] = true;
  return {
    board,
    filled,
    head: { ...board.start },
    filledCount: 1,
    swipes: 0,
    history: [],
    won: board.floorCount === 1,
    stuck: false,
  };
}

function inBounds(b: Board, r: number, c: number) {
  return r >= 0 && c >= 0 && r < b.h && c < b.w;
}

function isBlocked(s: GameState, r: number, c: number): boolean {
  if (!inBounds(s.board, r, c)) return true;
  if (s.board.kind[r][c] === 'wall') return true;
  if (s.filled[r][c]) return true;
  return false;
}

/** Cells that would be entered by sliding in `dir` (empty). Empty = bump. */
export function slidePath(s: GameState, dir: Dir): { r: number; c: number }[] {
  const [dr, dc] = DELTA[dir];
  const path: { r: number; c: number }[] = [];
  let r = s.head.r + dr;
  let c = s.head.c + dc;
  while (!isBlocked(s, r, c)) {
    path.push({ r, c });
    r += dr;
    c += dc;
  }
  return path;
}

export function canMove(s: GameState, dir: Dir): boolean {
  return slidePath(s, dir).length > 0;
}

export type SlideResult =
  | { kind: 'bump' }
  | { kind: 'moved'; path: { r: number; c: number }[]; won: boolean; stuck: boolean };

export function applySlide(s: GameState, dir: Dir): SlideResult {
  if (s.won || s.stuck) return { kind: 'bump' };
  const path = slidePath(s, dir);
  if (path.length === 0) return { kind: 'bump' };

  s.history.push({ path: path.map((p) => ({ ...p })), headBefore: { ...s.head } });
  for (const p of path) {
    if (!s.filled[p.r][p.c]) {
      s.filled[p.r][p.c] = true;
      s.filledCount++;
    }
    s.head = { ...p };
  }
  s.swipes++;

  s.won = s.filledCount === s.board.floorCount;
  s.stuck = false;
  if (!s.won) {
    const blocked = DIRS.every((d) => !canMove(s, d));
    s.stuck = blocked;
  }
  return { kind: 'moved', path, won: s.won, stuck: s.stuck };
}

/** Takes back the last slide (any number of times, back to the start); also works when stuck. Not after a win. */
export function applyUndo(s: GameState): boolean {
  const last = s.history.pop();
  if (!last || s.won) { if (last) s.history.push(last); return false; }
  for (const p of last.path) {
    if (s.filled[p.r][p.c]) {
      s.filled[p.r][p.c] = false;
      s.filledCount--;
    }
  }
  s.head = { ...last.headBefore };
  s.swipes = Math.max(0, s.swipes - 1);
  s.stuck = false;
  return true;
}

/** What the player leaned on while clearing a level (one visit: from entering the level until it is cleared). */
export interface RunHelp {
  /** 1 on the first attempt; +1 each time the level restarts (stuck or Restart). A hint's replay is not a new try. */
  tries: number;
  undoUsed: boolean;
  hintUsed: boolean;
}

/** One more hint step, paid with Coins or with a watched ad: both count as a Hint for the stars. Returns the step to show. */
export function takeHint(h: RunHelp, stage: number): 1 | 2 | 3 {
  h.hintUsed = true;
  return Math.min(3, stage + 1) as 1 | 2 | 3;
}

/** Tries allowed for 3 stars. */
export const STAR_TRIES = 3;

/**
 * Stars by help used, not by swipes (every win takes exactly the length of a winning line, so swipes cannot rank).
 * 3 = no Hint, no Undo, cleared within STAR_TRIES tries; 2 = no Hint; 1 = a Hint was used.
 */
export function starsFor(h: RunHelp): 1 | 2 | 3 {
  if (h.hintUsed) return 1;
  if (h.undoUsed || h.tries > STAR_TRIES) return 2;
  return 3;
}

/** Short reason shown on Level Complete when the clear was not 3 stars. */
export function starsReason(h: RunHelp): string | null {
  if (h.hintUsed) return 'Hint used';
  if (h.undoUsed) return 'Undo used';
  if (h.tries > STAR_TRIES) return `Try ${h.tries}`;
  return null;
}

/** Larger of |dx|,|dy|; tie prefers the axis that is larger; if equal prefer horizontal. */
export function dirFromDelta(dx: number, dy: number): Dir | null {
  if (dx === 0 && dy === 0) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'R' : 'L';
  return dy > 0 ? 'D' : 'U';
}
