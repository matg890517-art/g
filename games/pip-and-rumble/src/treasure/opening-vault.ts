import type { LevelDef } from "../sim/types";

/** Coordinates are tile columns and floor rows. The target hangs above the lower aisle. */
export const vaultSites: {
  brace: [number, number];
  latch: [number, number];
  plate: [number, number];
  ladder: { col: number; top: number; bottom: number };
  release: [number, number];
  totem: [number, number];
  launch: [number, number];
} = {
  totem: [19, 8],
  brace: [17, 8],
  launch: [9, 7],
  latch: [5, 6],
  plate: [13, 8],
  ladder: { col: 13, top: 3, bottom: 8 },
  release: [5, 3],
};

export const vaultLevel: LevelDef = {
  id: "JT06",
  name: "Echo Vault",
  spawns: { small: [15, 7], big: [18, 7] },
  tiles: Array.from({ length: 10 }, (_, y) => Array.from({ length: 21 }, (_, x) => {
    if (y >= 8) return "#";
    // Upper gallery returns right across the puzzle, with a one-way ladder hatch.
    if (y === 3 && x >= 4 && x <= 19) return x >= 12 && x <= 14 ? "=" : "#";
    // The low throat stops Milo at the plate, even after the shutter opens.
    if (y === 6 && (x === 11 || x === 12)) return "#";
    // Jump up to the throw perch from its left or straight through from beneath.
    if (y === 7 && x >= 8 && x <= 10) return "=";
    return ".";
  }).join("")),
  doors: [{ id: "dart-lane", x: 14, y: 4, h: 4 }],
  lifts: [{ id: "relay-lift", x: 1, y: 8, w: 3, y2: 3 }],
  exit: { x: 15, y: 0, w: 4, h: 3 },
  stars: [{ x: 20, y: 7 }, { x: 0, y: 7 }, { x: 19, y: 2 }],
  hint: "Milo: brace so Toto can crawl through. Toto: climb the low perch and hit the hanging switch with a coconut. Then use Milo’s lift plate and drop his ladder from the gallery.",
  solve: [],
};
