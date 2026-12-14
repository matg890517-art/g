// Chapter 3 · Outer Temple Ruins: watchmen. A watchman's lantern catches anyone in its light, but
// Milo knocks him out from behind; gates and walls hide you; an alarm watchman runs for his bell;
// a flying or falling stone knocks him out too.
import { Grid, type Source, doorOpen, boxRests, star, guardOut } from "../kit";
import { TILE } from "../../src/sim/types";

// ============================ 3-1 Lantern ============================
// The watchman turns around every few seconds. Wait for his back, then Milo runs up and knocks
// him out. Toto, up on the walkway, holds the treasure gate.
const Lantern: Source = (() => {
  const g = new Grid();
  g.rect(1, 9, 24, 9) // Toto's walkway
    .rect(23, 10, 23, 11) // wall above the treasure gate
    .rect(5, 12, 6, 12, "="); // ledge
  return {
    level: {
      id: "3-1", name: "Lantern", grid: g,
      spawns: { small: [3, 8], big: [3, 14] }, exit: { x: 25, y: 13, w: 4, h: 2 },
      stars: [{ x: 8, y: 6 }, { x: 18, y: 12 }, { x: 24, y: 5 }],
      doors: [{ id: "g", x: 23, y: 12, h: 3 }],
      buttons: [{ x: 21, y: 8, links: ["g"] }],
      guards: [{ x: 14, y: 14, face: -1, turn: 3.5 }],
      hint: "Never step into the lantern light. Milo's kick works only from behind.",
      hints: ["The watchman turns around every few seconds.", "As soon as he turns his back, Milo runs up behind him and kicks. Toto holds the gate from the walkway."],
      intro: "Watch his back.", first: 1,
    },
    bot: [
      [{ go: 8 }, { jump: 0 }, { wait: 4 }, { go: 21 }, { signal: "g" }, { until: (w) => w.s.chars[1].x > 24 * TILE }, { go: 24 }, { jump: 0 }, { wait: 4 }, { go: 26 }, { go: 26 }],
      [{ until: (w) => w.s.guards[0].face === 1 && w.s.guards[0].t < 5 }, { chase: 0 }, { go: 18 }, { jump: 0 }, { wait: 4 }, { after: "g" }, { until: doorOpen(0) }, { go: 27 }],
    ],
    minStars: 3,
  };
})();

// ============================ 3-2 Behind the Gate ============================
// A closed gate hides Milo from the walking watchman. Toto opens it at the right moment, when the
// watchman walks away, so Milo can catch him from behind.
const BehindTheGate: Source = (() => {
  const g = new Grid();
  g.rect(1, 9, 25, 9) // walkway
    .rect(10, 10, 10, 11) // wall above Milo's gate
    .rect(2, 12, 3, 12, "="); // ledge in Milo's room
  return {
    level: {
      id: "3-2", name: "Behind the Gate", grid: g,
      spawns: { small: [3, 8], big: [5, 14] }, exit: { x: 25, y: 13, w: 4, h: 2 },
      stars: [{ x: 5, y: 6 }, { x: 20, y: 12 }, { x: 24, y: 5 }],
      doors: [{ id: "d", x: 10, y: 12, h: 3 }],
      buttons: [{ x: 8, y: 8, links: ["d"] }],
      guards: [{ x: 12, y: 14, x2: 22, face: -1, wait: 1 }],
      hint: "Gates and walls hide you from the lantern. Glass doesn't.",
      hints: ["Open Milo's gate only while the watchman walks away from it.", "Toto waits by the plate until the watchman is walking right, then steps on. Milo runs after him and kicks."],
      intro: "Wait for it…", first: 0,
    },
    bot: [
      [{ go: 5 }, { jump: 0 }, { wait: 4 }, { go: 7 }, { until: (w) => w.s.guards[0].face === 1 && w.s.guards[0].x > 15 * TILE }, { go: 8 }, { signal: "open" },
        { until: guardOut(0) }, { until: (w) => w.s.chars[1].x > 11 * TILE }, { go: 24 }, { jump: 0 }, { wait: 4 }, { after: "m-in" }, { go: 27 }, { go: 27 }],
      [{ go: 8 }, { after: "open" }, { until: doorOpen(0) }, { chase: 0 }, { go: 20 }, { jump: 0 }, { wait: 4 }, { go: 26 }, { signal: "m-in" }],
    ],
    minStars: 3,
  };
})();

// ============================ 3-3 The Bell ============================
// This watchman doesn't catch you himself: he runs for his alarm bell. Shut the gate in his way
// first, let him see Milo, and knock him out while he rattles the gate. Then open it again.
const TheBell: Source = (() => {
  const g = new Grid();
  g.rect(1, 11, 28, 11) // upper floor: Toto's
    .rect(27, 11, 27, 11, ".") // Toto's way down, over the treasure
    .rect(9, 8, 10, 8, "=").rect(18, 8, 19, 8, "="); // ledges upstairs
  return {
    level: {
      id: "3-3", name: "The Bell", grid: g,
      spawns: { small: [3, 10], big: [3, 14] }, exit: { x: 24, y: 13, w: 4, h: 2 },
      stars: [{ x: 9, y: 7 }, { x: 17, y: 12 }, { x: 22, y: 8 }],
      doors: [{ id: "g", x: 20, y: 12, h: 3, inv: true }],
      switches: [{ x: 6, y: 10, links: ["g"] }],
      guards: [{ x: 13, y: 14, face: -1, bell: 23 }],
      hint: "If this watchman sees you, he runs to ring his bell. Don't let him get there.",
      hints: ["The lever shuts the gate between the watchman and his bell.", "Toto shuts the gate with the lever. Milo lets himself be seen, then knocks the watchman out at the gate. Toto flips the lever back."],
      intro: "Ring-a-ding? Not today.", first: 0,
    },
    bot: [
      [{ go: 6 }, { signal: "shut" }, { until: guardOut(0) }, { go: 8 }, { go: 6 }, { until: doorOpen(0) }, { go: 8 }, { jumpTo: 9 }, { wait: 4 }, { jump: 0 }, { wait: 4 },
        { go: 22 }, { jump: 0 }, { wait: 4 }, { after: "m-in" }, { go: 27 }, { go: 27 }],
      [{ after: "shut" }, { until: (w) => w.s.doors[0].open === 0 }, { go: 7 }, { until: (w) => w.s.guards[0].mode === "run" }, { chase: 0 }, { go: 17 }, { jump: 0 }, { wait: 4 },
        { until: doorOpen(0) }, { go: 25 }, { signal: "m-in" }],
    ],
    minStars: 3,
  };
})();

// ============================ 3-4 Stone Shot ============================
// The watchman guards the only way down. From up on the ledge, a kicked stone flies a long way:
// Toto fetches it from the high shelf, Milo shoots.
const StoneShot: Source = (() => {
  const g = new Grid();
  g.rect(1, 11, 9, 11) // the ledge
    .rect(1, 8, 7, 8) // the high shelf
    .rect(13, 9, 15, 9, "=").rect(20, 11, 21, 11, "="); // ledges over the yard
  return {
    level: {
      id: "3-4", name: "Stone Shot", grid: g,
      spawns: { small: [4, 10], big: [8, 10] }, exit: { x: 24, y: 13, w: 4, h: 2 },
      stars: [{ x: 2, y: 5 }, { x: 5, y: 13 }, { x: 20, y: 10 }],
      boxes: [{ x: 3, y: 7 }],
      guards: [{ x: 15, y: 14, face: -1 }],
      hint: "A kicked stone keeps flying when it leaves a ledge.",
      hints: ["The stone on the high shelf is the only thing that can reach the watchman.", "Toto climbs onto the shelf from Milo's head and pushes the stone down. Milo kicks it off the ledge at the watchman."],
      intro: "One shot.", first: 1,
    },
    bot: [
      [{ go: 8 }, { after: "m8" }, { jumpTo: 9 }, { wait: 6 }, { jumpTo: 6 }, { wait: 4 }, { go: 5 }, { jumpTo: 2 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { signal: "t-up" }, { after: "m-under" },
        { goPx: 8 * TILE + 10, tol: 1 }, { until: (w) => w.s.boxes[0].y === 10 * TILE && boxRests(0)(w) }, { signal: "dropped" }, { go: 6 },
        { until: guardOut(0) }, { go: 12 }, { go: 21 }, { after: "m20" }, { jumpTo: 20 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 25 }],
      [{ go: 9 }, { signal: "m8" }, { after: "t-up" }, { go: 4 }, { signal: "m-under" }, { after: "dropped" }, { goPx: 8 * TILE - 20, tol: 1 }, { face: 1 }, { kick: true },
        { until: guardOut(0) }, { go: 11 }, { go: 2 }, { go: 20 }, { signal: "m20" }, { until: star(2) }, { wait: 20 }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 3-5 Look Out Below ============================
// The watchman stands right under the trapdoor and watches the whole yard. Whoever drops in is
// seen at once, but a big stone is not: Milo pushes it onto the trapdoor and Toto opens it.
const LookOutBelow: Source = (() => {
  const g = new Grid();
  g.rect(1, 9, 28, 9) // upper floor
    .rect(14, 9, 16, 9, "."); // trapdoor hole
  return {
    level: {
      id: "3-5", name: "Look Out Below", grid: g,
      spawns: { small: [3, 8], big: [24, 8] }, exit: { x: 1, y: 13, w: 4, h: 2 },
      stars: [{ x: 10, y: 6 }, { x: 27, y: 6 }, { x: 25, y: 12 }],
      boxes: [{ x: 19, y: 7, big: true }],
      doors: [{ id: "h", x: 14, y: 9, h: 1, w: 3 }],
      buttons: [{ x: 6, y: 8, links: ["h"] }, { x: 9, y: 14, links: ["h"] }],
      guards: [{ x: 15, y: 14, face: 1 }],
      hint: "Whatever falls on a watchman's head knocks him out.",
      hints: ["Dropping through the trapdoor lands you right in front of him.", "Milo pushes the big stone onto the trapdoor, then Toto steps on the plate."],
      intro: "Look out below!", first: 1,
    },
    bot: [
      [{ go: 10 }, { jump: 0 }, { wait: 4 }, { go: 5 }, { after: "on-hatch" }, { go: 6 }, { until: guardOut(0) }, { until: (w) => w.s.boxes[0].grounded && w.s.boxes[0].y > 12 * TILE },
        { signal: "ko" }, { after: "m-plate" }, { go: 13 }, { go: 15 }, { until: (w) => w.s.chars[0].grounded && w.s.chars[0].y > 10 * TILE }, { go: 22 }, { jumpTo: 24 }, { wait: 4 },
        { go: 25 }, { jump: 0 }, { wait: 4 }, { go: 18 }, { jumpTo: 15 }, { wait: 4 }, { go: 2 }, { go: 2 }],
      [{ go: 27 }, { jump: 0 }, { wait: 4 }, { goPx: 15 * TILE + 64 + 8, tol: 1 }, { signal: "on-hatch" }, { after: "ko" }, { go: 15 },
        { until: (w) => w.s.chars[1].grounded && w.s.chars[1].y > 10 * TILE }, { go: 9 }, { signal: "m-plate" },
        { until: (w) => w.s.chars[0].y > 10 * TILE && w.s.chars[0].grounded && w.s.chars[0].x < 12 * TILE }, { go: 3 }],
    ],
    minStars: 3,
  };
})();

export const ch3: Source[] = [Lantern, BehindTheGate, TheBell, StoneShot, LookOutBelow];
