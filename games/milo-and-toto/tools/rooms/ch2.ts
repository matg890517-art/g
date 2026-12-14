// Chapter 2 · Treetop Canopy: weight and machines. Heavy plates, a stone that keeps a plate down,
// levers, a lift, and stones that have to be pushed in the right order.
import { fromMap, type Source, doorOpen, liftAt, boxRests, star, onFloor } from "../kit";
import { TILE } from "../../src/sim/types";

// ============================ 2-1 Heavy Feet ============================
// Milo's heavy plate lets Toto out of his room; Toto's plate opens Milo's gate. The exit trapdoor
// needs a heavy weight for good: the big stone, dropped down onto its plate.
const HeavyFeet: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#..........A.................#",
    "#......OO..A..........*......#",
    "#......OO..A.Pm..............#",
    "###...##########..###.########",
    "#.*.....................C....#",
    "#...................===.C....#",
    "#...Q....p..............C..t.#",
    "############BB################",
    "#.....k......................#",
    "#.....k.................XXXX.#",
    "#..*..k.................XXXX.#",
    "##############################",
    "##############################",
  ], { links: { p: ["A"], P: ["C"], Q: ["B"] }, hatches: ["B"] });
  return {
    level: {
      id: "2-1", name: "Heavy Feet", grid: m.grid, ...m.def,
      hint: "Toto is too light for the big plates. A big stone is as heavy as Milo.",
      hints: ["Milo's plate opens Toto's room. Toto's plate opens Milo's gate.", "Push the big stone down the hole onto the heavy plate. Then the trapdoor stays open."],
      intro: "Some plates need real weight.", first: 1,
    },
    bot: [
      [{ until: doorOpen(2) }, { go: 21 }, { jump: 0 }, { wait: 4 }, { goPx: 21 * TILE + 16 }, { jumpTo: 22, late: 14 }, { until: onFloor(0, 6) },
        { go: 22 }, { go: 21 }, { until: (w) => w.s.chars[0].grounded && w.s.chars[0].y > 7 * TILE }, { go: 19 }, { until: onFloor(0, 10) },
        { go: 2 }, { jump: 0 }, { wait: 4 }, { go: 9 }, { signal: "on-p" }, { after: "m-down" }, { until: doorOpen(1) }, { go: 12 },
        { until: onFloor(0, 14) }, { go: 25 }],
      [{ go: 13 }, { signal: "m-P" }, { after: "on-p" }, { until: doorOpen(0) }, { goPx: 196 },
        { until: (w) => w.s.boxes[0].y === 9 * TILE && boxRests(0)(w) }, { goPx: 17 * TILE }, { until: (w) => w.s.chars[1].grounded && w.s.chars[1].y > 7 * TILE },
        { signal: "m-down" }, { until: doorOpen(1) }, { goPx: 13 * TILE }, { until: onFloor(1, 14) },
        { goPx: 7 * TILE + 24 }, { face: -1 }, { kick: true }, { wait: 10 }, { go: 3 }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 2-2 Stone Drop ============================
// The treasure gate needs its plate held all the time, and whoever holds it is left behind. The
// stone upstairs can hold it instead: Toto climbs up on Milo and opens the trapdoor under it.
const StoneDrop: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#...........##################",
    "#...........##################",
    "#*.p.....#o###################",
    "######.###A###################",
    "#.......*......k...........*.#",
    "#..............k.............#",
    "#.........q....k........m....#",
    "#..####.######################",
    "#......................B.....#",
    "#.....===..............BXXXX.#",
    "#.........t............BXXXX.#",
    "##############################",
    "##############################",
  ], { links: { p: ["A"], q: ["B"] }, hatches: ["A"] });
  return {
    level: {
      id: "2-2", name: "Stone Drop", grid: m.grid, ...m.def,
      hint: "A stone weighs as much as Toto, and it never gets bored of standing still.",
      hints: ["The plate upstairs opens the trapdoor under the stone.", "Milo lifts Toto up. Toto opens the trapdoor, and the stone falls onto the treasure plate."],
      intro: "Let the stone do the standing.", first: 0,
    },
    bot: [
      [{ go: 7 }, { jump: 0 }, { wait: 4 }, { goPx: 7 * TILE + 16 }, { jumpTo: 8, late: 8 }, { until: onFloor(0, 10) }, { go: 8 }, { jump: 0 }, { wait: 4 },
        { after: "m6" }, { jumpTo: 6 }, { wait: 6 }, { goPx: 6 * TILE + 14 }, { jumpTo: 5, late: 12 }, { until: onFloor(0, 6) },
        { go: 1 }, { go: 3 }, { until: (w) => w.s.pressed[1] }, { goPx: 6 * TILE + 16 }, { until: (w) => w.s.chars[0].grounded && w.s.chars[0].y > 7 * TILE },
        { goPx: 7 * TILE + 16 }, { until: (w) => w.s.chars[0].grounded && w.s.chars[0].y > 12 * TILE }, { signal: "t-down" }, { until: doorOpen(1) }, { go: 25 }],
      [{ go: 27 }, { jump: 0 }, { wait: 4 }, { goPx: 15 * TILE + 56 }, { face: -1 }, { kick: true }, { wait: 10 }, { go: 6 }, { signal: "m6" },
        { after: "t-down" }, { wait: 20 }, { goPx: 2 * TILE }, { until: (w) => w.s.chars[1].grounded && w.s.chars[1].y > 10 * TILE },
        { until: doorOpen(1) }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 2-3 Flip Side ============================
// Two levers work the same pair of gates: whatever opens one closes the other. Only Toto can climb
// to the high lever, so Milo has to be the one who goes down into the left room.
const FlipSide: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#################.........####",
    "#################.........####",
    "#################...*...n.####",
    "##################.###########",
    "#............#...............#",
    "#.........*..#...===.........#",
    "#.......m....#............t..#",
    "####..#########.##############",
    "#......*.A..........B........#",
    "#........A....==....B.XXXX...#",
    "#.l......A..........B.XXXX...#",
    "##############################",
    "##############################",
  ], { links: { l: ["A", "B"], n: ["A", "B"] }, inv: ["B"] });
  return {
    level: {
      id: "2-3", name: "Flip Side", grid: m.grid, ...m.def,
      hint: "A lever stays where you leave it. Step on it again to flip it back.",
      hints: ["Each lever opens one gate and closes the other.", "Only Toto can reach the high lever. Milo should be the one in the left room."],
      intro: "Every lever has two sides.", first: 1,
    },
    bot: [
      [{ go: 18 }, { jump: 0 }, { wait: 4 }, { goPx: 18 * TILE + 16 }, { jumpTo: 19, late: 10 }, { until: onFloor(0, 6) }, { go: 20 }, { go: 18 },
        { until: (w) => w.s.chars[0].grounded && w.s.chars[0].y > 7 * TILE }, { go: 16 }, { until: onFloor(0, 10) }, { go: 15 },
        { until: (w) => w.s.chars[0].grounded && w.s.chars[0].y > 11 * TILE }, { go: 17 }, { signal: "t-mid" },
        { after: "m-mid" }, { go: 15 }, { jump: 0 }, { wait: 4 }, { goPx: 15 * TILE + 16 }, { jumpTo: 16, late: 8 }, { until: onFloor(0, 10) },
        { go: 18 }, { jump: 0 }, { wait: 4 }, { goPx: 18 * TILE + 16 }, { jumpTo: 19, late: 10 }, { until: onFloor(0, 6) }, { go: 24 }, { signal: "flip" },
        { go: 18 }, { until: (w) => w.s.chars[0].grounded && w.s.chars[0].y > 7 * TILE }, { go: 16 }, { until: onFloor(0, 10) }, { go: 15 },
        { until: (w) => w.s.chars[0].grounded && w.s.chars[0].y > 11 * TILE }, { go: 17 }, { until: doorOpen(1) }, { go: 23 }],
      [{ go: 10 }, { jump: 0 }, { wait: 4 }, { after: "t-mid" }, { goPx: 5 * TILE }, { until: onFloor(1, 14) }, { go: 7 }, { jump: 0 }, { wait: 4 },
        { go: 2 }, { until: doorOpen(0) }, { go: 12 }, { signal: "m-mid" }, { after: "flip" }, { until: doorOpen(1) }, { go: 24 }],
    ],
    minStars: 3,
  };
})();

// ============================ 2-4 Counterweight ============================
// The big stone has to ride the lift with Milo while Toto holds the lift plate below. At the top the
// stone drops into the pit onto the plate of the last gate, and Milo works the top plate to fetch Toto.
const Counterweight: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#......................C.....#",
    "#......................C.XXX.#",
    "#..*............Q......C.XXX.#",
    "############....###...########",
    "#.....*....#....###.P.########",
    "#..........#....##############",
    "#...t......#....##############",
    "##.#########....##############",
    "#...*...........##############",
    "#....OO.........##############",
    "#p.m.OO.........##############",
    "##############################",
    "##############################",
  ], { links: { p: ["L"], Q: ["L"], P: ["C"] } });
  return {
    level: {
      id: "2-4", name: "Counterweight", grid: m.grid, ...m.def,
      lifts: [{ id: "L", x: 12, y: 15, w: 4, y2: 7 }],
      hint: "The lift rises while a linked plate is held, and carries everything on it.",
      hints: ["The last gate needs a heavy weight upstairs, and the big stone is downstairs.", "Milo rides up with the stone while Toto holds the plate below. Upstairs, Milo works the heavy plate to bring the lift back for Toto."],
      intro: "What goes up must be held up.", first: 1,
    },
    bot: [
      [{ go: 6 }, { jump: 0 }, { wait: 4 }, { go: 2 }, { until: onFloor(0, 14) }, { go: 4 }, { jump: 0 }, { wait: 4 }, { go: 2 }, { signal: "t-down" }, { after: "aboard" }, { go: 1 },
        { after: "pushed" }, { go: 4 }, { until: liftAt(0, "y1") }, { go: 14 }, { signal: "t-aboard" }, { until: liftAt(0, "y2") }, { wait: 6 },
        { go: 3 }, { go: 18 }, { jumpTo: 22 }, { wait: 4 }, { signal: "t-across" }, { until: doorOpen(0) }, { go: 26 }],
      [{ after: "t-down" }, { goPx: 12 * TILE + 44 }, { until: (w) => w.s.boxes[0].x >= 13 * TILE }, { signal: "aboard" },
        { until: liftAt(0, "y2") }, { goPx: 19 * TILE - 4 }, { until: (w) => w.s.boxes[0].y === 7 * TILE && boxRests(0)(w) }, { goPx: 18 * TILE },
        { signal: "pushed" }, { after: "t-aboard" }, { goPx: 16 * TILE + 18 }, { after: "t-across" }, { until: doorOpen(0) }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 2-5 Push Order ============================
// Two plates, two stones, two gates. Push the big stone first and it shoves the small one away from
// its hole for good. Toto hops over the wall and puts the small stone in its hole first.
const PushOrder: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "##################...........#",
    "##################...........#",
    "##################.......t...#",
    "########################.#####",
    "#..........................*.#",
    "#....OO.....*.........#......#",
    "#..m.OO.........o...P.#......#",
    "#..#########p#################",
    "#.......A...#...B............#",
    "#.......A.......B.....XXXX...#",
    "#.......A...*...B.....XXXX...#",
    "##############################",
    "##############################",
  ], { links: { p: ["A"], P: ["B"] } });
  return {
    level: {
      id: "2-5", name: "Push Order", grid: m.grid, ...m.def,
      hint: "Stones can't be pulled. Think before you push.",
      hints: ["Each stone has its own plate: the small one in the hole, the big one at the end.", "Toto hops over the wall and pushes the small stone back into its hole. Then Milo pushes the big one to the end."],
      intro: "Small things first.", first: 1,
    },
    bot: [
      [{ go: 24 }, { until: onFloor(0, 10) }, { go: 27 }, { jump: 0 }, { wait: 4 }, { go: 23 }, { jumpTo: 22 }, { wait: 4 }, { jumpTo: 21 }, { wait: 4 },
        { goPx: 13 * TILE + 10, tol: 1 }, { until: (w) => w.s.boxes[0].y === 11 * TILE && boxRests(0)(w) }, { go: 21 }, { jumpTo: 22 }, { wait: 4 }, { jumpTo: 24 },
        { wait: 4 }, { signal: "clear" }, { after: "pushed" }, { jumpTo: 22 }, { wait: 4 }, { go: 1 }, { until: onFloor(0, 14) }, { until: doorOpen(1) }, { go: 23 }],
      [{ after: "clear" }, { goPx: 22 * TILE - 64 - 20 }, { until: boxRests(1) }, { signal: "pushed" }, { goPx: TILE + 32 }, { until: onFloor(1, 14) },
        { go: 12 }, { until: doorOpen(1) }, { go: 24 }],
    ],
    minStars: 3,
  };
})();

export const ch2: Source[] = [HeavyFeet, StoneDrop, FlipSide, Counterweight, PushOrder];
