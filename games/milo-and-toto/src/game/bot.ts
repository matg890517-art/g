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
const swOn = (i: number) => (s: State) => s.switchOn[i];
const moverAt = (i: number, t: number) => (s: State) => s.moverT[i] === t;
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
    [{ hold: 1, until: (s) => s.stones[0].x + 20 >= 619 }, { hop: 1, frames: 40 }, { go: 975 }, { until: (s) => Math.abs(cx(s, 1) - 958) < 4 && s.heroes[1].grounded }, { act: true },
      { face: 1 }, { act: true }, { until: thrownTo(660, 1200) }, { go: 930 }],
    [{ go: 25 }, { go: 500 }, { jump: true }, { until: gateUp(0) }, { go: 958 }, { until: (s) => s.carry }, { until: thrownTo(660, 1200) },
      { go: 1460 }, { go: 980 }, { climb: "up" }, { go: 975 }],
  ],
  // ---- chapter 2: the canopy ----
  "7": [ // Toto's coconut flips the high switch; the gate opens for both
    [{ until: gateUp(0) }, { go: 1140 }, { go: 1240 }],
    [{ go: 140 }, { go: 400 }, { face: 1 }, { act: true }, { go: 740 }, { jump: true }, { until: gateUp(0) }, { go: 1560 }, { go: 1420 }],
  ],
  "8": [ // both ride the moving stone over the ditch (the key is on the way); Toto first fetches the star down in the ditch
    [{ go: 405 }, { until: (s) => s.stars[2] && feet(s, 1) === 700 && s.heroes[1].climb < 0 }, { until: (s) => s.moverT[0] === 0 && s.moverWait[0] > 0.45 }, { go: 470 },
      { until: moverAt(0, 1) }, { go: 1250 }, { until: (s) => s.stars[1] }, { go: 1300 }],
    [{ until: (s) => s.moverT[0] > 0.5 && s.moverDir[0] > 0 }, { go: 620 }, { go: 420 }, { climb: "up" }, { until: (s) => s.moverT[0] === 0 && s.moverWait[0] > 0.45 }, { go: 545 },
      { until: (s) => cx(s, 1) >= 980 }, { jump: true }, { until: moverAt(0, 1) }, { go: 1560 }, { go: 1480 }],
  ],
  "9": [ // Milo pushes the cube off the high ground onto the button; the gate stays open for both
    [{ hold: 1, until: (s) => s.stones[0].y > 700 }, { go: 700 }, { jump: true }, { go: 1100 }, { until: (s) => s.stars[2] }, { go: 1320 }],
    [{ go: 20 }, { until: (s) => s.stones[0].y > 700 }, { go: 1180 }, { go: 1560 }, { go: 1470 }],
  ],
  "10": [ // Toto flips the switch (gate A up), both go in, then Toto's coconut flips it back over the low wall (gate B up)
    [{ go: 60 }, { jump: true }, { until: gateUp(0) }, { go: 780 }, { jump: true }, { go: 600 }, { until: gateUp(1) }, { go: 1420 }, { jump: true }, { go: 1440 }],
    [{ go: 60 }, { jump: true }, { go: 380 }, { jump: true }, { until: gateUp(0) }, { go: 820 }, { until: (s) => cx(s, 0) < 700 }, { go: 650 }, { face: -1 }, { act: true },
      { until: gateUp(1) }, { go: 1340 }, { until: (s) => s.stars[2] }, { go: 1580 }],
  ],
  "11": [ // Toto crawls to the switch (gate 0 up); Milo pushes the cube through onto the button (gate 1 up)
    [{ until: gateUp(0) }, { hold: 1, until: (s) => s.stones[0].x >= 1201 }, { hop: 1, frames: 30 }, { go: 1470 }],
    [{ go: 340 }, { go: 140 }, { go: 860 }, { jump: true }, { until: gateUp(1) }, { go: 1140 }, { jump: true }, { go: 1440 }],
  ],
  "12": [ // Milo throws Toto over the gap; Toto's coconut flips the high switch; the moving stone carries Milo over
    [{ go: 490 }, { until: (s) => s.stars[2] && Math.abs(cx(s, 1) - 490) <= 3 && feet(s, 1) === 660 && s.heroes[1].grounded }, { act: true }, { face: 1 }, { act: true },
      { until: thrownTo(660, 760) }, { go: 560 }, { until: (s) => s.moverT[0] > 0.5 }, { jump: true }, { until: moverAt(0, 1) }, { go: 1380 }],
    [{ go: 60 }, { go: 400 }, { go: 620 }, { go: 500 }, { climb: "up" }, { go: 490 }, { until: (s) => s.carry }, { until: thrownTo(660, 760) },
      { go: 1220 }, { jump: true }, { go: 900 }, { face: 1 }, { act: true }, { until: moverAt(0, 1) }, { go: 1540 }],
  ],
  // ---- chapter 3: the ruins ----
  "13": [ // Toto jumps onto the ledge and pulls Milo up; Milo smashes the chamber door, then the tall wall
    [{ go: 905 }, { until: (s) => feet(s, 0) === 700 && !s.heroes[0].lift && s.heroes[0].grounded }, { go: 585 }, { face: -1 }, { act: true },
      { until: (s) => s.keys[0] }, { go: 1170 }, { face: 1 }, { act: true }, { go: 1320 }],
    [{ go: 860 }, { until: (s) => feet(s, 0) === 780 && Math.abs(cx(s, 0) - 905) <= 3 }, { act: true },
      { until: broken(0) }, { go: 470 }, { go: 500 }, { go: 1020 }, { jump: true }, { until: broken(1) }, { go: 1490 }],
  ],
  "14": [ // Toto's button sends the moving stone over with Milo; Milo's button opens the lower gate; Toto climbs up
    [{ go: 700 }, { until: moverAt(0, 1) }, { go: 900 }, { jump: true }, { go: 1180 }, { until: (s) => feet(s, 1) === 500 }, { go: 1250 }],
    [{ go: 100 }, { go: 180 }, { go: 500 }, { until: (s) => feet(s, 0) === 500 && cx(s, 0) > 980 }, { go: 1060 }, { until: gateUp(0) },
      { go: 1380 }, { jump: true }, { go: 1500 }, { climb: "up" }, { go: 1420 }],
  ],
  "15": [ // Milo pushes the cube onto the button and hops onto the rising lift, where Toto waits
    [{ go: 220 }, { jump: true }, { hold: 1, until: (s) => s.pressed[0] }, { hop: 1, frames: 45 }, { hold: 1, until: (s) => cx(s, 0) >= 790 }, { until: moverAt(0, 1) }, { go: 1050 }, { until: (s) => s.stars[0] }, { go: 1180 }],
    [{ until: moverAt(0, 1) }, { go: 1490 }, { go: 1340 }],
  ],
  "16": [ // the cube holds gate 0; Toto's coconut opens gate 1; Milo throws Toto onto the high shelf
    [{ hold: 1, until: (s) => s.stones[0].x >= 322 }, { hop: 1, frames: 30 }, { go: 1020 }, { jump: true }, { until: gateUp(1) }, { go: 1230 },
      { until: (s) => Math.abs(cx(s, 1) - 1230) <= 3 && s.heroes[1].grounded }, { act: true }, { face: 1 }, { act: true },
      { until: (s) => !s.carry && feet(s, 1) === 620 }, { go: 1220 }],
    [{ until: (s) => s.pressed[0] }, { go: 420 }, { jump: true }, { go: 740 }, { go: 800 }, { face: 1 }, { act: true }, { until: gateUp(1) },
      { go: 1230 }, { until: (s) => s.carry }, { until: (s) => !s.carry && s.heroes[1].grounded }, { go: 1580 }, { go: 1370 }],
  ],
  "17": [ // Milo smashes the cracked wall; Toto jumps to the rope, climbs to the shelf and hits the high switch with a coconut
    [{ go: 707 }, { face: -1 }, { act: true }, { until: gateUp(0) }, { go: 1260 }, { jump: true }, { go: 1420 }],
    [{ until: broken(0) }, { go: 340 }, { jump: true }, { go: 500 }, { climb: "up" }, { go: 100 }, { go: 415 }, { face: 1 }, { act: true },
      { until: gateUp(0) }, { go: 1570 }],
  ],
  "18": [ // Toto crawls for key 1 and flips the high switch; Milo smashes the wall and pushes the cube onto the button
    [{ until: gateUp(0) }, { go: 895 }, { face: 1 }, { act: true }, { hold: 1, until: (s) => s.stones[0].x >= 1200 }, { hop: 1, frames: 30 },
      { go: 1300 }, { until: (s) => s.stars[1] }, { go: 1430 }],
    [{ go: 60 }, { go: 450 }, { face: 1 }, { act: true }, { until: (s) => s.pressed[0] }, { go: 1100 }, { jump: true }, { go: 1460 }, { jump: true }, { go: 1570 }],
  ],
  // ---- chapter 4: the golden temple ----
  "19": [ // Toto's button opens Milo's key room; Milo's switch opens Toto's; Toto's switch opens the middle gate
    [{ until: (s) => s.pressed[0] }, { go: 60 }, { go: 420 }, { jump: true }, { go: 580 }, { go: 530 }],
    [{ go: 1020 }, { until: (s) => s.keys[0] && cx(s, 0) > 220 }, { until: gateUp(2) }, { go: 1540 }, { go: 900 }, { until: gateUp(1) }, { go: 340 }],
  ],
  "20": [ // the cube rides the moving stone with both heroes; Toto's coconut starts it; the cube opens the vault
    [{ hold: 1, until: (s) => s.stones[0].x >= 560 }, { until: (s) => cx(s, 1) < 520 && feet(s, 1) === 660 }, { until: moverAt(0, 1) },
      { hold: 1, until: (s) => s.stones[0].x >= 1240 }, { hop: 1, frames: 30 }, { go: 1220 }, { jump: true }, { go: 1425 }],
    [{ go: 220 }, { jump: true }, { until: (s) => s.stones[0].x >= 560 }, { go: 495 }, { face: 1 }, { act: true }, { until: moverAt(0, 1) }, { jump: true },
      { until: (s) => s.pressed[0] }, { go: 1570 }],
  ],
  "21": [ // Milo throws Toto onto the mid-air ledge; down in the gap each holds a button for the other; Toto crawls for key 2
    [{ go: 450 }, { until: (s) => Math.abs(cx(s, 1) - 450) <= 3 && s.heroes[1].grounded }, { act: true }, { face: 1 }, { act: true },
      { until: (s) => !s.carry && feet(s, 1) === 460 }, { go: 560 }, { until: (s) => s.pressed[0] }, { go: 1060 }, { until: (s) => cx(s, 1) > 1010 },
      { go: 1100 }, { climb: "up" }, { go: 1130 }],
    [{ go: 450 }, { until: (s) => s.carry }, { until: (s) => !s.carry && s.heroes[1].grounded }, { go: 700 }, { go: 860 }, { go: 820 },
      { until: (s) => s.pressed[1] }, { go: 1030 }, { until: (s) => feet(s, 0) === 620 }, { go: 1100 }, { climb: "up" }, { go: 1540 }, { go: 1270 }],
  ],
  "22": [ // cube A on button 0; Toto's coconuts flip both high switches; cube B on button 1
    [{ hold: 1, until: (s) => s.stones[0].x >= 480 }, { hop: 1, frames: 30 }, { until: (s) => gateUp(2)(s) && cx(s, 1) > 1100 }, { go: 640 },
      { hold: 1, until: (s) => s.stones[1].x >= 1240 }, { hop: 1, frames: 30 }, { until: (s) => s.stars[2] }, { go: 1440 }],
    [{ go: 220 }, { face: 1 }, { act: true }, { until: gateUp(0) }, { go: 20 }, { until: (s) => s.pressed[0] }, { go: 790 }, { face: 1 }, { act: true },
      { go: 980 }, { jump: true }, { until: gateUp(2) }, { go: 1300 }, { until: (s) => s.pressed[1] }, { jump: true }, { go: 1470 }],
  ],
  "23": [ // ladder, rope, then the moving stone up to the top floor; Milo smashes the last wall
    [{ go: 140 }, { climb: "up" }, { go: 1140 }, { climb: "up" }, { go: 1010 }, { until: (s) => s.keys[1] && s.stars[1] && s.moverT[0] === 0 && s.moverWait[0] > 0.5 }, { go: 1065 },
      { until: moverAt(0, 1) },
      { go: 545 }, { face: -1 }, { act: true }, { until: (s) => s.keys[0] && s.stars[0] }, { go: 600 }],
    [{ go: 140 }, { climb: "up" }, { go: 620 }, { jump: true }, { go: 1140 }, { climb: "up" }, { go: 1460 }, { go: 1340 }, { jump: true }, { go: 1150 },
      { until: (s) => s.moverT[0] === 0 && s.moverWait[0] > 0.5 }, { go: 1100 }, { until: moverAt(0, 1) }, { go: 900 }, { until: broken(0) }, { go: 100 }, { go: 770 }],
  ],
  "24": [ // crawl, smash, push, throw, ride, coconut, push: the golden treasure
    [{ go: 375 }, { face: 1 }, { act: true }, { hold: 1, until: (s) => s.stones[1].x >= 760 }, { hop: 1, frames: 30 }, { go: 975 },
      { until: (s) => Math.abs(cx(s, 1) - 975) <= 3 && s.heroes[1].grounded }, { act: true }, { face: 1 }, { act: true },
      { until: thrownTo(700, 1200) }, { go: 1040 }, { until: moverAt(0, 1) }, { hold: 1, until: (s) => s.stones[0].x >= 1318 }, { hop: 1, frames: 30 }, { go: 1440 }],
    [{ go: 20 }, { until: broken(0) }, { go: 660 }, { jump: true }, { until: (s) => s.pressed[1] }, { go: 975 }, { until: (s) => s.carry },
      { until: thrownTo(700, 1200) }, { until: (s) => feet(s, 0) === 780 && Math.abs(cx(s, 0) - 1040) <= 3 }, { go: 1250 }, { face: 1 }, { act: true },
      { until: (s) => s.pressed[0] }, { go: 1475 }],
  ],
};
export const SOLVE1 = SOLVES["1"];
