// pnpm test: plays level 1's recorded solve, checks the rules, and checks that the tempting
// wrong ideas do not win. Fails (exit 1) if anything is off.
import { LEVEL1, LEVELS } from "../src/game/level";
import { World, KINDS, G, noInput, type State, type Input } from "../src/game/sim";
import { play, SOLVE1, type Cmd } from "../src/game/bot";

let pass = 0, fail = 0;
function check(name: string, ok: boolean, info = "") {
  if (ok) { pass++; console.log(`  ok   ${name}`); } else { fail++; console.log(`  FAIL ${name} ${info}`); }
}
const safe = (f: () => string) => { try { return f(); } catch (e) { return `stuck: ${(e as Error).message}`; } };

console.log("Level 1 (recorded solve):");
{
  const r = play(LEVEL1, SOLVE1);
  check(`won with ${r.stars}/3 stars in ${(r.frame / 60).toFixed(1)} s`, r.status === "won" && r.stars === 3, r.status);
  const again = play(LEVEL1, SOLVE1);
  check("the same inputs always give the same result", again.frame === r.frame && again.stars === r.stars);
  check("every level has a name, a hint and 3 stars", LEVELS.every((l) => l.name && l.hint && l.stars.length === 3));
}

console.log("Rules:");
const laserOff = (s: State) => !s.laserOn;
{
  const jumpH = (who: 0 | 1) => KINDS[who].jump ** 2 / (2 * G);
  check(`Toto jumps higher than Milo (${jumpH(1).toFixed(0)} vs ${jumpH(0).toFixed(0)} px)`, jumpH(1) > jumpH(0) + 30);
  // Toto can't push the stone: put him on Milo's ledge next to it
  const w = new World(LEVEL1);
  const t = w.s.heroes[1];
  t.x = w.s.stone.x - t.w - 1; t.y = 440 - t.h;
  const x0 = w.s.stone.x;
  for (let i = 0; i < 60; i++) w.step([noInput(), { ...noInput(), right: true }]);
  check("Toto is too light to push the stone", w.s.stone.x === x0);
  const w2 = new World(LEVEL1);
  for (let i = 0; i < 60; i++) w2.step([{ ...noInput(), right: true }, noInput()]);
  check("Milo pushes the stone", w2.s.stone.x > x0 + 20);
  check("the stone on the red button brings the planks out", play(LEVEL1, [[{ hold: 1, until: (s) => s.stone.x + 26 >= 381 }, { wait: 30 }], []], 400).world.s.planksT === 1);
  {
    // the slabs slide: not there at once, solid only when all the way out, and they slide back when released
    const w4 = new World(LEVEL1);
    w4.s.stone.x = 355;                                   // stone already on the button
    let outAt = -1;
    for (let i = 1; i <= 120 && outAt < 0; i++) { w4.step([noInput(), noInput()]); if (w4.s.planksT === 1) outAt = i; }
    check(`the slabs slide out over about a second (${(outAt / 60).toFixed(2)} s), not at once`, outAt >= 45 && outAt <= 70);
    w4.s.stone.x = 238;                                   // stone taken off again
    w4.step([noInput(), noInput()]);
    check("the slabs start sliding back once the button is free", w4.s.planksT < 1 && w4.s.planksT > 0.9);
    check("a slab is not solid while it slides", !w4.solids(false, false).some((r) => r === LEVEL1.planks[0]));
  }
  {
    // the lever is a switch: each new touch flips the laser, standing on it does nothing more
    const w5 = new World(LEVEL1), t = w5.s.heroes[1], lv = LEVEL1.lever;
    const at = (x: number) => { t.x = x; t.y = lv.y + lv.h - t.h; t.vx = 0; t.vy = 0; w5.step([noInput(), noInput()]); };
    at(lv.x); const off1 = !w5.s.laserOn;
    at(lv.x + 2); const stillOff = !w5.s.laserOn;
    at(lv.x + 200); at(lv.x); const backOn = w5.s.laserOn;
    at(lv.x + 200); at(lv.x); const offAgain = !w5.s.laserOn;
    check("touching the lever switches the laser off", off1);
    check("staying on the lever doesn't flip it again", stillOff);
    check("touching the lever again switches the laser back on", backOn);
    check("and a third touch switches it off again", offAgain);
  }
  {
    // the gate slides up: still in the way just after the key unlocks it, open after GATE_OPEN seconds
    const w6 = new World(LEVEL1);
    w6.s.doorOpen = true;
    w6.step([noInput(), noInput()]);
    const solidAtFirst = w6.solids(false, false).includes(LEVEL1.door);
    let passAt = -1;
    for (let i = 2; i <= 90 && passAt < 0; i++) { w6.step([noInput(), noInput()]); if (!w6.solids(false, false).includes(LEVEL1.door)) passAt = i; }
    check("the gate is still in the way just after it unlocks", solidAtFirst);
    check(`heroes fit under the gate once it has slid up (${(passAt / 60).toFixed(2)} s)`, passAt >= 25 && passAt <= 40);
  }
  const w3 = new World(LEVEL1);
  w3.step([noInput(), noInput()]);
  check("the planks are away while nothing is on the button", w3.s.planksT === 0);
}

console.log("Wrong ideas (must not win):");
function mustFail(what: string, scripts: [Cmd[], Cmd[]], expect: "zapped" | "not-won", extra?: (s: State) => boolean) {
  let status = "", ok = false;
  status = safe(() => {
    const r = play(LEVEL1, scripts, 60 * 40);
    ok = r.status !== "won" && (expect === "not-won" || r.status === "zapped") && (!extra || extra(r.world.s));
    return r.status;
  });
  if (status.startsWith("stuck")) ok = expect === "not-won";
  check(`${what} (${status})`, ok, status);
}
const miloPushes: Cmd = { hold: 1, until: (s) => s.stone.x + 26 >= 381 };
mustFail("Milo walking straight into the laser", [[{ go: 66 }, { climb: "down" }, { go: 1368 }], []], "zapped");
// with the planks away there is no safe way down past the laser
mustFail("Toto leaping off the middle ledge over the laser", [[], [{ go: 791 }, { climb: "up" }, { go: 1000 }, { hop: 1, frames: 90 }]], "zapped");
mustFail("Toto leaping off the statue over the laser", [[], [{ go: 791 }, { climb: "up" }, { go: 916 }, { hop: 1, frames: 90 }]], "zapped");
mustFail("Toto can't slip off the right plank under the door ledge (the gap is too narrow)", [[miloPushes],
  [{ go: 791 }, { climb: "up" }, { go: 995 }, { hop: 1, frames: 16 }, { go: 1085 }, { hold: 1, until: (s) => s.frame > 700 }]], "not-won",
  (s) => s.heroes[1].y + s.heroes[1].h === 492);
const onHighRoad = (s: State) => s.heroes[1].y + s.heroes[1].h === 440 && s.heroes[1].x > 1150;
mustFail("Toto can't reach the high road without the planks", [[],
  [{ go: 791 }, { climb: "up" }, { go: 995 }, { hop: 1, frames: 30 }, { wait: 60 }]], "not-won", (s) => !onHighRoad(s));
mustFail("the door stays shut without the key", [[miloPushes],
  [{ go: 791 }, { climb: "up" }, { go: 680 }, { go: 995 }, { hop: 1, frames: 16 }, { go: 1085 }, { hop: 1, frames: 16 }, { go: 1460 }]], "not-won", (s) => !s.doorOpen);
mustFail("Milo can't get past the statue to the planks", [[miloPushes, { go: 66 }, { climb: "down" }, { go: 791 }, { climb: "up" }, { go: 995 }, { hop: 1, frames: 30 }, { go: 1085 }], []], "not-won",
  (s) => !(s.heroes[0].y + s.heroes[0].h === 492));
mustFail("one hero in the portal isn't enough", [[miloPushes, { wait: 3000 }], SOLVE1[1]], "not-won", laserOff);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
// keep the Input type in use for editors
export type { Input };
