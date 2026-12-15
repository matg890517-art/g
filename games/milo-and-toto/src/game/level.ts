// The levels. Each one is a grid of 40 x 22 blocks of 40 px (the 1600 x 900 world, the top row starting at y 20),
// drawn over its chapter's painted background. One character per block:
//   #  stone (always solid)          =  stone a ladder goes up through (solid unless you're on the ladder)
//   H  ladder                         C  cracked wall (solid until Milo smashes it; a column of C is one wall)
//   G  gate (a block of G is one gate; what opens it is in `gates`, in reading order)
//   D  trapdoor: a wooden floor, two blocks wide, that swings open while its control is on (a row of D is one trapdoor;
//      what opens it is in `trapdoors`, in reading order). It is the top half of its blocks; below is open
//   b  pressure button (on the floor of its block)      o  stone cube (only Milo can push it)
//   R  rope (climbed like a ladder; topped by the = block it hangs from)
//   w  switch standing on the floor of its block        v  switch hanging from the block above
//      (switches flip on each new touch, or when Toto's coconut hits them; listed in reading order)
//   k  key (all of them open the chest)   *  star   X  treasure chest   M / T  where Milo and Toto start
//   .  nothing
// Sizes in blocks: Milo is 2 tall and jumps 1.8, Toto is 1.5 tall and jumps 2.5, Toto crawling is 1 tall.
export interface Rect { x: number; y: number; w: number; h: number }
export interface Ladder { x: number; top: number; bottom: number; rope?: boolean } // x = centre line
export interface Spot { x: number; y: number } // centre

/** What drives a slab or a gate: a pressure button (on while something stands on it) or a switch (each new touch or coconut flips it). */
export type Control = { button: number; not?: boolean } | { switch: number; not?: boolean };   // not: on while that one is off

export interface LevelDef {
  id: string;
  name: string;
  hint: string;
  chapter: 1 | 2 | 3 | 4;
  grid: string[];   // the level as typed (the drawing uses it for the stone tiles)
  ground: Rect[];   // never passable
  ledges: Rect[];   // solid, but a hero on a ladder climbs through them
  blocks: Rect[];   // crates: solid
  walls: Rect[];    // plain stone walls: solid. A wall that stops one block above the floor is a crawlspace only Toto fits through
  cracked: Rect[];  // cracked walls: solid until Milo smashes them with his hammer
  ladders: Ladder[];
  buttons: Rect[];  // pressed by anything standing on it (a hero or the stone cube)
  switches: { rect: Rect; mount?: Rect; hang?: boolean }[]; // flipped by each new touch, or by Toto's coconut; mount = its stone bracket (hang: the lever hangs under it)
  slabs: { rect: Rect; housing: Rect; side: 1 | -1; by: Control | Control[] }[];  // slide out of their housing while a control is on; solid only all the way out
  gates: { rect: Rect; by: Control | Control[]; trap?: boolean }[];       // slide up (trap: swing open) while any of their controls is on; solid until far enough
  stones: Rect[];   // stone cubes: heavy, only Milo can push them
  movers: Mover[];  // moving stones
  keys: Spot[];     // every key must be picked up before the chest opens (1 or 2: a one- or two-lock chest)
  stars: Spot[];
  chest: Rect;      // the treasure chest: both heroes beside it with every key = level done
  spawn: { milo: Spot; toto: Spot }; // feet centre
}

/** A moving stone: a platform that slides between its start and `to` (its top-left there). With `by` it goes to `to`
 *  while a control is on and back while it is off; without, it runs back and forth on its own. */
export interface Mover { rect: Rect; to: { x: number; y: number }; by?: Control | Control[]; speed?: number }

export const CELL = 40, TOP = 20, COLS = 40, ROWS = 22;

interface GridLevel {
  id: string; name: string; hint: string; chapter: LevelDef["chapter"]; grid: string[];
  gates?: { by: Control | Control[] }[];
  trapdoors?: { by: Control | Control[] }[];
  slabs?: LevelDef["slabs"];
  /** moving stones in blocks: start column and row (its top is the top of that row), width, end column and row */
  movers?: { at: [number, number]; w: number; to: [number, number]; by?: Control | Control[]; speed?: number }[];
}

/** Turns a typed grid into the shapes the rules use. Solid blocks are merged into as few rectangles as possible. */
export function fromGrid(d: GridLevel): LevelDef {
  const g = d.grid;
  if (g.length !== ROWS || g.some((r) => r.length !== COLS)) throw new Error(`level ${d.id}: the grid must be ${COLS} x ${ROWS}`);
  const at = (c: number, r: number) => (r < 0 || r >= ROWS || c < 0 || c >= COLS ? "." : g[r][c]);
  const cell = (c: number, r: number, w = 1, h = 1): Rect => ({ x: c * CELL, y: TOP + r * CELL, w: w * CELL, h: h * CELL });
  const centre = (c: number, r: number): Spot => ({ x: c * CELL + CELL / 2, y: TOP + r * CELL + CELL / 2 });
  const feet = (c: number, r: number): Spot => ({ x: c * CELL + CELL / 2, y: TOP + (r + 1) * CELL });
  const find = (ch: string) => { const out: [number, number][] = []; g.forEach((row, r) => [...row].forEach((x, c) => { if (x === ch) out.push([c, r]); })); return out; };
  /** Rectangles covering every block of `ch`: runs along each row, then runs stacked straight down are joined. */
  const merge = (ch: string, joinRows = true): Rect[] => {
    const runs: { c: number; w: number; r: number; h: number }[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (at(c, r) !== ch) continue;
        let w = 1; while (at(c + w, r) === ch) w++;
        const above = joinRows ? runs.find((q) => q.c === c && q.w === w && q.r + q.h === r) : undefined;
        if (above) above.h++; else runs.push({ c, w, r, h: 1 });
        c += w - 1;
      }
    }
    return runs.map((q) => cell(q.c, q.r, q.w, q.h));
  };
  const ground = merge("#");
  ground.push({ x: -40, y: -400, w: 40, h: 1400 }, { x: COLS * CELL, y: -400, w: 40, h: 1400 });   // the world's edges
  // cracked walls: each column of C is one wall
  const cracked: Rect[] = [];
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    if (at(c, r) !== "C" || at(c, r - 1) === "C") continue;
    let h = 1; while (at(c, r + h) === "C") h++;
    cracked.push(cell(c, r, 1, h));
  }
  const gateRects = merge("G");
  const trapRects = merge("D", false).map((r) => ({ ...r, h: 20 }));
  if (trapRects.length !== (d.trapdoors ?? []).length) throw new Error(`level ${d.id}: ${trapRects.length} trapdoors in the grid, ${(d.trapdoors ?? []).length} in the list`);
  if (trapRects.some((r) => r.w % (2 * CELL))) throw new Error(`level ${d.id}: trapdoors are 2, 4 or 6 blocks wide`);
  if (gateRects.length !== (d.gates ?? []).length) throw new Error(`level ${d.id}: ${gateRects.length} gates in the grid, ${(d.gates ?? []).length} in the list`);
  // ladders: a column of H, topped by the = block it climbs through (or open air)
  const ladders: Ladder[] = [];
  for (const ch of ["H", "R"]) for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    if (at(c, r) !== ch || at(c, r - 1) === ch) continue;
    let n = 1; while (at(c, r + n) === ch) n++;
    const top = at(c, r - 1) === "=" ? TOP + (r - 1) * CELL : TOP + r * CELL;
    ladders.push({ x: c * CELL + CELL / 2, top, bottom: TOP + (r + n) * CELL, ...(ch === "R" ? { rope: true } : {}) });
  }
  // switches: a lever 34 x 32 on the floor of its block, or hanging from the ceiling of it
  const switches: LevelDef["switches"] = [];
  g.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === "w") switches.push({ rect: { x: c * CELL + 3, y: TOP + (r + 1) * CELL - 32, w: 34, h: 32 } });
    if (ch === "v") switches.push({ rect: { x: c * CELL + 3, y: TOP + r * CELL, w: 34, h: 32 }, hang: true });
  }));
  const one = (ch: string) => { const f = find(ch); if (f.length !== 1) throw new Error(`level ${d.id}: needs exactly one ${ch}`); return f[0]; };
  const [mc, mr] = one("M"), [tc, tr] = one("T"), [xc, xr] = one("X");
  const stones = find("o");
  const keys = find("k");
  if (keys.length < 1 || keys.length > 2) throw new Error(`level ${d.id}: 1 or 2 keys`);
  return {
    id: d.id, name: d.name, hint: d.hint, chapter: d.chapter, grid: g,
    ground, ledges: merge("=", false), blocks: [], walls: [], cracked,
    ladders,
    buttons: find("b").map(([c, r]) => ({ x: c * CELL + 2, y: TOP + (r + 1) * CELL - 8, w: CELL - 4, h: 8 })),
    switches,
    slabs: d.slabs ?? [],
    gates: [...gateRects.map((rect, i) => ({ rect, by: d.gates![i].by })), ...trapRects.map((rect, i) => ({ rect, by: d.trapdoors![i].by, trap: true }))],
    stones: stones.map(([c, r]) => cell(c, r)),
    movers: (d.movers ?? []).map((m) => ({ rect: { x: m.at[0] * CELL, y: TOP + m.at[1] * CELL, w: m.w * CELL, h: 20 }, to: { x: m.to[0] * CELL, y: TOP + m.to[1] * CELL }, by: m.by, speed: m.speed })),
    keys: keys.map(([c, r]) => centre(c, r)),
    stars: find("*").map(([c, r]) => centre(c, r)),
    chest: { x: xc * CELL + CELL / 2 - 36, y: TOP + (xr + 1) * CELL - 54, w: 72, h: 54 },
    spawn: { milo: feet(mc, mr), toto: feet(tc, tr) },
  };
}

/** Chapter 1, the jungle meadow (levels 1-6). Chapters 2-4 come next. */
export const LEVELS: LevelDef[] = [
  // ---- chapter 1 ----
  fromGrid({
    id: "1", name: "Jungle Courtyard", chapter: 1,
    hint: "Toto jumps two blocks high, Milo only one: Milo takes the ladder. Get the key on the high ledge, then jump off its far end to the chest.",
    gates: [],
    grid: [
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "................*.......................",
      "........................................",
      "...........................k............",
      "............########=##############.....",
      "....................H...#...............",
      "....................H...#...............",
      "....................H...#....*..........",
      "*...................H...#...............",
      "##..................H...#...............",
      "##..M.T.#...........H...#........X......",
      "########################################",
      "########################################",
    ],
  }),
  fromGrid({
    id: "2", name: "Button Gate", chapter: 1,
    hint: "A gate stays open only while someone stands on its button. Toto stands on his to let Milo out; then Milo stands on his to let Toto out.",
    gates: [{ by: [{ button: 1 }] }, { by: [{ button: 0 }] }],
    grid: [
      ".........#..............................",
      ".........#..............................",
      ".........#..............................",
      ".........#..............................",
      ".........#..............................",
      ".........#..............................",
      ".........#..............................",
      "..*......G..........*...................",
      ".........G..............................",
      "....M....G....................b.........",
      "###################################.....",
      "..............#.........................",
      "..............#.........................",
      "..............#.........................",
      "..............#.........................",
      "..............#.........................",
      "..............#...*.....................",
      "..............G.........................",
      "..............G...##....................",
      ".....b...T....G...##...k......X.........",
      "########################################",
      "########################################",
    ],
  }),
  fromGrid({
    id: "3", name: "Crawlspace Crossing", chapter: 1,
    hint: "Only Toto fits under the wall. His switch opens the trapdoor under Milo. Down on the ground, Milo stands on the button so Toto can pass the gate.",
    gates: [{ by: [{ button: 0 }] }],
    trapdoors: [{ by: [{ switch: 0 }] }],
    grid: [
      ".............####...........#...........",
      ".............####...........#...........",
      ".............####...........#...........",
      ".............####...........#...........",
      ".............####...........#...........",
      ".............####...........#...........",
      ".............####...........#...........",
      ".............####...........#...........",
      ".............####...........#...........",
      ".............####...........#...........",
      ".............####...........#...........",
      ".............####.....k.....G..........*",
      ".............####.....##....G.........##",
      "...M..T........*...w..##....G......X..##",
      "########DD#####################=########",
      "...............................H........",
      "...............................H........",
      "................*..............H........",
      "...............................H........",
      "........................b......H........",
      "########################################",
      "########################################",
    ],
  }),
  fromGrid({
    id: "4", name: "The Long Launch", chapter: 1,
    hint: "The gap is too wide to jump. Milo picks Toto up and throws him across. Then Toto stands on the button so Milo can come round below.",
    gates: [{ by: [{ button: 0 }] }],
    grid: [
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "..............*........................*",
      "...................................k....",
      "...................................##...",
      "....M..T..............b.......X....##...",
      "############=....#########=#############",
      "............H....#........H.............",
      "............H....#........H.............",
      "............H....#........H.............",
      "............H....#........H.............",
      "............H.*..G........H.............",
      "............H....G........H.............",
      "............H....G........H.............",
      "########################################",
      "########################################",
    ],
  }),
  fromGrid({
    id: "5", name: "Hammer Passage", chapter: 1,
    hint: "Milo's hammer (E) breaks cracked walls. Toto stands on his button to open Milo's gate; Milo smashes through to the key, climbs up and breaks the wall in Toto's way.",
    gates: [{ by: [{ button: 0 }] }],
    grid: [
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      ".........................C..............",
      ".........................C..............",
      "..................*......C..............",
      ".........................C..............",
      ".........................C..............",
      "...T......b..............C........X.....",
      "############################=###########",
      "............#.......C.......H...........",
      "............#.......C.......H...........",
      "............#.......C.......H...........",
      "............#.......C.......H...........",
      "......*.....G.......C....*..H...........",
      "............G.......C.......H...........",
      "...M........G.......C...k...H...........",
      "########################################",
      "########################################",
    ],
  }),
  fromGrid({
    id: "6", name: "Twin-Key Courtyard", chapter: 1,
    hint: "Toto jumps onto the platform and pulls Milo up (Enter). Milo pushes the cube off onto the button, which holds the gate open. Toto crawls through the platform for a key.",
    gates: [{ by: [{ button: 0 }] }],
    grid: [
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "......................#.................",
      "......................#.................",
      "......................#.................",
      "......................#.................",
      "......................#.................",
      "......................#.................",
      "................*.....#.................",
      "......................#.................",
      "......................#..............*..",
      "...............o......G.................",
      ".........#########....G.................",
      "...M.T.....*.k.###b...G.....k.....X.....",
      "########################################",
      "########################################",
    ],
  }),
  // ---- chapter 2 ----
  fromGrid({
    id: "7", name: "High Switch", chapter: 2,
    hint: "Toto can stand on Milo's head: from there he reaches the ledge with the key. Only a coconut from up there hits the high switch. Milo's cube holds the second gate.",
    gates: [{ by: [{ switch: 0 }] }, { by: [{ button: 0 }] }],
    grid: [
      "........................................",
      "........................................",
      "........................................",
      "..............#...............#.........",
      "..............#...............#.........",
      "..............#...............#.........",
      "..............#...............#.........",
      "..............#...............#.........",
      "..............#...............#.........",
      "..........###.#...............#.........",
      "...........v..#...............#.........",
      "..............#...............#.........",
      "........*.....#...............#.........",
      "..............#...............#.........",
      "..............#..........*....#.........",
      "......k.......#...............#.........",
      ".....#####....#.........###...#.......*.",
      "..............G...............G.........",
      "..............G...............G.........",
      "..T.M.........G...o........b..G....X....",
      "########################################",
      "########################################",
    ],
  }),
  fromGrid({
    id: "8", name: "Moving Stone Walk", chapter: 2,
    hint: "Both step onto the floating stone, then Toto's coconut flips the high switch and it carries you over. On the other side, one of you holds the button in the ditch while the other goes through the gate.",
    gates: [{ by: [{ button: 0 }, { button: 1 }] }],
    movers: [{ at: [12, 15], w: 3, to: [24, 15], by: [{ switch: 0 }], speed: 90 }],
    grid: [
      "........................................",
      "........................................",
      "........................................",
      ".................................#......",
      ".................................#......",
      ".................................#......",
      ".................................#......",
      ".................................#......",
      "...............###...............#......",
      "................v................#......",
      ".................................#......",
      ".*............................*..#......",
      ".................................G......",
      "....................k............G......",
      "....M..T.........................G..b.X.",
      "###########H...............H############",
      "###########H...............H############",
      "###########H...............H############",
      "###########H...........*...H############",
      "###########H...............H############",
      "###########H........b......H############",
      "########################################",
    ],
  }),
  fromGrid({
    id: "9", name: "Cube Press", chapter: 2,
    hint: "Toto stands on his button to open the trapdoor; Milo pushes the first cube through it onto the button below. The second cube goes off the end of the ledge.",
    gates: [{ by: [{ button: 1 }] }, { by: [{ button: 2 }] }],
    trapdoors: [{ by: [{ button: 0 }] }],
    grid: [
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "..............................#.........",
      "..............................#.........",
      "..............................#.........",
      "..............................#.........",
      "......*.......................#.........",
      "..............................#.........",
      "...M......o.........o.........#.........",
      "##############DD#########.....#.........",
      "....................#.........#.........",
      "....................#.........#.........",
      "....................#.........#.........",
      "*...................#.........#......*..",
      "....................G.........G.........",
      "##..................G.........G.........",
      "##..T..b......b.....G....b..k.G....X....",
      "########################################",
      "########################################",
    ],
  }),
  fromGrid({
    id: "10", name: "Switchback Ruins", chapter: 2,
    hint: "Toto crawls round to flip the switch that lets Milo out. Then Milo holds the button while Toto goes through the next gate and flips the switch beyond it.",
    gates: [{ by: [{ button: 0 }, { switch: 0 }] }, { by: [{ switch: 1 }] }],
    grid: [
      "........................................",
      "........................................",
      "..*.....................................",
      "........................................",
      "................X..........k............",
      "########=#######################........",
      "........R...........#...................",
      "........R...........G............*......",
      "........R...........G...................",
      "............w.......G...................",
      "......########################=#########",
      "..........#...................H.........",
      "..........G...................H.........",
      "..........G...................H.........",
      "..........G...........w...b...H.........",
      "##=#################################=###",
      "..H...........#.....................H...",
      "..H...........#..........*..........H...",
      "..H...........#.....................H...",
      "..H.M..T............................H...",
      "########################################",
      "########################################",
    ],
  }),
  fromGrid({
    id: "11", name: "Two Routes", chapter: 2,
    hint: "Milo takes the low road, Toto the high one, and every gate on one road is opened from the other. A cube can hold a button for good.",
    gates: [{ by: [{ button: 1 }] }, { by: [{ button: 2 }] }, { by: [{ button: 0 }] }, { by: [{ switch: 0 }] }],
    grid: [
      ".............#............#.............",
      ".............#............#.............",
      ".............#............#.............",
      ".............#............#.............",
      ".............#............#.............",
      ".............#............#.............",
      ".............#............#.............",
      ".............#............#.............",
      "..........*..G............G.............",
      ".............G............G.............",
      "...T..b......G...k..w.....G.............",
      "###################################.....",
      ".............#............#.............",
      ".............#............#.............",
      ".............#............#.......*.....",
      ".............#............#.............",
      ".............#............#......###....",
      ".............G.........*..G.............",
      ".............G............G.............",
      "...M.........G..o.....b...G...b.......X.",
      "########################################",
      "########################################",
    ],
  }),
  fromGrid({
    id: "12", name: "Canopy Relay", chapter: 2,
    hint: "Toto goes first: from Milo's head to the ledge, then up the rope. His switch brings the moving stone up with Milo on it. One more coconut opens the last gate.",
    gates: [{ by: [{ switch: 0 }] }],
    movers: [{ at: [18, 19], w: 3, to: [18, 9], by: [{ switch: 1 }], speed: 110 }],
    grid: [
      "................................#.......",
      "................................#.......",
      "..........................###...#.......",
      "...........................v....#.......",
      "................................#.......",
      "................................#.......",
      "........................*.......G.......",
      "................................G.......",
      "..........w.....................G....X..",
      "........#######=##...###################",
      "...............R........................",
      "...............R........................",
      "...............R........................",
      "..............*R........................",
      "........................................",
      ".............k..........................",
      "...*........#####.......................",
      "........................................",
      "........................................",
      ".....T..M...............................",
      "########################################",
      "########################################",
    ],
  }),
];
export const LEVEL1 = LEVELS[0];
