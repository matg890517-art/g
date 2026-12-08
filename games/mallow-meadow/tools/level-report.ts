/** Prints bot win rate and moves left for every level: npx tsx tools/level-report.ts [runs] */
import { Game } from "../src/engine/game";
import { LEVELS } from "../src/engine/levels";
import { playLevel } from "../tests/bot";
const runs = Number(process.argv[2] ?? 6);
for (const L of LEVELS) {
  const res: number[] = [];
  for (let i = 0; i < runs; i++) res.push(playLevel(new Game({ ...L, seed: L.seed + i * 7919 }), i + 1));
  const wins = res.filter((x) => x >= 0);
  console.log(`L${L.id} moves ${L.moves}  wins ${wins.length}/${runs}  movesLeft ${wins.join(",")}  losses-by-left ${res.filter((x) => x < 0).length}`);
}
