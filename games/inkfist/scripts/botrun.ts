/** Dev helper: the bot plays stages headless and prints the results. `pnpm exec tsx scripts/botrun.ts [stages] [seeds] [talentLevel]` */
import { Sim } from "../src/core/sim";
import { playStage } from "../src/core/bot";
import { STAGES } from "../src/core/data";

const stages = (process.argv[2] ?? STAGES.map((_, i) => i + 1).join(",")).split(",").map(Number);
const seeds = (process.argv[3] ?? "1,2,3,4,5,6").split(",").map(Number);
const tl = Number(process.argv[4] ?? 0);
for (const n of stages) {
  const rows = seeds.map((seed) => {
    const r = playStage(Sim as any, n - 1, seed, { freeRevives: 1, talents: tl ? { health: tl, power: tl, healing: tl, block: tl } : undefined } as any);
    return `${seed}:${r.status === "won" ? "W" : "L"} t${Math.round(r.time)} rev${r.revives} hp${r.hp}/${r.hpMax} c${r.coins} lv${r.level}`;
  });
  console.log(`${n} ${STAGES[n - 1].name.padEnd(15)} ${rows.join("  ")}`);
}
