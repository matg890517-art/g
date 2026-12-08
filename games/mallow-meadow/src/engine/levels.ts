/**
 * Handcrafted levels (layouts by hand; move limits checked by the bot test in tests/levels.test.ts).
 * The doc's target is 120 levels. Levels 1–30 are below; 31–120 are in levels-more.ts.
 * Each level introduces or combines one mechanic at a time.
 *
 * Layout key: . candy  # no cell  0-5 fixed candy  L caged candy  B/b biscuit (b = damaged)
 *             M marshmallow  C chocolate  D donut box  d drop item  o candy bottle  k chick
 * Colours: 0 red flower, 1 yellow star, 2 blue drop, 3 purple berry, 4 orange crescent, 5 pink heart.
 */
import type { LevelDef } from "./types";
import { LEVELS_MORE } from "./levels-more";

const FULL = ".........";
const open = (n: number) => Array(n).fill(FULL) as string[];

/** Levels 1–30, laid out by hand. */
export const HANDCRAFTED: LevelDef[] = [
  // 1 — the board from design 05: red flowers and a row of biscuits.
  { id: 1, moves: 30, colors: 5, seed: 101, objectives: [{ kind: "color", color: 0, count: 20 }, { kind: "blocker", blocker: "biscuit", count: 8 }],
    layout: ["#.......#", ...open(5), "M.......M", "....M....", "B.......B", ".BBb.BBb."] },
  // 2 — plain matching.
  { id: 2, moves: 22, colors: 5, seed: 202, objectives: [{ kind: "color", color: 1, count: 30 }, { kind: "color", color: 2, count: 30 }], layout: open(10) },
  // 3 — marshmallows.
  { id: 3, moves: 18, colors: 5, seed: 303, objectives: [{ kind: "blocker", blocker: "marshmallow", count: 8 }],
    layout: [...open(4), "M.......M", ".M.....M.", "..M...M..", "...M.M...", ".........", "........."] },
  // 4 — a shaped board.
  { id: 4, moves: 25, colors: 5, seed: 404, objectives: [{ kind: "color", color: 3, count: 40 }],
    layout: ["##.....##", "#.......#", ...open(6), "#.......#", "##.....##"] },
  // 5 — chocolate block.
  { id: 5, moves: 20, colors: 5, seed: 505, objectives: [{ kind: "blocker", blocker: "chocolate", count: 9 }],
    layout: [...open(4), "...CCC...", "...CCC...", "...CCC...", ...open(3)] },
  // 6 — drop items fall to the bottom.
  { id: 6, moves: 24, colors: 5, seed: 606, objectives: [{ kind: "collect", item: "drop", count: 3 }],
    spawn: { item: "drop", total: 3 }, layout: ["..d...d..", ...open(9)] },
  // 7 — licorice cages.
  { id: 7, moves: 24, colors: 5, seed: 707, objectives: [{ kind: "blocker", blocker: "licorice", count: 10 }],
    layout: [...open(3), "L.L...L.L", ".........", "..L.L.L..", ".........", "L.L...L.L", ...open(2)] },
  // 8 — biscuits and a colour.
  { id: 8, moves: 42, colors: 6, seed: 808, objectives: [{ kind: "color", color: 5, count: 20 }, { kind: "blocker", blocker: "biscuit", count: 12 }],
    layout: [...open(6), "B.......B", "BB.....BB", "BBB...BBB", "........."] },
  // 9 — donut boxes.
  { id: 9, moves: 18, colors: 5, seed: 909, objectives: [{ kind: "blocker", blocker: "donut", count: 6 }],
    layout: [...open(3), ".D.....D.", ".........", "...D.D...", ".........", ".D.....D.", ...open(2)] },
  // 10 — chicks and marshmallows.
  { id: 10, moves: 26, colors: 5, seed: 1010, objectives: [{ kind: "collect", item: "chick", count: 3 }, { kind: "blocker", blocker: "marshmallow", count: 6 }],
    spawn: { item: "chick", total: 3 }, layout: ["...k.....", ...open(4), "MM.....MM", ".M.....M.", ...open(3)] },
  // 11 — heart-shaped board.
  { id: 11, moves: 30, colors: 5, seed: 1111, objectives: [{ kind: "color", color: 0, count: 35 }, { kind: "color", color: 2, count: 35 }],
    layout: [".##...##.", ".........", ...open(4), "#.......#", "##.....##", "###...###", "####.####"] },
  // 12 — candy bottles.
  { id: 12, moves: 32, colors: 5, seed: 1212, objectives: [{ kind: "collect", item: "bottle", count: 4 }],
    spawn: { item: "bottle", total: 4 }, layout: ["o.......o", ...open(9)] },
  // 13 — chocolate walls.
  { id: 13, moves: 24, colors: 5, seed: 1313, objectives: [{ kind: "blocker", blocker: "chocolate", count: 14 }],
    layout: [...open(3), "C.......C", "CC.....CC", "C.......C", "CC.....CC", "C.......C", ...open(2)] },
  // 14 — cages and biscuits.
  { id: 14, moves: 42, colors: 6, seed: 1414, objectives: [{ kind: "blocker", blocker: "licorice", count: 8 }, { kind: "blocker", blocker: "biscuit", count: 8 }],
    layout: [...open(3), "..L...L..", ".L.....L.", "..L...L..", ".L.....L.", ".........", "B.B.B.B.B", ".B.B.B.B."] },
  // 15 — split board.
  { id: 15, moves: 25, colors: 5, seed: 1515, objectives: [{ kind: "color", color: 2, count: 30 }, { kind: "blocker", blocker: "marshmallow", count: 8 }],
    layout: ["....#....", "....#....", "....#....", ...open(3), "MM.....MM", "MM.....MM", ...open(2)] },
  // 16 — donuts and drops.
  { id: 16, moves: 28, colors: 5, seed: 1616, objectives: [{ kind: "blocker", blocker: "donut", count: 4 }, { kind: "collect", item: "drop", count: 3 }],
    spawn: { item: "drop", total: 3 }, layout: ["....d....", ...open(3), "D.......D", ".........", "D.......D", ...open(3)] },
  // 17 — chocolate frame.
  { id: 17, moves: 22, colors: 5, seed: 1717, objectives: [{ kind: "blocker", blocker: "chocolate", count: 16 }],
    layout: [...open(2), ".CCCCCCC.", ".C.....C.", ".C.....C.", ".C.....C.", ".CCCCC.C.", ...open(3)] },
  // 18 — narrow board.
  { id: 18, moves: 22, colors: 5, seed: 1818, objectives: [{ kind: "color", color: 1, count: 40 }, { kind: "color", color: 4, count: 40 }],
    layout: Array(10).fill("#.......#") },
  // 19 — chicks in a mixed garden.
  { id: 19, moves: 40, colors: 6, seed: 1919, objectives: [{ kind: "collect", item: "chick", count: 3 }, { kind: "blocker", blocker: "biscuit", count: 6 }],
    spawn: { item: "chick", total: 3 }, layout: ["...k.k...", ...open(6), "B.......B", "B.......B", "B.......B"] },
  // 20 — cage wall.
  { id: 20, moves: 36, colors: 5, seed: 2020, objectives: [{ kind: "blocker", blocker: "licorice", count: 18 }],
    layout: [...open(3), "LLLLLLLLL", ".........", "LLLLLLLLL", ...open(4)] },
  // 21 — marshmallow cloud.
  { id: 21, moves: 26, colors: 6, seed: 2121, objectives: [{ kind: "blocker", blocker: "marshmallow", count: 14 }],
    layout: [...open(3), "..MMMMM..", ".MM...MM.", ".M.....M.", ".MM...MM.", ...open(3)] },
  // 22 — bottles and chocolate.
  { id: 22, moves: 34, colors: 5, seed: 2222, objectives: [{ kind: "collect", item: "bottle", count: 4 }, { kind: "blocker", blocker: "chocolate", count: 8 }],
    spawn: { item: "bottle", total: 4 }, layout: ["...o.o...", ...open(4), "CC.....CC", "CC.....CC", ...open(3)] },
  // 23 — diamond board.
  { id: 23, moves: 24, colors: 5, seed: 2323, objectives: [{ kind: "color", color: 3, count: 35 }, { kind: "color", color: 0, count: 35 }],
    layout: ["###...###", "##.....##", "#.......#", ...open(4), "#.......#", "##.....##", "###...###"] },
  // 24 — donut row.
  { id: 24, moves: 26, colors: 6, seed: 2424, objectives: [{ kind: "blocker", blocker: "donut", count: 9 }],
    layout: [...open(5), "DDD...DDD", ".........", "...DDD...", ...open(2)] },
  // 25 — everything together.
  { id: 25, moves: 44, colors: 6, seed: 2525, objectives: [{ kind: "blocker", blocker: "biscuit", count: 6 }, { kind: "blocker", blocker: "licorice", count: 6 }, { kind: "collect", item: "drop", count: 2 }],
    spawn: { item: "drop", total: 2 }, layout: ["...d.....", ...open(3), ".L.L.L.L.", "....L....", "....L....", "B.......B", "BB.....BB", "........."] },
  // 26 — chocolate corners.
  { id: 26, moves: 40, colors: 6, seed: 2626, objectives: [{ kind: "blocker", blocker: "chocolate", count: 10 }],
    layout: ["CC.....CC", "C.......C", ...open(6), "C.......C", "CC.....CC"] },
  // 27 — chicks and cages.
  { id: 27, moves: 44, colors: 6, seed: 2727, objectives: [{ kind: "collect", item: "chick", count: 3 }, { kind: "blocker", blocker: "marshmallow", count: 8 }],
    spawn: { item: "chick", total: 3 }, layout: ["..k...k..", ...open(3), "M.M...M.M", ".........", ".M.M.M.M.", ...open(3)] },
  // 28 — marshmallow and biscuit layers.
  { id: 28, moves: 36, colors: 6, seed: 2828, objectives: [{ kind: "blocker", blocker: "marshmallow", count: 9 }, { kind: "blocker", blocker: "biscuit", count: 9 }],
    layout: [...open(4), "MMM...MMM", ".........", "...MMM...", ".........", "BBB...BBB", "...BBB..."] },
  // 29 — big colour goals on a shaped board.
  { id: 29, moves: 30, colors: 6, seed: 2929, objectives: [{ kind: "color", color: 2, count: 40 }, { kind: "color", color: 4, count: 40 }, { kind: "color", color: 1, count: 40 }],
    layout: ["#.......#", ...open(8), "#.......#"] },
  // 30 — garden finale.
  { id: 30, moves: 44, colors: 6, seed: 3030, objectives: [{ kind: "blocker", blocker: "chocolate", count: 6 }, { kind: "blocker", blocker: "donut", count: 4 }, { kind: "collect", item: "bottle", count: 2 }],
    spawn: { item: "bottle", total: 2 }, layout: ["....o....", ...open(3), "D.CC.CC.D", ".........", "D..CCC..D", ...open(3)] },
];

/** All 120 levels: 1–30 by hand, 31–120 from tools/gen-levels.ts (hand-made shapes and patterns). */
export const LEVELS: LevelDef[] = [...HANDCRAFTED, ...LEVELS_MORE];

export const LEVEL_COUNT = LEVELS.length;
export const levelById = (id: number) => LEVELS.find((l) => l.id === id)!;
