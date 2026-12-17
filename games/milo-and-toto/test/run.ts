// pnpm test: checks the rules in a test room, plays every level's recorded solve, and checks that
// every gate, trapdoor, lift and cracked wall in it is really needed. Fails (exit 1) if anything is off.
import { LEVELS, type LevelDef } from "../src/game/level";
import { TEMPLE as LEVEL1 } from "./fixtures/temple-gate";
import { World, KINDS, G, BLOCK, GATE_OPEN, GATE_PASS, noInput, type State, type Input, type Hero } from "../src/game/sim";
import { play, SOLVES } from "../src/game/bot";
import { adTests } from "./ads";
import { loginTests } from "./login";

let pass = 0, fail = 0;
function check(name: string, ok: boolean, info = "") {
  if (ok) { pass++; console.log(`  ok   ${name}`); } else { fail++; console.log(`  FAIL ${name} ${info}`); }
}
const idle = (): [Input, Input] => [noInput(), noInput()];
const run = (w: World, n: number, inp: (i: number) => [Input, Input] = idle) => { for (let i = 0; i < n; i++) w.step(inp(i)); };
/** Puts a hero standing with his centre at x on the floor y. */
const put = (h: Hero, x: number, y: number) => { h.x = x - h.w / 2; h.y = y - h.h; h.vx = 0; h.vy = 0; h.climb = -1; h.grounded = true; };
const feet = (h: Hero) => h.y + h.h;
const press = (who: 0 | 1, k: Partial<Input>): [Input, Input] => { const p = idle(); p[who] = { ...p[who], ...k }; return p; };

check("27 levels, each with a name, a hint, 3 stars and 1-2 keys", LEVELS.length === 27 && LEVELS.every((l, i) => l.id === String(i + 1) && l.name && l.hint && l.stars.length === 3 && l.keys.length >= 1 && l.keys.length <= 2));

console.log("Rules:");
{
  const jumpH = (who: 0 | 1) => KINDS[who].jump ** 2 / (2 * G);
  check(`Milo jumps 1.8 blocks, Toto 2.5 (${jumpH(0).toFixed(0)} and ${jumpH(1).toFixed(0)} px)`, Math.abs(jumpH(0) - 1.8 * BLOCK) < 0.5 && Math.abs(jumpH(1) - 2.5 * BLOCK) < 0.5);

  const x0 = new World(LEVEL1).s.stones[0].x;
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
  const r1 = new World(LEVEL1); put(r1.s.heroes[1], 640, 800);
  run(r1, 200, () => press(1, { right: true }));
  check("Toto crawls under the low wall", r1.s.heroes[1].x > LEVEL1.walls[0].x + LEVEL1.walls[0].w);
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

  // one press throws Toto, with no holding in between: from beside Milo and from his head
  const toss = (head: boolean) => {
    const w = new World(LEVEL1), [m, t] = w.s.heroes;
    w.s.broken[1] = 5; put(m, 996, 565); m.face = 1; put(t, head ? 996 : 958, head ? 565 - m.h : 565);
    run(w, 120, (i) => press(0, { act: i === 5 }));
    return !w.s.toss && feet(t) === 440;
  };
  check("one press throws Toto from beside Milo up onto the gate ledge", toss(false));
  check("one press throws Toto from Milo's head too", toss(true));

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
// every gate, trapdoor, lift and cracked wall is needed: if it never opens, the recorded solve can't win
for (const l of LEVELS) {
  const never = { switch: 99 };
  const wins = (d: LevelDef) => { try { return play(d, SOLVES[l.id], 60 * 60).status === "won"; } catch { return false; } };
  const left: string[] = [];
  l.gates.forEach((_, i) => { if (wins({ ...l, gates: l.gates.map((g, k) => (k === i ? { ...g, by: never } : g)) })) left.push(`gate ${i}`); });
  l.movers.forEach((_, i) => { if (wins({ ...l, movers: l.movers.map((m, k) => (k === i ? { ...m, by: never } : m)) })) left.push(`lift ${i}`); });
  l.cracked.forEach((r, i) => { if (wins({ ...l, cracked: l.cracked.filter((_, k) => k !== i), walls: [...l.walls, r] })) left.push(`cracked wall ${i}`); });
  check(`${l.id}. every gate, trapdoor, lift and cracked wall is needed`, left.length === 0, left.join(", "));
}
check("every moving stone is worked by a button or switch (none moves by itself)", LEVELS.every((l) => l.movers.every((m) => m.by !== undefined && (!Array.isArray(m.by) || m.by.length > 0))));

console.log("Two heroes:");
{
  // a bare floor with one step of `blocks` blocks, in level 7's sky
  const step = (blocks: number) => ({ ...L("7"), stones: [], walls: [{ x: 800, y: 820 - blocks * BLOCK, w: 300, h: blocks * BLOCK }] });
  const climbs = (who: 0 | 1, blocks: number, helper: boolean) => {
    const w = new World(step(blocks)), h = w.s.heroes[who], o = w.s.heroes[1 - who];
    put(o, helper ? 799 - o.w / 2 : 100, 820); put(h, 700, 820);
    for (let i = 0; i < 300; i++) { w.step(press(who, { right: true, up: i % 40 === 5 })); if (h.grounded && feet(h) === 820 - blocks * BLOCK && h.x + h.w > 800) return true; }
    return false;
  };
  check("a 1-block step: Milo alone", climbs(0, 1, false));
  check("a 2-block step: not Milo alone, but from Toto's head; Toto alone", !climbs(0, 2, false) && climbs(0, 2, true) && climbs(1, 2, false));
  check("a 3-block step: Milo from Toto's head, not Toto alone", climbs(0, 3, true) && !climbs(1, 3, false));
  check("a 4-block step: Toto from Milo's head, not Milo from Toto's", climbs(1, 4, true) && !climbs(0, 4, true));
  check("a 5-block wall stops both", !climbs(1, 5, true) && !climbs(0, 5, true));
  const w = new World(step(1)), [m, t] = w.s.heroes;
  put(m, 300, 820); put(t, 400, 820); run(w, 60, () => press(0, { right: true }));
  check("the heroes don't walk through each other", m.x + m.w <= t.x + 0.01 && m.pushing);
  put(m, 430, 820); put(t, 430, 820 - m.h); run(w, 60, () => press(0, { right: true }));
  check("Toto rides along on Milo's head", feet(t) === 820 - m.h && Math.abs(cx(t) - cx(m)) < 3 && cx(m) > 530);
  // a ladder's top is firm ground, also without a ledge over it
  for (const l of LEVELS) l.ladders.forEach((d, i) => {
    if (d.rope) return;
    for (const who of [0, 1] as const) {
      const p = new World(l), q = p.s.heroes[who], other = p.s.heroes[1 - who];
      if (Math.abs(cx(other) - d.x) < 80) put(other, cx(other) + (cx(other) < 800 ? 200 : -200), feet(other));
      put(q, d.x, d.bottom); run(p, 240, () => press(who, { up: true })); run(p, 30);
      const up = q.grounded && q.climb < 0 && feet(q) === d.top;
      run(p, 20, () => press(who, { down: true }));
      check(`${l.id}. ladder ${i + 1}: ${who ? "Toto" : "Milo"} climbs up, stands on top, and can climb down`, up && q.climb === i && feet(q) > d.top + 20, `feet ${feet(q)} top ${d.top}`);
    }
  });
  // Milo is too heavy for Toto to carry about
  for (const [what, k] of [["walk left", { left: true }], ["walk right", { right: true }], ["jump", { up: true }], ["crawl", { down: true }]] as [string, Partial<Input>][]) {
    const p = new World(step(1)), [pm, pt] = p.s.heroes;
    put(pt, 430, 820); put(pm, 430, 820 - pt.h); run(p, 5);
    const x = pt.x, y = pt.y; let moved = false;
    for (let i = 0; i < 60; i++) { p.step(press(1, k)); moved ||= pt.x !== x || pt.y !== y; }
    check(`Toto can't ${what} while Milo stands on his head`, !moved && pm.x === 430 - pm.w / 2 && feet(pm) === pt.y);
  }
  {
    const p = new World(step(1)), [pm, pt] = p.s.heroes;
    put(pt, 430, 820); put(pm, 430, 820 - pt.h);
    run(p, 60, () => press(0, { right: true })); const x = pt.x; run(p, 30, () => press(1, { left: true }));
    check("and he walks again once Milo is off", feet(pm) === 820 && pt.x < x - 60);
  }
  // letting go of a rope halfway through a ledge must not throw him along it
  const r = new World(L("17")), h = r.s.heroes[0], rope = L("17").ladders[0];
  let jump = 0;
  put(h, rope.x, rope.bottom); h.climb = 0;
  for (let i = 0; i < 200; i++) { const x = h.x; r.step(press(0, i % 9 === 8 ? { right: true } : { up: true })); jump = Math.max(jump, Math.abs(h.x - x)); }
  check("letting go of a rope never throws a hero sideways", jump < 20, `${jump} px`);
}
{
  const w = new World(L("8")), m = w.s.heroes[0];
  put(m, 540, 620); w.s.switchOn[0] = true; run(w, 120);
  check("a moving stone carries a hero standing on it", cx(m) > 640 && feet(m) === 620);
}

console.log("Break ad:");
await adTests(check);

console.log("Login, pause and mute:");
await loginTests(check);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
