// Chapter 3 · Outer Temple Ruins: watchmen. A watchman's lantern catches anyone in its light, but
// Milo knocks him out from behind; gates and walls hide you; an alarm watchman runs for his bell;
// a flying or falling stone knocks him out too.
import { fromMap, type Source, doorOpen, boxRests, guardOut, onFloor } from "../kit";
import { TILE } from "../../src/sim/types";

const down = (who: 0 | 1, row: number) => (w: import("../../src/sim/world").World) => w.s.chars[who].grounded && w.s.chars[who].y > row * TILE;

// ============================ 3-1 Lantern ============================
// The watchman on Milo's floor turns around every few seconds. Wait for his back, then Milo runs up
// and knocks him out. Toto, upstairs, holds the treasure gate and comes down the back way.
const Lantern: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#............................#",
    "#.........*..................#",
    "#.t.................p........#",
    "#########################.####",
    "#.....................#......#",
    "#..............*......#......#",
    "#.m.........g.........#......#",
    "###################..######.##",
    "#......................A.....#",
    "#......................AXXXX.#",
    "#.....*................AXXXX.#",
    "##############################",
    "##############################",
  ], { links: { p: ["A"] }, guards: { 0: { face: -1, turn: 3.5 } } });
  return {
    level: {
      id: "3-1", name: "Lantern", grid: m.grid, ...m.def,
      hint: "Never step into the lantern light. Milo's kick works only from behind.",
      hints: ["The watchman turns around every few seconds.", "As soon as he turns his back, Milo runs up behind him and kicks. Toto holds the gate from upstairs."],
      intro: "Watch his back.", first: 1,
    },
    bot: [
      [{ go: 10 }, { jump: 0 }, { wait: 4 }, { go: 20 }, { signal: "g" }, { until: (w) => w.s.chars[1].x > 24 * TILE }, { go: 25 }, { until: onFloor(0, 10) },
        { go: 27 }, { until: onFloor(0, 14) }],
      [{ until: (w) => w.s.guards[0].face === 1 && w.s.guards[0].t < 5 }, { chase: 0 }, { go: 15 }, { goPx: 20 * TILE }, { until: onFloor(1, 14) }, { go: 6 },
        { after: "g" }, { until: doorOpen(0) }, { go: 25 }],
    ],
    minStars: 3,
  };
})();

// ============================ 3-2 Behind the Gate ============================
// A closed gate hides Milo from the walking watchman. Toto, upstairs, opens it at the right
// moment, when the watchman walks away, so Milo can catch him from behind.
const BehindTheGate: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#............................#",
    "#...*........................#",
    "#.t.....p....................#",
    "####################.#########",
    "#..*..A......................#",
    "#.....A......................#",
    "#.m...A.....g................#",
    "#######################..#####",
    "#.....k......................#",
    "#.....k..............XXXX....#",
    "#..*..k..............XXXX....#",
    "##############################",
    "##############################",
  ], { links: { p: ["A"] }, guards: { 0: { x2: 22, face: -1, wait: 1 } } });
  return {
    level: {
      id: "3-2", name: "Behind the Gate", grid: m.grid, ...m.def,
      hint: "Gates and walls hide you from the lantern. Glass doesn't.",
      hints: ["Open Milo's gate only while the watchman walks away from it.", "Toto waits by the plate until the watchman is walking right, then steps on. Milo runs after him and kicks."],
      intro: "Wait for it…", first: 0,
    },
    bot: [
      [{ go: 4 }, { jump: 0 }, { wait: 4 }, { go: 7 }, { until: (w) => w.s.guards[0].face === 1 && w.s.guards[0].x > 15 * TILE }, { go: 8 }, { signal: "open" },
        { until: guardOut(0) }, { until: (w) => w.s.chars[1].x > 9 * TILE }, { go: 20 }, { until: onFloor(0, 10) }, { go: 23 }, { until: onFloor(0, 14) },
        { after: "m-in" }, { go: 22 }],
      [{ go: 3 }, { jump: 0 }, { wait: 4 }, { go: 5 }, { after: "open" }, { until: doorOpen(0) }, { chase: 0 }, { goPx: 24 * TILE }, { until: onFloor(1, 14) },
        { goPx: 7 * TILE + 24 }, { face: -1 }, { kick: true }, { wait: 10 }, { go: 3 }, { go: 22 }, { signal: "m-in" }],
    ],
    minStars: 3,
  };
})();

// ============================ 3-3 The Bell ============================
// This watchman doesn't catch you himself: he runs for his alarm bell. Toto shuts the gate in his
// way from upstairs, Milo lets himself be seen and knocks him out at the gate. Then Toto opens it.
const TheBell: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#............................#",
    "#..........*.................#",
    "#lt..........................#",
    "##########################.###",
    "#...................A........#",
    "#...................A...*....#",
    "#.m..........g......A..b.....#",
    "########################..####",
    "#............................#",
    "#......................XXXX..#",
    "#.....*................XXXX..#",
    "##############################",
    "##############################",
  ], { links: { l: ["A"] }, inv: ["A"], guards: { 0: { face: -1 } } });
  return {
    level: {
      id: "3-3", name: "The Bell", grid: m.grid, ...m.def,
      hint: "If this watchman sees you, he runs to ring his bell. Don't let him get there.",
      hints: ["The lever upstairs shuts the gate between the watchman and his bell.", "Toto shuts the gate with the lever. Milo lets himself be seen, then knocks the watchman out at the gate. Toto flips the lever back."],
      intro: "Ring-a-ding? Not today.", first: 0,
    },
    bot: [
      [{ go: 11 }, { jump: 0 }, { wait: 4 }, { go: 1 }, { signal: "shut" }, { until: guardOut(0) }, { go: 3 }, { go: 1 }, { until: doorOpen(0) },
        { go: 26 }, { until: onFloor(0, 10) }, { after: "m-gem" }, { go: 25 }, { until: onFloor(0, 14) }, { go: 25 }],
      [{ after: "shut" }, { until: (w) => w.s.doors[0].open === 0 }, { go: 7 }, { until: (w) => w.s.guards[0].mode === "run" }, { chase: 0 },
        { until: doorOpen(0) }, { go: 24 }, { goPx: 25 * TILE }, { until: onFloor(1, 14) }, { go: 6 }, { signal: "m-gem" }, { go: 24 }],
    ],
    minStars: 3,
  };
})();

// ============================ 3-4 Stone Shot ============================
// The watchman below guards the only way down. A kicked stone flies a long way off the ledge:
// Toto pushes the stone down to Milo's floor, and Milo shoots it at the watchman.
const StoneShot: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#................#############",
    "#..............*.#############",
    "#..t...o.........#############",
    "###########.##################",
    "#............................#",
    "#............................#",
    "#.m..........................#",
    "#############................#",
    "#.....................*......#",
    "#.....................==.XXXX#",
    "#...*.............g......XXXX#",
    "##############################",
    "##############################",
  ], { guards: { 0: { face: -1 } } });
  return {
    level: {
      id: "3-4", name: "Stone Shot", grid: m.grid, ...m.def,
      hint: "A kicked stone keeps flying when it leaves a ledge.",
      hints: ["The stone upstairs is the only thing that can reach the watchman.", "Toto pushes the stone down the hole to Milo. Milo kicks it off the ledge at the watchman."],
      intro: "One shot.", first: 1,
    },
    bot: [
      [{ goPx: 7 * TILE - 10, tol: 1 }, { goPx: 11 * TILE - 10, tol: 1 }, { until: (w) => w.s.boxes[0].y === 10 * TILE && boxRests(0)(w) }, { signal: "dropped" },
        { jumpTo: 13 }, { wait: 4 }, { go: 15 }, { jump: 0 }, { wait: 4 }, { until: guardOut(0) }, { go: 11 }, { until: onFloor(0, 10) }, { go: 14 }, { until: onFloor(0, 14) },
        { go: 4 }, { go: 21 }, { jumpTo: 22 }, { wait: 4 }, { go: 26 }],
      [{ after: "dropped" }, { goPx: 11 * TILE - 20, tol: 1 }, { face: 1 }, { kick: true }, { until: guardOut(0) }, { go: 14 }, { until: onFloor(1, 14) }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 3-5 Look Out Below ============================
// The watchman stands right under the trapdoor and watches the yard. Whoever drops in is seen at
// once, but a big stone is not: Milo pushes it onto the trapdoor and Toto opens it from upstairs.
const LookOutBelow: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#............................#",
    "#.........*..................#",
    "#..t..p......................#",
    "##########################.###",
    "#..........................*.#",
    "#..................OO........#",
    "#..................OO...m....#",
    "##############AAA#############",
    "#............................#",
    "#XXXX........................#",
    "#XXXX....q...............*...#",
    "##############g..#############",
    "##############################",
  ], { links: { p: ["A"], q: ["A"] }, hatches: ["A"], guards: { 0: { face: 1 } } });
  return {
    level: {
      id: "3-5", name: "Look Out Below", grid: m.grid, ...m.def,
      hint: "Whatever falls on a watchman's head knocks him out.",
      hints: ["Dropping through the trapdoor lands you right in front of him.", "Milo pushes the big stone onto the trapdoor, then Toto steps on the plate upstairs."],
      intro: "Look out below!", first: 1,
    },
    bot: [
      [{ go: 10 }, { jump: 0 }, { wait: 4 }, { go: 5 }, { after: "on-hatch" }, { go: 6 }, { until: guardOut(0) }, { until: (w) => w.s.boxes[0].grounded && w.s.boxes[0].y > 12 * TILE },
        { signal: "ko" }, { until: down(1, 11) }, { go: 4 }, { after: "m-plate" }, { go: 26 }, { until: onFloor(0, 10) }, { go: 15 }, { until: down(0, 11) },
        { go: 18 }, { go: 25 }, { go: 18 }, { jumpTo: 13 }, { wait: 4 }, { go: 2 }],
      [{ go: 27 }, { jump: 0 }, { wait: 4 }, { goPx: 548, tol: 1 }, { signal: "on-hatch" }, { after: "ko" }, { goPx: 15 * TILE + 16 },
        { until: down(1, 11) }, { go: 9 }, { signal: "m-plate" }, { until: (w) => w.s.chars[0].x < 12 * TILE && down(0, 11)(w) }, { go: 3 }],
    ],
    minStars: 3,
  };
})();

export const ch3: Source[] = [Lantern, BehindTheGate, TheBell, StoneShot, LookOutBelow];
