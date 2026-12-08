/** Suggests move limits: npx tsx tools/tune-levels.ts [runs]. Bot plays with unlimited moves; we print p50/p80 of moves used. */
import { Game } from "../src/engine/game";
import { LEVELS } from "../src/engine/levels";
import { playLevel } from "../tests/bot";
const runs = Number(process.argv[2] ?? 12);
for (const L of LEVELS) {
  const used: number[] = [];
  for (let i = 0; i < runs; i++) {
    const g = new Game({ ...L, seed: L.seed + i * 7919 }); g.movesLeft = 300;
    const left = playLevel(g, i + 1); used.push(left < 0 ? 999 : 300 - left);
  }
  used.sort((a, b) => a - b);
  const p = (q: number) => used[Math.min(used.length - 1, Math.floor(q * used.length))];
  console.log(`${L.id}\t${L.moves}\tp50 ${p(0.5)}\tp80 ${p(0.8)}\tmax ${used[used.length - 1]}`);
}
