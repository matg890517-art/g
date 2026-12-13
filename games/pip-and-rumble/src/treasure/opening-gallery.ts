import type { LevelDef } from "../sim/types";

export const gallerySites: {
  launch: [tileX: number, floorRow: number];
  target: [tileX: number, floorRow: number];
  socket: [tileX: number, floorRow: number];
  bridge: { start: number; end: number; row: number };
} = {
  launch: [13, 3],
  target: [9, 3],
  socket: [9, 6],
  bridge: { start: 4, end: 8, row: 6 },
};

// Both enter from the east. Toto clears the low overhead gallery while Milo
// breaks into the storeroom directly below it. The stone slides west on level
// ground (rather than falling from a terrace as in Sunlit Ruins).
const rows = [
  ".....................",
  "..............####...",
  ".....................",
  ".........============",
  ".....................",
  ".....................",
  "####....#############",
  "####....#############",
  "####....#############",
  "####....#############",
];

export const galleryLevel: LevelDef = {
  id: "JT04",
  name: "The Long Gallery",
  tiles: rows,
  spawns: {small:[18, 2],big:[18, 5]},
  doors: [{id:"sun-shutter",x:10,y:4,h:2}],
  breaks: [{x:16,y:4,h:2}],
  boxes: [{x:12,y:4,big:true}],
  exit: {x:0,y:4,w:4,h:2},
  stars: [{x:15,y:2},{x:11,y:5},{x:2,y:5}],
  hint: "Toto: crawl left to the throwing mark and hit the switch. Milo: break the cracked block, then push the stone left onto the socket. Meet at the chest across the bridge.",
  solve: [],
};
