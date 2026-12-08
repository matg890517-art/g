// Level sources: map built with small helpers, plus the bot script that solves it.
// `npm run levels` runs every bot, checks the result and writes src/levels/levels.json.
// The in-game editor (?edit) saves levels in the same JSON format.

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
  /** Bot scripts for Pip and Rumble. With `tries`, the bot is a function of a timing value and every value is tried in order. */
  bot: [Cmd[], Cmd[]] | ((k: number) => [Cmd[], Cmd[]]);
  tries?: number[];
  minStars: number;
}

// helpers for bot conditions
const G = (i: number) => (w: World) => w.s.guards[i];
const px = (col: number) => col * TILE + TILE / 2;
const liftAt = (end: "y1" | "y2") => (w: World) => w.s.lifts[0].y === w.s.lifts[0][end];

// ============================ 1. First steps ============================
const L1: Source = (() => {
  const g = new Grid();
  g.rect(8, 14, 12, 14).rect(10, 13, 12, 13).rect(14, 11, 17, 11, "=");
  return {
    level: {
      id: "L01", name: "First steps", grid: g,
      spawns: { small: [2, 14], big: [5, 14] }, exit: { x: 25, y: 13, w: 3, h: 2 },
      stars: [{ x: 11, y: 12 }, { x: 15, y: 10 }, { x: 21, y: 14 }],
      posters: [{ x: 2, y: 11, who: 0 }, { x: 5, y: 11, who: 1 }],
      hint: "Pip jumps higher than Rumble. Only Pip can reach the floating shelf.",
    },
    bot: [
      [{ go: 7 }, { jumpTo: 9 }, { jumpTo: 11 }, { jumpTo: 15 }, { go: 17 }, { go: 27 }],
      [{ go: 7 }, { jumpTo: 9 }, { jumpTo: 11 }, { go: 13 }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 2. Teamwork ============================
const L2: Source = (() => {
  const g = new Grid();
  g.rect(16, 1, 16, 11).rect(10, 11, 15, 11).rect(21, 11, 24, 11, "=");
  return {
    level: {
      id: "L02", name: "Teamwork", grid: g,
      spawns: { small: [3, 14], big: [6, 14] }, exit: { x: 25, y: 13, w: 3, h: 2 },
      stars: [{ x: 11, y: 10 }, { x: 23, y: 10 }, { x: 19, y: 14 }],
      doors: [{ id: "a", x: 16, y: 12, h: 3 }],
      buttons: [{ x: 13, y: 10, links: ["a"] }, { x: 18, y: 14, links: ["a"] }],
      hint: "Pip can stand on Rumble's head. A button holds its door open only while someone stands on it.",
    },
    bot: [
      [{ after: "under" }, { go: 8 }, { jumpTo: 9 }, { wait: 6 }, { jumpTo: 11, tol: 6 }, { go: 13 }, { signal: "open" }, { after: "holding" }, { go: 9 }, { go: 17, tol: 4 }, { go: 21 }, { signal: "lift-me" }, { after: "ready2" }, { jumpTo: 20 }, { wait: 6 }, { jumpTo: 23 }, { go: 23 }, { go: 27 }],
      [{ go: 9 }, { signal: "under" }, { after: "open" }, { go: 18 }, { signal: "holding" }, { after: "lift-me" }, { go: 20 }, { signal: "ready2" }, { until: (w) => w.s.stars[1] }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 3. Kick it ============================
const L3: Source = (() => {
  const g = new Grid();
  g.rect(1, 12, 4, 13) // low alcove only Pip fits under
    .rect(8, 1, 8, 11) // wall above the first cracked wall
    .rect(12, 11, 22, 12); // corridor ceiling
  return {
    level: {
      id: "L03", name: "Kick it", grid: g,
      spawns: { small: [7, 14], big: [6, 14] }, exit: { x: 25, y: 13, w: 3, h: 2 },
      stars: [{ x: 2, y: 14 }, { x: 17, y: 10 }, { x: 18, y: 14 }],
      breaks: [{ x: 8, y: 12, h: 3 }, { x: 16, y: 13, h: 2 }, { x: 20, y: 13, h: 2 }],
      hint: "Rumble kicks cracked walls down. Pip fits through low gaps that Rumble can't.",
    },
    bot: [
      [{ go: 2 }, { go: 5 }, { after: "w1" }, { go: 10 }, { after: "under" }, { jumpTo: 11 }, { wait: 6 }, { jumpTo: 13, tol: 6 }, { signal: "ontop" }, { go: 17 }, { go: 22 }, { jumpTo: 24 }, { go: 27 }],
      [{ go: 7 }, { face: 1 }, { kick: true }, { signal: "w1" }, { wait: 20 }, { go: 11 }, { signal: "under" }, { after: "ontop" }, { go: 15 }, { face: 1 }, { kick: true }, { go: 19 }, { face: 1 }, { kick: true }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 4. Box step ============================
const L4: Source = (() => {
  const g = new Grid();
  g.rect(19, 1, 19, 11) // wall above the door
    .rect(22, 13, 28, 14) // raised exit floor
    .rect(3, 12, 5, 12, "="); // shelf
  return {
    level: {
      id: "L04", name: "Box step", grid: g,
      spawns: { small: [12, 14], big: [14, 14] }, exit: { x: 25, y: 11, w: 3, h: 2 },
      stars: [{ x: 4, y: 11 }, { x: 20, y: 12 }, { x: 23, y: 11 }],
      boxes: [{ x: 10, y: 14 }, { x: 16, y: 14 }, { x: 6, y: 14 }],
      doors: [{ id: "a", x: 19, y: 12, h: 3 }],
      buttons: [{ x: 8, y: 14, links: ["a"] }],
      hint: "Push a box onto the button to keep the door open. A kicked box slides until it hits something.",
    },
    bot: [
      [{ goPx: 8 * TILE + TILE + 10 }, { until: (w) => w.s.pressed[0] }, { signal: "open" }, { jumpTo: 7 }, { go: 7 }, { jumpTo: 6 }, { wait: 4 }, { jumpTo: 4 }, { go: 4 }, { jumpTo: 7 }, { go: 7 }, { jumpTo: 10 }, { go: 10 }, { after: "up" }, { go: 20 }, { jumpTo: 21 }, { wait: 4 }, { jumpTo: 23 }, { go: 27 }],
      [{ after: "open" }, { goPx: 16 * TILE - 20 }, { face: 1 }, { kick: true }, { until: (w) => w.s.boxes[1].vx === 0 }, { goPx: 21 * TILE - 20 }, { jumpTo: 21 }, { wait: 4 }, { jumpTo: 23 }, { go: 26 }, { signal: "up" }],
    ],
    minStars: 3,
  };
})();

// ============================ 5. Night watch ============================
const L5: Source = (() => {
  const g = new Grid();
  g.rect(1, 11, 7, 14); // start platform
  return {
    level: {
      id: "L05", name: "Night watch", grid: g,
      spawns: { small: [2, 10], big: [5, 10] }, exit: { x: 25, y: 13, w: 3, h: 2 },
      stars: [{ x: 3, y: 10 }, { x: 13, y: 12 }, { x: 24, y: 14 }],
      guards: [{ x: 14, y: 14, x2: 10, face: -1, wait: 1.2 }, { x: 22, y: 14, turn: 3, face: -1 }],
      hint: "Watchmen only see along their flashlight. Sneak up behind one and Rumble can knock him out.",
    },
    bot: [
      [{ go: 3 }, { after: "g1" }, { go: 9 }, { go: 13 }, { jump: 0 }, { go: 13 }, { after: "g2" }, { go: 27 }],
      [
        { until: (w) => G(0)(w).face === 1 && G(0)(w).mode === "walk" && G(0)(w).x > px(11) },
        { go: 9 }, { goPx: px(12) },
        { until: (w) => G(0)(w).mode === "wait" }, { goPx: px(14) - 40 }, { face: 1 }, { kick: true }, { signal: "g1" },
        { goPx: px(13) }, { until: (w) => G(1)(w).face === 1 && G(1)(w).t < 4 }, { goPx: px(22) - 40 }, { face: 1 }, { kick: true }, { signal: "g2" }, { go: 26 },
      ],
    ],
    minStars: 3,
  };
})();

// ============================ 6. Heavy lifting ============================
// Floor is raised two rows here so the big crate can drop into a pit and become floor.
const L6: Source = (() => {
  const g = new Grid();
  g.rect(1, 13, 28, 14) // raised floor
    .rect(18, 13, 20, 14, ".") // pit for the big crate
    .rect(9, 1, 10, 9) // thick wall; row 10 stays open as a vent over door a
    .rect(23, 1, 23, 8); // wall above door b
  return {
    level: {
      id: "L06", name: "Heavy lifting", grid: g,
      spawns: { small: [3, 12], big: [5, 12] }, exit: { x: 25, y: 11, w: 3, h: 2 },
      stars: [{ x: 10, y: 10 }, { x: 14, y: 8 }, { x: 22, y: 12 }],
      doors: [{ id: "a", x: 9, y: 11, h: 2 }, { id: "b", x: 23, y: 9, h: 4 }],
      boxes: [{ x: 14, y: 11, big: true }],
      buttons: [{ x: 12, y: 12, links: ["a"] }, { x: 19, y: 14, heavy: true, links: ["b"] }],
      hint: "Only Pip fits through the vent. The heavy button needs Rumble or the big crate.",
    },
    bot: [
      [{ go: 8 }, { jumpTo: 11, tol: 2 }, { go: 12 }, { after: "out" }, { jumpTo: 14 }, { go: 14 }, { jump: 0 }, { jumpTo: 12 }, { go: 12 }, { signal: "off" }, { after: "boxed" }, { until: (w) => w.s.doors[1].open > 100 }, { go: 16 }, { jumpTo: 21 }, { go: 27 }],
      [{ until: (w) => w.s.doors[0].open > 60 }, { go: 13 }, { signal: "out" }, { after: "off" }, { goPx: 14 * TILE - 20 }, { goPx: 19 * TILE - 20 }, { until: (w) => w.s.boxes[0].grounded && w.s.boxes[0].y > 12 * TILE }, { signal: "boxed" }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 7. Going up ============================
const L7: Source = (() => {
  const g = new Grid();
  g.rect(14, 15, 16, 15, ".") // lift pit
    .rect(17, 8, 28, 8) // upper ledge
    .rect(8, 14, 8, 14) // step
    .rect(4, 12, 6, 12, "="); // shelf
  return {
    level: {
      id: "L07", name: "Going up", grid: g,
      spawns: { small: [2, 14], big: [11, 14] }, exit: { x: 25, y: 6, w: 3, h: 2 },
      stars: [{ x: 15, y: 10 }, { x: 5, y: 11 }, { x: 28, y: 7 }],
      lifts: [{ id: "L", x: 14, y: 15, w: 3, y2: 8 }],
      buttons: [{ x: 10, y: 14, links: ["L"] }, { x: 19, y: 7, links: ["L"] }],
      hint: "Hold a button to send the lift up. Then hold the top button so the other can ride.",
    },
    bot: [
      [{ go: 7 }, { jumpTo: 8 }, { wait: 4 }, { jumpTo: 5 }, { go: 5 }, { jumpTo: 7 }, { go: 7 }, { after: "onlift" }, { jumpTo: 9 }, { go: 10 }, { after: "top" }, { go: 12 }, { until: liftAt("y1") }, { go: 15 }, { signal: "aboard" }, { until: liftAt("y2") }, { wait: 10 }, { go: 28 }, { go: 26 }],
      [{ go: 15 }, { signal: "onlift" }, { until: liftAt("y2") }, { go: 22 }, { signal: "top" }, { after: "aboard" }, { go: 19 }, { until: liftAt("y2") }, { until: (w) => w.s.stars[2] }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 8. Lights out ============================
const L8: Source = (() => {
  const g = new Grid();
  g.rect(7, 1, 7, 11) // wall over the cracked wall
    .rect(17, 15, 18, 15, ".") // lift pit
    .rect(19, 9, 28, 9) // upper ledge
    .rect(11, 12, 12, 12, "="); // little shelf
  return {
    level: {
      id: "L08", name: "Lights out", grid: g,
      spawns: { small: [1, 14], big: [5, 14] }, exit: { x: 25, y: 7, w: 3, h: 2 },
      stars: [{ x: 12, y: 11 }, { x: 17, y: 11 }, { x: 28, y: 8 }],
      breaks: [{ x: 7, y: 12, h: 3 }],
      guards: [{ x: 15, y: 14, x2: 9, face: -1, wait: 1 }, { x: 23, y: 8, turn: 3.5, face: -1 }],
      lifts: [{ id: "L", x: 17, y: 15, w: 2, y2: 9 }],
      buttons: [{ x: 14, y: 14, links: ["L"] }, { x: 20, y: 8, links: ["L"] }],
      boxes: [{ x: 2, y: 14 }],
      hint: "Break out while the watchman walks away, then knock him out. A box can hold the lift button.",
    },
    tries: Array.from({ length: 42 }, (_, i) => i * 5),
    bot: (k) => [
      [
        { after: "g1" }, { goPx: 10 * TILE - 10 }, { jumpTo: 10 }, { wait: 4 }, { jumpTo: 12 }, { go: 12 }, { jumpTo: 9 }, { go: 9 },
        { goPx: 10 * TILE - 10 }, { goPx: 13 * TILE - 10 }, { after: "onlift" },
        { until: (w) => G(1)(w).face === -1 && G(1)(w).t === k }, { goPx: 14 * TILE - 10 },
        { after: "g2" }, { jumpTo: 15 }, { go: 15 }, { goPx: 13 * TILE + 10 }, { until: liftAt("y1") }, { go: 17 }, { signal: "aboard" }, { until: liftAt("y2") }, { wait: 10 }, { go: 28 }, { go: 26 },
      ],
      [
        { go: 6 }, { until: (w) => G(0)(w).face === 1 && G(0)(w).mode === "walk" && G(0)(w).x > px(11) }, { face: 1 }, { kick: true },
        { goPx: px(12) }, { until: (w) => G(0)(w).mode === "wait" }, { goPx: px(15) - 40 }, { face: 1 }, { kick: true }, { signal: "g1" },
        { go: 16 }, { until: liftAt("y1") }, { goPx: 17 * TILE + TILE }, { signal: "onlift" }, { until: liftAt("y2") },
        { goPx: px(23) - 40 }, { face: 1 }, { kick: true }, { signal: "g2" },
        { go: 22 }, { after: "aboard" }, { go: 20 }, { until: liftAt("y2") }, { until: (w) => w.s.stars[2] }, { go: 26 },
      ],
    ],
    minStars: 3,
  };
})();

export const SOURCES: Source[] = [L1, L2, L3, L4, L5, L6, L7, L8];
