/*
 * File: games/tile-harbor/src/engine.ts (DareHop first-party game "Tile Harbor").
 *
 * The rules, with no drawing: piece shapes, the board, scoring, the six modes' settings,
 * the tray generator (random, "smart" and "always playable" sets) and the Adventure levels.
 */
import { TH } from "./state.ts";
import { hash, rng } from "./core.ts";

export type Cell = [row: number, column: number];
export interface Shape {
  fam: string;
  cells: Cell[];
  w: number;
  h: number;
  n: number;
  weight: number;
  mini: boolean;
}
export interface Piece {
  shape: Shape;
  color: number;
  born?: number;
}
export interface Lines { rows: number[]; cols: number[] }
export type TrayKind = "random" | "smart" | "zen";
export type ModeId = "classic" | "adventure" | "rush" | "daily" | "mini" | "zen";
interface Mode {
  id: ModeId;
  name: string;
  sub: string;
  n: number;
  replaces: number;
  milestones?: number;
  smartEvery?: number;
  time?: number;
  mini?: boolean;
  zen?: boolean;
}


// ---------- Pieces ----------
// Each family lists one pattern; every distinct rotation and mirror is added, and the family's
// weight is shared between them. "mini" marks the families allowed in the Mini (6x6) pool.
var FAMILIES = [
  { id: "dot", w: 2.0, mini: true, p: ["#"] },
  { id: "i2", w: 3.0, mini: true, p: ["##"] },
  { id: "i3", w: 3.5, mini: true, p: ["###"] },
  { id: "i4", w: 3.0, p: ["####"] },
  { id: "i5", w: 1.8, p: ["#####"] },
  { id: "o2", w: 3.5, mini: true, p: ["##", "##"] },
  { id: "o3", w: 1.3, p: ["###", "###", "###"] },
  { id: "r23", w: 2.0, p: ["###", "###"] },
  { id: "l3", w: 3.5, mini: true, p: ["#.", "##"] },
  { id: "l4", w: 4.0, mini: true, p: ["#.", "#.", "##"] },
  { id: "l5", w: 1.8, p: ["#..", "#..", "###"] },
  { id: "t", w: 3.0, mini: true, p: ["###", ".#."] },
  { id: "s", w: 2.2, mini: true, p: [".##", "##."] },
  { id: "d2", w: 0.8, mini: true, p: ["#.", ".#"] },
];

function norm(cells: Cell[]) {
  var mr = Infinity, mc = Infinity;
  cells.forEach(function (c) { mr = Math.min(mr, c[0]); mc = Math.min(mc, c[1]); });
  cells = cells.map(function (c) { return [c[0] - mr, c[1] - mc]; });
  cells.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
  return cells;
}
export const SHAPES: Shape[] = [];
FAMILIES.forEach(function (f) {
  const base: Cell[] = [];
  f.p.forEach(function (row, r) { row.split("").forEach(function (ch, c) { if (ch === "#") base.push([r, c]); }); });
  const seen: Record<string, number> = {}, list: Cell[][] = [];
  var cur = base;
  for (var m = 0; m < 2; m++) {
    for (var k = 0; k < 4; k++) {
      cur = norm(cur.map(function (c) { return [c[1], -c[0]]; }));
      var key = JSON.stringify(cur);
      if (!seen[key]) { seen[key] = 1; list.push(cur); }
    }
    cur = norm(base.map(function (c) { return [c[0], -c[1]]; }));
  }
  list.forEach(function (cells) {
    var h = 0, w = 0;
    cells.forEach(function (c) { h = Math.max(h, c[0] + 1); w = Math.max(w, c[1] + 1); });
    SHAPES.push({ fam: f.id, cells: cells, w: w, h: h, n: cells.length, weight: f.w / list.length, mini: !!f.mini });
  });
});
const COLORS = 7;

// ---------- Board ----------
export class Board {
  readonly c: Int8Array;
  readonly n: number;

  constructor(n: number) {
    this.n = n;
    this.c = new Int8Array(n * n).fill(-1);
  }
  get(r: number, c: number) { return this.c[r * this.n + c]; }
  clone() { var b = new Board(this.n); b.c.set(this.c); return b; }
  fits(shape: Shape, r: number, c: number) {
    var n = this.n;
    if (r < 0 || c < 0 || r + shape.h > n || c + shape.w > n) return false;
    for (var i = 0; i < shape.cells.length; i++) {
      if (this.c[(r + shape.cells[i][0]) * n + c + shape.cells[i][1]] !== -1) return false;
    }
    return true;
  }
  anyFit(shape: Shape) {
    for (var r = 0; r <= this.n - shape.h; r++) for (var c = 0; c <= this.n - shape.w; c++) if (this.fits(shape, r, c)) return true;
    return false;
  }
  put(shape: Shape, r: number, c: number, color: number) {
    var n = this.n;
    shape.cells.forEach(function (d) { this.c[(r + d[0]) * n + c + d[1]] = color; }, this);
  }
  /** Rows and columns that are full right now: { rows: [...], cols: [...] }. */
  fullLines() {
    var n = this.n, rows: number[] = [], cols: number[] = [], r, c, full;
    for (r = 0; r < n; r++) { full = true; for (c = 0; c < n; c++) if (this.c[r * n + c] < 0) { full = false; break; } if (full) rows.push(r); }
    for (c = 0; c < n; c++) { full = true; for (r = 0; r < n; r++) if (this.c[r * n + c] < 0) { full = false; break; } if (full) cols.push(c); }
    return { rows: rows, cols: cols };
  }
  /** Lines that placing `shape` at (r, c) would complete, without changing the board. */
  wouldClear(shape: Shape, r: number, c: number) {
    var b = this.clone(); b.put(shape, r, c, 0); return b.fullLines();
  }
  /** Empties the given lines; returns the cleared cells as [{r, c, color}]. */
  clearLines(lines: Lines) {
    var n = this.n, out: { r: number; c: number; color: number }[] = [], mark: Record<number, number> = {};
    function take(r: number, c: number, self: Board) { var i = r * n + c; if (!mark[i]) { mark[i] = 1; out.push({ r: r, c: c, color: self.c[i] }); } }
    lines.rows.forEach(function (r) { for (var c = 0; c < n; c++) take(r, c, this); }, this);
    lines.cols.forEach(function (c) { for (var r = 0; r < n; r++) take(r, c, this); }, this);
    out.forEach(function (o) { this.c[o.r * n + o.c] = -1; }, this);
    return out;
  }
  empty() { for (var i = 0; i < this.c.length; i++) if (this.c[i] >= 0) return false; return true; }
  filled() { var k = 0; for (var i = 0; i < this.c.length; i++) if (this.c[i] >= 0) k++; return k; }
}

// ---------- Scoring ----------
TH.CELL_POINTS = 10;
TH.lineBase = function (lines) { return lines <= 0 ? 0 : 50 * lines * (lines + 1); }; // 100, 300, 600, 1000, 1500…
TH.comboMult = function (combo) { return 1 + Math.max(0, combo - 1) * 0.5; };
TH.BOARD_CLEAR = 1000;
TH.COMBO_GAP = 3; // the combo survives this many placements without a clear

// ---------- Modes ----------
export const MODES: Record<ModeId, Mode> = {
  classic: { id: "classic", name: "Classic", sub: "Free Harbor", n: 8, milestones: 1, smartEvery: 3, replaces: 3 },
  adventure: { id: "adventure", name: "Adventure", sub: "Harbor Journey", n: 8, replaces: 3 },
  rush: { id: "rush", name: "Rush", sub: "Cargo Rush", n: 8, time: 120, replaces: 3 },
  daily: { id: "daily", name: "Daily", sub: "Captain's Challenge", n: 8, smartEvery: 3, replaces: 3 },
  mini: { id: "mini", name: "Mini", sub: "Little Dock", n: 6, milestones: 0.5, mini: true, replaces: 3 },
  zen: { id: "zen", name: "Zen", sub: "Peaceful Harbor", n: 10, milestones: 1.5, zen: true, replaces: Infinity },
};
var MILESTONES = [1000, 2500, 4000, 6000, 8500, 11500, 15000, 19000, 24000, 30000];
/** The n-th score milestone (0-based) for a mode's milestone scale. */
TH.milestone = function (i, scale) {
  var v;
  if (i < MILESTONES.length) v = MILESTONES[i];
  else { v = MILESTONES[MILESTONES.length - 1]; for (var k = MILESTONES.length; k <= i; k++) v += 7000 + (k - MILESTONES.length) * 1000; }
  return Math.round((v * scale) / 50) * 50;
};

// ---------- Daily challenge ----------
export function daily(key: string) {
  var h = hash("tile-harbor/" + key);
  return { key: key, seed: h, target: 3000 + (h % 6) * 500 };
};
TH.dailyReward = function (streak) { return 100 + 50 * Math.min(Math.max(streak, 1) - 1, 6); };

// ---------- Adventure ----------
TH.HARBORS = [
  { id: "sunny", name: "Sunny Cove", env: "sunny", from: 1 },
  { id: "coral", name: "Coral Sunset", env: "sunset", from: 10 },
  { id: "misty", name: "Misty Isles", env: "misty", from: 19 },
  { id: "moon", name: "Moonlit Port", env: "night", from: 28 },
];
TH.LEVELS = 36;
TH.harborOf = function (level) { for (var i = TH.HARBORS.length - 1; i >= 0; i--) if (level >= TH.HARBORS[i].from) return TH.HARBORS[i]; return TH.HARBORS[0]; };
// Blockers occupy a cell like cargo and only disappear in a completed line.
export const BLOCKER = 7;

export const RECORD_MODES = ["classic", "rush", "mini", "zen"] as const;

export function level(i: number) {
  const random = rng(hash("harbor-puzzle-" + i));
  const pick = <T,>(items: T[]) => items[Math.floor(random() * items.length)];
  const pre: [row: number, column: number, color: number][] = [];
  const openings: { row: number; column: number; piece: Piece }[] = [];
  const occupied = new Set<number>();
  const rowCount = i <= 3 ? 1 : Math.min(6, 2 + Math.floor((i - 4) / 7));
  const firstRow = Math.floor(random() * (9 - rowCount));
  const endRow = firstRow + rowCount;
  const bridges = SHAPES.filter(shape => shape.h === 2 && shape.w >= 2 && shape.w <= 3 && shape.n >= 3 && shape.n <= 5);
  const isColumnPuzzle = i % 3 === 0;
  const key = (row: number, col: number) => row * 8 + col;
  const straight = (width: number) => SHAPES.find(shape => shape.w === width && shape.h === 1 && shape.n === width)!;

  function reserve(row: number, column: number, shape: Shape) {
    for (const [r, c] of shape.cells) occupied.add(key(row + r, column + c));
    openings.push({ row, column, piece: { shape, color: Math.floor(random() * COLORS) } });
  }

  // Reserve multi-row gaps before adding the smaller, independent gaps.
  for (let row = firstRow; i >= 7 && row + 1 < endRow; row += 2) {
    const bridge = pick(bridges);
    reserve(row, 1 + Math.floor(random() * (7 - bridge.w)), bridge);
  }

  for (let row = firstRow; row < endRow; row++) {
    const candidates = Array.from({ length: 8 }, (_, col) => col);
    const hasBridge = candidates.some(col => occupied.has(key(row, col)));
    const count = hasBridge ? (i >= 22 ? 2 : 1) : 2;
    for (let gap = 0; gap < count; gap++) {
      const size = gap === 0 && i > 1 ? 2 : 1;
      const starts = candidates.filter(col => col + size <= 8 &&
        (col === 0 || !occupied.has(key(row, col - 1))) &&
        Array.from({ length: size + 1 }, (_, step) => col + step)
          .every(cell => cell >= 8 || !occupied.has(key(row, cell))));
      // When no separated gap fits, reserve one of the remaining empty cells.
      const width = starts.length ? size : 1;
      const column = pick(starts.length ? starts : candidates.filter(col => !occupied.has(key(row, col))));
      reserve(row, column, straight(width));
    }
    const filled = candidates.filter(col => !occupied.has(key(row, col)));
    const countBlockers = Math.min(filled.length, i <= 3 ? 1 : i <= 18 ? 2 : 3);
    const firstBlocker = Math.floor(random() * filled.length);
    for (const [index, col] of filled.entries()) {
      const blocker = (index - firstBlocker + filled.length) % filled.length < countBlockers;
      pre.push([row, col, blocker ? BLOCKER : Math.floor(random() * COLORS)]);
    }
  }

  if (isColumnPuzzle) {
    for (const cell of pre) [cell[0], cell[1]] = [cell[1], cell[0]];
    for (const move of openings) {
      [move.row, move.column] = [move.column, move.row];
      const transposed = move.piece.shape.cells.map(([r, c]): Cell => [c, r]);
      const pattern = JSON.stringify(norm(transposed));
      move.piece.shape = SHAPES.find(shape => JSON.stringify(shape.cells) === pattern)!;
    }
  }

  return { id: i, pre, openings, par: openings.length + (i <= 3 ? 0 : 1), harbor: TH.harborOf(i) };
}
TH.starsFor = function (def, placed) { return placed <= def.par ? 3 : placed <= Math.round(def.par * 1.4) ? 2 : 1; };

// ---------- Tray generator ----------
function pickShape(rnd: () => number, pool: Shape[]) {
  var total = 0, i;
  for (i = 0; i < pool.length; i++) total += pool[i].weight;
  var x = rnd() * total;
  for (i = 0; i < pool.length; i++) { x -= pool[i].weight; if (x <= 0) return pool[i]; }
  return pool[pool.length - 1];
}
function poolFor(mode: Mode) { return mode.mini ? SHAPES.filter(function (s) { return s.mini; }) : SHAPES; };

/** Best placement of a shape on a board: the spot that clears the most lines (then touches the most). */
function bestSpot(board: Board, shape: Shape) {
  var best = null, n = board.n;
  for (var r = 0; r <= n - shape.h; r++) for (var c = 0; c <= n - shape.w; c++) {
    if (!board.fits(shape, r, c)) continue;
    var fl = board.wouldClear(shape, r, c), lines = fl.rows.length + fl.cols.length;
    var touch = 0;
    shape.cells.forEach(function (d) {
      var rr = r + d[0], cc = c + d[1];
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (o) {
        var y = rr + o[0], x = cc + o[1];
        if (y < 0 || x < 0 || y >= n || x >= n || board.get(y, x) >= 0) touch++;
      });
    });
    var v = lines * 100 + touch;
    if (!best || v > best.v) best = { r: r, c: c, v: v, lines: lines };
  }
  return best;
}
var PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
/** Whether a set of shapes can all be placed in some order (greedy); returns lines cleared or -1. */
function playable(board: Board, shapes: Shape[]) {
  var bestLines = -1;
  for (var p = 0; p < PERMS.length; p++) {
    var b = board.clone(), lines = 0, ok = true;
    for (var k = 0; k < PERMS[p].length && k < shapes.length; k++) {
      var s = shapes[PERMS[p][k]];
      if (!s) continue;
      var spot = bestSpot(b, s);
      if (!spot) { ok = false; break; }
      b.put(s, spot.r, spot.c, 0); lines += spot.lines; b.clearLines(b.fullLines());
    }
    if (ok && lines > bestLines) bestLines = lines;
    if (shapes.length < 3 && p >= 1) break;
  }
  return bestLines;
}

/**
 * New tray of three pieces.
 * kind "random": weighted random, re-drawn until at least one piece fits.
 * kind "smart":  several candidate sets; keep one whose three pieces can all be placed, preferring line clears.
 * kind "zen":    like smart, and every piece must fit the board as it is now.
 */
export function makeTray(board: Board, rnd: () => number, mode: Mode, kind: TrayKind): Piece[] {
  var pool = poolFor(mode), color = function () { return Math.floor(rnd() * COLORS); };
  function set() { return [pickShape(rnd, pool), pickShape(rnd, pool), pickShape(rnd, pool)]; }
  let shapes: Shape[], tries: number;
  if (kind === "random") {
    for (tries = 0; tries < 24; tries++) {
      shapes = set();
      if (shapes.some(function (s) { return board.anyFit(s); })) break;
    }
  } else {
    var best = null, bestV = -Infinity;
    for (tries = 0; tries < 18; tries++) {
      var cand = set();
      if (kind === "zen" && !cand.every(function (s) { return board.anyFit(s); })) continue;
      var lines = playable(board, cand);
      var v = lines < 0 ? -100 : lines * 10 + rnd() * 8;
      if (v > bestV) { bestV = v; best = cand; }
      if (lines >= 2) break;
    }
    shapes = best;
    if (!shapes) {
      // Nothing fit: fall back to small pieces that do.
      var small = pool.filter(function (s) { return s.n <= 3 && board.anyFit(s); });
      if (!small.length) small = [SHAPES[0]];
      shapes = [0, 1, 2].map(function () { return small[Math.floor(rnd() * small.length)]; });
    }
  }
  return shapes.map(function (s) { return { shape: s, color: color() }; });
};

Object.assign(TH, { MODES, level });
