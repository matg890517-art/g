// Chapter 4 · Lost Treasure Sanctum: snakes. A snake chases whoever it can see on its own floor and
// bites. Toto can jump over one, Milo can't. Snakes fall through trapdoors, weigh down plates,
// scare watchmen stiff and are knocked out by a stone, but kicking one does nothing.
import { Grid, type Source, doorOpen, doorShut, boxRests, guardOut, snakeOut } from "../kit";
import { TILE } from "../../src/sim/types";

// ============================ 4-1 Snake Pit ============================
// The snake guards the treasure. Toto lets it chase him across the trapdoor; Milo, on the heavy
// plate, opens the trapdoor just as the snake is on it.
const SnakePit: Source = (() => {
  const g = new Grid();
  g.rect(12, 15, 15, 16, ".") // the pit under the trapdoor
    .rect(7, 13, 9, 13, "="); // ledge
  return {
    level: {
      id: "4-1", name: "Snake Pit", grid: g,
      spawns: { small: [5, 14], big: [3, 14] }, exit: { x: 24, y: 13, w: 4, h: 2 },
      stars: [{ x: 8, y: 11 }, { x: 13, y: 12 }, { x: 21, y: 12 }],
      doors: [{ id: "h", x: 12, y: 15, h: 1, w: 4 }],
      buttons: [{ x: 6, y: 14, heavy: true, links: ["h"] }],
      snakes: [{ x: 22, y: 14, face: -1 }],
      hint: "A snake chases anyone it can see on its own floor.",
      hints: ["Snakes fall through trapdoors like everyone else.", "Toto shows himself to the snake and runs back. Milo opens the trapdoor when the snake is on it."],
      intro: "Hiss…", first: 0,
    },
    tries: [0, -8, 8, -16, 16, -24, 24, -32, 32],
    bot: (k) => [
      [{ go: 7 }, { jumpTo: 8 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { go: 10 }, { go: 13 }, { jump: 0 }, { wait: 4 }, { until: (w) => w.s.snakes[0].mode === "chase" },
        { go: 9 }, { until: snakeOut(0) }, { after: "shut" }, { go: 25 }, { go: 25 }],
      [{ go: 4 }, { until: (w) => w.s.snakes[0].mode === "chase" && w.s.snakes[0].x + 15 <= 14 * TILE + 24 + k }, { go: 6 }, { until: snakeOut(0) }, { go: 9 },
        { until: doorShut(0) }, { signal: "shut" }, { go: 21 }, { jump: 0 }, { wait: 4 }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 4-2 Glass Cage ============================
// The gate's plate is down in the snake's pit. Let the snake see you through the glass: it comes
// for you, stops against the glass, right on the plate. Then get out of its sight.
const GlassCage: Source = (() => {
  const g = new Grid();
  g.rect(1, 12, 28, 16) // the main floor
    .rect(10, 12, 17, 14, ".").rect(10, 12, 17, 12, "%") // the snake's pit under a glass lid
    .rect(9, 13, 9, 14, "%") // glass between the pit and the window room
    .rect(6, 12, 8, 14, ".").rect(6, 13, 6, 14).rect(7, 14, 7, 14) // the window room with its steps
    .rect(22, 1, 22, 8); // wall above the gate
  return {
    level: {
      id: "4-2", name: "Glass Cage", grid: g,
      spawns: { small: [3, 11], big: [15, 11] }, exit: { x: 24, y: 10, w: 4, h: 2 },
      stars: [{ x: 2, y: 8 }, { x: 13, y: 10 }, { x: 8, y: 12 }],
      doors: [{ id: "g", x: 22, y: 9, h: 3 }],
      buttons: [{ x: 10, y: 14, links: ["g"] }],
      snakes: [{ x: 16, y: 14, face: -1 }],
      hint: "Snakes see through glass, and they're heavy enough for a plate.",
      hints: ["The snake only sees you when you're down on its floor.", "Toto goes down to the window. The snake comes to the glass and sits on the plate. Then Toto climbs back up."],
      intro: "Look, don't touch.", first: 0,
    },
    bot: [
      [{ go: 2 }, { jump: 0 }, { wait: 4 }, { go: 8 }, { until: (w) => w.s.pressed[0] }, { wait: 20 }, { jumpTo: 7 }, { wait: 4 }, { jumpTo: 6 }, { wait: 4 }, { jumpTo: 4 }, { wait: 4 },
        { signal: "t-up" }, { goPx: 186, tol: 1 }, { jumpTo: 10 }, { wait: 4 }, { until: doorOpen(0) }, { go: 25 }, { go: 25 }],
      [{ go: 12 }, { after: "t-up" }, { until: doorOpen(0) }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 4-3 The Bait ============================
// The watchman guards the treasure and the snake lies in front of him. Toto drops in behind them
// both onto the block; the snake rushes past the watchman (who faints) and gets stuck at the block,
// right on the trapdoor that Milo opens from upstairs.
const TheBait: Source = (() => {
  const g = new Grid();
  g.rect(1, 9, 28, 9) // upper floor
    .rect(16, 9, 16, 9, ".") // Toto's hole
    .rect(7, 9, 8, 9, ".") // the way down, right in the watchman's light
    .rect(16, 14, 17, 14) // the block
    .rect(14, 15, 15, 16, "."); // the pit under the trapdoor
  return {
    level: {
      id: "4-3", name: "The Bait", grid: g,
      spawns: { small: [20, 8], big: [22, 8] }, exit: { x: 2, y: 13, w: 4, h: 2 },
      stars: [{ x: 12, y: 6 }, { x: 27, y: 6 }, { x: 12, y: 12 }],
      doors: [{ id: "h", x: 14, y: 15, h: 1, w: 2 }],
      buttons: [{ x: 24, y: 8, links: ["h"] }],
      guards: [{ x: 10, y: 14, face: -1 }],
      snakes: [{ x: 6, y: 14, face: 1 }],
      hint: "A snake that touches a watchman scares him stiff.",
      hints: ["The snake only comes for you if it can see you.", "Toto drops through his hole onto the block. The snake rushes past the watchman to him. Milo opens the trapdoor."],
      intro: "Here, snakey snakey.", first: 0,
    },
    bot: [
      [{ go: 27 }, { jump: 0 }, { wait: 4 }, { go: 16 }, { until: (w) => w.s.chars[0].grounded && w.s.chars[0].y > 10 * TILE },
        { until: (w) => guardOut(0)(w) && w.s.snakes[0].x + 30 >= 16 * TILE - 2 }, { signal: "s-ready" }, { until: snakeOut(0) }, { after: "m-down" }, { until: doorShut(0) },
        { go: 12 }, { jump: 0 }, { wait: 4 }, { go: 3 }, { go: 3 }],
      [{ go: 12 }, { jump: 0 }, { wait: 4 }, { after: "s-ready" }, { go: 24 }, { until: snakeOut(0) }, { goPx: 7 * TILE + 32 }, { signal: "m-down" },
        { until: (w) => w.s.chars[1].grounded && w.s.chars[1].y > 10 * TILE }, { go: 4 }],
    ],
    minStars: 3,
  };
})();

// ============================ 4-4 Stone Cold ============================
// A kick does nothing to a snake, but a kicked stone does. Toto fetches the stone from the high
// shelf; the snake comes for Milo and stops at the stone; Milo kicks.
const StoneCold: Source = (() => {
  const g = new Grid();
  g.rect(9, 11, 13, 11) // the high shelf
    .rect(21, 13, 23, 13, "=") // ledge by the treasure
    .rect(24, 14, 28, 14); // the treasure's step (stops a sliding stone)
  return {
    level: {
      id: "4-4", name: "Stone Cold", grid: g,
      spawns: { small: [2, 14], big: [4, 14] }, exit: { x: 24, y: 12, w: 4, h: 2 },
      stars: [{ x: 9, y: 8 }, { x: 4, y: 12 }, { x: 21, y: 10 }],
      boxes: [{ x: 11, y: 10 }],
      snakes: [{ x: 21, y: 14, face: -1 }],
      hint: "Kicking a snake does nothing. Kicking a stone at one does.",
      hints: ["Toto can reach the shelf from Milo's head.", "Toto pushes the stone off the shelf. Milo waits behind it until the snake comes up to it, then kicks."],
      intro: "Cold as stone.", first: 1,
    },
    bot: [
      [{ go: 6 }, { after: "m8" }, { jumpTo: 8 }, { wait: 6 }, { jumpTo: 10 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { goPx: 14 * TILE - 6, tol: 1 },
        { until: (w) => w.s.boxes[0].y > 12 * TILE && boxRests(0)(w) }, { signal: "dropped" }, { until: snakeOut(0) }, { go: 15 },
        { until: (w) => w.s.chars[0].grounded && w.s.chars[0].y > 12 * TILE }, { go: 19 }, { jumpTo: 21 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { go: 25 }, { go: 25 }],
      [{ go: 4 }, { jump: 0 }, { wait: 4 }, { go: 8 }, { signal: "m8" }, { after: "dropped" }, { goPx: 14 * TILE + 4 - 20, tol: 1 }, { face: 1 },
        { until: (w) => { const b = w.s.boxes[0], n = w.s.snakes[0]; return n.x - (b.x + b.w) <= 24; } }, { wait: 10 }, { kick: true }, { until: snakeOut(0) }, { until: (w) => w.s.chars[0].x > 24 * TILE }, { goPx: 24 * TILE - 22, tol: 2 }, { jumpTo: 25 }, { wait: 4 }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 4-5 The Lost Treasure ============================
// Everything at once. The stone knocks out the watchman under the trapdoor; then the caged snake
// has to see Toto to sit on the treasure gate's plate, and nobody may push the stone into its view.
const LostTreasure: Source = (() => {
  const g = new Grid();
  g.rect(1, 9, 28, 9) // upper floor
    .rect(11, 9, 13, 9, ".") // trapdoor hole over the watchman
    .rect(16, 9, 17, 9, ".") // the way down, in the watchman's light
    .rect(9, 10, 9, 14, "%") // the snake's glass cage
    .rect(24, 10, 24, 11); // wall above the treasure gate
  return {
    level: {
      id: "4-5", name: "The Lost Treasure", grid: g,
      spawns: { small: [2, 8], big: [5, 8] }, exit: { x: 25, y: 13, w: 4, h: 2 },
      stars: [{ x: 4, y: 6 }, { x: 14, y: 6 }, { x: 10, y: 12 }],
      boxes: [{ x: 7, y: 7, big: true }],
      doors: [{ id: "h", x: 11, y: 9, h: 1, w: 3 }, { id: "g", x: 24, y: 12, h: 3 }],
      buttons: [{ x: 1, y: 8, links: ["h"] }, { x: 8, y: 14, links: ["g"] }],
      guards: [{ x: 12, y: 14, face: 1 }],
      snakes: [{ x: 3, y: 14, face: 1 }],
      hint: "Stones block a snake's view, just like walls.",
      hints: ["First the watchman, then the snake.", "Drop the stone on the watchman. Down in the yard, Toto hops over the stone so the snake sees him and sits on the plate. Don't push the stone into the cage!"],
      intro: "The treasure is close.", first: 1,
    },
    bot: [
      [{ after: "on-hatch" }, { go: 1 }, { until: guardOut(0) }, { until: (w) => w.s.boxes[0].y > 12 * TILE && boxRests(0)(w) }, { signal: "ko" }, { go: 3 }, { after: "m-past" },
        { go: 14 }, { jump: 0 }, { wait: 4 }, { go: 16 }, { until: (w) => w.s.chars[0].grounded && w.s.chars[0].y > 12 * TILE }, { go: 15 }, { jumpTo: 12 }, { wait: 4 }, { jumpTo: 10 }, { wait: 4 },
        { until: doorOpen(1) }, { wait: 10 }, { jumpTo: 12 }, { wait: 4 }, { go: 15 }, { go: 26 }, { go: 26 }],
      [{ go: 4 }, { jump: 0 }, { wait: 4 }, { goPx: 11 * TILE + 8 - 20, tol: 1 }, { signal: "on-hatch" }, { after: "ko" }, { until: doorShut(0) }, { go: 15 }, { signal: "m-past" }, { go: 17 },
        { until: (w) => w.s.chars[1].grounded && w.s.chars[1].y > 12 * TILE }, { until: doorOpen(1) }, { go: 27 }],
    ],
    minStars: 3,
  };
})();

export const ch4: Source[] = [SnakePit, GlassCage, TheBait, StoneCold, LostTreasure];
