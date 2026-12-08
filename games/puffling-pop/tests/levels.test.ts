import { describe, expect, it } from "vitest";
import { LEVELS } from "../src/levels/levels";
import { validateLevel } from "../src/logic/level";
import { LevelRun } from "../src/logic/game";
import { playLevel } from "../src/logic/bot";
import { CHAPTERS } from "../src/levels/chapters";
import { boardFromGrid } from "../src/logic/level";

const SEEDS = Array.from({ length: 20 }, (_, i) => 1000 + i * 7);

describe("levels", () => {
  it("has 40 levels with ids 1..40, two chapters of 20", () => {
    expect(LEVELS.map((l) => l.id)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    expect(CHAPTERS.map((c) => [c.first, c.last])).toEqual([[1, 20], [21, 40]]);
  });

  it("new bubble types come in order: stone 6, ice 11, fire 21, fish 27", () => {
    const first = (ch: string) => LEVELS.find((l) => l.grid.some((row) => row.split(" ").includes(ch)))?.id;
    expect(first("S")).toBe(6);
    expect([1, 2, 3, 4, 5].map((n) => first(String(n))).filter(Boolean).sort((a, b) => a! - b!)[0]).toBe(11);
    expect(first("F")).toBe(21);
    expect(first("+")).toBe(27);
    for (const l of LEVELS) expect(boardFromGrid(l.grid).creatures(), `level ${l.id}`).toBeGreaterThan(0);
  });

  for (const def of LEVELS) {
    it(`level ${def.id} "${def.name}" is valid and the bot can win it`, () => {
      expect(validateLevel(def)).toEqual([]);
      let wins = 0;
      let firstWin = -1;
      for (const seed of SEEDS) {
        const g = playLevel(new LevelRun(def, seed), { noiseSeed: seed });
        if (g.won) { wins++; if (firstWin < 0) firstWin = seed; }
        if (wins >= 1) break; // one win is enough to prove the level can be finished
      }
      expect(wins, `bot could not win level ${def.id} in ${SEEDS.length} seeds`).toBeGreaterThanOrEqual(1);
    });
  }
});
