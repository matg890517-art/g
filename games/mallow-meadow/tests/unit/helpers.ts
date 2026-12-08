import { Game } from "../../src/engine/game";
import type { LevelDef, ObjectiveDef } from "../../src/engine/types";

/** Base colour pattern with no line of three anywhere: colour = (c + 2r) % 6. */
export const baseColor = (r: number, c: number) => (c + 2 * r) % 6;

/**
 * Builds a fully fixed test board. `over` sets single cells, e.g. { "5,0": "3", "9,4": "B" }.
 * Uses the level layout characters (digits = fixed candy colours).
 */
export function board(over: Record<string, string> = {}, opts: Partial<LevelDef> = {}): Game {
  const rows: string[] = [];
  for (let r = 0; r < 10; r++) {
    let s = "";
    for (let c = 0; c < 9; c++) s += over[`${r},${c}`] ?? String(baseColor(r, c));
    rows.push(s);
  }
  const objectives: ObjectiveDef[] = opts.objectives ?? [{ kind: "color", color: 0, count: 999 }];
  return new Game({ id: 999, moves: 20, colors: 6, seed: 7, layout: rows, objectives, ...opts });
}

export const P = (r: number, c: number) => ({ r, c });
