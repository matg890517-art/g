// Room sources: the map, built with small helpers, plus the bot script that solves it.
// `pnpm levels` runs every bot, checks the result and writes src/levels/levels.json.
//
// Grid: 30 × 17 tiles of 32 px. Row 0 is the ceiling, rows 15–16 the floor, columns 0 and 29 walls.
// "#" solid, "=" ledge you can jump up through, "%" glass, "." air.
//
// Reach (measured on the simulation, see test/run.ts): Toto jumps 2 tiles, Milo 1 tile, Toto from
// Milo's head 4 tiles. Toto fits 1-tile tunnels and drops through 1-tile holes; Milo bridges them.
// Both clear a 3-tile gap. Plates: Toto and small stones weigh 1, Milo and big stones 3 (heavy).

import type { LevelDef } from "../src/sim/types";
import type { Cmd } from "./bot";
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
const doorOpen = (i: number) => (w: World) => w.s.doors[i].open >= w.s.doors[i].h;
const liftAt = (i: number, end: "y1" | "y2") => (w: World) => w.s.lifts[i].y === w.s.lifts[i][end];
const boxRests = (i: number) => (w: World) => w.s.boxes[i].grounded && w.s.boxes[i].vx === 0;
const star = (i: number) => (w: World) => w.s.stars[i];
const px = (col: number) => col * TILE + TILE / 2;

// ============================ 1-1 Over the Wall ============================
// Toto stands on Milo to get through the window, then holds the plate so the gate opens for Milo.
const R1: Source = (() => {
  const g = new Grid();
  g.rect(11, 1, 11, 8) // wall above the window (rows 9–10 stay open)
    .rect(5, 11, 7, 11, "=") // high ledge, left
    .rect(22, 11, 24, 11, "="); // high ledge, right
  return {
    level: {
      id: "1-1", name: "Over the Wall", grid: g,
      spawns: { small: [3, 14], big: [5, 14] }, exit: { x: 25, y: 13, w: 3, h: 2 },
      stars: [{ x: 6, y: 10 }, { x: 11, y: 10 }, { x: 23, y: 10 }],
      doors: [{ id: "a", x: 11, y: 11, h: 4 }],
      buttons: [{ x: 15, y: 14, links: ["a"] }],
      posters: [{ x: 2, y: 7, who: 0 }, { x: 6, y: 7, who: 1 }],
      hint: "Toto can stand on Milo's head.",
      hints: ["The window in the wall is too high for Toto alone.", "Milo waits by the wall, Toto climbs onto his head and jumps through. The plate behind the wall opens the gate."],
      intro: "Two heads are higher than one.", first: 0,
    },
    bot: [
      [{ after: "m6" }, { jumpTo: 6 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 9 }, { signal: "t-down" },
        { after: "m10" }, { jumpTo: 10 }, { wait: 6 }, { jumpTo: 13, hold: 40 }, { go: 15 }, { signal: "open" },
        { after: "m-through" }, { go: 20 }, { after: "m23" }, { jumpTo: 23 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 25 }, { go: 25 }],
      [{ go: 6 }, { signal: "m6" }, { until: star(0) }, { after: "t-down" }, { go: 10 }, { signal: "m10" }, { after: "open" }, { until: doorOpen(0) },
        { go: 14 }, { signal: "m-through" }, { go: 23 }, { signal: "m23" }, { until: star(2) }, { wait: 10 }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 1-2 Heavy Feet ============================
// Only Milo or the big stone can hold a heavy plate. Milo opens the way for Toto, Toto holds it open
// for Milo, and the big stone drops into the pit onto the second heavy plate, so both can pass.
const R2: Source = (() => {
  const g = new Grid();
  g.rect(1, 13, 28, 14) // raised floor
    .rect(17, 13, 19, 14, ".") // pit, 2 deep
    .rect(11, 1, 11, 8) // wall above gate a
    .rect(23, 1, 23, 8) // wall above gate b
    .rect(24, 9, 25, 9, "="); // high ledge in the exit room
  return {
    level: {
      id: "1-2", name: "Heavy Feet", grid: g,
      spawns: { small: [4, 12], big: [2, 12] }, exit: { x: 26, y: 11, w: 3, h: 2 },
      stars: [{ x: 14, y: 8 }, { x: 19, y: 14 }, { x: 24, y: 8 }],
      doors: [{ id: "a", x: 11, y: 9, h: 4 }, { id: "b", x: 23, y: 9, h: 4 }],
      buttons: [{ x: 6, y: 12, heavy: true, links: ["a"] }, { x: 21, y: 12, links: ["a"] }, { x: 17, y: 14, heavy: true, links: ["b"] }],
      boxes: [{ x: 13, y: 11, big: true }],
      hint: "Toto is too light for the big plates. A big stone is as heavy as Milo.",
      hints: ["Two plates open the first gate: one on each side.", "Push the big stone into the pit, onto the plate at the bottom. Then it is part of the floor."],
      intro: "Some plates need real weight.", first: 1,
    },
    bot: [
      [{ after: "heavy" }, { until: doorOpen(0) }, { go: 12 }, { jumpTo: 14 }, { wait: 8 }, { jump: 0 }, { wait: 4 }, { go: 16 }, { go: 18 },
        { go: 19 }, { jumpTo: 20 }, { go: 21 }, { signal: "light" }, { after: "stone-in" }, { until: doorOpen(1) }, { go: 26 }, { signal: "t-r" },
        { after: "m24" }, { jumpTo: 24 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 28 }, { go: 28 }],
      [{ go: 6 }, { signal: "heavy" }, { after: "light" }, { until: doorOpen(0) }, { goPx: 17 * TILE - 14 }, { until: boxRests(0) },
        { until: (w) => w.s.boxes[0].y === 13 * TILE }, { signal: "stone-in" }, { until: doorOpen(1) }, { go: 24 }, { after: "t-r" }, { signal: "m24" },
        { until: star(2) }, { wait: 10 }, { go: 27 }],
    ],
    minStars: 3,
  };
})();

// ============================ 1-3 Flip Side ============================
// Two levers work the same pair of gates: whatever opens one closes the other. Only Toto reaches the
// far lever, so Milo has to be the one who waits in the left room.
const R3: Source = (() => {
  const g = new Grid();
  g.rect(9, 1, 9, 10) // wall above gate b
    .rect(20, 1, 20, 10) // wall above gate a
    .rect(25, 13, 28, 14) // Toto's ledge with the far lever
    .rect(4, 11, 6, 11, "=") // high ledge, left room
    .rect(13, 11, 15, 11, "="); // high ledge, middle
  return {
    level: {
      id: "1-3", name: "Flip Side", grid: g,
      spawns: { small: [13, 14], big: [15, 14] }, exit: { x: 21, y: 13, w: 3, h: 2 },
      stars: [{ x: 5, y: 10 }, { x: 14, y: 10 }, { x: 26, y: 12 }],
      doors: [{ id: "b", x: 9, y: 11, h: 4, inv: true }, { id: "a", x: 20, y: 11, h: 4 }],
      switches: [{ x: 2, y: 14, links: ["a", "b"] }, { x: 27, y: 12, links: ["a", "b"] }],
      hint: "A lever stays where you leave it. Step on it again to flip it back.",
      hints: ["Each lever opens one gate and closes the other.", "Only Toto can reach the far lever. Milo should be the one in the left room."],
      intro: "Every lever has two sides.", first: 1,
    },
    bot: [
      [{ after: "m14" }, { jumpTo: 14 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 17 }, { signal: "t-down" }, { after: "m5" }, { go: 7 },
        { jumpTo: 5 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 8 }, { go: 12 }, { signal: "t-mid" },
        { after: "flip1" }, { until: doorOpen(1) }, { go: 23 }, { jumpTo: 25 }, { go: 26 }, { go: 27 }, { signal: "flip2" },
        { after: "m-mid" }, { jump: 0 }, { wait: 6 }, { signal: "flip3" }, { go: 24 }, { go: 22 }],
      [{ go: 14 }, { signal: "m14" }, { until: star(1) }, { after: "t-down" }, { go: 5 }, { signal: "m5" }, { until: star(0) }, { after: "t-mid" },
        { go: 2 }, { signal: "flip1" }, { after: "flip2" }, { until: doorOpen(0) }, { go: 12 }, { signal: "m-mid" }, { after: "flip3" },
        { until: doorOpen(1) }, { go: 22 }],
    ],
    minStars: 3,
  };
})();

// ============================ 1-4 Kick It In ============================
// The stone starts on the ledge plate, so the low gate is open. Toto must push it down and stand on
// the plate himself; then Milo kicks the stone through the tunnel onto the plate that opens the way out.
const R4: Source = (() => {
  const g = new Grid();
  g.rect(1, 13, 4, 13) // ledge over the low tunnel
    .rect(13, 1, 13, 10) // wall above the exit gate
    .rect(7, 11, 9, 11, "=") // high ledge in the yard
    .rect(26, 11, 28, 11, "="); // high ledge in the exit room
  return {
    level: {
      id: "1-4", name: "Kick It In", grid: g,
      spawns: { small: [6, 14], big: [9, 14] }, exit: { x: 24, y: 13, w: 3, h: 2 },
      stars: [{ x: 2, y: 14 }, { x: 8, y: 10 }, { x: 27, y: 10 }],
      breaks: [{ x: 4, y: 14, h: 1 }],
      doors: [{ id: "t", x: 3, y: 14, h: 1 }, { id: "g", x: 13, y: 11, h: 4 }],
      buttons: [{ x: 3, y: 12, links: ["t"] }, { x: 1, y: 14, links: ["g"] }],
      boxes: [{ x: 3, y: 12 }],
      hint: "Milo's kick breaks cracked stone and sends small stones sliding far.",
      hints: ["Someone has to stand on the ledge plate while the stone goes through the tunnel.", "Toto pushes the stone off the ledge and stands on the plate. Milo kicks the stone into the tunnel."],
      intro: "Some places only a stone can reach.", first: 1,
    },
    bot: [
      [{ after: "cracked" }, { go: 5 }, { go: 4, tol: 6 }, { go: 2 }, { go: 5 }, { signal: "gem" },
        { after: "m8" }, { jumpTo: 8 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 10 }, { go: 5 }, { signal: "t-yard" },
        { after: "clear" }, { jumpTo: 4 }, { wait: 4 }, { jumpTo: 1 }, { wait: 4 }, { goPx: 4 * TILE + 26 }, { until: boxRests(0) }, { go: 3 }, { signal: "on-plate" },
        { after: "kicked" }, { until: (w) => w.s.pressed[1] }, { go: 6 }, { until: doorOpen(1) }, { go: 20 }, { after: "m27" }, { go: 25 }, { jumpTo: 27 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 24 }, { go: 24 }],
      [{ goPx: 5 * TILE + 4 }, { face: -1 }, { kick: true }, { signal: "cracked" }, { after: "gem" }, { go: 8 }, { signal: "m8" }, { until: star(1) },
        { after: "t-yard" }, { go: 10 }, { signal: "clear" }, { after: "on-plate" }, { goPx: 6 * TILE + 20 }, { face: -1 }, { kick: true }, { signal: "kicked" },
        { until: (w) => w.s.pressed[1] }, { until: doorOpen(1) }, { go: 27 }, { signal: "m27" }, { until: star(2) }, { wait: 10 }, { go: 25 }],
    ],
    minStars: 3,
  };
})();

// ============================ 1-5 Counterweight ============================
// The big stone has to ride the lift with Milo; Toto holds the lift from below. At the top the stone
// drops into the pit onto the plate that opens the last gate, and Milo works the top plate to fetch Toto.
const R5: Source = (() => {
  const g = new Grid();
  g.rect(16, 7, 28, 8) // upper floor
    .rect(20, 7, 22, 8, ".") // pit in the upper floor
    .rect(20, 9, 22, 9) // pit bottom
    .rect(25, 1, 25, 2) // wall above the last gate
    .rect(8, 11, 10, 11, "=") // high ledge, lower hall
    .rect(18, 3, 19, 3, "="); // high ledge, upper floor
  return {
    level: {
      id: "1-5", name: "Counterweight", grid: g,
      spawns: { small: [5, 14], big: [3, 14] }, exit: { x: 26, y: 5, w: 3, h: 2 },
      stars: [{ x: 9, y: 10 }, { x: 14, y: 10 }, { x: 18, y: 2 }],
      lifts: [{ id: "L", x: 12, y: 15, w: 4, y2: 7 }],
      buttons: [{ x: 1, y: 14, links: ["L"] }, { x: 17, y: 6, heavy: true, links: ["L"] }, { x: 20, y: 8, heavy: true, links: ["g"] }],
      doors: [{ id: "g", x: 25, y: 3, h: 4 }],
      boxes: [{ x: 6, y: 13, big: true }],
      hint: "The lift rises while a linked plate is held, and carries everything on it.",
      hints: ["The last gate needs a heavy weight upstairs, and the big stone is downstairs.", "Milo rides up with the stone while Toto holds the plate below. Upstairs, Milo works the heavy plate to bring the lift back for Toto."],
      intro: "What goes up must be held up.", first: 1,
    },
    bot: [
      [{ jumpTo: 6 }, { wait: 4 }, { jumpTo: 9 }, { wait: 4 }, { go: 5 }, { signal: "t-down" },
        { after: "aboard" }, { go: 1 }, { after: "top-held" }, { go: 4 }, { signal: "off" }, { until: liftAt(0, "y1") }, { go: 14 }, { signal: "t-aboard" },
        { until: liftAt(0, "y2") }, { wait: 6 }, { after: "m18" }, { go: 16 }, { jumpTo: 18 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 20 },
        { go: 21 }, { jumpTo: 23 }, { go: 26 }, { go: 26 }],
      [{ after: "t-down" }, { goPx: 12 * TILE + 44 }, { until: (w) => w.s.boxes[0].x >= 13 * TILE }, { signal: "aboard" },
        { until: liftAt(0, "y2") }, { goPx: 20 * TILE - 14 }, { until: (w) => w.s.boxes[0].y === 7 * TILE && boxRests(0)(w) },
        { go: 17 }, { signal: "top-held" }, { after: "off" }, { go: 19 }, { after: "t-aboard" }, { go: 17 }, { until: liftAt(0, "y2") },
        { go: 18 }, { signal: "m18" }, { until: star(2) }, { wait: 20 }, { go: 23 }, { until: doorOpen(0) }, { go: 27 }],
    ],
    minStars: 3,
  };
})();

export const SOURCES: Source[] = [R1, R2, R3, R4, R5];
void px;
