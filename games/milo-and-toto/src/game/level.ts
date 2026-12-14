// The levels. Each one is a grid of 40 x 22 blocks of 40 px (the 1600 x 900 world, the top row starting at y 20),
// drawn over its chapter's painted background. One character per block:
//   #  stone (always solid)          =  stone a ladder goes up through (solid unless you're on the ladder)
//   H  ladder                         C  cracked wall (solid until Milo smashes it; a column of C is one wall)
//   G  gate (a block of G is one gate; what opens it is in `gates`, in reading order)
//   b  pressure button (on the floor of its block)      o  stone cube (only Milo can push it)
//   k  key (all of them open the chest)   *  star   X  treasure chest   M / T  where Milo and Toto start
//   .  nothing
// Sizes in blocks: Milo is 2 tall and jumps 1.8, Toto is 1.5 tall and jumps 2.5, Toto crawling is 1 tall.
export interface Rect { x: number; y: number; w: number; h: number }
export interface Ladder { x: number; top: number; bottom: number } // x = centre line
export interface Spot { x: number; y: number } // centre

/** What drives a slab or a gate: a pressure button (on while something stands on it) or a switch (each new touch or coconut flips it). */
export type Control = { button: number } | { switch: number };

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
  gates: { rect: Rect; by: Control | Control[] }[];       // slide up while any of their controls is on; solid until high enough
  stone: Rect | null; // the stone cube: heavy, only Milo can push it
  keys: Spot[];     // every key must be picked up before the chest opens (1 or 2: a one- or two-lock chest)
  stars: Spot[];
  chest: Rect;      // the treasure chest: both heroes beside it with every key = level done
  spawn: { milo: Spot; toto: Spot }; // feet centre
}

export const CELL = 40, TOP = 20, COLS = 40, ROWS = 22;

interface GridLevel {
  id: string; name: string; hint: string; chapter: LevelDef["chapter"]; grid: string[];
  gates?: { by: Control | Control[] }[];
  slabs?: LevelDef["slabs"];
  switches?: LevelDef["switches"];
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
  if (gateRects.length !== (d.gates ?? []).length) throw new Error(`level ${d.id}: ${gateRects.length} gates in the grid, ${(d.gates ?? []).length} in the list`);
  // ladders: a column of H, topped by the = block it climbs through (or open air)
  const ladders: Ladder[] = [];
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    if (at(c, r) !== "H" || at(c, r - 1) === "H") continue;
    let n = 1; while (at(c, r + n) === "H") n++;
    const top = at(c, r - 1) === "=" ? TOP + (r - 1) * CELL : TOP + r * CELL;
    ladders.push({ x: c * CELL + CELL / 2, top, bottom: TOP + (r + n) * CELL });
  }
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
    switches: d.switches ?? [],
    slabs: d.slabs ?? [],
    gates: gateRects.map((rect, i) => ({ rect, by: d.gates![i].by })),
    stone: stones.length ? cell(stones[0][0], stones[0][1]) : null,
    keys: keys.map(([c, r]) => centre(c, r)),
    stars: find("*").map(([c, r]) => centre(c, r)),
    chest: { x: xc * CELL + CELL / 2 - 36, y: TOP + (xr + 1) * CELL - 54, w: 72, h: 54 },
    spawn: { milo: feet(mc, mr), toto: feet(tc, tr) },
  };
}

/** Chapter 1, the jungle meadow (levels 1-6). Chapters 2-4 come next. */
export const LEVELS: LevelDef[] = [
  fromGrid({
    id: "1", name: "Jungle Courtyard", chapter: 1,
    hint: "Toto jumps two blocks high, Milo only one: Milo takes the ladder. Pick up the key on the high ledge, then bring both explorers to the chest.",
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
    "........................................",
    "........................................",
    "........................................",
    "...................*....................",
    ".....................k..................",
    "...............=########................",
    "..*.......*....H........................",
    "..##...........H........................",
    "..##..M.T.##...H..................X.....",
    "########################################",
    "########################################",
    "########################################",
    ],
  }),
  fromGrid({
    id: "2", name: "Button Gate", chapter: 1,
    hint: "A button holds the gate open only while someone stands on it. Milo holds the left button while Toto walks through, then Toto holds the right one for Milo.",
    gates: [{ by: [{ button: 0 }, { button: 1 }] }],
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
    "...................##...................",
    "...................##...................",
    "...................##...................",
    "...................##...................",
    "...................##...................",
    "...*...............##...*...............",
    "................*..GG...................",
    "...................GG.........k.........",
    ".....M.T....b......GG...b..........X....",
    "########################################",
    "########################################",
    "########################################",
    ],
  }),
  fromGrid({
    id: "3", name: "Crawlspace Crossing", chapter: 1,
    hint: "Only Toto fits under the wall on all fours. On the far side, his button opens the gate up on Milo's ledge.",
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
    "...................##...................",
    "...................##...................",
    "...................GG...................",
    ".................*.GG...................",
    "...................GG...................",
    "...............=#########...............",
    "...............H...##...................",
    "...............H...##...................",
    "...............H...##............k...*..",
    "...............H...##............##.....",
    ".....M.T.......H....*..b.....X...##.....",
    "########################################",
    "########################################",
    "########################################",
    ],
  }),
  fromGrid({
    id: "4", name: "The Long Launch", chapter: 1,
    hint: "The gap is too wide for Toto. Milo picks him up (E) and throws him across (E again). Toto holds the button so the gate in the tunnel opens for Milo.",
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
    "........................................",
    "...............................*........",
    "........*...............................",
    "........................................",
    ".....M.T....................b.....k..X..",
    "##############=.....####=###############",
    "##############H.....####H###############",
    "##############H.....####H###############",
    "##############H.....GG..H###############",
    "##############H.....GG..H###############",
    "##############H..*..GG..H###############",
    "########################################",
    "########################################",
    "########################################",
    ],
  }),
  fromGrid({
    id: "5", name: "Hammer Passage", chapter: 1,
    hint: "Milo smashes cracked walls with his hammer (E, facing the wall). The key is behind the big one.",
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
    "..................#.....................",
    "..................#.....................",
    "...........####...#.....................",
    "............C.....#.....................",
    "............C.....#.....................",
    "............C.*...#.....................",
    "........=######...#.....................",
    "....*...H.........C.............*.......",
    "........H.........C.............##......",
    "...M.T..H.........C......k..X...##......",
    "########################################",
    "########################################",
    "########################################",
    ],
  }),
  fromGrid({
    id: "6", name: "Twin-Key Courtyard", chapter: 1,
    hint: "Two keys. Toto crawls into the pocket for one. Milo throws him over the gap for the other, and Toto comes back through the pit. The stone cube on the button keeps the gate open for both.",
    gates: [{ by: [{ button: 0 }] }],
    grid: [
    "........................................",
    "........................................",
    "........................................",
    "........................................",
    "........................................",
    "........................................",
    "........................................",
    "..................##....................",
    "..................##....................",
    "..................##....................",
    "####..............##....................",
    "...#..............##.......*............",
    "...#........*.....##....................",
    "...#..............GG....................",
    "...#..............GG....................",
    "*k.....M.T.o...b..GG.X..............k...",
    "########################=.....##########",
    "########################H.....##########",
    "########################H.....##########",
    "########################################",
    "########################################",
    "########################################",
    ],
  }),
];
export const LEVEL1 = LEVELS[0];
