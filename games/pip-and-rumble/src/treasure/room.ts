import { World } from "../sim/world";
import { TILE, type CharInput, type LevelDef } from "../sim/types";

export const inputs = (): [CharInput, CharInput] => [
  { L:false, R:false, J:false, K:false }, { L:false, R:false, J:false, K:false },
];

const cols = 21;
const rows = 10;
export const firstRoom: LevelDef = {
  id: "MT01",
  name: "Temple Gate",
  tiles: Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) =>
    y >= 8 || (y >= 5 && x >= 12) || (y === 3 && x >= 13) ? "#" : "."
  ).join("")),
  spawns: { small:[7,7], big:[5,7] },
  boxes: [{ x:8, y:6, big:true }],
  doors: [{ id:"exit-gate", x:3, y:0, h:8 }],
  switches: [{ x:15, y:4, links:[] }],
  exit: { x:0, y:5, w:3, h:3 },
  stars: [{ x:17, y:4 }],
  hint: "Milo pushes the stone into the marked space. Toto jumps onto it and reaches the switch. Both return to the gate.",
  solve: [],
};

export class TreasureRoom extends World {
  private activated = false;
  constructor() { super(firstRoom); }
  override step(pair: [CharInput, CharInput]) {
    super.step(pair);
    this.activated ||= this.seated && this.s.switched[0];
  }
  get seated() {
    const b = this.s.boxes[0];
    return !b.gone && b.grounded && b.x + b.w >= 12*TILE-1 && b.y+b.h === 8*TILE;
  }
  get switched() { return this.activated; }
  override linkActive(id: string) {
    return id === "exit-gate" ? this.activated : super.linkActive(id);
  }
}
