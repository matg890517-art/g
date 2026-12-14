// Chapter 4 · Lost Treasure Sanctum: snakes. A snake chases whoever it can see on its own floor and
// bites. Toto can jump over one, Milo can't. Snakes fall through trapdoors, weigh down plates,
// scare watchmen stiff and are knocked out by a stone, but kicking one does nothing.
import { fromMap, type Source, doorOpen, doorShut, boxRests, guardOut, snakeOut, snakeIn, onFloor } from "../kit";
import { TILE } from "../../src/sim/types";

type W = import("../../src/sim/world").World;
const down = (who: 0 | 1, row: number) => (w: W) => w.s.chars[who].grounded && w.s.chars[who].y > row * TILE;
const snakeDown = (i: number, row: number) => (w: W) => w.s.snakes[i].y > row * TILE;

// ============================ 4-1 Snake Pit ============================
// The snake guards the treasure. Toto shows himself to it and runs back up out of its sight; it
// stops on the trapdoor, and Milo, upstairs on the heavy plate, drops it into the pit.
const SnakePit: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#............................#",
    "#...........*................#",
    "#t....P.m....................#",
    "###.#####################..###",
    "#*.......................XXXX#",
    "#.===...........*........XXXX#",
    "#......................s.XXXX#",
    "##############AAAA############",
    "##############....############",
    "##############....############",
    "##############....############",
    "##############################",
    "##############################",
  ], { links: { P: ["A"] }, hatches: ["A"], snakes: { 0: { face: -1 } } });
  return {
    level: {
      id: "4-1", name: "Snake Pit", grid: m.grid, ...m.def,
      hint: "A snake chases anyone it can see on its own floor.",
      hints: ["Snakes fall through trapdoors like everyone else.", "Toto shows himself to the snake, then climbs back out of its sight. Milo opens the trapdoor when the snake is on it."],
      intro: "Hiss…", first: 0,
    },
    tries: [0, -16, 16, -32, 32, -48, 48, -64, 64],
    bot: (k) => [
      [{ go: 3 }, { until: down(0, 7) }, { go: 6 }, { until: onFloor(0, 10) }, { go: 1 }, { jump: 0 }, { wait: 4 }, { goPx: 12 * TILE + k },
        { until: (w) => w.s.snakes[0].mode === "chase" }, { go: 3 }, { jump: 0 }, { wait: 4 }, { signal: "hid" }, { until: snakeDown(0, 11) },
        { after: "closed" }, { go: 6 }, { until: onFloor(0, 10) }, { go: 16 }, { jump: 0 }, { wait: 4 }, { go: 27 }],
      [{ after: "hid" }, { until: (w) => w.s.snakes[0].mode === "rest" }, { go: 6 }, { until: snakeDown(0, 11) }, { go: 10 }, { until: doorShut(0) }, { signal: "closed" },
        { goPx: 26 * TILE }, { until: onFloor(1, 10) }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 4-2 Glass Cage ============================
// The gate's plate is in the snake's cage. Let the snake see you through the glass: it comes for
// you, stops against the glass, right on the plate. Then climb out of its sight.
const GlassCage: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#............................#",
    "#......*.....................#",
    "#..m.........................#",
    "##########..##################",
    "#...*k...............A.......#",
    "#....k...............A.XXXX..#",
    "#....k.......t.......A.XXXX..#",
    "##.###########################",
    "#........%........############",
    "#.==.....%........############",
    "#....*...%p.....s.############",
    "##############################",
    "##############################",
  ], { links: { p: ["A"] }, snakes: { 0: { face: -1 } } });
  return {
    level: {
      id: "4-2", name: "Glass Cage", grid: m.grid, ...m.def,
      hint: "Snakes see through glass, and they're heavy enough for a plate.",
      hints: ["The snake only sees you when you're down on its floor.", "Milo breaks the wall. Toto goes down to the window, the snake comes to the glass and sits on the plate, then Toto climbs back up."],
      intro: "Look, don't touch.", first: 0,
    },
    bot: [
      [{ after: "kicked" }, { go: 2 }, { until: down(0, 11) }, { go: 5 }, { until: (w) => w.s.pressed[0] }, { wait: 30 }, { go: 2 }, { jump: 0 }, { wait: 4 },
        { goPx: 2 * TILE + 16 }, { jumpTo: 3, late: 8 }, { until: onFloor(0, 10) }, { go: 4 }, { jump: 0 }, { wait: 4 }, { until: doorOpen(0) }, { go: 24 }],
      [{ go: 7 }, { goPx: 11 * TILE }, { until: onFloor(1, 10) }, { goPx: 6 * TILE + 24 }, { face: -1 }, { kick: true }, { wait: 10 }, { signal: "kicked" },
        { go: 12 }, { until: doorOpen(0) }, { go: 25 }],
    ],
    minStars: 3,
  };
})();

// ============================ 4-3 The Bait ============================
// The watchman guards the treasure and the snake lies in front of him. Toto drops in behind them
// both onto the block; the snake rushes past the watchman (who faints) and stops at the block,
// right on the trapdoor that Milo opens from upstairs.
const TheBait: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#............................#",
    "#...........*................#",
    "#.........t...........m.p....#",
    "#######..#######.#############",
    "#.*..........................#",
    "#XXXX........................#",
    "#XXXX.s...g.....##.......*...#",
    "##############AA##############",
    "##############..##############",
    "##############..##############",
    "##############..##############",
    "##############################",
    "##############################",
  ], { links: { p: ["A"] }, hatches: ["A"], guards: { 0: { face: -1 } }, snakes: { 0: { face: 1 } } });
  return {
    level: {
      id: "4-3", name: "The Bait", grid: m.grid, ...m.def,
      hint: "A snake that touches a watchman scares him stiff.",
      hints: ["The snake only comes for you if it can see you.", "Toto drops through his hole onto the block. The snake rushes past the watchman to him. Milo opens the trapdoor."],
      intro: "Here, snakey snakey.", first: 0,
    },
    bot: [
      [{ go: 12 }, { jump: 0 }, { wait: 4 }, { go: 16 }, { until: down(0, 7) }, { until: snakeDown(0, 11) }, { until: guardOut(0) }, { after: "closed" },
        { go: 25 }, { go: 18 }, { jumpTo: 15 }, { wait: 4 }, { go: 3 }],
      [{ until: (w) => snakeIn(0, 14 * TILE + 15, 16 * TILE - 14)(w) && w.s.snakes[0].vx === 0 }, { go: 24 }, { until: snakeDown(0, 11) }, { go: 21 },
        { until: doorShut(0) }, { signal: "closed" }, { until: guardOut(0) }, { goPx: 8 * TILE }, { until: onFloor(1, 10) }, { go: 2 }, { jump: 0 }, { wait: 4 }, { go: 3 }],
    ],
    minStars: 3,
  };
})();

// ============================ 4-4 Stone Cold ============================
// A kick does nothing to a snake, but a kicked stone does. Toto pushes the stone down to Milo;
// the snake comes for Milo and stops at the stone; Milo kicks.
const StoneCold: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#..............###############",
    "#..*...........###############",
    "#....t..o......###############",
    "##########.###################",
    "#*.......................XXXX#",
    "#.....................*..XXXX#",
    "#...m...............s....#####",
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "##############################",
  ], { snakes: { 0: { face: -1 } } });
  return {
    level: {
      id: "4-4", name: "Stone Cold", grid: m.grid, ...m.def,
      hint: "Kicking a snake does nothing. Kicking a stone at one does.",
      hints: ["Toto can push the stone down the hole to Milo.", "Milo waits behind the stone until the snake comes up to it, then kicks."],
      intro: "Cold as stone.", first: 1,
    },
    bot: [
      [{ go: 3 }, { jump: 0 }, { wait: 4 }, { goPx: 10 * TILE - 10, tol: 1 }, { until: (w) => w.s.boxes[0].y === 10 * TILE && boxRests(0)(w) }, { signal: "dropped" },
        { until: snakeOut(0) }, { go: 10 }, { until: down(0, 7) }, { go: 24 }, { jumpTo: 26 }, { wait: 4 }, { go: 27 }],
      [{ go: 1 }, { jump: 0 }, { wait: 4 }, { after: "dropped" }, { goPx: 10 * TILE - 20, tol: 1 }, { face: 1 },
        { until: (w) => w.s.snakes[0].mode === "rest" && w.s.snakes[0].x < 13 * TILE }, { kick: true }, { until: snakeOut(0) }, { go: 22 }, { go: 24 }, { jumpTo: 26 }, { wait: 4 }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 4-5 The Lost Treasure ============================
// Everything at once. The stone knocks out the watchman under the trapdoor; then the caged snake
// has to see Toto to sit on the treasure gate's plate, and the fallen stone hides everyone on its
// right. Only Toto can hop over it.
const LostTreasure: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "#............................#",
    "#.......*........OO..........#",
    "#q.t.............OO.m........#",
    "###########AAA#######..#######",
    "#....%.................B.....#",
    "#....%.................B.*...#",
    "#....%.*...............BXXXX.#",
    "#.s.p%......g..........BXXXX.#",
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "##############################",
  ], { links: { q: ["A"], p: ["B"] }, hatches: ["A"], guards: { 0: { face: 1 } }, snakes: { 0: { face: 1 } } });
  return {
    level: {
      id: "4-5", name: "The Lost Treasure", grid: m.grid, ...m.def,
      hint: "Stones block a snake's view, just like walls.",
      hints: ["First the watchman, then the snake.", "Drop the stone on the watchman. Down in the yard, Toto hops over the stone so the snake sees him and sits on the plate. Don't push the stone into the cage!"],
      intro: "The treasure is close.", first: 1,
    },
    bot: [
      [{ go: 8 }, { jump: 0 }, { wait: 4 }, { after: "on-hatch" }, { go: 1 }, { until: guardOut(0) }, { until: (w) => w.s.boxes[0].y > 7 * TILE && boxRests(0)(w) },
        { signal: "ko" }, { after: "m-clear" }, { go: 21 }, { until: down(0, 7) }, { go: 15 }, { jumpTo: 12 }, { wait: 4 }, { go: 9 }, { wait: 4 },
        { until: (w) => w.s.pressed[0] }, { go: 7 }, { jump: 0 }, { wait: 4 }, { go: 10 }, { jumpTo: 12 }, { wait: 4 }, { go: 15 }, { wait: 4 }, { until: doorOpen(1) }, { go: 25 }],
      [{ goPx: 452, tol: 1 }, { signal: "on-hatch" }, { after: "ko" }, { goPx: 22 * TILE }, { until: onFloor(1, 10) }, { go: 19 }, { signal: "m-clear" }, { until: doorOpen(1) }, { go: 25 },
        { jump: 0 }, { wait: 4 }, { go: 25 }],
    ],
    minStars: 3,
  };
})();

export const ch4: Source[] = [SnakePit, GlassCage, TheBait, StoneCold, LostTreasure];
