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

const liftN = (i: number, end: "y1" | "y2") => (w: World) => w.s.lifts[i].y === w.s.lifts[i][end];

// ============================ 9. Bridge ============================
// A lift in a wide pit: held up, it is a bridge. Pip can drop in for a star and jump out; Rumble can't.
const L9: Source = (() => {
  const g = new Grid();
  g.rect(1, 12, 11, 14) // left bank
    .rect(17, 12, 28, 14) // right bank
    .rect(21, 8, 23, 8, "=") // high shelf
    .rect(24, 1, 24, 8); // wall over the cracked wall
  return {
    level: {
      id: "L09", name: "Bridge", grid: g,
      spawns: { small: [3, 11], big: [6, 11] }, exit: { x: 26, y: 10, w: 3, h: 2 },
      stars: [{ x: 14, y: 13 }, { x: 22, y: 7 }, { x: 25, y: 11 }],
      lifts: [{ id: "B", x: 12, y: 14, w: 5, y2: 12 }],
      buttons: [{ x: 9, y: 11, links: ["B"] }, { x: 20, y: 11, links: ["B"] }],
      breaks: [{ x: 24, y: 9, h: 3 }],
      hint: "Hold a button and the lift becomes a bridge. Hold the far button so the other toy can cross too.",
    },
    bot: [
      [{ go: 14 }, { jumpTo: 10 }, { go: 9 }, { signal: "held" }, { after: "rheld" }, { go: 18 }, { jumpTo: 20 }, { wait: 6 }, { jumpTo: 22 }, { go: 22 }, { go: 19 }, { go: 17 }, { signal: "down" }, { after: "kicked" }, { go: 26 }],
      [{ after: "held" }, { until: liftN(0, "y2") }, { go: 20 }, { signal: "rheld" }, { after: "down" }, { go: 24 }, { face: 1 }, { kick: true }, { signal: "kicked" }, { go: 27 }],
    ],
    minStars: 3,
  };
})();

// ============================ 10. Stack up ============================
// A tower: crate, Rumble on it, Pip on Rumble's head reaches the high shelf. A crate holds the button.
const L10: Source = (() => {
  const g = new Grid();
  g.rect(15, 1, 15, 11) // wall above the gate
    .rect(3, 10, 8, 10, "=") // high shelf
    .rect(1, 13, 2, 13) // low tunnel roof (Pip only)
    .rect(23, 13, 28, 14); // raised exit floor
  return {
    level: {
      id: "L10", name: "Stack up", grid: g,
      spawns: { small: [5, 14], big: [13, 14] }, exit: { x: 25, y: 11, w: 3, h: 2 },
      stars: [{ x: 1, y: 14 }, { x: 3, y: 9 }, { x: 12, y: 10 }],
      doors: [{ id: "a", x: 15, y: 12, h: 3 }],
      buttons: [{ x: 4, y: 9, links: ["a"] }],
      boxes: [{ x: 7, y: 9 }, { x: 11, y: 14 }],
      hint: "Build a tower: Rumble on a crate, Pip on Rumble. A crate can hold a button down for you.",
    },
    bot: [
      [{ go: 1 }, { go: 7 }, { after: "under" }, { jumpTo: 10 }, { signal: "onhead" }, { after: "up" }, { wait: 6 }, { jumpTo: 8 }, { goPx: 4 * TILE + 32 + 10 }, { until: (w) => w.s.pressed[0] }, { signal: "open" },
        { jumpTo: 3 }, { jumpTo: 6 }, { go: 8 }, { jumpTo: 13 }, { go: 21 }, { jumpTo: 24 }, { go: 26 }],
      [{ goPx: 9 * TILE + 32 + 20 }, { goPx: 10 * TILE + 24 }, { signal: "under" }, { after: "onhead" }, { jumpTo: 9 }, { signal: "up" }, { after: "open" }, { go: 7 },
        { goPx: 22 * TILE - 20 }, { jumpTo: 22 }, { wait: 4 }, { jumpTo: 24 }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 11. Hide and seek ============================
// Crates block the flashlight: Pip pushes one ahead as a shield to hold the button. Rumble rides the
// self-moving lift, takes the top corridor and drops in behind the watchman.
const L11: Source = (() => {
  const g = new Grid();
  g.rect(8, 9, 22, 9) // top corridor floor
    .rect(15, 1, 15, 5) // wall above the top gate
    .rect(5, 15, 7, 15, "."); // lift pit
  return {
    level: {
      id: "L11", name: "Hide and seek", grid: g,
      spawns: { small: [9, 14], big: [3, 14] }, exit: { x: 25, y: 13, w: 3, h: 2 },
      stars: [{ x: 6, y: 11 }, { x: 19, y: 6 }, { x: 24, y: 9 }],
      doors: [{ id: "d", x: 15, y: 6, h: 3 }],
      buttons: [{ x: 17, y: 14, links: ["d"] }],
      lifts: [{ id: "L", x: 5, y: 15, w: 3, y2: 9 }],
      guards: [{ x: 21, y: 14, face: -1 }],
      boxes: [{ x: 11, y: 14 }],
      hint: "Crates block the flashlight. Push one in front of you. The lift with no button moves by itself.",
    },
    bot: [
      [{ goPx: 18 * TILE - 10 }, { until: (w) => w.s.pressed[0] }, { signal: "open" }, { after: "ko" }, { jumpTo: 20 }, { go: 26 }],
      [{ until: liftN(0, "y1") }, { go: 6 }, { until: liftN(0, "y2") }, { go: 13 }, { after: "open" }, { until: (w) => w.s.doors[0].open >= 96 }, { go: 19 }, { jump: 0 }, { go: 24 }, { go: 22 }, { face: -1 }, { kick: true }, { signal: "ko" }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 12. Two lifts ============================
// Lift A: the cross-hold from "Going up". Lift B has one button and no one left to hold it: both ride,
// and Rumble kicks the crate so it slides onto the button. At the top a cracked wall hides the watchman.
const L12: Source = (() => {
  const g = new Grid();
  g.rect(12, 10, 16, 10) // middle platform
    .rect(12, 9, 12, 9) // stop block on it
    .rect(20, 5, 28, 14) // top block
    .rect(21, 1, 21, 2) // wall over the cracked wall
    .rect(9, 15, 11, 15, "."); // lift A pit
  return {
    level: {
      id: "L12", name: "Two lifts", grid: g,
      spawns: { small: [2, 14], big: [4, 14] }, exit: { x: 26, y: 3, w: 3, h: 2 },
      stars: [{ x: 4, y: 10 }, { x: 14, y: 5 }, { x: 24, y: 3 }],
      lifts: [{ id: "A", x: 9, y: 15, w: 3, y2: 10 }, { id: "B", x: 17, y: 10, w: 3, y2: 5 }],
      buttons: [{ x: 6, y: 14, links: ["A"] }, { x: 14, y: 9, links: ["A"] }, { x: 13, y: 9, links: ["B"] }],
      boxes: [{ x: 16, y: 9 }],
      breaks: [{ x: 21, y: 3, h: 2 }],
      guards: [{ x: 23, y: 4, x2: 26, face: 1, wait: 1.2 }],
      hint: "Lift B has only one button. Stand on the lift together and kick the crate onto it.",
    },
    bot: [
      [{ wait: 2 }, { jumpTo: 4 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { go: 7 }, { signal: "s1" }, { after: "onA" }, { go: 6 }, { signal: "a1" }, { after: "top" }, { go: 8 }, { until: liftN(0, "y1") }, { go: 10 }, { signal: "aboard" },
        { until: liftN(0, "y2") }, { wait: 4 }, { jumpTo: 13 }, { after: "under" }, { jumpTo: 14 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { jumpTo: 19 }, { go: 19 }, { signal: "pipB" },
        { after: "ko" }, { go: 24 }, { jump: 0 }, { go: 27 }],
      [{ after: "s1" }, { go: 10 }, { signal: "onA" }, { after: "a1" }, { until: liftN(0, "y2") }, { wait: 4 }, { jumpTo: 12 }, { signal: "top" }, { after: "aboard" }, { go: 14, tol: 1 }, { until: liftN(0, "y2") }, { signal: "under" },
        { after: "pipB" }, { jumpTo: 16 }, { go: 18 }, { goPx: 17 * TILE + 24 }, { face: -1 }, { kick: true }, { until: liftN(1, "y2") },
        { go: 21 }, { until: (w) => G(0)(w).face === 1 && G(0)(w).mode === "walk" && G(0)(w).x < px(23) + 8 }, { face: 1 }, { kick: true },
        { goPx: px(23) }, { until: (w) => G(0)(w).mode === "wait" }, { goPx: px(26) - 40 }, { face: 1 }, { kick: true }, { signal: "ko" }, { go: 27 }],
    ],
    minStars: 3,
  };
})();

// ============================ Bonus: Night shift ============================
// Opens with every star of levels 1–12. A bit of everything: knock out the walking watchman, Pip holds
// the gate from the tunnel under the start, the big crate drops onto the heavy button, and a cracked
// wall hides the last watchman.
const BONUS: Source = (() => {
  const g = new Grid();
  g.rect(1, 11, 5, 13) // start platform; the row under it is Pip's tunnel
    .rect(13, 14, 28, 14) // raised floor
    .rect(18, 14, 20, 15, ".") // pit for the big crate
    .rect(22, 1, 23, 11); // wall over the gate and the cracked wall
  return {
    level: {
      id: "B01", name: "Night shift", grid: g, bonus: true,
      spawns: { small: [2, 10], big: [4, 10] }, exit: { x: 26, y: 12, w: 3, h: 2 },
      stars: [{ x: 4, y: 6 }, { x: 1, y: 14 }, { x: 21, y: 9 }],
      doors: [{ id: "v", x: 17, y: 12, h: 2 }, { id: "g", x: 22, y: 12, h: 2 }],
      buttons: [{ x: 3, y: 14, links: ["v"] }, { x: 19, y: 15, heavy: true, links: ["g"] }],
      boxes: [{ x: 15, y: 12, big: true }],
      breaks: [{ x: 23, y: 12, h: 2 }],
      guards: [{ x: 12, y: 14, x2: 8, face: -1, wait: 1.2 }, { x: 25, y: 13, face: -1, turn: 3 }],
      hint: "Knock out the walking watchman first. Only Pip fits in the tunnel under the start.",
    },
    bot: [
      [{ wait: 2 }, { jumpTo: 4 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { go: 2 }, { signal: "s1" }, { after: "g1" }, { go: 7 }, { go: 1 }, { go: 3 },
        { until: (w) => w.s.doors[0].open >= 64 }, { signal: "vopen" }, { after: "crate" }, { go: 12 }, { jumpTo: 14 }, { go: 15 }, { jumpTo: 19 }, { after: "r21" },
        { jumpTo: 21 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { jumpTo: 19 }, { signal: "s3" }, { after: "ko2" }, { jumpTo: 22 }, { go: 26 }],
      [{ after: "s1" }, { until: (w) => G(0)(w).face === 1 && G(0)(w).mode === "walk" && G(0)(w).x > px(9) }, { go: 7 },
        { until: (w) => G(0)(w).x >= px(12) - 30 }, { goPx: px(10) }, { until: (w) => G(0)(w).mode === "wait" }, { goPx: px(12) - 40 }, { face: 1 }, { kick: true }, { signal: "g1" },
        { jumpTo: 13 }, { goPx: 15 * TILE - 20 }, { after: "vopen" }, { goPx: 18 * TILE - 16 }, { until: (w) => w.s.boxes[0].grounded && w.s.boxes[0].y >= 14 * TILE },
        { go: 21 }, { signal: "crate" }, { signal: "r21" }, { after: "s3" },
        { go: 23 }, { until: (w) => G(1)(w).face === 1 && G(1)(w).t < 6 }, { face: 1 }, { kick: true }, { goPx: px(24) }, { face: 1 }, { kick: true }, { signal: "ko2" }, { go: 27 }],
    ],
    minStars: 3,
  };
})();


// ============================ 13. Flip switch ============================
// Switches latch. Each one flips gate a open and gate b shut (b starts open), or back. Pip climbs to
// the first switch, both walk into the middle room, Pip flips the second one and the way on opens.
const L13: Source = (() => {
  const g = new Grid();
  g.rect(14, 1, 14, 11) // wall over gate a
    .rect(22, 1, 22, 11) // wall over gate b
    .rect(3, 13, 6, 13, "=") // shelf with switch 1
    .rect(16, 13, 18, 13, "=") // shelf with switch 2
    .rect(19, 11, 21, 11); // ledge (star)
  return {
    level: {
      id: "L13", name: "Flip switch", grid: g,
      spawns: { small: [9, 14], big: [11, 14] }, exit: { x: 25, y: 13, w: 3, h: 2 },
      stars: [{ x: 3, y: 10 }, { x: 20, y: 10 }, { x: 24, y: 11 }],
      doors: [{ id: "a", x: 14, y: 12, h: 3 }, { id: "b", x: 22, y: 12, h: 3, inv: true }],
      switches: [{ x: 5, y: 12, links: ["a", "b"] }, { x: 17, y: 12, links: ["a", "b"] }],
      hint: "A switch stays the way you leave it. Each step on a switch flips its gates: one opens, the other shuts.",
    },
    bot: [
      [{ go: 3 }, { jump: 0 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { go: 5 }, { go: 7 }, { go: 18 }, { after: "rin" }, { jump: 0 }, { wait: 4 }, { jumpTo: 20 }, { go: 20 }, { go: 18 }, { go: 17 }, { go: 15 },
        { until: (w) => w.s.doors[1].open >= 96 }, { signal: "bopen" }, { go: 24 }, { jump: 0 }, { go: 26 }],
      [{ until: (w) => w.s.doors[0].open >= 96 }, { go: 19 }, { signal: "rin" }, { after: "bopen" }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 14. Shop window ============================
// Glass stops toys but not the flashlight. Pip hides behind a crate he pushes onto the button; Rumble
// slips through the gate while the watchman walks away and knocks him out.
const L14: Source = (() => {
  const g = new Grid();
  g.rect(15, 1, 15, 11, "%") // glass wall over the gate
    .rect(20, 11, 23, 11, "%"); // glass shelf (star)
  return {
    level: {
      id: "L14", name: "Shop window", grid: g,
      spawns: { small: [5, 14], big: [3, 14] }, exit: { x: 25, y: 13, w: 3, h: 2 },
      stars: [{ x: 1, y: 10 }, { x: 14, y: 14 }, { x: 21, y: 10 }],
      doors: [{ id: "g", x: 15, y: 12, h: 3 }],
      buttons: [{ x: 12, y: 14, links: ["g"] }],
      boxes: [{ x: 8, y: 14 }],
      guards: [{ x: 18, y: 14, x2: 26, face: 1, wait: 1.2 }],
      hint: "Glass is see-through: he can see you through it. Crates and walls hide you.",
    },
    tries: Array.from({ length: 30 }, (_, i) => i * 6),
    bot: (k) => [
      [{ wait: 2 }, { go: 2 }, { after: "under" }, { jump: 0 }, { signal: "onhead" }, { after: "up" }, { wait: 4 }, { jumpTo: 1 }, { wait: 4 }, { go: 7 },
        { goPx: 12 * TILE - 10 }, { until: (w) => w.s.pressed[0] }, { signal: "open" },
        { until: (w) => G(0)(w).face === 1 && G(0)(w).mode === "walk" && G(0)(w).x > px(19) }, { jumpTo: 14 }, { go: 14 }, { after: "ko" }, { go: 19 }, { after: "under2" }, { jump: 0 }, { wait: 4 }, { jumpTo: 21 }, { go: 21 }, { go: 24 }, { go: 26 }],
      [{ go: 1 }, { signal: "under" }, { after: "onhead" }, { wait: 30 }, { signal: "up" }, { wait: 30 }, { go: 6 }, { after: "open" },
        { until: (w) => G(0)(w).face === 1 && G(0)(w).mode === "walk" && G(0)(w).x > px(18) + k }, { go: 11 }, { jumpTo: 13 }, { chase: 0 }, { signal: "ko" }, { go: 19 }, { signal: "under2" }, { until: (w) => w.s.stars[2] }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 15. Alarm bell ============================
// The watchman with a bell on his cap runs to ring the bell when he sees a toy. Let him see Pip:
// he turns his back, and Rumble runs after him and kicks him before he gets there.
const L15: Source = (() => {
  const g = new Grid();
  g.rect(1, 12, 5, 14) // start platform (he can't see up there)
    .rect(19, 12, 21, 12, "="); // shelf (star)
  return {
    level: {
      id: "L15", name: "Alarm bell", grid: g,
      spawns: { small: [3, 11], big: [5, 11] }, exit: { x: 25, y: 13, w: 3, h: 2 },
      stars: [{ x: 3, y: 9 }, { x: 8, y: 14 }, { x: 20, y: 11 }],
      guards: [{ x: 10, y: 14, face: -1, bell: 24 }],
      hint: "He runs to ring his bell when he sees a toy. While he runs his back is turned: catch him first.",
    },
    bot: [
      [{ wait: 2 }, { jump: 0 }, { wait: 4 }, { after: "ready" }, { go: 8 }, { after: "ko" }, { go: 18 }, { after: "under" }, { jump: 0 }, { wait: 4 }, { jumpTo: 20 }, { go: 20 }, { go: 22 }, { go: 26 }],
      [{ wait: 2 }, { go: 5, tol: 1 }, { signal: "ready" }, { until: (w) => G(0)(w).mode === "run" }, { chase: 0 }, { signal: "ko" }, { go: 19 }, { signal: "under" }, { until: (w) => w.s.stars[2] }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 16. Shut the gate ============================
// He stands facing the start, his bell behind him: no one can sneak up. Shut the gate in front of the
// bell first (the switch up on the start platform), then let him see you: he runs into the gate.
const L16: Source = (() => {
  const g = new Grid();
  g.rect(1, 12, 5, 14) // start platform
    .rect(23, 1, 23, 11) // wall over the gate
    .rect(20, 13, 21, 13, "="); // shelf with the second switch
  return {
    level: {
      id: "L16", name: "Shut the gate", grid: g,
      spawns: { small: [2, 11], big: [4, 11] }, exit: { x: 25, y: 13, w: 3, h: 2 },
      stars: [{ x: 3, y: 9 }, { x: 13, y: 14 }, { x: 20, y: 10 }],
      doors: [{ id: "h", x: 23, y: 12, h: 3, inv: true }],
      switches: [{ x: 1, y: 11, links: ["h"] }, { x: 21, y: 12, links: ["h"] }],
      guards: [{ x: 19, y: 14, face: -1, bell: 26 }],
      hint: "Too far to catch him? Shut the gate between him and his bell first.",
    },
    bot: [
      [{ wait: 2 }, { go: 3 }, { jump: 0 }, { wait: 4 }, { go: 1 }, { until: (w) => w.s.doors[0].open === 0 }, { go: 3 }, { signal: "closed" }, { after: "rready" }, { go: 13 },
        { after: "ko" }, { go: 19 }, { jumpTo: 20 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { go: 21 }, { until: (w) => w.s.doors[0].open >= 96 }, { signal: "open" }, { go: 26 }],
      [{ after: "closed" }, { go: 5, tol: 1 }, { signal: "rready" }, { until: (w) => G(0)(w).mode === "run" }, { chase: 0 }, { signal: "ko" }, { go: 17 }, { after: "open" }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 17. Display case ============================
// A watchman walks inside a glass case. Go over the roof (he can't look up). The switch past the exit
// opens the case's gate, and then he can see out: wait until he walks away, then Rumble goes in.
const L17: Source = (() => {
  const g = new Grid();
  g.rect(6, 14, 6, 14).rect(7, 13, 7, 14).rect(8, 12, 8, 14).rect(9, 11, 9, 14) // steps up
    .rect(10, 11, 10, 14, "%") // glass side
    .rect(10, 10, 19, 10, "%"); // glass roof
  return {
    level: {
      id: "L17", name: "Display case", grid: g,
      spawns: { small: [2, 14], big: [4, 14] }, exit: { x: 21, y: 13, w: 3, h: 2 },
      stars: [{ x: 1, y: 10 }, { x: 15, y: 7 }, { x: 15, y: 14 }],
      doors: [{ id: "d", x: 19, y: 11, h: 4 }],
      switches: [{ x: 28, y: 14, links: ["d"] }],
      guards: [{ x: 12, y: 14, x2: 17, face: 1, wait: 1.5 }],
      hint: "Glass hides nothing. He can't look up, though. Open his case only while he walks away.",
    },
    tries: Array.from({ length: 20 }, (_, i) => i * 8),
    bot: (k) => [
      [{ go: 1 }, { after: "under" }, { jump: 0 }, { signal: "onhead" }, { after: "up" }, { wait: 4 }, { jumpTo: 1 }, { wait: 4 }, { go: 5 }, { jumpTo: 6 }, { wait: 3 }, { jumpTo: 7 }, { wait: 3 }, { jumpTo: 8 }, { wait: 3 }, { jumpTo: 9 }, { wait: 3 }, { jumpTo: 11 },
        { go: 15 }, { jump: 0 }, { wait: 4 }, { go: 21 }, { go: 25 }, { after: "ko" }, { go: 15 }, { go: 22 }],
      [{ go: 1 }, { signal: "under" }, { after: "onhead" }, { wait: 30 }, { signal: "up" }, { wait: 30 }, { go: 5 }, { jumpTo: 6 }, { wait: 3 }, { jumpTo: 7 }, { wait: 3 }, { jumpTo: 8 }, { wait: 3 }, { jumpTo: 9 }, { wait: 3 }, { jumpTo: 11 },
        { go: 18 }, { go: 28 }, { until: (w) => w.s.doors[0].open >= 128 },
        { until: (w) => G(0)(w).face === -1 && G(0)(w).mode === "walk" && G(0)(w).t === 0 && G(0)(w).x < px(17) - k }, { chase: 0 }, { signal: "ko" }, { go: 22 }],
    ],
    minStars: 3,
  };
})();

// ============================ 18. Crate drop ============================
// His bell is too far to catch him this time. Only Pip fits in the tunnel over his head: he pushes the
// crate out of the far end, it drops between the watchman and the bell, and Rumble can let himself be seen.
const L18: Source = (() => {
  const g = new Grid();
  g.rect(6, 9, 22, 9) // tunnel roof
    .rect(5, 11, 23, 11); // tunnel floor (the watchman's ceiling)
  return {
    level: {
      id: "L18", name: "Crate drop", grid: g,
      spawns: { small: [2, 14], big: [4, 14] }, exit: { x: 26, y: 13, w: 3, h: 2 },
      stars: [{ x: 2, y: 10 }, { x: 10, y: 10 }, { x: 24, y: 10 }],
      boxes: [{ x: 18, y: 10 }],
      guards: [{ x: 13, y: 14, face: -1, bell: 25 }],
      hint: "Too far to catch him? A crate in his way stops him too. Only Pip fits in the tunnel.",
    },
    bot: [
      [{ go: 2 }, { after: "under" }, { jump: 0 }, { signal: "onhead" }, { after: "up" }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { signal: "starred" }, { after: "at4" }, { wait: 4 }, { jumpTo: 6 }, { go: 17 }, { goPx: 24 * TILE },
        { until: (w) => w.s.boxes[0].y >= 14 * TILE && w.s.boxes[0].grounded }, { go: 25 }, { signal: "dropped" }, { after: "ko" }, { go: 27 }],
      [{ go: 2 }, { signal: "under" }, { after: "onhead" }, { wait: 30 }, { signal: "up" }, { after: "starred" }, { go: 4 }, { signal: "at4" }, { after: "dropped" }, { go: 10 }, { chase: 0 }, { signal: "ko" }, { go: 23 }, { jumpTo: 24 }, { wait: 4 }, { jumpTo: 26 }, { go: 27 }],
    ],
    minStars: 3,
  };
})();

// ============================ 19. Switchback ============================
// One lift, a switch at the bottom and one at the top: each step on either sends it the other way.
// Upstairs a watchman looks through a glass wall; Pip's switch on the shelf opens the gate in it.
const L19: Source = (() => {
  const g = new Grid();
  g.rect(9, 9, 28, 14) // upstairs floor (solid below)
    .rect(6, 15, 8, 15, ".") // lift pit
    .rect(17, 1, 17, 5, "%") // glass wall over the gate
    .rect(12, 7, 13, 7, "="); // shelf with the gate switch
  return {
    level: {
      id: "L19", name: "Switchback", grid: g,
      spawns: { small: [2, 14], big: [4, 14] }, exit: { x: 25, y: 7, w: 3, h: 2 },
      stars: [{ x: 4, y: 10 }, { x: 12, y: 5 }, { x: 27, y: 4 }],
      lifts: [{ id: "A", x: 6, y: 15, w: 3, y2: 9 }],
      doors: [{ id: "g", x: 17, y: 6, h: 3 }],
      switches: [{ x: 1, y: 14, links: ["A"] }, { x: 10, y: 8, links: ["A"] }, { x: 13, y: 6, links: ["g"] }],
      guards: [{ x: 21, y: 8, face: -1, turn: 2.5 }],
      hint: "Each step on either switch sends the lift the other way. Step off and on again to call it back.",
    },
    tries: Array.from({ length: 30 }, (_, i) => i * 5),
    bot: (k) => [
      [{ wait: 2 }, { goPx: px(4) }, { jump: 0 }, { signal: "onhead" }, { after: "up" }, { wait: 4 }, { jumpTo: 3 }, { after: "aboardR" }, { go: 1 }, { signal: "s1" },
        { after: "down" }, { until: liftN(0, "y1") }, { go: 7 }, { signal: "aboard" }, { until: liftN(0, "y2") }, { wait: 4 }, { go: 11 }, { jumpTo: 12 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { go: 13 },
        { until: (w) => w.s.doors[0].open >= 96 }, { go: 11 }, { signal: "open" }, { after: "ko" }, { goPx: px(27) }, { after: "under2" }, { jump: 0 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { go: 26 }],
      [{ after: "onhead" }, { wait: 30 }, { signal: "up" }, { wait: 30 }, { go: 7 }, { signal: "aboardR" }, { after: "s1" }, { until: liftN(0, "y2") }, { wait: 4 }, { go: 11 }, { signal: "down" },
        { after: "aboard" }, { go: 10 }, { until: liftN(0, "y2") }, { go: 13 }, { after: "open" },
        { until: (w) => G(0)(w).face === 1 && G(0)(w).t === k }, { chase: 0 }, { signal: "ko" }, { go: 27 }, { signal: "under2" }, { until: (w) => w.s.stars[2] }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 20. Last shift ============================
// Everything at once. The first switch opens the way and shuts the gate before the alarm bell. The big
// crate fills the pit and holds the heavy button; the gate in the glass wall opens on a watchman.
const L20: Source = (() => {
  const g = new Grid();
  g.rect(7, 1, 7, 11) // wall over gate a
    .rect(4, 13, 5, 13, "=") // shelf with switch 1
    .rect(10, 15, 12, 15, ".") // pit with the heavy button
    .rect(13, 1, 13, 11, "%") // glass wall over gate b
    .rect(26, 1, 26, 11) // wall over gate c
    .rect(24, 13, 25, 13, "="); // shelf with switch 2
  return {
    level: {
      id: "L20", name: "Last shift", grid: g,
      spawns: { small: [2, 14], big: [6, 14] }, exit: { x: 27, y: 13, w: 2, h: 2 },
      stars: [{ x: 1, y: 10 }, { x: 11, y: 11 }, { x: 20, y: 14 }],
      doors: [{ id: "a", x: 7, y: 12, h: 3 }, { id: "b", x: 13, y: 12, h: 3 }, { id: "c", x: 26, y: 12, h: 3, inv: true }],
      switches: [{ x: 5, y: 12, links: ["a", "c"] }, { x: 25, y: 12, links: ["c"] }],
      buttons: [{ x: 11, y: 15, heavy: true, links: ["b"] }],
      boxes: [{ x: 8, y: 13, big: true }],
      guards: [{ x: 15, y: 14, face: -1, turn: 2.5 }, { x: 23, y: 14, face: -1, bell: 28 }],
      hint: "The first switch opens your way and shuts the gate before the bell. Push the big crate into the pit.",
    },
    tries: Array.from({ length: 40 }, (_, i) => i * 4),
    bot: (k) => [
      [{ go: 1 }, { after: "under" }, { jump: 0 }, { signal: "onhead" }, { after: "up" }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { signal: "starred" }, { go: 4 }, { jump: 0 }, { wait: 4 }, { go: 5 }, { go: 3 }, { signal: "s1" },
        { after: "pushed" }, { go: 9 }, { jumpTo: 11 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { after: "ko1" }, { go: 16 }, { go: 20 }, { after: "ko2" }, { go: 23 }, { jumpTo: 24 }, { wait: 4 }, { go: 25 },
        { until: (w) => w.s.doors[2].open >= 96 }, { signal: "copen" }, { go: 28 }],
      [{ go: 1 }, { signal: "under" }, { after: "onhead" }, { wait: 30 }, { signal: "up" }, { after: "starred" }, { go: 6 }, { after: "s1" }, { until: (w) => w.s.doors[0].open >= 96 },
        { until: (w) => G(0)(w).face === 1 && G(0)(w).t === k }, { goPx: 10 * TILE - 14 }, { until: (w) => w.s.boxes[0].y >= 14 * TILE }, { signal: "pushed" }, { jumpTo: 12 }, { chase: 0 }, { signal: "ko1" },
        { go: 17 }, { chase: 1 }, { signal: "ko2" }, { after: "copen" }, { go: 27 }, { goPx: 28 * TILE }],
    ],
    minStars: 3,
  };
})();

export const SOURCES: Source[] = [L1, L2, L3, L4, L5, L6, L7, L8, L9, L10, L11, L12, L13, L14, L15, L16, L17, L18, L19, L20, BONUS];
