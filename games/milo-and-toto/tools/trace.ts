// Dev helper: plays the recorded solve and prints both heroes every N frames. tsx tools/trace.ts [every]
import { LEVEL1 } from "../src/game/level";
import { World } from "../src/game/sim";
import { runner, SOLVE1 } from "../src/game/bot";
const every = Number(process.argv[2] ?? 30);
const w = new World(LEVEL1);
const a = runner(0, SOLVE1[0]), b = runner(1, SOLVE1[1]);
const f = (n: number) => n.toFixed(0);
try {
  while (w.s.status === "play" && w.s.frame < 60 * 120) {
    w.step([a.next(w), b.next(w)]);
    if (w.s.frame % every === 0 || w.events.length) {
      const [m, t] = w.s.heroes;
      console.log(`f${w.s.frame} M(${f(m.x + m.w / 2)},${f(m.y + m.h)}${m.grounded ? " g" : ""}${m.climb >= 0 ? " L" : ""}) #${a.at}  T(${f(t.x + t.w / 2)},${f(t.y + t.h)}${t.grounded ? " g" : ""}${t.climb >= 0 ? " L" : ""}) #${b.at}  stone ${f(w.s.stones[0].x + 26)} slabs ${w.s.slabT.map((v) => v.toFixed(1))} gate ${w.s.gateT[0].toFixed(1)} ${w.events.join(",")}`);
    }
  }
} catch (e) { console.log(String(e)); }
console.log(`status ${w.s.status} frame ${w.s.frame} stars ${w.starCount}`);
