// pnpm test: plays level 1's recorded solve, checks the rules, and checks that the tempting
// wrong ideas do not win. Fails (exit 1) if anything is off.
import { LEVELS, type LevelDef } from "../src/game/level";
import { TEMPLE as LEVEL1, TEMPLE_SOLVE as SOLVE1 } from "./fixtures/temple-gate";
import { World, KINDS, G, BLOCK, GATE_OPEN, GATE_PASS, noInput, type State, type Input, type Hero } from "../src/game/sim";
import { play, SOLVES, type Cmd } from "../src/game/bot";

let pass = 0, fail = 0;
function check(name: string, ok: boolean, info = "") {
  if (ok) { pass++; console.log(`  ok   ${name}`); } else { fail++; console.log(`  FAIL ${name} ${info}`); }
}
const safe = (f: () => string) => { try { return f(); } catch (e) { return `stuck: ${(e as Error).message}`; } };
const idle = (): [Input, Input] => [noInput(), noInput()];
const run = (w: World, n: number, inp: (i: number) => [Input, Input] = idle) => { for (let i = 0; i < n; i++) w.step(inp(i)); };
/** Puts a hero standing with his centre at x on the floor y. */
const put = (h: Hero, x: number, y: number) => { h.x = x - h.w / 2; h.y = y - h.h; h.vx = 0; h.vy = 0; h.climb = -1; h.grounded = true; };
const feet = (h: Hero) => h.y + h.h;
const press = (who: 0 | 1, k: Partial<Input>): [Input, Input] => { const p = idle(); p[who] = { ...p[who], ...k }; return p; };

console.log("The rules test room (the old Temple Gate, recorded solve):");
{
  const r = play(LEVEL1, SOLVE1);
  check(`won with ${r.stars}/3 stars in ${(r.frame / 60).toFixed(1)} s`, r.status === "won" && r.stars === 3, r.status);
  const again = play(LEVEL1, SOLVE1);
  check("the same inputs always give the same result", again.frame === r.frame && again.stars === r.stars);
  check("every level has a name, a hint, 3 stars and 1-2 keys", LEVELS.every((l) => l.name && l.hint && l.stars.length === 3 && l.keys.length >= 1 && l.keys.length <= 2));
}

console.log("Rules:");
{
  const jumpH = (who: 0 | 1) => KINDS[who].jump ** 2 / (2 * G);
  check(`Milo jumps 1.8 blocks, Toto 2.5 (${jumpH(0).toFixed(0)} and ${jumpH(1).toFixed(0)} px)`, Math.abs(jumpH(0) - 1.8 * BLOCK) < 0.5 && Math.abs(jumpH(1) - 2.5 * BLOCK) < 0.5);

  // stone cube: only Milo is strong enough to push it
  const w = new World(LEVEL1), x0 = w.s.stones[0].x;
  put(w.s.heroes[1], w.s.stones[0].x - 15, 440);
  run(w, 60, () => press(1, { right: true }));
  check("Toto is too light to push the stone cube", w.s.stones[0].x === x0);
  const w2 = new World(LEVEL1);
  run(w2, 60, () => press(0, { right: true }));
  check("Milo pushes the stone cube", w2.s.stones[0].x > x0 + 20);

  // button and slab: the cube on the button slides the left slab out, slowly; it slides back when the button is free
  const w4 = new World(LEVEL1);
  w4.s.stones[0].x = LEVEL1.buttons[0].x - 8;
  let outAt = -1;
  for (let i = 1; i <= 120 && outAt < 0; i++) { w4.step(idle()); if (w4.s.slabT[0] === 1) outAt = i; }
  check(`the stone on the button slides the slab out over about a second (${(outAt / 60).toFixed(2)} s)`, outAt >= 45 && outAt <= 70);
  check("a button does nothing to the other slab (that one is the switch's)", w4.s.slabT[1] === 0);
  w4.s.stones[0].x = 238; w4.step(idle());
  check("the slab starts sliding back once the button is free", w4.s.slabT[0] < 1 && w4.s.slabT[0] > 0.9);
  check("a slab is not solid while it slides", !w4.solids(false, false).includes(LEVEL1.slabs[0].rect));

  // crawlspace: Toto crawls under the low wall, Milo can't
  const r1 = play(LEVEL1, [[], [{ go: 791 }]], 60 * 10);
  check("Toto crawls under the low wall", Math.abs(r1.world.s.heroes[1].x + 14 - 791) < 6);
  const w6 = new World(LEVEL1), m6 = w6.s.heroes[0];
  put(m6, 640, 800);
  run(w6, 120, () => press(0, { right: true }));
  check("Milo is too big for the crawlspace", m6.x + m6.w <= LEVEL1.walls[0].x + 0.5);

  // cracked wall: Milo's hammer breaks it, Toto's action does not
  const w7 = new World(LEVEL1), cw = LEVEL1.cracked[1];
  put(w7.s.heroes[0], cw.x - 24, cw.y + cw.h); w7.s.heroes[0].face = 1;
  put(w7.s.heroes[1], cw.x - 60, cw.y + cw.h); w7.s.heroes[1].face = 1;
  run(w7, 60, (i) => press(1, { act: i === 0 }));
  check("Toto can't break a cracked wall", w7.s.broken[1] < 0);
  run(w7, 60, (i) => press(0, { act: i === 0 }));
  check("Milo's hammer breaks a cracked wall", w7.s.broken[1] >= 0);
  check("a broken wall is no longer in the way", !w7.solids(false, false).includes(cw));

  // carry and launch: Milo throws Toto further and higher than Toto can jump
  const w8 = new World(LEVEL1), [m8, t8] = w8.s.heroes;
  w8.s.broken[1] = 5;
  put(m8, 960, 565); put(t8, 960, 565);
  run(w8, 40, (i) => press(0, { act: i === 0 }));
  check("Milo picks Toto up onto his shoulders", w8.s.carry);
  run(w8, 14, () => press(0, { right: true }));
  check("Milo carries Toto along", w8.s.carry && Math.abs(t8.x + t8.w / 2 - (m8.x + m8.w / 2)) < 2);
  run(w8, 120, (i) => press(0, { act: i === 0 }));
  check(`Milo launches Toto up onto the gate ledge (lands at x ${(t8.x + 14).toFixed(0)})`, !w8.s.carry && feet(t8) === 440);

  // Toto is too weak to pull Milo up, but he pushes a stone cube, slower than Milo
  const w9 = new World(LEVEL1), [m9, t9] = w9.s.heroes;
  w9.s.switchOn[0] = true; run(w9, 70);
  put(m9, 1005, 565); put(t9, 1050, 485);
  run(w9, 60, (i) => press(1, { act: i === 0 }));
  check("Toto can't pull Milo up", feet(m9) === 565 && m9.grounded);
  const pushed = (who: 0 | 1) => {
    const w = new World(LEVEL1), st = w.s.stones[0], x0 = st.x;
    put(w.s.heroes[who], st.x - KINDS[who].w / 2 - 1, st.y + st.h); put(w.s.heroes[1 - who], 1500, 100);
    run(w, 30, () => press(who, { right: true }));
    return st.x - x0;
  };
  check(`Toto pushes a stone cube (${pushed(1).toFixed(0)} px in half a second), slower than Milo (${pushed(0).toFixed(0)} px)`, pushed(1) > 20 && pushed(1) < pushed(0));

  // on a cube beside a wall: pushing the wall slides the cube out from under the hero, and he drops into the corner
  const slideOut = (who: 0 | 1, dir: 1 | -1) => {
    const w = new World(LEVEL1), st = w.s.stones[0], h = w.s.heroes[who], floor = st.y + st.h;
    w.level = { ...LEVEL1, walls: [...LEVEL1.walls, { x: dir > 0 ? st.x + st.w : st.x - 40, y: floor - 300, w: 40, h: 300 }] };
    put(w.s.heroes[1 - who], 1500, 100); put(h, dir > 0 ? st.x + st.w - h.w / 2 : st.x + h.w / 2, st.y);
    const x0 = st.x; run(w, 120, () => press(who, dir > 0 ? { right: true } : { left: true }));
    return Math.sign(st.x - x0) === -dir && Math.abs(st.x - x0) >= h.w - 1 && feet(h) === floor;
  };
  check("Milo slides a cube out of a corner from on top of it", slideOut(0, -1) && slideOut(0, 1));
  check("Toto slides a cube out of a corner from on top of it", slideOut(1, -1) && slideOut(1, 1));

  // switches flip on every new touch; a coconut flips them too, but never presses a button
  const w10 = new World(LEVEL1), t10 = w10.s.heroes[1], sw0 = LEVEL1.switches[0].rect;
  const jumpAt = () => { put(t10, sw0.x + sw0.w / 2, 440); run(w10, 50, (i) => press(1, { up: i < 3 })); };
  jumpAt(); const on1 = w10.s.switchOn[0];
  jumpAt(); const off2 = !w10.s.switchOn[0];
  jumpAt(); const on3 = w10.s.switchOn[0];
  check("Toto jumps up and flips the hanging switch on", on1);
  check("a second touch flips it off again", off2);
  check("and a third touch on again", on3);
  const w11 = new World(LEVEL1), t11 = w11.s.heroes[1];
  const throwAt = () => { put(t11, 1168, 440); t11.face = 1; run(w11, 70, (i) => press(1, { act: i === 0 })); };
  throwAt(); const cocoOn = w11.s.switchOn[1];
  throwAt(); const cocoOff = !w11.s.switchOn[1];
  check("Toto's coconut hits the high switch and flips it on", cocoOn);
  check("a second coconut flips it off", cocoOff);
  const w12 = new World(LEVEL1), b = LEVEL1.buttons[0];
  w12.s.coco = { x: b.x + b.w / 2, y: b.y - 6, vx: 0, vy: 50 };
  run(w12, 20);
  check("a coconut doesn't press a button (only weight does)", !w12.s.pressed[0]);

  // gate: slides up while its switch is on, slowly; shuts again when it's off, but never onto a hero
  const w13 = new World(LEVEL1), g = LEVEL1.gates[0].rect;
  w13.s.switchOn[1] = true; w13.step(idle());
  const solidAtFirst = w13.solids(false, false).includes(g);
  let passAt = -1;
  for (let i = 2; i <= 90 && passAt < 0; i++) { w13.step(idle()); if (!w13.solids(false, false).includes(g)) passAt = i; }
  check("the gate is still in the way just after the switch flips", solidAtFirst);
  check(`heroes fit under the gate once it has slid up (${(passAt / 60).toFixed(2)} s)`, Math.abs(passAt / 60 - GATE_OPEN * GATE_PASS) < 0.1);
  run(w13, 30);
  put(w13.s.heroes[1], g.x + g.w / 2, 440);
  w13.s.switchOn[1] = false; run(w13, 90);
  check("the gate never shuts onto a hero standing under it", w13.s.gateT[0] > 0);
  put(w13.s.heroes[1], g.x - 60, 440); run(w13, 90);
  check("it shuts once the way under it is clear", w13.s.gateT[0] === 0);
}

console.log("Wrong ideas (must not win):");
function mustFail(what: string, scripts: [Cmd[], Cmd[]], extra?: (s: State) => boolean) {
  let ok = false;
  const status = safe(() => {
    const r = play(LEVEL1, scripts, 60 * 40);
    ok = r.status !== "won" && (!extra || extra(r.world.s));
    return r.status;
  });
  if (status.startsWith("stuck")) ok = true;
  check(`${what} (${status})`, ok, status);
}
/** A wrong idea tried straight from a set-up spot: must not reach `goal`. */
function cannot(what: string, setup: (w: World) => void, inp: (i: number) => [Input, Input], frames: number, goal: (s: State) => boolean) {
  const w = new World(LEVEL1); setup(w);
  let got = false;
  for (let i = 0; i < frames && !got; i++) { w.step(inp(i)); got = goal(w.s); }
  check(what, !got);
}
const hops = (who: 0 | 1, dir: 1 | -1) => (i: number) => press(who, { up: i % 40 < 3, right: dir > 0, left: dir < 0 });
cannot("Toto can't jump over the cracked wall", (w) => put(w.s.heroes[1], 830, 565), hops(1, 1), 300,
  (s) => s.heroes[1].x > LEVEL1.cracked[1].x);
cannot("Toto can't reach the gate ledge by jumping alone (Milo must launch him)", (w) => { w.s.broken[1] = 5; put(w.s.heroes[1], 1000, 565); }, hops(1, 1), 400,
  (s) => feet(s.heroes[1]) === 440);
cannot("Milo can't climb onto the right slab alone, even with it out", (w) => { w.s.switchOn[0] = true; w.s.slabT[1] = 1; w.s.broken[1] = 5; put(w.s.heroes[0], 960, 565); }, hops(0, 1), 400,
  (s) => feet(s.heroes[0]) === 485);
cannot("Toto can't reach the high switch by jumping", (w) => put(w.s.heroes[1], LEVEL1.switches[1].rect.x + 17, 440), (i) => press(1, { up: i % 40 < 3 }), 300,
  (s) => s.switchOn[1]);
cannot("Milo can't flip the high switch either", (w) => put(w.s.heroes[0], LEVEL1.switches[1].rect.x + 17, 440), (i) => press(0, { up: i % 40 < 3 }), 300,
  (s) => s.switchOn[1]);
cannot("the gate stays shut without the high switch", (w) => put(w.s.heroes[1], 1300, 440), () => press(1, { right: true }), 200,
  (s) => s.heroes[1].x > LEVEL1.gates[0].rect.x);
cannot("the ground way to the chest is walled off", (w) => put(w.s.heroes[1], 1150, 760), hops(1, 1), 300,
  (s) => s.heroes[1].x > LEVEL1.walls[1].x);
cannot("Milo can't carry Toto through the crawlspace", (w) => { const [m, t] = w.s.heroes; put(m, 640, 800); put(t, 640, 800); w.s.carry = true; }, () => press(0, { right: true }), 200,
  (s) => s.heroes[1].x > LEVEL1.walls[0].x);
mustFail("one hero at the treasure chest isn't enough", [[{ wait: 3000 }], SOLVE1[1]]);

console.log("Every level (its recorded solve):");
for (const l of LEVELS) {
  const sv = SOLVES[l.id];
  if (!sv) { check(`level ${l.id} has a recorded solve`, false); continue; }
  let r: ReturnType<typeof play> | null = null, err = "";
  try { r = play(l, sv); } catch (e) { err = (e as Error).message; }
  check(`${l.id}. ${l.name}: won, ${r?.stars ?? 0}/3 stars, ${r?.world.keyCount ?? 0}/${l.keys.length} keys, ${((r?.frame ?? 0) / 60).toFixed(1)} s`,
    !!r && r.status === "won" && r.stars === 3, err || r?.status);
  const again = (() => { try { return play(l, sv); } catch { return null; } })();
  check(`${l.id}. the same inputs always give the same result`, !!again && !!r && again.frame === r.frame);
}

console.log("Wrong ideas, level by level (must not work):");
function cannotIn(l: LevelDef, what: string, setup: (w: World) => void, inp: (i: number) => [Input, Input], frames: number, goal: (s: State) => boolean) {
  const w = new World(l); setup(w);
  let got = false;
  for (let i = 0; i < frames && !got; i++) { w.step(inp(i)); got = goal(w.s); }
  check(`${l.id}. ${what}`, !got);
}
const cx = (h: Hero) => h.x + h.w / 2;
const L = (id: string) => LEVELS.find((l) => l.id === id)!;
// every level: the chest stays shut while a key is missing, even with both heroes beside it
for (const l of LEVELS) {
  const away = { ...l, keys: l.keys.map(() => ({ x: -500, y: -500 })) };   // keys out of reach, so they stay missing
  cannotIn(away, "the chest stays locked until every key is found", (w) => {
    w.s.keys = l.keys.map((_, i) => i > 0);
    const c = l.chest, floor = c.y + c.h;
    put(w.s.heroes[0], c.x - 30, floor); put(w.s.heroes[1], c.x + c.w + 20, floor);
  }, idle, 60, (s) => s.status === "won");
}
{
  const l = L("1");
  cannotIn(l, "Milo can't jump up onto the key ledge (he takes the ladder)", (w) => put(w.s.heroes[0], 1000, 780), hops(0, -1), 300, (s) => feet(s.heroes[0]) <= 620 && s.heroes[0].climb < 0);
  cannotIn(l, "Milo can't jump onto the two-block pillar", (w) => put(w.s.heroes[0], 220, 780), hops(0, -1), 300, (s) => feet(s.heroes[0]) === 700);
  const w = new World(l); put(w.s.heroes[1], 220, 780);
  let up = false; for (let i = 0; i < 300 && !up; i++) { w.step(hops(1, -1)(i)); up = feet(w.s.heroes[1]) === 700; }
  check("1. but Toto can (so that star is his)", up);
}
{
  const l = L("2");
  cannotIn(l, "Toto can't get past the gate while nobody holds a button", (w) => put(w.s.heroes[1], 700, 780), () => press(1, { right: true }), 300, (s) => cx(s.heroes[1]) > 840);
  cannotIn(l, "Milo can't get past it alone either (his button is behind him)", (w) => put(w.s.heroes[0], 500, 780), () => press(0, { right: true }), 300, (s) => cx(s.heroes[0]) > 840);
}
{
  const l = L("3");
  cannotIn(l, "Milo is too big for the crawlspace", (w) => put(w.s.heroes[0], 700, 780), () => press(0, { right: true }), 240, (s) => s.heroes[0].x + s.heroes[0].w > 760);
  cannotIn(l, "the gate on Milo's ledge stays shut without Toto's button", (w) => put(w.s.heroes[0], 700, 540), () => press(0, { right: true }), 300, (s) => cx(s.heroes[0]) > 840);
  cannotIn(l, "Milo can't reach the key on the high pillar", (w) => { w.s.gateT[0] = 1; put(w.s.heroes[0], 1300, 780); }, hops(0, 1), 400, (s) => s.keys[0]);
}
{
  const l = L("4");
  cannotIn(l, "Toto can't jump the wide gap", (w) => put(w.s.heroes[1], 540, 540), hops(1, 1), 300, (s) => feet(s.heroes[1]) === 540 && cx(s.heroes[1]) > 800);
  cannotIn(l, "Milo can't jump it either", (w) => put(w.s.heroes[0], 530, 540), hops(0, 1), 300, (s) => feet(s.heroes[0]) === 540 && cx(s.heroes[0]) > 800);
  cannotIn(l, "the tunnel gate stays shut until Toto stands on the button", (w) => put(w.s.heroes[0], 700, 780), () => press(0, { right: true }), 300, (s) => cx(s.heroes[0]) > 880);
}
{
  const l = L("5");
  cannotIn(l, "Toto can't get the key while the big cracked wall stands", (w) => put(w.s.heroes[1], 640, 780), hops(1, 1), 400, (s) => s.keys[0]);
  cannotIn(l, "Toto's action doesn't break it", (w) => { put(w.s.heroes[1], 700, 780); w.s.heroes[1].face = 1; }, (i) => press(1, { act: i % 60 === 0 }), 300, (s) => s.broken[1] >= 0);
}
{
  const l = L("6");
  cannotIn(l, "Milo can't get into Toto's pocket for the first key", (w) => put(w.s.heroes[0], 200, 660), () => press(0, { left: true }), 300, (s) => s.keys[0]);
  cannotIn(l, "Toto can't jump the pit to the second key", (w) => { w.s.gateT[0] = 1; w.s.stones[0].x = 600; put(w.s.heroes[1], 985, 660); }, hops(1, 1), 300, (s) => feet(s.heroes[1]) === 660 && cx(s.heroes[1]) > 1200);
  cannotIn(l, "Milo can't jump it either", (w) => { w.s.stones[0].x = 600; put(w.s.heroes[0], 975, 660); }, hops(0, 1), 300, (s) => feet(s.heroes[0]) === 660 && cx(s.heroes[0]) > 1200);
  cannotIn(l, "the gate shuts again when Toto steps off the button", (w) => put(w.s.heroes[1], 620, 660), (i) => press(1, { right: i > 30 }), 300, (s) => cx(s.heroes[1]) > 800);
}

// chapters 2-4
const jumps = (who: 0 | 1) => (i: number) => press(who, { up: i % 40 < 3 });
const walk = (who: 0 | 1, dir: 1 | -1) => () => press(who, { right: dir > 0, left: dir < 0 });
/** No spot on this floor lets Toto's coconut flip switch `sw`. */
function noCoconut(l: LevelDef, what: string, feetY: number, x0: number, x1: number, sw = 0) {
  let any = -1;
  for (let x = x0; x <= x1 && any < 0; x += 6) for (const face of [1, -1] as const) {
    const w = new World(l), t = w.s.heroes[1];
    put(t, x, feetY); t.face = face; put(w.s.heroes[0], 20, 9999);
    for (let i = 0; i < 90; i++) w.step(press(1, { act: i === 0 }));
    if (w.s.switchOn[sw]) any = x;
  }
  check(`${l.id}. ${what}`, any < 0, `hits from x ${any}`);
}
{
  const l = L("7");
  cannotIn(l, "Toto can't touch the high switch by jumping", (w) => put(w.s.heroes[1], 540, 780), jumps(1), 300, (s) => s.switchOn[0]);
  cannotIn(l, "nor can Milo", (w) => put(w.s.heroes[0], 540, 780), jumps(0), 300, (s) => s.switchOn[0]);
  cannotIn(l, "the gate stays shut without the switch", (w) => put(w.s.heroes[0], 900, 780), walk(0, 1), 300, (s) => cx(s.heroes[0]) > 1060);
}
{
  const l = L("8");
  cannotIn(l, "Toto can't jump the ditch", (w) => { put(w.s.heroes[1], 425, 700); w.s.moverWait[0] = 99; }, hops(1, 1), 300, (s) => feet(s.heroes[1]) === 700 && cx(s.heroes[1]) > 1160);
}
{
  const l = L("9");
  cannotIn(l, "the gate shuts when Toto steps off the button", (w) => put(w.s.heroes[1], 540, 780), (i) => press(1, { right: i > 30 }), 300, (s) => cx(s.heroes[1]) > 960);
  cannotIn(l, "Toto can't push the cube", (w) => put(w.s.heroes[1], 330, 620), walk(1, 1), 120, (s) => s.stones[0].x !== 360);
}
{
  const l = L("10");
  cannotIn(l, "gate B stays shut while the switch is on", (w) => { w.s.switchOn[0] = true; w.s.gateT[0] = 1; put(w.s.heroes[0], 900, 780); }, walk(0, 1), 300, (s) => cx(s.heroes[0]) > 1200);
  cannotIn(l, "Toto can't jump the low wall", (w) => put(w.s.heroes[1], 440, 780), hops(1, 1), 300, (s) => cx(s.heroes[1]) > 540);
}
{
  const l = L("11");
  cannotIn(l, "Milo is too big for the crawlspace", (w) => put(w.s.heroes[0], 700, 780), walk(0, -1), 240, (s) => cx(s.heroes[0]) < 540);
  cannotIn(l, "the cube can't pass gate 0 while it is shut", (w) => put(w.s.heroes[0], 880, 780), walk(0, 1), 400, (s) => s.stones[0].x > 1040);
}
{
  const l = L("12");
  cannotIn(l, "Toto can't jump from the moving stone to the far bank", (w) => put(w.s.heroes[1], 590, 660), hops(1, 1), 300, (s) => feet(s.heroes[1]) === 660 && cx(s.heroes[1]) > 760);
  cannotIn(l, "Toto can't touch the high switch", (w) => put(w.s.heroes[1], 1060, 660), jumps(1), 300, (s) => s.switchOn[0]);
}
{
  const l = L("13");
  cannotIn(l, "Milo can't climb onto the ledge alone", (w) => put(w.s.heroes[0], 905, 780), hops(0, -1), 300, (s) => feet(s.heroes[0]) === 700);
  cannotIn(l, "the tall cracked wall blocks the way until Milo smashes it", (w) => put(w.s.heroes[1], 1150, 780), hops(1, 1), 300, (s) => cx(s.heroes[1]) > 1240);
}
{
  const l = L("14");
  cannotIn(l, "Milo can't jump the gap", (w) => put(w.s.heroes[0], 618, 500), hops(0, 1), 300, (s) => feet(s.heroes[0]) === 500 && cx(s.heroes[0]) > 960);
  cannotIn(l, "Toto can't pass the lower gate alone", (w) => put(w.s.heroes[1], 1040, 780), walk(1, 1), 300, (s) => cx(s.heroes[1]) > 1120);
}
{
  const l = L("15");
  cannotIn(l, "Toto can't jump onto the high ground", (w) => put(w.s.heroes[1], 866, 780), hops(1, 1), 300, (s) => feet(s.heroes[1]) === 500);
  cannotIn(l, "the lift stays down without its button", (w) => put(w.s.heroes[1], 820, 780), idle, 300, (s) => s.moverT[0] > 0);
}
{
  const l = L("16");
  cannotIn(l, "Toto can't jump onto the high shelf", (w) => put(w.s.heroes[1], 1380, 780), hops(1, 1), 300, (s) => feet(s.heroes[1]) === 620);
  cannotIn(l, "Toto can't touch the high switch", (w) => put(w.s.heroes[1], 900, 780), jumps(1), 300, (s) => s.switchOn[0]);
}
{
  const l = L("17");
  cannotIn(l, "Milo can't reach the rope", (w) => { w.s.broken[0] = 5; put(w.s.heroes[0], 500, 780); }, (i) => press(0, { up: i % 40 < 20 }), 300, (s) => s.heroes[0].climb >= 0);
  noCoconut(l, "a coconut from the ground can't reach the high switch", 780, 20, 1580);
}
{
  const l = L("18");
  cannotIn(l, "Milo can't get into Toto's pocket", (w) => put(w.s.heroes[0], 300, 780), walk(0, -1), 300, (s) => s.keys[0]);
  cannotIn(l, "Toto can't touch the high switch", (w) => put(w.s.heroes[1], 500, 780), jumps(1), 300, (s) => s.switchOn[0]);
}
{
  const l = L("19");
  cannotIn(l, "Milo can't open his own key room", (w) => put(w.s.heroes[0], 240, 780), walk(0, -1), 300, (s) => s.keys[0]);
  cannotIn(l, "Toto can't open his", (w) => put(w.s.heroes[1], 1300, 780), walk(1, 1), 300, (s) => s.keys[1]);
}
{
  const l = L("20");
  cannotIn(l, "nobody can jump the gap", (w) => put(w.s.heroes[1], 470, 660), hops(1, 1), 300, (s) => feet(s.heroes[1]) === 660 && cx(s.heroes[1]) > 1120);
  cannotIn(l, "the vault stays shut without the cube on the button", (w) => put(w.s.heroes[0], 1300, 660), walk(0, 1), 300, (s) => cx(s.heroes[0]) > 1400);
}
{
  const l = L("21");
  cannotIn(l, "Toto can't jump onto the mid-air ledge", (w) => put(w.s.heroes[1], 470, 620), hops(1, 1), 300, (s) => feet(s.heroes[1]) === 460);
  cannotIn(l, "Milo can't crawl to the far key", (w) => put(w.s.heroes[0], 1280, 620), walk(0, 1), 300, (s) => s.keys[1]);
}
{
  const l = L("22");
  cannotIn(l, "Toto can't touch the first high switch", (w) => put(w.s.heroes[1], 300, 780), jumps(1), 300, (s) => s.switchOn[0]);
  cannotIn(l, "Toto can't touch the second", (w) => put(w.s.heroes[1], 860, 780), jumps(1), 300, (s) => s.switchOn[1]);
  cannotIn(l, "the vault stays shut without the second cube", (w) => put(w.s.heroes[0], 1300, 780), walk(0, 1), 300, (s) => cx(s.heroes[0]) > 1400);
}
{
  const l = L("23");
  cannotIn(l, "nobody can jump up to the top floor without the moving stone", (w) => put(w.s.heroes[1], 1000, 380), hops(1, -1), 300, (s) => feet(s.heroes[1]) === 180);
}
{
  const l = L("24");
  cannotIn(l, "Toto can't jump the pit to the far bank", (w) => put(w.s.heroes[1], 990, 780), hops(1, 1), 300, (s) => feet(s.heroes[1]) === 700);
  cannotIn(l, "the moving stone stays put without the high switch", (w) => put(w.s.heroes[0], 1040, 780), idle, 300, (s) => s.moverT[0] > 0);
  cannotIn(l, "Toto can't touch the high switch", (w) => put(w.s.heroes[1], 1340, 700), jumps(1), 300, (s) => s.switchOn[0]);
}
check("every moving stone is worked by a button or switch (none moves by itself)", LEVELS.every((l) => l.movers.every((m) => m.by !== undefined && (!Array.isArray(m.by) || m.by.length > 0))));
{
  const l = L("8");
  cannotIn(l, "the moving stone stays put until its switch is flipped", (w) => put(w.s.heroes[0], 500, 700), idle, 300, (s) => s.moverT[0] > 0);
  cannotIn(l, "Toto can't reach the switch from the bank", (w) => put(w.s.heroes[1], 380, 700), jumps(1), 300, (s) => s.switchOn[0]);
}
{
  const l = L("23");
  cannotIn(l, "the lift stays down until its switch is flipped", (w) => put(w.s.heroes[0], 1080, 380), idle, 300, (s) => s.moverT[0] > 0);
}
// moving stones carry whoever stands on them, and never close down onto anyone
{
  const w = new World(L("8")), m = w.s.heroes[0];
  put(m, 500, 700); w.s.switchOn[0] = true;
  run(w, 120);
  check("a moving stone carries a hero standing on it", cx(m) > 600 && feet(m) === 700);
  const w2 = new World(L("23")), t = w2.s.heroes[1];
  w2.s.moverT[0] = 1; w2.s.moverDir[0] = -1; w2.s.moverWait[0] = 0; put(t, 1080, 380);   // switch off: it heads back down
  run(w2, 400);
  check("a moving stone stops rather than come down onto a hero", w2.s.moverT[0] > 0.1 && feet(t) === 380);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
