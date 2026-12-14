// Chapter 1 · Jungle Edge: the basics. Each room adds one thing: kicking and tunnels, plates,
// standing on Milo's head, trapdoors, kicking a stone where nobody can go.
// Maps are drawn as text (legend in tools/kit.ts): floors at rows 3, 7 and 11 stack the room in levels.
import { fromMap, type Source, doorOpen, boxRests, star, onFloor } from "../kit";
import { TILE } from "../../src/sim/types";

// ============================ 1-1 Meet Up ============================
// They start on different floors. Toto runs the top path through the low tunnel; Milo kicks the
// cracked wall on the bottom path. They meet at the treasure.
const MeetUp: Source = (() => {
  const m = fromMap([
    "##############################",
    "#.........####################",
    "#.........####################",
    "#....*....####################",
    "#.........####...............#",
    "#...===...####...............#",
    "#.t..........................#",
    "#####################..#######",
    "##############...............#",
    "##############..*............#",
    "##############...............#",
    "##########################...#",
    "#...........k...*............#",
    "#...........k...........XXXX.#",
    "#..m........k...........XXXX.#",
    "##############################",
    "##############################",
  ]);
  return {
    level: {
      id: "1-1", name: "Meet Up", grid: m.grid, ...m.def,
      hint: "Milo's kick breaks cracked stone. Toto fits through low gaps.",
      hints: ["Toto takes the top path, Milo the bottom one.", "Milo walks up to the cracked wall and kicks it. Toto runs through the low tunnel and drops down."],
      intro: "Two explorers, two paths.", first: 0,
    },
    bot: [
      [{ go: 3 }, { jumpTo: 5 }, { wait: 4 }, { go: 5 }, { jump: 0 }, { wait: 4 }, { go: 21 }, { until: onFloor(0, 10) },
        { go: 16 }, { jump: 0 }, { wait: 4 }, { go: 27 }, { until: onFloor(0, 14) }, { go: 27 }],
      [{ goPx: 12 * TILE + 4 - 20 }, { face: 1 }, { kick: true }, { wait: 10 }, { go: 16 }, { jump: 0 }, { wait: 4 }, { go: 25 }],
    ],
    minStars: 3,
  };
})();

// ============================ 1-2 Hold the Gate ============================
// Plates hold their gate only while pressed. Toto comes down from the attic and lets Milo out of his
// room; Milo holds the treasure gate for Toto; Toto holds it from the inside for Milo.
const HoldTheGate: Source = (() => {
  const m = fromMap([
    "##############################",
    "#.....*......................#",
    "#.t..........................#",
    "##########..##################",
    "#............................#",
    "#....................*.......#",
    "#............................#",
    "#####..#######################",
    "#...........A..............*.#",
    "#...........A................#",
    "#...........A.....m..........#",
    "#...........##################",
    "#....===............B........#",
    "#...................B..XXXX..#",
    "#.....p.......q.....B.rXXXX..#",
    "##############################",
    "##############################",
  ], { links: { p: ["A"], q: ["B"], r: ["B"] } });
  return {
    level: {
      id: "1-2", name: "Hold the Gate", grid: m.grid, ...m.def,
      hint: "A plate keeps its gate open only while someone stands on it.",
      hints: ["The lamp colour tells you which plate works which gate.", "Toto opens Milo's gate. Then Milo holds the treasure gate, and Toto holds it from the inside."],
      intro: "Hold it for me!", first: 0,
    },
    bot: [
      [{ go: 6 }, { jump: 0 }, { wait: 4 }, { go: 10 }, { until: onFloor(0, 6) }, { go: 21 }, { jump: 0 }, { wait: 4 }, { go: 5 }, { until: (w) => w.s.chars[0].grounded && w.s.chars[0].y > 8 * TILE },
        { go: 9 }, { go: 6 }, { signal: "a" }, { after: "m-down" }, { go: 12 }, { after: "b" }, { until: doorOpen(1) },
        { go: 22 }, { signal: "c" }, { after: "m-in" }, { go: 24 }],
      [{ go: 27 }, { jump: 0 }, { wait: 4 }, { after: "a" }, { until: doorOpen(0) }, { go: 10 }, { until: onFloor(1, 14) }, { signal: "m-down" }, { go: 14 }, { signal: "b" },
        { after: "c" }, { until: doorOpen(1) }, { go: 25 }, { signal: "m-in" }],
    ],
    minStars: 3,
  };
})();

// ============================ 1-3 Over the Wall ============================
// The way on is a floor four tiles up: too high for anyone alone. Toto climbs on Milo's head,
// goes round the top and opens the gate from the other side.
const OverTheWall: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#............######......#####",
    "#............######....*.#####",
    "#.t.m........######......#####",
    "###########..#######..########",
    "#............................#",
    "#...................==.......#",
    "#............................#",
    "#.............############..##",
    "#..*..........A....*.........#",
    "#.===.........A.......XXXX...#",
    "#.............A..p....XXXX...#",
    "##############################",
    "##############################",
  ], { links: { p: ["A"] } });
  return {
    level: {
      id: "1-3", name: "Over the Wall", grid: m.grid, ...m.def,
      hint: "Toto can stand on Milo's head.",
      hints: ["The high floor is too high for Toto alone.", "Milo waits under the high floor, Toto climbs onto his head and jumps up. The plate on the far side opens the gate."],
      intro: "Two heads are higher than one.", first: 0,
    },
    bot: [
      [{ go: 11 }, { until: onFloor(0, 14) }, { go: 6 }, { jumpTo: 3 }, { wait: 4 }, { go: 3 }, { wait: 4 }, { go: 6 }, { until: onFloor(0, 14) },
        { after: "m13" }, { go: 11 }, { jumpTo: 13 }, { wait: 6 }, { jumpTo: 15, hold: 40 }, { until: onFloor(0, 10) },
        { goPx: 20 * TILE + 50 }, { jump: 0 }, { wait: 4 }, { jumpTo: 22, late: 12 }, { until: onFloor(0, 6) }, { go: 23 }, { jump: 0 }, { wait: 4 }, { go: 20 }, { until: onFloor(0, 8) },
        { go: 26 }, { until: onFloor(0, 14) }, { go: 17 }, { signal: "open" }, { after: "m-through" }, { go: 23 }],
      [{ goPx: 12 * TILE }, { until: onFloor(1, 14) }, { goPx: 13 * TILE + 8 }, { signal: "m13" }, { after: "open" }, { until: doorOpen(0) },
        { go: 19 }, { jump: 0 }, { wait: 4 }, { signal: "m-through" }, { go: 24 }],
    ],
    minStars: 3,
  };
})();

// ============================ 1-4 Trapdoor ============================
// The way down is the trapdoor. The plate downstairs is heavy: Milo has to go down first and hold it,
// or Toto is stuck down there with nobody to let Milo through.
const Trapdoor: Source = (() => {
  const m = fromMap([
    "##############################",
    "#######################..*...#",
    "#######################......#",
    "########################.#####",
    "#............................#",
    "#............................#",
    "#..t....m...........p........#",
    "#############AA###############",
    "#........*...................#",
    "#............................#",
    "#....P.......................#",
    "#..###########################",
    "#.*..........................#",
    "#......................XXXXX.#",
    "#......................XXXXX.#",
    "##############################",
    "##############################",
  ], { links: { p: ["A"], P: ["A"] }, hatches: ["A"] });
  return {
    level: {
      id: "1-4", name: "Trapdoor", grid: m.grid, ...m.def,
      hint: "A trapdoor opens under whoever stands on it.",
      hints: ["The plate downstairs is a heavy one.", "Milo stands on the trapdoor and Toto opens it. Downstairs, Milo holds the heavy plate so Toto can follow."],
      intro: "The only way is down.", first: 0,
    },
    bot: [
      [{ after: "m23" }, { go: 21 }, { goPx: 24 * TILE + 18 }, { jump: 0 }, { wait: 6 }, { jumpTo: 25, late: 13 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 21 }, { until: onFloor(0, 6) },
        { signal: "t-off" }, { after: "on-hatch" }, { go: 20 }, { signal: "open" }, { after: "q" }, { until: doorOpen(0) }, { go: 13 }, { until: onFloor(0, 10) },
        { go: 9 }, { jump: 0 }, { wait: 4 }, { go: 2 }, { until: onFloor(0, 14) }, { go: 25 }],
      [{ go: 24 }, { signal: "m23" }, { until: star(0) }, { after: "t-off" }, { goPx: 14 * TILE }, { signal: "on-hatch" }, { after: "open" },
        { until: onFloor(1, 10) }, { go: 5 }, { signal: "q" }, { until: onFloor(0, 10) }, { wait: 10 }, { goPx: 2 * TILE }, { until: onFloor(1, 14) }, { go: 24 }],
    ],
    minStars: 3,
  };
})();

// ============================ 1-5 Kick It In ============================
// The stone starts on the shelf plate, so the little tunnel door is open. Toto pushes the stone down
// and stands on the plate himself; Milo kicks the stone through the tunnel onto the far plate.
const KickItIn: Source = (() => {
  const m = fromMap([
    "##############################",
    "##############################",
    "##############################",
    "##############################",
    "#............#################",
    "#............#################",
    "#....t.......#################",
    "#######..#####################",
    "#............#...............#",
    "#.......*....#.........*.....#",
    "#............#...............#",
    "#......===...#######.#########",
    "#..p.........A...............#",
    "#####........A.........XXXX..#",
    "#q*Bk...m....A.........XXXX..#",
    "##############################",
    "##############################",
  ], { links: { p: ["B"], q: ["A"] } });
  m.def.boxes = [{ x: 3, y: 12 }];
  return {
    level: {
      id: "1-5", name: "Kick It In", grid: m.grid, ...m.def,
      hint: "Milo's kick breaks cracked stone and sends small stones sliding far.",
      hints: ["Someone has to stand on the shelf plate while the stone goes through the tunnel.", "Toto pushes the stone off the shelf and stands on the plate. Milo kicks the stone into the tunnel."],
      intro: "Some places only a stone can reach.", first: 0,
    },
    bot: [
      [{ go: 8 }, { until: onFloor(0, 10) }, { jump: 0 }, { wait: 4 }, { after: "cracked" }, { go: 11 }, { until: onFloor(0, 14) }, { go: 5 }, { go: 2 }, { go: 6 }, { signal: "gem" },
        { after: "clear" }, { jumpTo: 4 }, { wait: 4 }, { jumpTo: 1 }, { wait: 4 }, { goPx: 4 * TILE + 26 }, { until: boxRests(0) }, { go: 3 }, { signal: "on-plate" },
        { after: "kicked" }, { until: (w) => w.s.pressed[1] }, { go: 6 }, { until: doorOpen(0) }, { go: 17 }, { after: "m19" }, { goPx: 20 * TILE + 22 }, { jump: 0 }, { wait: 6 },
        { jumpTo: 21, late: 13 }, { until: onFloor(0, 10) }, { go: 23 }, { jump: 0 }, { wait: 4 }, { go: 20 }, { until: onFloor(0, 14) }, { go: 24 }],
      [{ goPx: 5 * TILE + 4 }, { face: -1 }, { kick: true }, { signal: "cracked" }, { after: "gem" }, { go: 10 }, { signal: "clear" }, { after: "on-plate" },
        { goPx: 6 * TILE + 20 }, { face: -1 }, { kick: true }, { signal: "kicked" }, { until: (w) => w.s.pressed[1] }, { until: doorOpen(0) },
        { go: 20 }, { signal: "m19" }, { until: star(1) }, { wait: 20 }, { go: 25 }],
    ],
    minStars: 3,
  };
})();

export const ch1: Source[] = [MeetUp, HoldTheGate, OverTheWall, Trapdoor, KickItIn];
