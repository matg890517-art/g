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
          if (++t > 2 && h.busy === 0) { finish(); continue; }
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
/** The hero stands still at this centre x. */
const standsAt = (who: 0 | 1, x: number) => (s: State) => s.heroes[who].grounded && Math.abs(cx(s, who) - x) <= 3;
/** Toto stands on Milo's head. */
const onHead = (s: State) => s.heroes[1].grounded && Math.abs(feet(s, 1) - s.heroes[0].y) < 1;
/** Milo gets up a 2- or 3-block step from Toto's head. Toto waits against the step (17 px from its edge). */
const overToto = (edge: number, dir: 1 | -1): Cmd[] => [
  { until: standsAt(1, edge - dir * 17) }, { go: edge - dir * 62 }, { hop: dir, frames: 14 },
  { until: (s) => s.heroes[0].grounded }, { hop: dir, frames: 32 }, { until: (s) => s.heroes[0].grounded },
];
/** Toto gets up a 4-block ledge from Milo's head. Milo waits 35 px from its edge. */
const overMilo = (edge: number, dir: 1 | -1): Cmd[] => [
  { until: standsAt(0, edge - dir * 35) }, { go: edge - dir * 95 }, { hop: dir, frames: 24 },
  { until: onHead }, { hop: dir, frames: 32 }, { until: (s) => s.heroes[1].grounded },
];
const thrownTo = (y: number, minX: number) => (s: State) => !s.toss && landed(1, y, minX)(s);

/** The recorded solve of each level (the tests play them; ?autoplay shows them). [Milo, Toto] */
export const SOLVES: Record<string, [Cmd[], Cmd[]]> = {
  // ---- chapter 1: the jungle meadow ----
  "1": [ // Milo: ladder, star, key, drop into the chest room, star. Toto: his two-block ledge (star), then the same way
    [{ go: 820 }, { climb: "up" }, { go: 660 }, { jump: true }, { go: 1100 }, { go: 1430 }, { go: 1180 }, { jump: true }, { until: (s) => s.stars[2] }, { go: 1270 }],
    [{ go: 40 }, { go: 820 }, { climb: "up" }, { until: (s) => s.stars[1] }, { go: 1420 }],
  ],
  "2": [ // Toto's button lets Milo out; Milo's button lets Toto out; Milo drops down the shaft
    [{ go: 100 }, { jump: true }, { until: gateUp(0) }, { go: 820 }, { jump: true }, { go: 1220 }, { until: (s) => cx(s, 1) > 700 }, { go: 1450 }, { go: 1320 }],
    [{ go: 220 }, { until: (s) => cx(s, 0) > 460 }, { until: gateUp(1) }, { go: 760 }, { go: 940 }, { go: 1120 }],
  ],
  "3": [ // Toto crawls to the switch (Milo drops through the trapdoor); Milo holds the gate from the cellar
    [{ go: 360 }, { until: (s) => feet(s, 0) === 820 }, { go: 660 }, { jump: true }, { go: 980 }, { until: gateUp(1) }, { go: 1260 }, { climb: "up" }, { go: 1340 }],
    [{ go: 820 }, { go: 900 }, { until: gateUp(0) }, { go: 1565 }, { go: 1340 }, { until: (s) => feet(s, 0) < 600 }, { go: 1480 }],
  ],
  "4": [ // Milo throws Toto over the gap; Toto holds the gate in the pit for Milo
    [{ go: 490 }, { until: (s) => Math.abs(cx(s, 1) - 450) <= 3 && s.heroes[1].grounded }, { face: 1 }, { act: true }, { until: thrownTo(500, 680) },
      { climb: "down" }, { go: 580 }, { jump: true }, { go: 1060 }, { climb: "up" }, { go: 1140 }],
    [{ go: 450 }, { until: thrownTo(500, 680) }, { go: 900 }, { until: (s) => cx(s, 0) > 800 && feet(s, 0) === 820 }, { go: 1420 }, { go: 1570 }, { jump: true }, { go: 1300 }],
  ],
  "5": [ // Toto holds Milo's gate; Milo smashes into the key room, climbs up and smashes Toto's wall
    [{ go: 260 }, { jump: true }, { until: gateUp(0) }, { go: 775 }, { face: 1 }, { act: true }, { go: 1020 }, { jump: true }, { go: 1140 }, { climb: "up" }, { go: 1062 }, { face: -1 }, { act: true },
      { until: (s) => s.stars[0] }, { go: 1460 }],
    [{ go: 420 }, { until: (s) => cx(s, 0) > 560 }, { go: 740 }, { jump: true }, { until: broken(1) }, { go: 1300 }],
  ],
  "6": [ // Milo gets onto the platform from Toto's head; he pushes the cube onto the button; Toto jumps up and crawls for a key
    [{ until: standsAt(1, 340) }, { go: 300 }, { hop: 1, frames: 14 }, { until: (s) => s.heroes[0].grounded && feet(s, 0) < 800 }, { hop: 1, frames: 30 }, { until: landed(0, 740) }, { go: 570 }, { hold: 1, until: (s) => s.stones[0].x >= 720 }, { go: 660 }, { jump: true }, { go: 1140 }, { go: 1500 }, { jump: true },
      { until: (s) => s.stars[2] && s.keys[0] }, { go: 1300 }],
    [{ go: 340 }, { until: (s) => s.stones[0].x >= 720 }, { go: 560 }, { go: 300 }, { hop: 1, frames: 16 }, { until: (s) => feet(s, 1) === 740 && s.heroes[1].grounded }, { go: 1460 }],
  ],
  // ---- chapter 2: the canopy ----
  "7": [ // Toto from Milo's head to the ledge (key), coconut opens gate 0; the cube holds gate 1; the head again for the star ledge
    [{ go: 165 }, { until: gateUp(0) }, { hold: 1, until: (s) => s.stones[0].x >= 1038 }, { go: 925 }, { until: (s) => s.stars[1] }, { go: 1000 }, { hop: 1, frames: 34 }, { until: (s) => s.stars[2] }, ...overToto(1360, 1), { go: 1420 }],
    [{ until: standsAt(0, 165) }, { hop: 1, frames: 24 }, { until: onHead }, { hop: 1, frames: 30 }, { go: 260 }, { go: 340 }, { jump: true }, { go: 350 }, { face: 1 }, { act: true },
      { until: (s) => s.pressed[0] }, { until: standsAt(0, 925) }, { go: 865 }, { hop: 1, frames: 24 }, { until: onHead }, { hop: 1, frames: 30 }, { go: 1020 }, { until: (s) => s.stars[1] && cx(s, 0) > 1100 }, { go: 1580 }, { jump: true }, { go: 1343 }, { until: (s) => cx(s, 0) > 1400 }, { go: 1390 }],
  ],
  "8": [ // both on the moving stone, coconut; Milo holds the ditch button, Toto goes through and holds the other one for him
    [{ go: 60 }, { jump: true }, { until: standsAt(1, 575) }, { go: 510 }, { until: moverAt(0, 1) }, { go: 900 }, { until: landed(0, 860) }, { go: 940 }, { jump: true }, { go: 820 },
      { until: (s) => cx(s, 1) > 1390 }, { go: 1100 }, { climb: "up" }, { go: 1410 }],
    [{ go: 425 }, { hop: 1, frames: 20 }, { go: 575 }, { until: standsAt(0, 510) }, { face: 1 }, { act: true }, { until: moverAt(0, 1) }, { go: 1060 }, { hop: 1, frames: 20 }, { go: 1220 }, { jump: true },
      { until: gateUp(0) }, { go: 1460 }],
  ],
  "9": [ // Toto opens the trapdoor; the first cube falls on button 1, the second on button 2
    [{ go: 260 }, { jump: true }, { until: gateUp(2) }, { hold: 1, until: (s) => s.stones[0].x >= 560 }, { until: (s) => s.pressed[1] && s.gateT[2] === 0 }, { hold: 1, until: (s) => s.stones[1].x >= 1000 },
      { until: (s) => s.stars[2] }, { go: 1360 }],
    [{ go: 20 }, { go: 300 }, { until: (s) => s.pressed[1] }, { go: 380 }, { until: gateUp(1) }, { go: 538 }, { hop: 1, frames: 34 }, { go: 975 }, { hop: 1, frames: 34 }, { go: 1500 }, { jump: true }, { go: 1480 }],
  ],
  "10": [ // Toto crawls round and flips switch 1 (gate 1, Milo is out); Milo holds the button, Toto flips switch 0 beyond the gate
    [{ go: 100 }, { climb: "up" }, { until: gateUp(1) }, { go: 1060 }, { until: swOn(0) }, { go: 1220 }, { climb: "up" }, { go: 340 }, { climb: "up" }, { go: 1100 }, { until: (s) => s.stars[0] }, { go: 730 }],
    [{ go: 1020 }, { jump: true }, { go: 1460 }, { climb: "up" }, { go: 900 }, { go: 1220 }, { climb: "up" }, { go: 1340 }, { jump: true }, { go: 870 }, { until: gateUp(0) }, { go: 500 }, { go: 340 }, { climb: "up" },
      { go: 100 }, { jump: true }, { go: 590 }],
  ],
  "11": [ // Toto's button, Milo's cube, Toto's switch, Milo's button: each opens the other's next gate
    [{ until: gateUp(2) }, { hold: 1, until: (s) => s.stones[0].x >= 878 }, { hop: 1, frames: 34 }, { go: 940 }, { jump: true }, { until: gateUp(3) }, { go: 950 }, { hop: -1, frames: 38 }, { hold: 1, until: (s) => s.stones[0].x >= 1118 }, { go: 1260 }, { until: (s) => cx(s, 1) > 1100 }, { go: 1310 }, { until: (s) => s.stars[1] }, { go: 1420 }],
    [{ go: 260 }, { until: (s) => cx(s, 0) > 590 }, { go: 420 }, { jump: true }, { until: gateUp(0) }, { go: 820 }, { until: gateUp(1) }, { go: 1420 }, { go: 1380 }, { jump: true }, { go: 1570 }],
  ],
  "12": [ // Toto: head, ledge (key), rope, switch; Milo rides the lift up; coconut opens the last gate
    [{ go: 445 }, { until: (s) => feet(s, 1) === 660 && s.heroes[1].grounded }, { go: 780 }, { until: moverAt(0, 1) }, { go: 980 }, { jump: true }, { go: 1200 }, { until: gateUp(0) }, { go: 1435 }],
    [{ go: 140 }, { jump: true }, { until: standsAt(0, 445) }, { go: 385 }, { hop: 1, frames: 24 }, { until: onHead }, { hop: 1, frames: 30 }, { go: 540 }, { go: 580 }, { jump: true }, { go: 620 }, { climb: "up" },
      { until: standsAt(0, 780) }, { go: 420 }, { until: moverAt(0, 1) }, { until: (s) => s.stars[0] }, { go: 840 }, { until: (s) => cx(s, 0) > 1190 }, { go: 1000 }, { face: 1 }, { act: true }, { until: gateUp(0) }, { go: 1390 }],
  ],
  // ---- chapter 3: the ruins ----
  "13": [ // Milo smashes out and puts the cube on the button; Toto crawls out, climbs and flips the switch; they meet on the ledge
    [{ go: 940 }, { jump: true }, { go: 1056 }, { face: 1 }, { act: true }, { hold: 1, until: (s) => s.stones[0].x >= 1358 }, { until: gateUp(1) }, { hop: 1, frames: 34 }, { go: 1540 }, { climb: "up" }, { go: 720 }],
    [{ go: 60 }, { jump: true }, { go: 180 }, { climb: "up" }, { go: 820 }, { jump: true }, { until: gateUp(0) }, { go: 1210 }, { until: (s) => cx(s, 0) > 1440 }, { go: 590 }],
  ],
  "14": [ // coconut, trapdoor, cube, gate, Toto's button, Milo's button, the wall
    [{ go: 130 }, { jump: true }, { until: gateUp(3) }, { hold: 1, until: (s) => s.stones[0].x >= 240 }, { go: 222 }, { wait: 15 }, { hop: 1, frames: 48 }, { go: 460 }, { jump: true }, { go: 290 }, { until: landed(0, 780) },
      { until: gateUp(0) }, { go: 740 }, { jump: true }],
    [{ go: 910 }, { face: 1 }, { act: true }, { until: gateUp(2) }, { go: 1340 }, { jump: true }, { go: 1460 }, { climb: "up" }, { go: 1540 }, { go: 1180 }, { until: (s) => cx(s, 0) > 590 },
      { go: 1460 }, { climb: "down" }, { go: 880 }, { until: gateUp(1) }, { go: 785 }],
  ],
  "15": [ // the key from Milo's head; Toto lifts Milo and the cube; Milo lifts Toto; the last step from Toto's head
    [{ go: 245 }, { until: landed(1, 660) }, { hold: 1, until: (s) => s.stones[0].x >= 975 }, { until: moverAt(0, 1) }, { hold: 1, until: (s) => s.stones[0].x >= 1078 }, { hop: 1, frames: 34 }, { go: 1225 },
      { until: (s) => s.moverT[0] === 0 && standsAt(1, 980)(s) }, { go: 1180 }, { until: (s) => s.stars[0] }, ...overToto(1360, 1), { go: 1420 }],
    [{ until: standsAt(0, 245) }, { go: 185 }, { hop: 1, frames: 24 }, { until: onHead }, { hop: 1, frames: 30 }, { go: 340 }, { go: 380 }, { jump: true }, { until: (s) => cx(s, 0) > 900 }, { go: 180 },
      { until: (s) => s.pressed[1] }, { go: 860 }, { until: moverAt(0, 0) }, { go: 980 }, { until: moverAt(0, 1) }, { go: 1060 }, { hop: 1, frames: 34 }, { go: 1580 }, { jump: true }, { go: 1343 }, { until: (s) => cx(s, 0) > 1400 }, { go: 1390 }],
  ],
  "16": [ // button, coconut, coconut again, trapdoor
    [{ until: gateUp(0) }, { go: 620 }, { jump: true }, { until: gateUp(1) }, { go: 1020 }, { until: gateUp(2) }, { go: 1540 }, { jump: true }, { go: 1460 }],
    [{ go: 540 }, { until: (s) => cx(s, 0) > 480 }, { go: 660 }, { jump: true }, { go: 770 }, { face: 1 }, { act: true }, { until: (s) => cx(s, 0) > 870 }, { act: true }, { go: 980 }, { jump: true }, { go: 1080 },
      { until: landed(1, 820) }, { go: 1310 }],
  ],
  "17": [ // rope, cube, gate; Toto up the second rope, Milo through the wall to the button; Toto's switch opens the last gate
    [{ go: 260 }, { climb: "up" }, { go: 60 }, { jump: true }, { hold: 1, until: (s) => s.stones[0].x >= 440 }, { until: (s) => cx(s, 1) > 620 }, { hop: 1, frames: 34 }, { go: 1016 }, { face: 1 }, { act: true }, { go: 1140 },
      { until: (s) => s.stars[2] }, ...overToto(1360, 1), { go: 1420 }],
    [{ until: gateUp(1) }, { go: 410 }, { hop: 1, frames: 34 }, { go: 740 }, { climb: "up" }, { go: 820 }, { jump: true }, { until: gateUp(0) }, { go: 1060 }, { jump: true }, { go: 1180 }, { go: 1580 }, { jump: true }, { go: 1343 }, { until: (s) => cx(s, 0) > 1400 }, { go: 1390 }],
  ],
  "18": [ // pit key, launch, bridge, cube, key ledge from Milo's head, hammer
    [{ go: 300 }, { until: (s) => s.keys[1] && standsAt(1, 378)(s) }, { go: 418 }, { face: 1 }, { act: true }, { until: thrownTo(620, 586) }, { go: 185 }, { hop: -1, frames: 40 }, { go: 90 }, { jump: true },
      { until: moverAt(0, 1) }, { hold: 1, until: (s) => s.stones[0].x >= 878 }, { until: gateUp(0) }, { hop: 1, frames: 34 }, { go: 1205 }, { until: landed(1, 460) }, { go: 1336 }, { face: 1 }, { act: true }, { go: 1460 }, { jump: true }, { go: 1478 }],
    [{ go: 420 }, { climb: "down" }, { go: 500 }, { go: 420 }, { climb: "up" }, { go: 378 }, { until: thrownTo(620, 586) }, { go: 1005 }, { until: gateUp(0) }, { go: 1145 }, ...overMilo(1240, 1), { go: 1260 }, { until: (s) => s.stars[2] && s.stars[1] && s.stars[0] }, { go: 1430 }],
  ],
  // ---- chapter 4: the golden temple ----
  "19": [ // cube, coconut, hammer; Milo from Toto's head to the right shelf, Toto from Milo's head to the left one
    [{ hold: 1, until: (s) => s.stones[0].x >= 398 }, { until: gateUp(0) }, { hop: 1, frames: 34 }, { go: 738 }, { face: 1 }, { act: true }, ...overToto(1240, 1), { go: 1298 }, { face: 1 }, { act: true }, { go: 1370 }, { until: (s) => s.keys[1] }, { go: 1100 },
      { go: 480 }, { hop: -1, frames: 34 }, { go: 275 }, { until: (s) => s.keys[0] && s.stars[0] }, { go: 365 }, { hop: 1, frames: 34 }, { go: 596 }],
    [{ go: 1540 }, { jump: true }, { until: gateUp(1) }, { go: 1010 }, { face: -1 }, { act: true }, { until: broken(0) }, { go: 1223 }, { until: (s) => s.keys[1] }, { go: 860 }, { jump: true }, { until: standsAt(0, 275) }, { go: 480 }, { hop: -1, frames: 34 },
      ...overMilo(240, -1), { go: 140 }, { go: 220 }, { jump: true }, { until: (s) => cx(s, 0) > 560 }, { go: 365 }, { hop: 1, frames: 34 }, { go: 545 }],
  ],
  "20": [ // Toto's lever lifts Milo, Milo's button lifts Toto; stone away, cube down, stone back, ride
    [{ go: 275 }, { until: landed(1, 660) }, { go: 380 }, { until: moverAt(0, 1) }, { go: 490 }, { until: (s) => s.moverT[0] === 0 && standsAt(1, 380)(s) }, { go: 540 }, { until: (s) => cx(s, 1) > 460 },
      { until: (s) => s.moverT[1] === 0 && gateUp(0)(s) }, { go: 930 }, { until: moverAt(1, 1) }, { go: 1200 }, { until: (s) => s.stars[0] }, { go: 1400 }],
    [...overMilo(240, -1), { go: 140 }, { jump: true }, { until: standsAt(0, 380) }, { go: 125 }, { go: 160 }, { until: standsAt(0, 490) }, { go: 125 }, { go: 260 }, { until: moverAt(0, 0) }, { go: 380 }, { until: moverAt(0, 1) },
      { go: 640 }, { hop: 1, frames: 34 }, { go: 800 }, { face: 1 }, { act: true }, { until: moverAt(1, 1) }, { go: 760 }, { hop: -1, frames: 34 }, { hold: 1, until: (s) => s.stones[0].y > 462 }, { until: gateUp(0) }, { go: 800 }, { face: 1 }, { act: true }, { until: moverAt(1, 0) },
      { go: 760 }, { until: standsAt(0, 930) }, { go: 790 }, { face: 1 }, { act: true }, { go: 870 }, { until: moverAt(1, 1) }, { go: 1540 }, { jump: true }],
  ],
  "21": [ // throw, button, climb, throw up, switch, gate, head step
    [{ go: 370 }, { until: standsAt(1, 330) }, { face: 1 }, { act: true }, { until: thrownTo(500, 560) }, { go: 380 }, { climb: "down" }, { go: 460 }, { jump: true }, { until: gateUp(0) }, { go: 820 }, { climb: "up" }, { go: 850 },
      { until: standsAt(1, 810) }, { face: 1 }, { act: true }, { until: landed(1, 340) }, { go: 820 }, { climb: "down" }, { until: gateUp(1) }, { go: 1140 }, { until: (s) => s.stars[2] }, ...overToto(1360, 1), { go: 1420 }],
    [{ go: 330 }, { until: thrownTo(500, 560) }, { go: 700 }, { until: (s) => cx(s, 0) > 800 && feet(s, 0) === 500 }, { go: 810 }, { until: thrownTo(340, 950) }, { go: 1140 }, { go: 1580 }, { jump: true }, { go: 1343 },
      { until: (s) => cx(s, 0) > 1400 }, { go: 1390 }],
  ],
  "22": [ // ledge, coconut, the far cube; Milo slides the corner cube out and takes it to the near button
    [{ go: 485 }, { until: gateUp(0) }, { go: 100 }, { jump: true }, { go: 85 }, { hop: -1, frames: 30 }, { hold: -1, until: (s) => s.stones[1].x >= 44 && feet(s, 0) === 820 }, { hold: 1, until: (s) => s.stones[1].x >= 838 }, { until: gateUp(2) }, { hop: 1, frames: 34 },
      { go: 980 }, { jump: true }, { go: 1010 }, { hop: 1, frames: 34 }, { go: 1400 }],
    [...overMilo(520, 1), { go: 540 }, { jump: true }, { go: 547 }, { face: -1 }, { act: true }, { go: 600 }, { hold: 1, until: (s) => s.stones[0].y > 640 }, { until: gateUp(0) }, { until: (s) => cx(s, 0) < 300 }, { go: 495 }, { hold: 1, until: (s) => s.stones[0].x >= 1038 }, { until: (s) => cx(s, 0) > 1060 }, { hop: 1, frames: 34 }, { go: 1360 }, { go: 1520 }],
  ],
  "23": [ // head step, head step, cube down for Toto, Toto up, lift, coconut
    [...overToto(360, 1), { go: 500 }, { until: (s) => s.stars[2] }, ...overToto(720, 1), { go: 800 }, { hop: 1, frames: 34 }, { go: 920 }, { until: standsAt(1, 560) }, { hold: -1, until: (s) => s.stones[0].y > 640 }, { go: 1180 }, { go: 1500 }, { go: 1045 },
      { until: moverAt(0, 1) }, { go: 1100 }, { until: gateUp(0) }, { until: (s) => s.stars[0] }, { go: 1440 }],
    [{ go: 343 }, { until: landed(0, 740) }, { until: (s) => cx(s, 0) > 440 }, { go: 580 }, { jump: true }, { go: 703 }, { until: landed(0, 620) }, { go: 560 }, { until: (s) => s.stones[0].y === 700 }, { go: 800 }, { until: (s) => s.keys[0] && s.keys[1] }, ...overMilo(1080, 1),
      { go: 1270 }, { face: -1 }, { act: true }, { until: gateUp(0) }, { go: 1420 }, { jump: true }, { go: 1575 }],
  ],
  "24": [ // far key first; cube down, Milo down, Toto down; Toto's switch; hammer; head step
    [{ go: 275 }, { hop: 1, frames: 34 }, { go: 1460 }, { go: 900 }, { jump: true }, { go: 390 }, { hop: -1, frames: 34 }, { go: 280 }, { until: gateUp(0) }, { hold: 1, until: (s) => s.stones[0].y > 220 }, { until: (s) => s.pressed[0] }, { hold: 1, until: (s) => s.heroes[0].grounded && feet(s, 0) > 400 },
      { go: 740 }, { jump: true }, { go: 690 }, { until: landed(0, 820) }, { go: 818 }, { face: 1 }, { act: true }, { go: 700 }, ...overToto(360, -1), { go: 282 }],
    [{ until: (s) => s.keys[0] && s.stars[0] && standsAt(0, 280)(s) }, { go: 940 }, { until: (s) => feet(s, 0) > 400 }, { until: gateUp(2) }, { go: 1120 }, { until: landed(1, 820) }, { go: 1400 }, { go: 1530 }, { go: 980 }, { jump: true }, { until: broken(0) }, { go: 377 }, { until: landed(0, 740) }, { go: 330 }],
  ],
  "25": [ // cube from the ledge; Milo from Toto's head through the cracked wall; switch; coconut from the key ledge
    [{ go: 315 }, { until: landed(1, 660) }, { go: 470 }, { until: gateUp(0) }, { go: 700 }, { jump: true }, { until: (s) => s.heroes[0].grounded }, { hop: -1, frames: 24 }, ...overToto(840, 1), { go: 940 }, { jump: true }, { go: 1018 }, { face: 1 }, { act: true }, { go: 1165 }, { until: gateUp(1) }, { go: 1470 }],
    [...overMilo(280, -1), { go: 220 }, { jump: true }, { hop: -1, frames: 30 }, { hold: 1, until: (s) => s.stones[0].y > 640 }, { go: 40 }, { hold: 1, until: (s) => s.stones[0].x >= 358 }, { until: gateUp(0) }, { hop: 1, frames: 34 }, { go: 823 }, { until: gateUp(2) },
      ...overMilo(1200, 1), { go: 1260 }, { face: -1 }, { act: true }, { until: gateUp(1) }, { until: (s) => cx(s, 0) > 1440 }, { go: 1420 }],
  ],
  "26": [ // Milo from Toto's head, Toto from the cube; the second stone; the ledge from Milo's head, the third stone
    [{ go: 205 }, { hop: 1, frames: 34 }, ...overToto(560, 1), { hold: 1, until: (s) => s.stones[1].x >= 718 }, { hop: 1, frames: 34 }, { go: 1005 }, { until: gateUp(1) }, { go: 1160 }, { hop: 1, frames: 34 }, { go: 1440 }],
    [{ go: 20 }, { jump: true }, { go: 205 }, { hop: 1, frames: 34 }, { go: 543 }, { until: landed(0, 700) }, { go: 340 }, { hop: -1, frames: 36 }, { hold: 1, until: (s) => s.stones[2].x >= 518 }, { go: 620 }, { jump: true }, { until: gateUp(0) }, { go: 695 }, { hop: 1, frames: 34 }, { go: 820 }, { jump: true },
      ...overMilo(1040, 1), { go: 1060 }, { hold: 1, until: (s) => s.stones[0].y > 500 }, { go: 1140 }, { jump: true }, { until: gateUp(1) }, { until: (s) => cx(s, 0) > 1390 }, { go: 1575 }],
  ],
  "27": [ // tunnel key, head step, hammer, rope, coconut, cube, throw, rope, lift
    [{ until: (s) => s.keys[1] }, ...overToto(240, 1), { go: 498 }, { face: 1 }, { act: true }, { go: 660 }, { climb: "up" }, { go: 935 }, { hop: 1, frames: 34 }, { go: 1040 }, { until: gateUp(1) }, { hold: -1, until: (s) => s.stones[0].y > 440 }, { go: 842 }, { until: (s) => s.heroes[0].grounded && feet(s, 0) > 700 },
      { until: gateUp(0) }, { go: 1365 }, { until: landed(1, 660) }, { go: 1260 }, { until: moverAt(0, 1) }, { go: 1400 }],
    [{ go: 380 }, { go: 223 }, { until: landed(0, 740) }, { until: (s) => cx(s, 0) > 400 }, { hop: 1, frames: 30 }, { go: 380 }, { jump: true }, { until: broken(0) }, { until: (s) => cx(s, 0) > 640 && feet(s, 0) === 460 }, { go: 660 }, { climb: "up" }, { go: 740 }, { jump: true }, { go: 800 }, { until: standsAt(0, 1040) }, { face: 1 }, { act: true }, { go: 780 },
      { until: gateUp(0) }, { go: 860 }, { until: (s) => s.heroes[1].grounded && feet(s, 1) > 700 }, ...overMilo(1400, 1), { go: 1460 }, { go: 1540 }, { climb: "up" }, { until: standsAt(0, 1260) }, { go: 1390 }, { go: 1570 }],
  ],
};
export const SOLVE1 = SOLVES["1"];
