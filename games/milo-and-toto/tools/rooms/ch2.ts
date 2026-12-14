// Chapter 2 · Treetop Canopy: weight and machines. Heavy plates, a stone that keeps a plate down,
// levers, a lift, and stones that have to be pushed in the right order.
import { Grid, type Source, doorOpen, boxRests, star } from "../kit";
import { TILE } from "../../src/sim/types";
import { HeavyFeet, FlipSide, Counterweight } from "./old-ch2";

// ============================ 2-2 Stone Drop ============================
// The treasure gate needs its plate held all the time, and whoever holds it is left behind. The
// stone upstairs can hold it instead: Toto climbs up on Milo and opens the trapdoor under it.
const StoneDrop: Source = (() => {
  const g = new Grid();
  g.rect(1, 11, 14, 11) // upper floor (4 tiles up: only from Milo's head)
    .rect(9, 10, 9, 10).rect(11, 10, 11, 10) // posts either side of the stone
    .rect(10, 11, 10, 11, ".") // trapdoor hole under the stone
    .rect(20, 1, 20, 11); // wall above the treasure gate
  return {
    level: {
      id: "2-2", name: "Stone Drop", grid: g,
      spawns: { small: [5, 14], big: [7, 14] }, exit: { x: 24, y: 13, w: 4, h: 2 },
      stars: [{ x: 13, y: 9 }, { x: 2, y: 13 }, { x: 22, y: 10 }],
      doors: [{ id: "h", x: 10, y: 11, h: 1, w: 1 }, { id: "g", x: 20, y: 12, h: 3 }],
      buttons: [{ x: 3, y: 10, links: ["h"] }, { x: 10, y: 14, links: ["g"] }],
      boxes: [{ x: 10, y: 10 }],
      hint: "A stone weighs as much as Toto, and it never gets bored of standing still.",
      hints: ["The plate upstairs opens the trapdoor under the stone.", "Milo lifts Toto up. Toto opens the trapdoor, and the stone falls onto the treasure plate."],
      intro: "Let the stone do the standing.", first: 0,
    },
    bot: [
      [{ after: "m15" }, { go: 17 }, { jumpTo: 15 }, { wait: 6 }, { jumpTo: 13 }, { wait: 4 }, { go: 13 }, { jump: 0 }, { wait: 4 }, { signal: "up" },
        { go: 12 }, { jumpTo: 10 }, { wait: 4 }, { jumpTo: 8 }, { wait: 4 }, { go: 3 }, { until: (w) => w.s.pressed[1] }, { wait: 20 },
        { go: 8 }, { jumpTo: 10 }, { wait: 4 }, { jumpTo: 12 }, { wait: 4 }, { go: 16 }, { after: "m22" }, { go: 20 }, { jumpTo: 22 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 25 }],
      [{ go: 2 }, { go: 15 }, { signal: "m15" }, { after: "up" }, { wait: 30 }, { until: (w) => w.s.pressed[1] }, { until: doorOpen(1) }, { go: 22 }, { signal: "m22" },
        { until: star(2) }, { wait: 20 }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 2-5 Push Order ============================
// Two plates, two stones, two gates. Push the big stone first and it shoves the small one onto
// the wrong plate for good. Toto has to put the small stone in its hole first.
const PushOrder: Source = (() => {
  const g = new Grid();
  g.rect(1, 4, 22, 4) // corridor ceiling
    .rect(3, 9, 21, 10) // corridor floor (2 thick)
    .rect(12, 9, 12, 9, ".") // the small stone's hole
    .rect(22, 5, 22, 10) // corridor end wall
    .rect(14, 11, 14, 11).rect(18, 11, 18, 11); // walls above the two gates
  return {
    level: {
      id: "2-5", name: "Push Order", grid: g,
      spawns: { small: [3, 8], big: [5, 8] }, exit: { x: 24, y: 13, w: 4, h: 2 },
      stars: [{ x: 10, y: 6 }, { x: 8, y: 13 }, { x: 23, y: 10 }],
      boxes: [{ x: 7, y: 7, big: true }, { x: 16, y: 8 }],
      doors: [{ id: "a", x: 14, y: 12, h: 3 }, { id: "b", x: 18, y: 12, h: 3 }],
      buttons: [{ x: 12, y: 9, links: ["a"] }, { x: 20, y: 8, heavy: true, links: ["b"] }],
      hint: "Stones can't be pulled. Think before you push.",
      hints: ["Each stone has its own plate: the small one in the hole, the big one at the end.", "Toto jumps over both stones and pushes the small one back into its hole. Then Milo pushes the big one to the end."],
      intro: "Small things first.", first: 1,
    },
    bot: [
      [{ go: 6 }, { jumpTo: 8 }, { wait: 4 }, { jumpTo: 10 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { jumpTo: 13 }, { wait: 4 }, { go: 15 }, { jumpTo: 17 }, { wait: 4 },
        { goPx: 12 * TILE + 40, tol: 1 }, { until: (w) => w.s.boxes[1].y === 9 * TILE && boxRests(1)(w) }, { go: 11 }, { jumpTo: 8 }, { wait: 4 }, { jumpTo: 5 }, { wait: 4 },
        { signal: "clear" }, { go: 1 }, { until: (w) => w.s.chars[0].grounded }, { after: "pushed" }, { until: doorOpen(1) }, { go: 21 }, { after: "m22" }, { jumpTo: 23 },
        { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 25 }],
      [{ after: "clear" }, { until: (w) => w.s.chars[0].y > 9 * TILE }, { goPx: 22 * TILE - 64 - 20 }, { until: boxRests(0) }, { signal: "pushed" }, { go: 1 },
        { until: (w) => w.s.chars[1].grounded && w.s.chars[1].y > 10 * TILE }, { go: 8 }, { jump: 0 }, { wait: 4 }, { until: doorOpen(1) }, { go: 23 }, { signal: "m22" }, { until: star(2) }, { wait: 20 }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

export const ch2: Source[] = [HeavyFeet, StoneDrop, FlipSide, Counterweight, PushOrder];
