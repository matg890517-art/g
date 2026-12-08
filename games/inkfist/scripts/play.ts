import { Sim } from "../src/core/sim";
import { playStage } from "../src/core/bot";
const stages = process.argv[2] ? [Number(process.argv[2])] : [0, 1, 2, 3];
const seeds = process.argv[3] ? [Number(process.argv[3])] : [1, 2];
for (const s of stages) for (const seed of seeds) {
  const t0 = Date.now();
  const r = playStage(Sim as any, s, seed, { log: !!process.env.LOG, freeRevives: Number(process.env.REV ?? 1) });
  console.log(`stage ${s + 1} seed ${seed}:`, JSON.stringify(r), `${Date.now() - t0}ms`);
}
