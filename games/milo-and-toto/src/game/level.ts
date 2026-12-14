// Level 1, "The Laser Gate". The world is 1600 × 900, the same size as the painted background
// (src/art/bg.png), so every solid below sits exactly on the ledge, crate or wall painted there.
export interface Rect { x: number; y: number; w: number; h: number }
export interface Ladder { x: number; top: number; bottom: number } // x = centre line
export interface Spot { x: number; y: number } // centre

export interface LevelDef {
  id: string;
  name: string;
  hint: string;
  ground: Rect[];   // never passable
  ledges: Rect[];   // solid, but a hero on a ladder climbs through them
  blocks: Rect[];   // crates, the statue, the laser turret: solid
  ladders: Ladder[];
  planks: Rect[];   // stone slabs: slide out of their housings while the red button is pressed; solid only when fully out
  housings: { rect: Rect; side: 1 | -1 }[]; // the carved blocks the slabs slide out of (side: which way the slab comes out)
  button: Rect;     // pressed by anything standing on it
  stone: Rect;      // heavy: only Milo can push it
  door: Rect;       // the gate: a hero with the key unlocks it, then it slides up (solid until it is high enough)
  key: Spot;
  stars: Spot[];
  beam: Rect;       // the laser: touching it while it is on zaps you
  lever: Rect;      // each new touch flips the laser off / on
  portal: Rect;     // both heroes inside = level done
  spawn: { milo: Spot; toto: Spot }; // feet centre
}

export const LEVEL1: LevelDef = {
  id: "1",
  name: "The Laser Gate",
  hint: "Milo's stone can hold the red button down for good, and the planks stay out. Toto takes the high road: the key opens the door, and the lever behind it switches the laser off for Milo. Touch it again and the laser comes back on.",
  ground: [
    { x: -40, y: 760, w: 400, h: 200 },   // left bank
    { x: 360, y: 800, w: 880, h: 160 },   // low middle
    { x: 1240, y: 760, w: 400, h: 200 },  // right bank (portal)
    { x: -40, y: -400, w: 40, h: 1400 },  // world edges
    { x: 1600, y: -400, w: 40, h: 1400 },
  ],
  ledges: [
    { x: 0, y: 440, w: 450, h: 28 },      // Milo's ledge, top left
    { x: 558, y: 565, w: 452, h: 28 },    // middle ledge
    { x: 1150, y: 440, w: 450, h: 28 },   // door ledge, top right
  ],
  blocks: [
    { x: 458, y: 755, w: 45, h: 45 },     // crate
    { x: 506, y: 708, w: 47, h: 92 },     // two crates
    { x: 896, y: 505, w: 40, h: 60 },     // stone statue
    { x: 947, y: 752, w: 36, h: 48 },     // laser turret
  ],
  ladders: [
    { x: 66, top: 440, bottom: 760 },
    { x: 791, top: 565, bottom: 800 },
    { x: 1520, top: 440, bottom: 760 },
  ],
  planks: [
    { x: 458, y: 492, w: 87, h: 16 },
    { x: 1035, y: 492, w: 90, h: 16 },
  ],
  housings: [
    { rect: { x: 412, y: 480, w: 46, h: 42 }, side: 1 },    // left slab slides out to the right
    { rect: { x: 1125, y: 480, w: 46, h: 42 }, side: -1 },  // right slab slides out to the left
  ],
  button: { x: 363, y: 432, w: 37, h: 8 },
  stone: { x: 238, y: 388, w: 52, h: 52 },
  door: { x: 1340, y: 330, w: 85, h: 110 },
  key: { x: 618, y: 514 },
  stars: [{ x: 500, y: 390 }, { x: 643, y: 730 }, { x: 1210, y: 385 }],
  beam: { x: 985, y: 762, w: 255, h: 16 },
  lever: { x: 1262, y: 728, w: 34, h: 32 },
  portal: { x: 1330, y: 670, w: 76, h: 90 },
  spawn: { milo: { x: 166, y: 440 }, toto: { x: 187, y: 760 } },
};

export const LEVELS = [LEVEL1];
