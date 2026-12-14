// Room-building kit: the grid, the Source type and small conditions for bot scripts.
// Rooms live in tools/rooms/ch1.ts … ch4.ts; tools/author.ts lists them in play order.
//
// Grid: 30 × 17 tiles of 32 px. Row 0 is the ceiling, rows 15–16 the floor, columns 0 and 29 walls.
// "#" solid, "=" ledge you can jump up through, "%" glass, "." air.
//
// Reach (measured on the simulation, see test/run.ts): Toto jumps 2 tiles, Milo 1 tile, Toto from
// Milo's head 4 tiles. Toto fits 1-tile tunnels and drops through 1-tile holes; Milo bridges them.
// Both clear a 3-tile gap. Plates: Toto and small stones weigh 1, Milo and big stones 3 (heavy).

import type { LevelDef } from "../src/sim/types";
import type { Cmd } from "./bot";
export type { Cmd };
import { TILE } from "../src/sim/types";
import type { World } from "../src/sim/world";

export const COLS = 30, ROWS = 17;

export class Grid {
  g: string[][];
  constructor() {
    this.g = [];
    for (let y = 0; y < ROWS; y++) {
      const row: string[] = [];
      for (let x = 0; x < COLS; x++) row.push(y === 0 || y >= 15 || x === 0 || x === COLS - 1 ? "#" : ".");
      this.g.push(row);
    }
  }
  /** Fills the rectangle x0..x1, y0..y1 (inclusive tiles). */
  rect(x0: number, y0: number, x1: number, y1: number, c = "#") { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.g[y][x] = c; return this; }
  rows() { return this.g.map((r) => r.join("")); }
}

type LevelSrc = Omit<LevelDef, "solve" | "tiles"> & { grid: Grid };
export interface Source {
  level: LevelSrc;
  /** Bot scripts for Toto (0) and Milo (1). With `tries`, the bot is a function of a timing value. */
  bot: [Cmd[], Cmd[]] | ((k: number) => [Cmd[], Cmd[]]);
  tries?: number[];
  minStars: number;
}

// ---- helpers for bot conditions ----
export const doorOpen = (i: number) => (w: World) => w.s.doors[i].open >= (w.s.doors[i].hatch ? w.s.doors[i].w : w.s.doors[i].h);
export const doorShut = (i: number) => (w: World) => w.s.doors[i].open === 0;
export const liftAt = (i: number, end: "y1" | "y2") => (w: World) => w.s.lifts[i].y === w.s.lifts[i][end];
export const boxRests = (i: number) => (w: World) => w.s.boxes[i].grounded && w.s.boxes[i].vx === 0;
export const star = (i: number) => (w: World) => w.s.stars[i];
export const px = (col: number) => col * TILE + TILE / 2;

export const guardOut = (i: number) => (w: World) => w.s.guards[i].mode === "ko";
export const snakeOut = (i: number) => (w: World) => w.s.snakes[i].mode === "ko" || w.s.snakes[i].y > w.H;
/** Snake i's centre is between pixel x0 and x1. */
export const snakeIn = (i: number, x0: number, x1: number) => (w: World) => { const n = w.s.snakes[i]; const c = n.x + n.w / 2; return c >= x0 && c <= x1; };
/** Watchman i's centre is between pixel x0 and x1 (and he is still up). */
export const guardIn = (i: number, x0: number, x1: number) => (w: World) => { const g = w.s.guards[i]; return g.mode !== "ko" && g.x >= x0 && g.x <= x1; };

// ---- drawing a room as text ----
// A room map is 17 strings of 30 characters. Tiles: "#" solid, "=" ledge, "%" glass, "." air.
// Markers (stand on air): t Toto, m Milo, * gem, X exit (fill the exit's cells), o small stone,
// O big stone (all four cells), A–F gate cells (a column, or a row of floor cells for a trapdoor:
// list those ids in `hatches`), p q r light plates, P Q heavy plates, l n levers, g watchman, s snake,
// k cracked wall cells, b alarm bell.
export interface Marks { at(c: string): [number, number][]; one(c: string): [number, number]; box(c: string): { x: number; y: number; w: number; h: number } }
export function parseMap(rows: string[]): { grid: Grid; marks: Marks } {
  if (rows.length !== ROWS) throw new Error(`map has ${rows.length} rows`);
  const grid = new Grid();
  const found = new Map<string, [number, number][]>();
  rows.forEach((r, y) => {
    if (r.length !== COLS) throw new Error(`row ${y} has ${r.length} columns: ${r}`);
    [...r].forEach((c, x) => {
      if ("#=%.".includes(c)) { grid.g[y][x] = c; return; }
      grid.g[y][x] = ".";
      if (!found.has(c)) found.set(c, []);
      found.get(c)!.push([x, y]);
    });
  });
  const at = (c: string) => found.get(c) ?? [];
  const one = (c: string) => { const a = at(c); if (!a.length) throw new Error("no " + c); return a[0]; };
  const box = (c: string) => {
    const a = at(c); if (!a.length) throw new Error("no " + c);
    const xs = a.map((p) => p[0]), ys = a.map((p) => p[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 };
  };
  return { grid, marks: { at, one, box } };
}

/** Builds the object lists of a level from a map. `links` says which gates each plate or lever works. */
export function fromMap(rows: string[], o: { links?: Record<string, string[]>; hatches?: string[]; inv?: string[]; guards?: Partial<Record<number, Record<string, unknown>>>; snakes?: Partial<Record<number, Record<string, unknown>>> } = {}) {
  const { grid, marks } = parseMap(rows);
  const links = o.links ?? {};
  const doors: NonNullable<LevelDef["doors"]> = [];
  for (const id of "ABCDEF") {
    if (!marks.at(id).length) continue;
    const b = marks.box(id);
    if (o.hatches?.includes(id)) doors.push({ id, x: b.x, y: b.y, h: 1, w: b.w, ...(o.inv?.includes(id) ? { inv: true } : {}) });
    else doors.push({ id, x: b.x, y: b.y, h: b.h, ...(o.inv?.includes(id) ? { inv: true } : {}) });
  }
  const buttons: NonNullable<LevelDef["buttons"]> = [];
  for (const c of "pqrPQ") for (const [x, y] of marks.at(c)) buttons.push({ x, y, links: links[c] ?? [], ...(c === "P" || c === "Q" ? { heavy: true } : {}) });
  const switches = [..."ln"].flatMap((c) => marks.at(c).map(([x, y]) => ({ x, y, links: links[c] ?? [] })));
  const bigs = marks.at("O");
  const boxes: NonNullable<LevelDef["boxes"]> = marks.at("o").map(([x, y]) => ({ x, y }));
  for (const [x, y] of bigs) if (!bigs.some(([a, b]) => (a === x - 1 && b === y) || (a === x && b === y - 1))) boxes.push({ x, y, big: true });
  const breaks: NonNullable<LevelDef["breaks"]> = [];
  for (const [x, y] of marks.at("k")) if (!marks.at("k").some(([a, b]) => a === x && b === y - 1)) {
    let h = 1; while (marks.at("k").some(([a, b]) => a === x && b === y + h)) h++;
    breaks.push({ x, y, h });
  }
  const bell = marks.at("b")[0];
  const guards = marks.at("g").map(([x, y], i) => ({ x, y, ...(bell ? { bell: bell[0] } : {}), ...(o.guards?.[i] ?? {}) })) as NonNullable<LevelDef["guards"]>;
  const snakes = marks.at("s").map(([x, y], i) => ({ x, y, ...(o.snakes?.[i] ?? {}) })) as NonNullable<LevelDef["snakes"]>;
  const stars = marks.at("*").map(([x, y]) => ({ x, y }));
  return {
    grid, marks,
    def: {
      spawns: { small: marks.one("t"), big: marks.one("m") }, exit: marks.box("X"), stars,
      ...(doors.length ? { doors } : {}), ...(buttons.length ? { buttons } : {}), ...(switches.length ? { switches } : {}),
      ...(boxes.length ? { boxes } : {}), ...(breaks.length ? { breaks } : {}), ...(guards.length ? { guards } : {}), ...(snakes.length ? { snakes } : {}),
    },
  };
}
/** Hero `who` stands on the floor whose standing row is `row`. */
export const onFloor = (who: 0 | 1, row: number) => (w: World) => w.s.chars[who].grounded && w.s.chars[who].y + w.s.chars[who].h === (row + 1) * TILE;
