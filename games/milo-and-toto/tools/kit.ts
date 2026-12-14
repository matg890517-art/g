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
