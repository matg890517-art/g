// Balance check with a human-like aim error (not perfect aim): an average new player
// (no upgrades, no revives) should win most missions. Logs the numbers for tuning.
import { describe, expect, it } from "vitest";
import { Battle } from "../src/core/battle";
import { MISSIONS } from "../src/core/missions";

describe.skipIf(!process.env.BALANCE)("balance (human-like aim, no upgrades)", () => {
  it("wins most missions", { timeout: 300000 }, () => {
    let wins = 0;
    let total = 0;
    const rows: string[] = [];
    for (const m of MISSIONS) {
      let w = 0;
      let turns = 0;
      let hp = 0;
      const N = 20;
      for (let seed = 1; seed <= N; seed++) {
        const b = new Battle(m, { seed, upgrades: { armor: 0, damage: 0, fuel: 0 }, unlockedShells: ["shell", "rocket", "cluster"], autoplay: true, autoplayError: Number(process.env.AIM_ERR ?? 6) });
        let t = 0;
        while (!b.result && t < 900) {
          b.update(1 / 30);
          t += 1 / 30;
        }
        if (b.result?.won) {
          w++;
          hp += b.result.hpPct;
        }
        turns += b.stats.turns;
      }
      wins += w;
      total += N;
      rows.push(`m${m.n}: win ${Math.round((w / N) * 100)}%  avg turns ${(turns / N).toFixed(1)}  avg hp on win ${w ? Math.round(hp / w) : 0}%`);
    }
    console.log(rows.join("\n"));
    expect(wins / total).toBeGreaterThan(0.6);
  });
});
