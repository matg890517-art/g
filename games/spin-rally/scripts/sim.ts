// Tuning helper: npx tsx scripts/sim.ts [human]
import { Autoplay } from '../src/core/autoplay';
import { arcadeCpu, classicCpu, DIFFICULTIES } from '../src/core/cpu';
import { LEVEL_COUNT, starTarget } from '../src/core/content';
import { Match } from '../src/core/match';
import { Rng, seedFrom } from '../src/core/rng';
import { STEP } from '../src/core/constants';

const human = process.argv.includes('human');
const reasons: Record<string, number> = {};

function play(m: Match, seed: number) {
  const ap = new Autoplay(seed, human);
  let pts = 0, won = 0, hits = 0, rallies = 0;
  let steps = 0;
  while (m.phase !== 'over' && steps < 120 * 60 * 30) {
    m.step(ap.input(m));
    steps++;
    for (const e of m.events) {
      if (e.t === 'point') { pts++; if (e.winner === 'you') won++; reasons[`${e.winner}:${e.reason}`] = (reasons[`${e.winner}:${e.reason}`] || 0) + 1; }
      if (e.t === 'hit') hits++;
      if (e.t === 'serve') rallies++;
    }
    m.events.length = 0;
  }
  return { pts, won, secs: steps * STEP, avgHits: hits / Math.max(1, rallies), done: m.phase === 'over', youWon: m.won };
}

for (let lv = 1; lv <= LEVEL_COUNT; lv++) {
  let tot = 0, w = 0, secs = 0, hits = 0, done = 0;
  const N = 20;
  for (let s = 0; s < N; s++) {
    const m = new Match({ kind: 'arcade', targetStars: starTarget(lv) }, arcadeCpu(lv, new Rng(seedFrom(lv, s))), seedFrom(lv, s, 7));
    const r = play(m, s + 1);
    tot += r.pts; w += r.won; secs += r.secs; hits += r.avgHits; if (r.done) done++;
  }
  console.log(`L${lv} target ${starTarget(lv)}: points won ${(100 * w / tot).toFixed(0)}%  avg ${(secs / N).toFixed(0)} s  ${(tot / N).toFixed(1)} pts  hits/rally ${(hits / N).toFixed(1)}  finished ${done}/${N}`);
}
for (const d of DIFFICULTIES) {
  let wins = 0, secs = 0;
  const N = 6;
  for (let s = 0; s < N; s++) {
    const m = new Match({ kind: 'classic', points: 11, bestOf: 1 }, classicCpu(d), seedFrom(99, s));
    const r = play(m, s + 3);
    if (r.youWon) wins++;
    secs += r.secs;
  }
  console.log(`classic ${d}: won ${wins}/${N}, avg ${(secs / N).toFixed(0)} s`);
}
console.log(reasons);
