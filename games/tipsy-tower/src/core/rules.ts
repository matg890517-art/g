/*
 * rules.ts — Tipsy Tower rules, pure TypeScript (no Three.js), used by the game, the solver,
 * ?autoplay and npm test.
 *
 * The tower is a 1×1×2 block on a grid. x grows to the right, y grows toward the player.
 *   standing  "S": covers (x,y)
 *   lying X   "X": covers (x,y) and (x+1,y)
 *   lying Y   "Y": covers (x,y) and (x,y+1)
 * Each move tips it one roll. Every roll leaves all the cells it covered before.
 *
 * Tiles: floor, ice (holds a lying tower, breaks under a standing one), soft switch (any touch),
 * heavy switch (standing tower only), split pad (standing tower only: becomes two cubes at the
 * two marked spots), bridge cells (open or closed, changed by switches), and the goal hole: it
 * holds a lying tower or a cube like floor; the tower wins by standing upright on it.
 * Cubes press soft switches only, never win, and join into a tower when side by side.
 */

export type Dir = "U" | "D" | "L" | "R";
export const DIRS: Dir[] = ["U", "D", "L", "R"];
export const DELTA: Record<Dir, [number, number]> = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };

export enum T { Void = 0, Floor = 1, Ice = 2, Goal = 3, Soft = 4, Heavy = 5, Split = 6, Bridge = 7 }

export type Orient = "S" | "X" | "Y";
export type SwitchMode = "toggle" | "open" | "close";

export interface SwitchDef { kind: "soft" | "heavy"; mode: SwitchMode; bridges: number[] }

/** A compiled level (see levels.ts for the text format). */
export interface Level {
  id: number;
  name: string;
  tip: string;
  w: number;
  h: number;
  tiles: Uint8Array;            // T per cell, index y*w+x
  switchAt: Int16Array;         // switch index per cell, -1 if none
  bridgeAt: Int16Array;         // bridge index per cell, -1 if none
  switches: SwitchDef[];
  bridgeCells: number[][];      // cells of each bridge
  bridgesOpen0: number;         // bitmask of bridges open at start
  splitTo: [[number, number], [number, number]] | null;
  start: { x: number; y: number; o: Orient };
  goal: [number, number];
  best: number;                 // shortest solution (checked by npm test)
}

export type Piece =
  | { t: "block"; x: number; y: number; o: Orient }
  | { t: "cubes"; c: [[number, number], [number, number]]; active: 0 | 1 };

export interface State { p: Piece; bridges: number; moves: number }

export interface Move { d: Dir; cube?: 0 | 1 }

export type Outcome = "ok" | "fall" | "win";

export interface Result {
  state: State;           // the state after the move (for a fall: where the tower ended up, for the animation)
  outcome: Outcome;
  fired: number[];        // switch indices pressed by this move
  changed: number[];      // bridges whose open state changed
  split: boolean;         // became two cubes
  merged: boolean;        // two cubes joined
  breaks: number[];       // ice cells that broke (cell index)
  unsupported: number[];  // cells over empty space when falling
}

export const startState = (l: Level): State => ({ p: { t: "block", ...l.start }, bridges: l.bridgesOpen0, moves: 0 });

export const idx = (l: Level, x: number, y: number) => y * l.w + x;
export const tileAt = (l: Level, x: number, y: number): T => (x < 0 || y < 0 || x >= l.w || y >= l.h ? T.Void : (l.tiles[y * l.w + x] as T));

/** Cells covered by a tower. */
export function blockCells(x: number, y: number, o: Orient): [number, number][] {
  return o === "S" ? [[x, y]] : o === "X" ? [[x, y], [x + 1, y]] : [[x, y], [x, y + 1]];
}
export function pieceCells(p: Piece): [number, number][] {
  return p.t === "block" ? blockCells(p.x, p.y, p.o) : [p.c[0], p.c[1]];
}

/** Where a tower lands after one roll (no checks). */
export function roll(x: number, y: number, o: Orient, d: Dir): { x: number; y: number; o: Orient } {
  switch (o) {
    case "S":
      return d === "R" ? { x: x + 1, y, o: "X" } : d === "L" ? { x: x - 2, y, o: "X" } : d === "D" ? { x, y: y + 1, o: "Y" } : { x, y: y - 2, o: "Y" };
    case "X":
      return d === "R" ? { x: x + 2, y, o: "S" } : d === "L" ? { x: x - 1, y, o: "S" } : { x, y: y + (d === "D" ? 1 : -1), o: "X" };
    case "Y":
      return d === "D" ? { x, y: y + 2, o: "S" } : d === "U" ? { x, y: y - 1, o: "S" } : { x: x + (d === "R" ? 1 : -1), y, o: "Y" };
  }
}

/** Can this cell hold weight right now? */
function solid(l: Level, bridges: number, x: number, y: number): boolean {
  const t = tileAt(l, x, y);
  if (t === T.Void) return false;
  if (t === T.Bridge) return ((bridges >> l.bridgeAt[idx(l, x, y)]) & 1) === 1;
  return true;
}

function applySwitch(l: Level, s: SwitchDef, bridges: number): number {
  for (const b of s.bridges) {
    const bit = 1 << b;
    bridges = s.mode === "toggle" ? bridges ^ bit : s.mode === "open" ? bridges | bit : bridges & ~bit;
  }
  return bridges;
}

/** One move. Returns null when the move is not possible (only: a cube moving onto the other cube). */
export function move(l: Level, s: State, m: Move): Result | null {
  const res: Result = { state: s, outcome: "ok", fired: [], changed: [], split: false, merged: false, breaks: [], unsupported: [] };
  let bridges = s.bridges;
  let p: Piece;
  if (s.p.t === "block") {
    p = { t: "block", ...roll(s.p.x, s.p.y, s.p.o, m.d) };
  } else {
    const ci = m.cube ?? s.p.active;
    const [dx, dy] = DELTA[m.d];
    const c: [[number, number], [number, number]] = [[...s.p.c[0]], [...s.p.c[1]]];
    c[ci] = [c[ci][0] + dx, c[ci][1] + dy];
    if (c[0][0] === c[1][0] && c[0][1] === c[1][1]) return null;
    p = { t: "cubes", c, active: ci as 0 | 1 };
  }
  const next = (pp: Piece, br = bridges): State => ({ p: pp, bridges: br, moves: s.moves + 1 });

  // 1. Support.
  const cells = pieceCells(p);
  const standing = p.t === "block" && p.o === "S";
  for (const [x, y] of cells) {
    const t = tileAt(l, x, y);
    if (!solid(l, bridges, x, y)) res.unsupported.push(idx(l, x, y));
    else if (t === T.Ice && standing) res.breaks.push(idx(l, x, y));
  }
  if (res.unsupported.length || res.breaks.length) { res.state = next(p); res.outcome = "fall"; return res; }
  if (standing && p.t === "block" && tileAt(l, p.x, p.y) === T.Goal) { res.state = next(p); res.outcome = "win"; return res; }

  // 2. Switches under the piece (a cube is the moving one only; the other didn't move).
  const pressCells = p.t === "block" ? cells : [p.c[p.active]];
  for (const [x, y] of pressCells) {
    const t = tileAt(l, x, y);
    const si = l.switchAt[idx(l, x, y)];
    if (si < 0) continue;
    if (t === T.Soft || (t === T.Heavy && standing)) { res.fired.push(si); bridges = applySwitch(l, l.switches[si], bridges); }
  }
  for (let b = 0; b < l.bridgeCells.length; b++) if (((bridges ^ s.bridges) >> b) & 1) res.changed.push(b);
  // A switch may close a bridge under the piece.
  for (const [x, y] of cells) if (tileAt(l, x, y) === T.Bridge && !solid(l, bridges, x, y)) res.unsupported.push(idx(l, x, y));
  if (res.unsupported.length) { res.state = next(p, bridges); res.outcome = "fall"; return res; }

  // 3. Split pad: a standing tower becomes two cubes.
  if (standing && p.t === "block" && tileAt(l, p.x, p.y) === T.Split && l.splitTo) {
    res.split = true;
    p = { t: "cubes", c: [[...l.splitTo[0]], [...l.splitTo[1]]], active: 0 };
  }

  // 4. Cubes side by side join into a lying tower.
  if (p.t === "cubes") {
    const [[ax, ay], [bx, by]] = p.c;
    if ((ay === by && Math.abs(ax - bx) === 1) || (ax === bx && Math.abs(ay - by) === 1)) {
      res.merged = true;
      p = { t: "block", x: Math.min(ax, bx), y: Math.min(ay, by), o: ay === by ? "X" : "Y" };
    }
  }
  res.state = next(p, bridges);
  return res;
}

/** Swaps which cube the player moves (not a move). */
export function swap(s: State): State {
  return s.p.t === "cubes" ? { ...s, p: { ...s.p, active: (1 - s.p.active) as 0 | 1 } } : s;
}

/** Stars: moves ≤ best → 3; ≤ best + 30% (rounded up) → 2; else 1. */
export const starsFor = (best: number, moves: number) => (moves <= best ? 3 : moves <= Math.ceil(best * 1.3) ? 2 : 1);

/** Key of a state for the solver (cube order and the active cube don't matter). */
export function stateKey(s: State): string {
  if (s.p.t === "block") return `b${s.p.x},${s.p.y}${s.p.o}|${s.bridges}`;
  const [a, b] = s.p.c;
  const k1 = `${a[0]},${a[1]}`, k2 = `${b[0]},${b[1]}`;
  return `c${k1 < k2 ? k1 + ";" + k2 : k2 + ";" + k1}|${s.bridges}`;
}

/** Moves to try from a state. */
export function movesFrom(s: State): Move[] {
  if (s.p.t === "block") return DIRS.map((d) => ({ d }));
  const out: Move[] = [];
  for (const cube of [0, 1] as const) for (const d of DIRS) out.push({ d, cube });
  return out;
}
