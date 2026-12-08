import { describe, expect, it } from "vitest";
import { Battle } from "../src/core/battle";
import { MISSIONS } from "../src/core/missions";

function play(n: number, seed: number) {
  const m = MISSIONS[n - 1];
  const b = new Battle(m, { seed, upgrades: { armor: 0, damage: 0, fuel: 0 }, unlockedShells: ["shell", "rocket", "cluster"], autoplay: true });
  let t = 0;
  while (!b.result && t < 600) {
    b.update(1 / 60);
    t += 1 / 60;
  }
  return { b, t };
}

describe("autoplay wins every mission", () => {
  for (const m of MISSIONS) {
    for (const seed of [1, 2, 3]) {
      it(`mission ${m.n} seed ${seed}`, () => {
        const { b, t } = play(m.n, seed);
        console.log(`m${m.n} s${seed}: ${b.result?.won ? "WON" : "LOST"} stars=${b.result?.stars} hp=${b.result?.hpPct} turns=${b.stats.turns} shots=${b.stats.playerShots} hits=${b.stats.playerHits} time=${t.toFixed(0)}s`);
        expect(b.result?.won).toBe(true);
      });
    }
  }
});
