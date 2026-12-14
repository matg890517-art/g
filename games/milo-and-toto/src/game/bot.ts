// A tiny scripted player for both heroes. The tests use it to play the level; ?autoplay shows the same solve.
import { World, noInput, type Input, type State } from "./sim";
import type { LevelDef } from "./level";

export type Cmd =
  | { go: number; tol?: number }                    // walk to this centre x, hopping up anything in the way
  | { hop: 1 | -1; frames?: number }                // jump while holding a direction
  | { jump: true }                                  // jump straight up and land again
  | { climb: "up" | "down" }                        // use the ladder you stand at
  | { hold: 1 | -1; until: (s: State) => boolean }  // keep walking (e.g. pushing the stone) until something is true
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

const laserOff = (s: State) => !s.laserOn;
const planksOut = (s: State) => s.planksT >= 1;
const stoneAt = (x: number) => (s: State) => s.stone.x + s.stone.w / 2 >= x;

/** The recorded solve of level 1 (used by the tests and by ?autoplay). */
export const SOLVE1: [Cmd[], Cmd[]] = [
  [ // Milo: push the stone onto the red button, climb down, wait at the laser, then the portal
    { hold: 1, until: stoneAt(381) },
    { go: 66 }, { climb: "down" },
    { go: 920 }, { until: laserOff },
    { go: 1368 },
  ],
  [ // Toto: star by the crates, key, star over the left plank, the high road, door, lever, portal
    { go: 643 }, { jump: true },
    { go: 791 }, { climb: "up" },
    { go: 590 }, { until: planksOut },
    { hop: -1, frames: 8 }, { go: 500 }, { jump: true },
    { go: 995 },
    { hop: 1, frames: 16 }, { go: 1085 },
    { hop: 1, frames: 16 }, { go: 1215 },
    { go: 1520 }, { climb: "down" },
    { go: 1279 }, { go: 1368 },
  ],
];
