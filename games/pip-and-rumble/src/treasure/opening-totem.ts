import type { LevelDef } from "../sim/types";

/** All sites use tile columns and floor rows, including the lift and shelf. */
export const totemSites: {
  brace: [number, number];
  latch: [number, number];
  plate: [number, number];
  ladder: { col: number; top: number; bottom: number };
  release: [number, number];
  totem: [number, number];
} = {
  totem: [1, 8],
  brace: [3, 8],
  latch: [11, 8],
  plate: [7, 8],
  ladder: { col: 7, top: 3, bottom: 8 },
  release: [10, 3],
};

export const totemLevel: LevelDef = {
  id: "JT03",
  name: "Totem Chamber",
  // The shield slot lies between the totem and Toto's start.
  spawns: { small: [5, 7], big: [2, 7] },
  tiles: Array.from({ length: 10 }, (_, y) => Array.from({ length: 21 }, (_, x) => {
    if (y >= 8) return "#";
    // A wide, one-way landing leaves enough headroom for Milo's return ladder.
    if (y === 3 && x >= 2 && x <= 11) return x >= 6 && x <= 8 ? "=" : "#";
    // Milo's lift plate and ladder are before this 32px-high passage.
    if (y === 6 && (x === 9 || x === 10)) return "#";
    return ".";
  }).join("")),
  doors: [{ id: "dart-lane", x: 6, y: 4, h: 4 }],
  // A linked lift holds its upper dock once called, instead of cycling.
  lifts: [{ id: "relay-lift", x: 12, y: 8, w: 3, y2: 3 }],
  // A return toward the starting side, up on the ledge, reunites the duo.
  exit: { x: 3, y: 0, w: 4, h: 3 },
  stars: [{ x: 1, y: 7 }, { x: 20, y: 7 }, { x: 2, y: 2 }],
  hint: "Milo: brace at the shield. Toto: turn the totem off, then ride the lift while Milo presses the plate. Drop his ladder and reunite at the chest.",
  solve: [],
};
