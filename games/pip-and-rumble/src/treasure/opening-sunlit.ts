import type { LevelDef } from "../sim/types";

// Site coordinates use a tile column and the surface row, not a hero spawn row.
export const sunlitSites: {
  launch: [tileX: number, floorRow: number];
  target: [tileX: number, floorRow: number];
  socket: [tileX: number, floorRow: number];
  bridge: { start: number; end: number; row: number };
} = {
  launch: [8, 6],
  target: [12, 6],
  socket: [11, 6],
  bridge: { start: 13, end: 18, row: 6 },
};

// Milo starts on the upper terrace and cannot take Toto's crawl route; the
// shared crossing at the right end is the first way to reach the chest from
// either start. The trench has a dry bottom and broad steps back out.
const rows = [
  ".....................",
  ".....................",
  "##########...........",
  ".....................",
  "....####.............",
  ".....................",
  "#############.....###",
  "##############....###",
  "###############...###",
  "#####################",
];

export const sunlitLevel: LevelDef = {
  id: "JT02",
  name: "Sunlit Ruins",
  tiles: rows,
  spawns: { small: [2, 5], big: [2, 1] },
  doors: [{ id: "sun-shutter", x: 7, y: 0, h: 2 }],
  boxes: [{ x: 8, y: 0, big: true }],
  exit: { x: 18, y: 4, w: 3, h: 2 },
  // The launch marker and the bridge reward exploration without gating the win.
  stars: [{ x: 5, y: 1 }, { x: 8, y: 5 }, { x: 18, y: 5 }],
  hint: "Toto: crawl to the marked throwing spot and toss a coconut at the switch. Milo: push the boulder off the terrace onto the plate. Cross the bridge together.",
  solve: [],
};
