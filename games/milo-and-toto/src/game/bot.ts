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

const gateUp = (i: number) => (s: State) => s.gateT[i] >= 1;
const broken = (i: number) => (s: State) => s.broken[i] > 0.5;
const cx = (s: State, who: 0 | 1) => s.heroes[who].x + s.heroes[who].w / 2;
const feet = (s: State, who: 0 | 1) => s.heroes[who].y + s.heroes[who].h;
const landed = (who: 0 | 1, y: number, minX = -1e9) => (s: State) => s.heroes[who].grounded && s.heroes[who].climb < 0 && feet(s, who) === y && cx(s, who) > minX;
const thrownTo = (y: number, minX: number) => (s: State) => !s.carry && landed(1, y, minX)(s);

/** The recorded solve of each level (the tests play them; ?autoplay shows them). [Milo, Toto] */
export const SOLVES: Record<string, [Cmd[], Cmd[]]> = {
  "1": [ // Milo hops the step (star), takes the ladder (key, star), drops off the end; Toto hops the pillar (star) and follows
    [{ go: 620 }, { climb: "up" }, { go: 900 }, { go: 1000 }, { go: 1280 }],
    [{ go: 100 }, { go: 620 }, { climb: "up" }, { go: 780 }, { go: 1000 }, { go: 1430 }],
  ],
  "2": [ // Milo holds the left button while Toto goes through; Toto holds the right one for Milo
    [{ go: 140 }, { jump: true }, { go: 500 }, { until: (s) => s.pressed[1] }, { go: 660 }, { jump: true }, { go: 1220 }, { go: 1380 }],
    [{ until: gateUp(0) }, { go: 980 }, { until: (s) => cx(s, 0) > 900 }, { jump: true }, { go: 1540 }],
  ],
  "3": [ // Milo climbs to the gate and waits; Toto crawls under the wall and stands on the button
    [{ go: 620 }, { climb: "up" }, { go: 700 }, { until: gateUp(0) }, { go: 1060 }, { go: 1085 }],
    [{ go: 940 }, { until: (s) => cx(s, 0) > 850 }, { go: 1340 }, { go: 1500 }, { jump: true }, { go: 1240 }],
  ],
  "4": [ // Milo throws Toto over the gap, then climbs down into the pit and waits at the gate
    [{ go: 340 }, { jump: true }, { go: 560 }, { until: landed(1, 540) }, { act: true }, { go: 582 }, { face: 1 }, { act: true },
      { until: thrownTo(540, 800) }, { climb: "down" }, { go: 700 }, { until: gateUp(0) }, { go: 980 }, { climb: "up" }, { go: 1415 }],
    [{ go: 340 }, { jump: true }, { go: 540 }, { until: (s) => s.carry }, { until: thrownTo(540, 800) }, { go: 1260 }, { jump: true },
      { go: 1140 }, { until: (s) => feet(s, 0) === 540 && cx(s, 0) > 900 }, { go: 1380 }, { go: 1565 }],
  ],
  "5": [ // Milo smashes the wall on the ledge (star), then the big one (key)
    [{ go: 180 }, { jump: true }, { go: 340 }, { climb: "up" }, { go: 455 }, { face: 1 }, { act: true }, { go: 580 }, { go: 340 }, { climb: "down" },
      { go: 695 }, { face: 1 }, { act: true }, { go: 900 }, { until: (s) => s.stars[2] && s.keys[0] }, { go: 1075 }],
    [{ until: broken(1) }, { go: 1300 }, { go: 1215 }],
  ],
  "6": [ // Milo pushes the cube onto the button (the gate stays open), then throws Toto over the gap from the pit's edge
    [{ hold: 1, until: (s) => !!s.stone && s.stone.x + 20 >= 619 }, { hop: 1, frames: 40 }, { go: 975 }, { until: (s) => Math.abs(cx(s, 1) - 958) < 4 && s.heroes[1].grounded }, { act: true },
      { face: 1 }, { act: true }, { until: thrownTo(660, 1200) }, { go: 930 }],
    [{ go: 25 }, { go: 500 }, { jump: true }, { until: gateUp(0) }, { go: 958 }, { until: (s) => s.carry }, { until: thrownTo(660, 1200) },
      { go: 1460 }, { go: 980 }, { climb: "up" }, { go: 975 }],
  ],
};
export const SOLVE1 = SOLVES["1"];
