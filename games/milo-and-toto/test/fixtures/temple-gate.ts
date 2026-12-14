// The old "Temple Gate" room (2.2.0), kept as a test bed for the rules chapter 1 does not use yet:
// switches, sliding slabs, the coconut, the hand-up. Its art is in art/later. It returns, redrawn, in a later chapter.
import type { LevelDef } from "../../src/game/level";
import type { Cmd } from "../../src/game/bot";
import type { State } from "../../src/game/sim";

export const TEMPLE: LevelDef = {
  id: "temple", chapter: 3, grid: [], keys: [],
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
  stones: [{ x: 244, y: 400, w: 40, h: 40 }], movers: [],
  stars: [{ x: 630, y: 770 }, { x: 1100, y: 372 }, { x: 500, y: 390 }],
  chest: { x: 1404, y: 706, w: 72, h: 54 },
  spawn: { milo: { x: 190, y: 440 }, toto: { x: 187, y: 760 } },
};

const slabOut = (i: number) => (s: State) => s.slabT[i] >= 1;
const gateUp = (i: number) => (s: State) => s.gateT[i] >= 1;
const broken = (i: number) => (s: State) => s.broken[i] >= 0;
const stoneAt = (x: number) => (s: State) => s.stones[0].x + s.stones[0].w / 2 >= x;
const totoAt = (x: number, y: number) => (s: State) => { const t = s.heroes[1]; return t.grounded && Math.abs(t.x + t.w / 2 - x) < 6 && t.y + t.h === y; };
const thrown = (s: State) => { const t = s.heroes[1]; return !s.carry && t.grounded && t.y + t.h === 440; };
const miloUp = (s: State) => { const m = s.heroes[0]; return !m.lift && m.grounded && m.y + m.h === 485; };

/** Its recorded solve. */
export const TEMPLE_SOLVE: [Cmd[], Cmd[]] = [
  [ // Milo: cube onto the button, jump over it onto the slab (star), smash the wall, carry and launch Toto, get pulled up, gate, treasure
    { hold: 1, until: stoneAt(381) },
    { until: slabOut(0) }, { hop: 1, frames: 24 },
    { go: 500 }, { jump: true },
    { go: 846 }, { act: true },                       // hammer
    { go: 960 }, { until: totoAt(960, 565) }, { act: true },   // pick Toto up
    { go: 986 }, { act: true },                       // launch him onto the gate ledge
    { until: miloUp },                                // Toto pulls Milo up onto the slab
    { until: gateUp(0) }, { go: 1520 }, { climb: "down" },
    { go: 1330 },
  ],
  [ // Toto: star, crawl under the low wall, up the ladder, ride Milo, switch, coconut, pull Milo up, gate, treasure
    { go: 791 }, { climb: "up" },
    { until: broken(1) }, { go: 960 },
    { until: (s) => s.carry }, { until: thrown },
    { go: 1307 }, { jump: true },                     // touch the switch on the bracket: the right slab slides out
    { go: 1168 }, { face: 1 }, { act: true },         // coconut at the high switch: the gate goes up
    { until: slabOut(1) }, { go: 1050 },              // down onto the slab
    { act: true },                                    // give Milo a hand up
    { go: 1520 }, { climb: "down" },
    { until: (s) => s.heroes[0].x + 22 < 1345 }, { go: 1378 },   // step up beside the chest once Milo is in front of it
  ],
];
