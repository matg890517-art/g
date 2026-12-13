import type { LevelDef } from "../sim/types";

/** Tile coordinates specify the vine's standing surface and the unfolded branch steps. */
export const canopySites: {
  vine: readonly [tileX:number,floorRow:number];
  steps: readonly (readonly [x:number,y:number])[];
} = {
  vine: [10, 4],
  steps: [[18, 7], [19, 7], [20, 7], [17, 6], [18, 6], [15, 5], [16, 5], [13, 4], [14, 4]],
};

export const canopyLevel: LevelDef = {
  id: "JT05",
  name: "Canopy Switchback",
  tiles: Array.from({ length: 10 }, (_, y) => Array.from({ length: 21 }, (_, x) => {
    if (y >= 8) return "#";
    // The canopy overhang faces right. Below it is an optional, Toto-only
    // root tunnel; the main route doubles back up around the east side.
    if (y === 4 && x <= 12) return "#";
    if (x <= 2 && y > 4) return "#";
    if (y === 6 && x >= 6 && x <= 9) return "#";
    if (x >= 9 && x <= 11 && y === 2) return "=";
    return ".";
  }).join("")),
  spawns: { small: [16, 7], big: [18, 7] },
  breaks: [{ x: 5, y: 0, h: 4 }],
  stars: [{ x: 4, y: 7 }, { x: 11, y: 1 }, { x: 1, y: 3 }],
  exit: { x: 0, y: 2, w: 4, h: 2 },
  solve: [],
  hint: "At the overhang, use Milo as a still step for Toto. Pull the canopy vine to unfold the way up, and wait on the upper perch while Milo climbs and breaks the obstruction on the upper path so both can reach the chest.",
};
