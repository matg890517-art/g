import { describe, expect, it } from "vitest";
import { LEVELS } from "../src/levels/levels";
import { validateLevel } from "../src/logic/level";
import { LevelRun } from "../src/logic/game";
import { playLevel } from "../src/logic/bot";

const SEEDS = Array.from({ length: 20 }, (_, i) => 1000 + i * 7);

describe("chapter 1 levels", () => {
  it("has 20 levels with ids 1..20", () => {
    expect(LEVELS.map((l) => l.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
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
