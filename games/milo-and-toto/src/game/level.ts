// Level 1, "The Temple Gate". The world is 1600 × 900, the same size as the painted background
// (src/art/bg.png), so the ground, ledges, crates and ladders below sit exactly on the ones painted there.
// Everything else (walls, slabs, switches, the gate) is drawn by the game on top.
export interface Rect { x: number; y: number; w: number; h: number }
export interface Ladder { x: number; top: number; bottom: number } // x = centre line
export interface Spot { x: number; y: number } // centre

/** What drives a slab or a gate: a pressure button (on while something stands on it) or a switch (each new touch or coconut flips it). */
export type Control = { button: number } | { switch: number };

export interface LevelDef {
  id: string;
  name: string;
  hint: string;
  ground: Rect[];   // never passable
  ledges: Rect[];   // solid, but a hero on a ladder climbs through them
  blocks: Rect[];   // crates: solid
  walls: Rect[];    // plain stone walls: solid. A wall that stops 32 px above the floor is a crawlspace only Toto fits through
  cracked: Rect[];  // cracked walls: solid until Milo smashes them with his hammer
  ladders: Ladder[];
  buttons: Rect[];  // pressed by anything standing on it (a hero or the stone cube)
  switches: { rect: Rect; mount?: Rect; hang?: boolean }[]; // flipped by each new touch, or by Toto's coconut; mount = its stone bracket (hang: the lever hangs under it)
  slabs: { rect: Rect; housing: Rect; side: 1 | -1; by: Control }[];  // slide out of their housing while their control is on; solid only all the way out
  gates: { rect: Rect; by: Control }[];       // slide up while their control is on; solid until high enough
  stone: Rect;      // the stone cube: heavy, only Milo can push it
  stars: Spot[];
  chest: Rect;      // the treasure chest: both heroes standing just left of it = level done
  spawn: { milo: Spot; toto: Spot }; // feet centre
}

export const LEVEL1: LevelDef = {
  id: "1",
  name: "The Temple Gate",
  hint: "Milo's stone cube holds the button down so his slab stays out. Toto crawls under the low wall and climbs up. Milo smashes the cracked wall, then throws Toto onto the high ledge. Toto's switch brings the right slab out, and he pulls Milo up onto it. A coconut flips the high switch that opens the gate.",
  ground: [
    { x: -40, y: 760, w: 400, h: 200 },   // left bank
    { x: 360, y: 800, w: 880, h: 160 },   // low middle
    { x: 1240, y: 760, w: 400, h: 200 },  // right bank (treasure chest)
    { x: -40, y: -400, w: 40, h: 1400 },  // world edges
    { x: 1600, y: -400, w: 40, h: 1400 },
  ],
  ledges: [
    { x: 0, y: 440, w: 450, h: 28 },      // Milo's ledge, top left
    { x: 558, y: 565, w: 452, h: 28 },    // middle ledge
    { x: 1150, y: 440, w: 450, h: 28 },   // gate ledge, top right
  ],
  blocks: [
    { x: 458, y: 755, w: 45, h: 45 },     // crate
    { x: 506, y: 708, w: 47, h: 92 },     // two crates
  ],
  walls: [
    { x: 680, y: 593, w: 80, h: 167 },    // hangs from the middle ledge to one block (40 px) above the floor: Toto's crawlspace
    { x: 1240, y: 468, w: 46, h: 292 },   // closes the way along the ground to the treasure
  ],
  cracked: [
    { x: 98, y: 320, w: 40, h: 120 },     // by the top of the left ladder (keeps Toto off Milo's ledge)
    { x: 872, y: 445, w: 40, h: 120 },    // on the middle ledge, in everyone's way
  ],
  ladders: [
    { x: 66, top: 440, bottom: 760 },
    { x: 791, top: 565, bottom: 800 },
    { x: 1520, top: 440, bottom: 760 },
  ],
  buttons: [{ x: 363, y: 432, w: 37, h: 8 }],
  switches: [
    { rect: { x: 1290, y: 300, w: 34, h: 32 }, mount: { x: 1285, y: 274, w: 44, h: 26 }, hang: true }, // 0: hangs over the gate ledge: Toto jumps to it (Milo walks under); brings the right slab out
    { rect: { x: 1298, y: 196, w: 34, h: 32 }, mount: { x: 1293, y: 228, w: 44, h: 26 } }, // 1: high up, only a coconut (or a flying Toto) reaches it
  ],
  slabs: [
    { rect: { x: 458, y: 492, w: 87, h: 16 }, housing: { x: 412, y: 480, w: 46, h: 42 }, side: 1, by: { button: 0 } },
    { rect: { x: 1035, y: 485, w: 90, h: 16 }, housing: { x: 1125, y: 473, w: 46, h: 42 }, side: -1, by: { switch: 0 } },
  ],
  gates: [{ rect: { x: 1340, y: 330, w: 85, h: 110 }, by: { switch: 1 } }],
  stone: { x: 244, y: 400, w: 40, h: 40 },
  stars: [{ x: 630, y: 770 }, { x: 1100, y: 372 }, { x: 500, y: 390 }],
  chest: { x: 1404, y: 706, w: 72, h: 54 },
  spawn: { milo: { x: 190, y: 440 }, toto: { x: 187, y: 760 } },
};

export const LEVELS = [LEVEL1];
