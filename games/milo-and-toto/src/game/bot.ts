// A tiny scripted player for both heroes. The tests use it to play the level; ?autoplay shows the same solve.
import { World, noInput, type Input, type State } from "./sim";
import type { LevelDef } from "./level";

export type Cmd =
  | { go: number; tol?: number }                    // walk to this centre x, hopping up anything in the way
  | { hop: 1 | -1; frames?: number }                // jump while holding a direction
  | { jump: true }                                  // jump straight up and land again
  | { climb: "up" | "down" }                        // use the ladder you stand at
  | { hold: 1 | -1; until: (s: State) => boolean }  // keep walking (e.g. pushing the stone) until something is true
  | { act: true }                                   // press the action key once and wait until the action is over
  | { face: 1 | -1 }                                // turn round (one short step)
  | { wait: number }
  | { until: (s: State) => boolean };

export interface Runner { next(w: World): Input; done: boolean; at: number }

export function runner(who: 0 | 1, script: Cmd[]): Runner {
  let i = 0, t = 0, lastX = NaN, still = 0, started = false;
  const r: Runner = {
    done: false, at: 0,
    next(w) {
      const h = w.s.heroes[who], inp = noInput();
      while (i < script.length) {
        const c = script[i], cx = h.x + h.w / 2;
        const finish = () => { i++; t = 0; still = 0; started = false; lastX = NaN; };
        if ("go" in c) {
          if (Math.abs(cx - c.go) <= (c.tol ?? 3) && h.climb < 0 && h.grounded) { finish(); continue; }
          if (cx < c.go) inp.right = true; else inp.left = true;
          still = h.grounded && Math.abs(h.x - lastX) < 0.01 ? still + 1 : 0;
          lastX = h.x;
          if (still >= 2) { inp.up = !h.upWas; still = 0; }
          if (++t > 60 * 20) throw new Error(`hero ${who}: can't reach x ${c.go} (at ${cx.toFixed(0)})`);
          break;
        }
        if ("hop" in c) {
          if (t === 0) { inp.up = true; }
          if (c.hop > 0) inp.right = true; else inp.left = true;
          if (++t >= (c.frames ?? 12)) finish();
          break;
        }
        if ("jump" in c) {
          if (t === 0) inp.up = true;
          if (++t > 4 && h.grounded) { finish(); continue; }
          break;
        }
        if ("climb" in c) {
          if (c.climb === "up") inp.up = true; else inp.down = true;
          if (h.climb >= 0) started = true;
          if (started && h.climb < 0) { finish(); continue; }
          if (++t > 60 * 10) throw new Error(`hero ${who}: no ladder here (x ${cx.toFixed(0)})`);
          break;
        }
        if ("hold" in c) {
          if (c.until(w.s)) { finish(); continue; }
          if (c.hold > 0) inp.right = true; else inp.left = true;
          if (++t > 60 * 20) throw new Error(`hero ${who}: hold never finished (cmd ${i})`);
          break;
        }
        if ("act" in c) {
          if (t === 0) inp.act = true;
          if (++t > 2 && h.busy === 0 && !h.lift) { finish(); continue; }
          if (t > 60 * 5) throw new Error(`hero ${who}: action never finished`);
          break;
        }
        if ("face" in c) {
          if (h.face === c.face) { finish(); continue; }
          if (c.face > 0) inp.right = true; else inp.left = true;
          break;
        }
        if ("wait" in c) { if (++t > c.wait) { finish(); continue; } break; }
        if ("until" in c) { if (c.until(w.s)) { finish(); continue; } if (++t > 60 * 60) throw new Error(`hero ${who}: waited too long (cmd ${i})`); break; }
      }
      r.done = i >= script.length;
      r.at = i;
      return inp;
    },
  };
  return r;
}

export interface BotResult { status: string; frame: number; stars: number; world: World }

/** Plays both scripts together; stops at a win, a zap or maxFrames. Throws if a script gets stuck. */
export function play(level: LevelDef, scripts: [Cmd[], Cmd[]], maxFrames = 60 * 120): BotResult {
  const w = new World(level);
  const a = runner(0, scripts[0]), b = runner(1, scripts[1]);
  while (w.s.status === "play" && w.s.frame < maxFrames) w.step([a.next(w), b.next(w)]);
  return { status: w.s.status, frame: w.s.frame, stars: w.starCount, world: w };
}

const slabOut = (i: number) => (s: State) => s.slabT[i] >= 1;
const gateUp = (i: number) => (s: State) => s.gateT[i] >= 1;
const broken = (i: number) => (s: State) => s.broken[i] >= 0;
const stoneAt = (x: number) => (s: State) => s.stone.x + s.stone.w / 2 >= x;
const totoAt = (x: number, y: number) => (s: State) => { const t = s.heroes[1]; return t.grounded && Math.abs(t.x + t.w / 2 - x) < 6 && t.y + t.h === y; };
const thrown = (s: State) => { const t = s.heroes[1]; return !s.carry && t.grounded && t.y + t.h === 440; };
const miloUp = (s: State) => { const m = s.heroes[0]; return !m.lift && m.grounded && m.y + m.h === 485; };

/** The recorded solve of level 1 (used by the tests and by ?autoplay). */
export const SOLVE1: [Cmd[], Cmd[]] = [
  [ // Milo: cube onto the button, jump over it onto the slab (star), smash the wall, carry and launch Toto, get pulled up, gate, treasure
    { hold: 1, until: stoneAt(381) },
    { until: slabOut(0) }, { hop: 1, frames: 24 },
    { go: 500 }, { jump: true },
    { go: 846 }, { act: true },                       // hammer
    { go: 960 }, { until: totoAt(960, 565) }, { act: true },   // pick Toto up
    { go: 986 }, { act: true },                       // launch him onto the gate ledge
    { until: miloUp },                                // Toto pulls Milo up onto the slab
    { until: gateUp(0) }, { go: 1520 }, { climb: "down" },
    { go: 1330 },
  ],
  [ // Toto: star, crawl under the low wall, up the ladder, ride Milo, switch, coconut, pull Milo up, gate, treasure
    { go: 791 }, { climb: "up" },
    { until: broken(1) }, { go: 960 },
    { until: (s) => s.carry }, { until: thrown },
    { go: 1307 }, { jump: true },                     // touch the switch on the bracket: the right slab slides out
    { go: 1168 }, { face: 1 }, { act: true },         // coconut at the high switch: the gate goes up
    { until: slabOut(1) }, { go: 1050 },              // down onto the slab
    { act: true },                                    // give Milo a hand up
    { go: 1520 }, { climb: "down" },
    { until: (s) => s.heroes[0].x + 22 < 1345 }, { go: 1378 },   // step up beside the chest once Milo is in front of it
  ],
];
