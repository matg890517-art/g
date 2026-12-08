// Balance check with a human-like aim error (not perfect aim): an average player should win most
// missions without revives. Missions 1–10 are played with no upgrades; from mission 11 the player
// has the upgrades a typical player can afford by then (see typicalUpgrades). Logs the numbers for tuning.
// Run with `pnpm run balance` (scripts/balance.mjs sets BALANCE=1 and AIM_ERR).
// One test per mission, yielding between battles: a single 2-minute blocking test times out Vitest's worker.
import { describe, expect, it } from "vitest";
import { Battle, type Upgrades } from "../src/core/battle";
import { MISSIONS } from "../src/core/missions";

/**
 * A careful estimate of what a player has bought on reaching mission n: a pass earns about 140 Coins
 * per mission, but players also spend on hints, repairs and skins, so we count only a part of it:
 * Armor and Firepower level 1 at missions 11–15, 2 at 16–20, 3 at 21–25.
 */
function typicalUpgrades(n: number): Upgrades {
  const l = n <= 10 ? 0 : Math.floor((n - 6) / 5);
  return { armor: l, damage: l, fuel: 0 };
}

const N = 20;
const rows: string[] = [];
let wins = 0;
let total = 0;

describe.skipIf(!process.env.BALANCE)("balance (human-like aim, typical upgrades)", () => {
  for (const m of MISSIONS) {
    it(`mission ${m.n}`, { timeout: 120000 }, async () => {
      const u = typicalUpgrades(m.n);
      let w = 0;
      let turns = 0;
      let hp = 0;
      for (let seed = 1; seed <= N; seed++) {
        // Let Vitest's worker talk to the runner between battles (a long blocking loop times it out).
        await new Promise((r) => setTimeout(r, 0));
        const b = new Battle(m, { seed, upgrades: u, unlockedShells: ["shell", "rocket", "cluster"], autoplay: true, autoplayError: Number(process.env.AIM_ERR ?? 6) });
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
      rows.push(`m${m.n}: win ${Math.round((w / N) * 100)}%  avg turns ${(turns / N).toFixed(1)}  avg hp on win ${w ? Math.round(hp / w) : 0}%  (armor ${u.armor}, firepower ${u.damage})`);
    });
  }

  it("wins most missions overall", () => {
    console.log("\n" + rows.join("\n"));
    expect(wins / total).toBeGreaterThan(0.6);
  });
});
