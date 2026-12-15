/*
 * engine.ts: the 2048 rules, with no DOM. Follows "2048 — reference analysis and
 * requirements (stage 1)", section "Core rules", exactly:
 *  - a move slides every tile as far as it goes toward one side; cells are visited
 *    starting from the side the tiles move toward;
 *  - a tile merges with an equal neighbour that has not merged this move (once per move);
 *  - a move that changes nothing does nothing (no spawn, no score, no move counted);
 *  - otherwise one tile spawns on a uniformly random empty cell: 2 (90 %) or 4 (10 %);
 *  - the game is over when no cell is empty and no two neighbours are equal.
 * Our v1 additions: board sizes 3–6, undo (1 per game, +2 after the first 2048), a move
 * counter, milestones, a seeded random generator so spawns can be tested and so an
 * undo can't re-roll the next spawn.
 */

/** Move directions. The order matches the keys: up, right, down, left. */
export type Dir = 0 | 1 | 2 | 3;
export const UP: Dir = 0, RIGHT: Dir = 1, DOWN: Dir = 2, LEFT: Dir = 3;
const VEC: Record<Dir, [number, number]> = { 0: [0, -1], 1: [1, 0], 2: [0, 1], 3: [-1, 0] };

/** Board sizes in v1 and their labels. */
export const SIZES = [3, 4, 5, 6] as const;
export type Size = (typeof SIZES)[number];
export const SIZE_LABEL: Record<Size, string> = { 3: "Hard", 4: "Classic", 5: "Relaxed", 6: "Relaxed" };

/** The tile that wins the game, and the tiles that show a toast when first made. */
export const WIN_TILE = 2048;
export const MILESTONES = [512, 1024, 4096, 8192];
/** Undos at the start of every game, and the bonus for the first 2048. */
export const START_UNDOS = 1;
export const WIN_UNDO_BONUS = 2;
/** How many past positions are kept for undo (the most undos a player can hold). */
export const HISTORY = START_UNDOS + WIN_UNDO_BONUS;

/** One tile on the board. `id` is stable while the tile slides, new when tiles merge. */
export interface Tile { id: number; v: number }

/** A past position for undo: values only (ids are made fresh on restore). */
export interface Snapshot { cells: number[]; score: number; moves: number; rng: number }

/** The whole game. `cells` is row-major: index = y * n + x. */
export interface Game {
  n: number;
  cells: (Tile | null)[];
  score: number;
  moves: number;
  /** No move left; the game has ended. */
  over: boolean;
  /** A 2048 has been made in this game (never undone). */
  won: boolean;
  /** The player chose Keep going after the win. */
  keepPlaying: boolean;
  /** Undos the player may still use. */
  undos: number;
  /** Highest tile made in this game (never undone, so toasts never repeat). */
  maxTile: number;
  /** Random generator state (mulberry32). */
  rng: number;
  /** Positions before the last moves, newest last. */
  history: Snapshot[];
  nextId: number;
  /** Coins: extra undos bought, second chances used, end-of-game coins already paid. */
  undosBought: number;
  chances: number;
  endBonusPaid: number;
  /** Achievements: an undo was used in this game; move count when the last second chance was used. */
  usedUndo: boolean;
  chanceAt: number | null;
  /** DareHop ads (rewards.ts): free second chances and free undos from watched ads in this game. */
  chanceRewards: number;
  undoRewards: number;
  /** Rush only: clock left in ms (null in other modes). */
  timeLeft: number | null;
}

/** What one move did, for the renderer and sounds. */
export interface MoveResult {
  moved: boolean;
  /** Points scored by this move. */
  gained: number;
  /** Tiles that slid: id, old and new cell index. Includes the two sources of each merge. */
  slides: { id: number; from: number; to: number }[];
  /** New tiles made by merging: new id, value, cell, and the two ids that joined. */
  merges: { id: number; v: number; at: number; from: [number, number] }[];
  /** The tile that spawned after the move. */
  spawn: { id: number; v: number; at: number } | null;
  /** The first 2048 of the game was made by this move. */
  wonNow: boolean;
  /** The board has no move left after this move. */
  overNow: boolean;
  /** Milestone values reached for the first time in this game by this move. */
  milestones: number[];
}

// ---------- random ----------

/** mulberry32: small, fast, good enough for a game. Returns [0,1) and the next state. */
export function rand(state: number): [number, number] {
  let t = (state + 0x6d2b79f5) >>> 0;
  const next = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

function nextRandom(g: Game): number {
  const [r, s] = rand(g.rng);
  g.rng = s;
  return r;
}

/** A fresh seed from the browser's crypto (or Math.random as a fallback). */
export function newSeed(): number {
  try {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0];
  } catch {
    return Math.floor(Math.random() * 4294967296) >>> 0;
  }
}

// ---------- setup ----------

/** A new game: empty n×n board, then 2 random tiles. */
export function newGame(n: number, seed: number = newSeed()): Game {
  const g: Game = {
    n, cells: new Array(n * n).fill(null), score: 0, moves: 0, over: false, won: false,
    keepPlaying: false, undos: START_UNDOS, maxTile: 0, rng: seed >>> 0, history: [], nextId: 1,
    undosBought: 0, chances: 0, endBonusPaid: 0, usedUndo: false, chanceAt: null, chanceRewards: 0, undoRewards: 0, timeLeft: null,
  };
  spawn(g);
  spawn(g);
  g.maxTile = Math.max(...g.cells.map((t) => (t ? t.v : 0)));
  return g;
}

/** Puts a 2 (90 %) or 4 (10 %) on a uniformly random empty cell. */
export function spawn(g: Game): { id: number; v: number; at: number } | null {
  const empty: number[] = [];
  g.cells.forEach((t, i) => { if (!t) empty.push(i); });
  if (!empty.length) return null;
  const at = empty[Math.floor(nextRandom(g) * empty.length)];
  const v = nextRandom(g) < 0.9 ? 2 : 4;
  const t = { id: g.nextId++, v };
  g.cells[at] = t;
  return { id: t.id, v, at };
}

// ---------- moving ----------

/** True if the player may move now (not over, and not waiting on the win screen). */
export function canPlay(g: Game): boolean {
  return !g.over && !(g.won && !g.keepPlaying);
}

/** True if any move would change the board. */
export function hasMoves(g: Game): boolean {
  const n = g.n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const t = g.cells[y * n + x];
      if (!t) return true;
      if (x + 1 < n && g.cells[y * n + x + 1]?.v === t.v) return true;
      if (y + 1 < n && g.cells[(y + 1) * n + x]?.v === t.v) return true;
    }
  }
  return false;
}

function snapshot(g: Game): Snapshot {
  return { cells: g.cells.map((t) => (t ? t.v : 0)), score: g.score, moves: g.moves, rng: g.rng };
}

/**
 * Plays one move. Changes `g` in place and says what happened.
 * Does nothing (moved = false) when the game can't be played or the board would not change.
 */
export function move(g: Game, dir: Dir): MoveResult {
  const res: MoveResult = { moved: false, gained: 0, slides: [], merges: [], spawn: null, wonNow: false, overNow: false, milestones: [] };
  if (!canPlay(g)) return res;
  const n = g.n;
  const [dx, dy] = VEC[dir];
  const before = snapshot(g);
  // Visit cells from the side the tiles move toward (moving right: rightmost column first).
  const xs = [...Array(n).keys()];
  const ys = [...Array(n).keys()];
  if (dx === 1) xs.reverse();
  if (dy === 1) ys.reverse();
  const merged = new Set<number>(); // ids of tiles made by a merge in this move
  const out = g.cells.slice();
  for (const y of ys) {
    for (const x of xs) {
      const from = y * n + x;
      const t = out[from];
      if (!t) continue;
      // Farthest empty cell in the direction, and the cell just past it.
      let cx = x, cy = y;
      while (true) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n || out[ny * n + nx]) break;
        cx = nx; cy = ny;
      }
      const px = cx + dx, py = cy + dy;
      const next = px >= 0 && py >= 0 && px < n && py < n ? out[py * n + px] : null;
      if (next && next.v === t.v && !merged.has(next.id)) {
        const at = py * n + px;
        const m = { id: g.nextId++, v: t.v * 2 };
        out[from] = null;
        out[at] = m;
        merged.add(m.id);
        res.slides.push({ id: t.id, from, to: at });
        // the tile it joined slid there earlier in this move (or stood still)
        if (!res.slides.some((s) => s.id === next.id)) res.slides.push({ id: next.id, from: at, to: at });
        res.merges.push({ id: m.id, v: m.v, at, from: [next.id, t.id] });
        res.gained += m.v;
      } else {
        const to = cy * n + cx;
        if (to !== from) {
          out[from] = null;
          out[to] = t;
          res.slides.push({ id: t.id, from, to });
        }
      }
    }
  }
  // Keep slides of tiles that moved, plus merge partners that stood still.
  res.slides = res.slides.filter((s) => s.from !== s.to || res.merges.some((m) => m.from.includes(s.id)));
  // Fix the merge partner's "from": it may have slid before being joined.
  for (const s of res.slides) {
    const prev = g.cells.findIndex((c) => c?.id === s.id);
    if (prev >= 0) s.from = prev;
  }
  if (!res.slides.length) return res; // nothing changed: no spawn, no score, no move

  res.moved = true;
  g.cells = out;
  g.score += res.gained;
  g.moves += 1;
  g.history.push(before);
  if (g.history.length > HISTORY) g.history.shift();
  for (const m of res.merges) {
    if (m.v > g.maxTile) {
      for (const ms of MILESTONES) if (ms > g.maxTile && ms <= m.v) res.milestones.push(ms);
      g.maxTile = m.v;
    }
    if (m.v === WIN_TILE && !g.won) {
      g.won = true;
      g.undos += WIN_UNDO_BONUS;
      res.wonNow = true;
    }
  }
  res.spawn = spawn(g);
  if (res.spawn && res.spawn.v > g.maxTile) g.maxTile = res.spawn.v;
  if (!hasMoves(g)) {
    g.over = true;
    res.overNow = true;
  }
  return res;
}

/** True if Undo is possible now. */
export function canUndo(g: Game): boolean {
  return g.undos > 0 && g.history.length > 0 && !(g.won && !g.keepPlaying);
}

/**
 * Goes back one move: board (with the tile that had spawned), score and move count as they
 * were, and the random state too, so the same move gives the same spawn again.
 * Uses one undo. The win and the undo bonus stay.
 */
export function undo(g: Game): boolean {
  if (!canUndo(g)) return false;
  const s = g.history.pop()!;
  g.cells = s.cells.map((v) => (v ? { id: g.nextId++, v } : null));
  g.score = s.score;
  g.moves = s.moves;
  g.rng = s.rng;
  g.over = false;
  g.undos -= 1;
  g.usedUndo = true;
  return true;
}

/** True if an extra undo may be bought now: no free undo left, a past position to go back to. */
export function canBuyUndo(g: Game): boolean {
  return g.undos === 0 && g.history.length > 0 && !(g.won && !g.keepPlaying);
}

/** Tiles a second chance removes: 2 on 3×3, 3 on bigger boards. */
export const chanceTiles = (n: number) => (n <= 3 ? 2 : 3);

/**
 * Second chance after "No moves left": removes the smallest tiles (ties picked at random by the
 * game's own random state) and the game goes on. Returns the cell indexes that were cleared.
 */
export function secondChance(g: Game): number[] {
  if (!g.over) return [];
  const filled = g.cells.map((t, i) => ({ i, v: t ? t.v : 0, k: 0 })).filter((c) => c.v > 0);
  for (const c of filled) c.k = nextRandom(g);
  filled.sort((a, b) => a.v - b.v || a.k - b.k);
  const out = filled.slice(0, chanceTiles(g.n)).map((c) => c.i);
  for (const i of out) g.cells[i] = null;
  g.over = false;
  g.chances += 1;
  g.chanceAt = g.moves;
  return out;
}

/**
 * Biggest tile an n×n board can ever hold: 2^(cells + 1). Every cell can hold one tile, so the
 * best possible board is 2^cells … 4, 4 and a final merge chain; that needs a 4 to spawn last.
 * 3×3 → 1,024; 4×4 → 131,072; 5×5 → 67,108,864; 6×6 → 137,438,953,472.
 */
export function boardMaxTile(n: number): number {
  return 2 ** (n * n + 1);
}

/** Text on a tile: the number, or 1M / 16M / 137B once it has 7+ digits. */
export function tileLabel(v: number): string {
  if (v < 1_000_000) return String(v);
  if (v < 1_000_000_000) return `${Math.floor(v / 1_000_000)}M`;
  return `${Math.floor(v / 1_000_000_000)}B`;
}

/** Biggest tile on the board now. */
export function biggest(g: Game): number {
  return g.cells.reduce((m, t) => Math.max(m, t ? t.v : 0), 0);
}

// ---------- saving ----------

/** The saved form of a game (plain JSON). */
export interface SavedGame {
  n: number; cells: number[]; score: number; moves: number; won: boolean; keepPlaying: boolean;
  undos: number; maxTile: number; rng: number; history: Snapshot[];
  undosBought?: number; chances?: number; endBonusPaid?: number;
  usedUndo?: boolean; chanceAt?: number | null; timeLeft?: number | null;
  chanceRewards?: number; undoRewards?: number;
}

export function toSaved(g: Game): SavedGame {
  return {
    n: g.n, cells: g.cells.map((t) => (t ? t.v : 0)), score: g.score, moves: g.moves, won: g.won,
    keepPlaying: g.keepPlaying, undos: g.undos, maxTile: g.maxTile, rng: g.rng, history: g.history.slice(),
    undosBought: g.undosBought, chances: g.chances, endBonusPaid: g.endBonusPaid,
    usedUndo: g.usedUndo, chanceAt: g.chanceAt, timeLeft: g.timeLeft,
    chanceRewards: g.chanceRewards, undoRewards: g.undoRewards,
  };
}

const isPow2 = (v: unknown) => typeof v === "number" && v >= 2 && Number.isInteger(Math.log2(v)) && v <= 2 ** 40;

/** Rebuilds a saved game, or null if the save is damaged or the game had ended. */
export function fromSaved(s: unknown): Game | null {
  const o = s as SavedGame;
  if (!o || typeof o !== "object" || !SIZES.includes(o.n as Size)) return null;
  if (!Array.isArray(o.cells) || o.cells.length !== o.n * o.n) return null;
  if (!o.cells.every((v) => v === 0 || isPow2(v))) return null;
  const num = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0;
  if (!num(o.score) || !num(o.moves) || !num(o.undos) || !num(o.rng)) return null;
  let id = 1;
  const g: Game = {
    n: o.n, cells: o.cells.map((v) => (v ? { id: id++, v } : null)), score: Math.floor(o.score), moves: Math.floor(o.moves),
    over: false, won: !!o.won, keepPlaying: !!o.keepPlaying, undos: Math.min(Math.floor(o.undos), 99),
    maxTile: num(o.maxTile) ? o.maxTile : 0, rng: o.rng >>> 0,
    history: Array.isArray(o.history)
      ? o.history.filter((h) => h && Array.isArray(h.cells) && h.cells.length === o.n * o.n && h.cells.every((v: number) => v === 0 || isPow2(v))).slice(-HISTORY)
      : [],
    nextId: id,
    undosBought: num(o.undosBought) ? Math.floor(o.undosBought!) : 0,
    chances: num(o.chances) ? Math.floor(o.chances!) : 0,
    endBonusPaid: num(o.endBonusPaid) ? Math.floor(o.endBonusPaid!) : 0,
    usedUndo: o.usedUndo === true,
    chanceAt: num(o.chanceAt) ? Math.floor(o.chanceAt!) : null,
    chanceRewards: num(o.chanceRewards) ? Math.floor(o.chanceRewards!) : 0,
    undoRewards: num(o.undoRewards) ? Math.floor(o.undoRewards!) : 0,
    timeLeft: num(o.timeLeft) ? Math.floor(o.timeLeft!) : null,
  };
  if (!g.cells.some(Boolean)) return null;
  g.maxTile = Math.max(g.maxTile, biggest(g));
  if (!hasMoves(g)) return null; // an ended game is not continued
  return g;
}
