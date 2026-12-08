// Board rules against the requirements doc's acceptance tests (T1, T3-T11).
// Run: node --test test/board.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matter as M } from '../tools/matter.mjs';
import { Board } from '../src/board.js';
import { gx, gy, KILL_Y, SCREW_R } from '../src/geom.js';
import { LEVELS } from '../src/levels.js';

const run = (b, n) => { for (let i = 0; i < n; i++) b.step(); };
const holeAt = (b, c, r) => b.holes.find(h => h.x === gx(c) && h.y === gy(r));
const screwAt = (b, c, r) => b.screws.find(s => s.x === gx(c) && s.y === gy(r));
const bar = (a, z, color = 'blue') => ({ type: 'line', pts: [a, z], color });

test('T1 (Poki rule) a starting screw goes through every plank under it, sits on top and can be lifted', () => {
  const b = new Board(M, { planks: [bar([1, 4], [3, 4]), bar([3, 2], [3, 6], 'pink')], screws: [[1, 4, 0], [3, 4, 0], [3, 2, 1], [3, 6, 1]], holes: [[7, 9]] });
  const s = screwAt(b, 3, 4);
  assert.deepEqual(s.pins.map(q => q.plank.id).sort(), [0, 1], 'pins both stacked planks');
  assert.ok(s.depth > b.planks[1].depth, 'drawn above the top plank');
  assert.equal(s.over.size, 0);
  assert.equal(b.canLift(s), true);
  // a plank that only partly covers a screw is a level bug: the screw's `over` set catches it (safety net)
  const b2 = new Board(M, { planks: [bar([1, 4], [3, 4]), bar([2, 2], [4, 5], 'pink')], screws: [[1, 4, 0], [3, 4, 0], [2, 2, 1], [4, 5, 1]], holes: [[7, 9]] }, { quiet: true });
  assert.ok(screwAt(b2, 3, 4).over.has(1));
});

test('T3 an uncovered open hole accepts a screw and the source hole opens', () => {
  const b = new Board(M, { planks: [bar([1, 4], [4, 4])], screws: [[1, 4, 0], [4, 4, 0]], holes: [[6, 8]] });
  const src = holeAt(b, 4, 4), dst = holeAt(b, 6, 8);
  assert.equal(src.open, false);
  assert.ok(b.validHole(dst));
  assert.ok(b.move(screwAt(b, 4, 4), dst));
  assert.equal(src.open, true);
  assert.equal(dst.open, false);
});

test('T4 a hole under solid plank rejects the screw', () => {
  const b = new Board(M, { planks: [bar([1, 4], [5, 4]), bar([7, 1], [7, 3], 'green')], screws: [[1, 4, 0], [5, 4, 0], [7, 1, 1], [7, 3, 1]], holes: [[3, 4]] });
  assert.equal(b.validHole(holeAt(b, 3, 4)), false);
});

test('T5 a plank hole 3 px off-centre blocks the hole; 2 px is accepted', () => {
  const b = new Board(M, { planks: [bar([1, 4], [5, 4])], screws: [[1, 4, 0], [3, 4, 0], [5, 4, 0]], holes: [[3, 8]] });
  b.move(screwAt(b, 3, 4), holeAt(b, 3, 8));               // middle hole of the plank is now empty
  const p = b.planks[0], h = holeAt(b, 3, 4), x0 = p.body.position.x, y0 = p.body.position.y;
  assert.ok(p.isStatic);
  assert.ok(b.validHole(h));
  M.Body.setPosition(p.body, { x: x0 + 2, y: y0 }); assert.ok(b.validHole(h));
  M.Body.setPosition(p.body, { x: x0 + 3, y: y0 }); assert.equal(b.validHole(h), false);
  M.Body.setPosition(p.body, { x: x0, y: y0 - 3 }); assert.equal(b.validHole(h), false);
});

test('T6 one screw pins two stacked planks with aligned holes', () => {
  const b = new Board(M, { planks: [bar([1, 4], [4, 4]), bar([4, 4], [4, 7], 'pink')], screws: [[1, 4, 0], [4, 4, 1], [4, 7, 1]], holes: [[7, 9]] });
  const shared = screwAt(b, 4, 4);
  assert.equal(shared.pins.length, 2);
  b.move(shared, holeAt(b, 7, 9));
  const back = b.move(screwAt(b, 7, 9), holeAt(b, 4, 4));   // straight back before anything moved
  assert.equal(back.pins.length, 2);
});

test('T7 two screws: static; one: swings; none: falls', () => {
  const b = new Board(M, { planks: [bar([2, 3], [6, 3])], screws: [[2, 3, 0], [6, 3, 0]], holes: [[1, 9], [7, 9]] });
  const p = b.planks[0];
  assert.ok(p.isStatic);
  b.move(screwAt(b, 6, 3), holeAt(b, 7, 9));
  assert.equal(p.isStatic, false);
  run(b, 60);
  assert.ok(Math.abs(p.body.angle) > 0.3, 'swings on the remaining pin');
  b.move(screwAt(b, 2, 3), holeAt(b, 1, 9));
  run(b, 400);
  assert.equal(p.alive, false, 'fell off the board and was removed (T10)');
});

test('T8 loose planks pass through each other; T9 a plank stops on a screw in front of it', () => {
  // two crossing planks, each left on one screw
  const b = new Board(M, { planks: [bar([1, 2], [5, 2]), bar([3, 1], [3, 5], 'pink')], screws: [[1, 2, 0], [5, 2, 0], [3, 1, 1], [3, 5, 1]], holes: [[6, 8], [7, 8]] });
  assert.equal(M.Detector.canCollide(b.planks[0].body.collisionFilter, b.planks[1].body.collisionFilter), false);
  // a free screw on top of everything below plank 0's swing: the plank must rest on it
  const peg = b.move(screwAt(b, 5, 2), holeAt(b, 6, 8));
  assert.equal(peg.depth, 1000);
  const b2 = new Board(M, { planks: [bar([1, 2], [5, 2])], screws: [[1, 2, 0], [5, 2, 0]], holes: [[3, 4], [7, 9]] });
  b2.move(screwAt(b2, 5, 2), holeAt(b2, 3, 4));             // peg right under the bar's swing
  run(b2, 240);
  const p = b2.planks[0];
  assert.ok(p.alive);
  assert.ok(Math.abs(p.body.angle) < 1.2, `stopped by the peg (angle ${p.body.angle.toFixed(2)})`);
});

test('T11 undo restores plank position, angle and velocity', () => {
  const b = new Board(M, { planks: [bar([2, 3], [6, 3])], screws: [[2, 3, 0], [6, 3, 0]], holes: [[1, 9], [7, 9]] });
  b.move(screwAt(b, 6, 3), holeAt(b, 7, 9));
  run(b, 25);
  const snap = b.snapshot();
  const p = b.planks[0];
  const want = { x: p.body.position.x, y: p.body.position.y, a: p.body.angle, vy: p.body.velocity.y };
  b.move(screwAt(b, 2, 3), holeAt(b, 1, 9));
  run(b, 60);
  b.restore(snap);
  assert.ok(Math.abs(p.body.position.x - want.x) < 1e-6 && Math.abs(p.body.position.y - want.y) < 1e-6);
  assert.ok(Math.abs(p.body.angle - want.a) < 1e-9);
  assert.ok(Math.abs(p.body.velocity.y - want.vy) < 1e-6);
  assert.equal(b.pinCount(p), 1);
  assert.equal(b.screws.length, 2);
});

test('REQ-PHYS-5 kill line is below the board', () => { assert.ok(KILL_Y > 720); });

test('collision: a partly covering plank (safety net) falls past the screw; a placed screw is solid for every plank', () => {
  const b = new Board(M, { planks: [bar([1, 4], [3, 4]), bar([2, 2], [4, 5], 'pink')], screws: [[1, 4, 0], [3, 4, 0], [2, 2, 1], [4, 5, 1]], holes: [[7, 9], [8, 9]] }, { quiet: true });
  const pink = b.planks[1];
  b.unscrew(screwAt(b, 2, 2)); b.unscrew(screwAt(b, 4, 5));
  run(b, 300);
  assert.equal(pink.alive, false, 'fell past the screw in its over set');
  // a top plank swinging into a screw placed later stops on it, even though it is drawn above it
  const b2 = new Board(M, { planks: [bar([1, 8], [2, 8]), bar([1, 2], [5, 2], 'pink')], screws: [[1, 8, 0], [2, 8, 0], [1, 2, 1], [5, 2, 1]], holes: [[3, 4]] });
  const peg = b2.move(screwAt(b2, 2, 8), holeAt(b2, 3, 4));
  assert.equal(peg.pins.length, 0);
  b2.unscrew(screwAt(b2, 5, 2));
  run(b2, 240);
  assert.ok(b2.planks[1].alive && Math.abs(b2.planks[1].body.angle) < 1.2, 'stopped by the placed screw');
});

test('no sinking: a fast swing into a screw sinks at most 2 px into it', () => {
  const b = new Board(M, { planks: [bar([1, 9], [2, 9]), bar([1, 2], [7, 2], 'pink')], screws: [[1, 9, 0], [2, 9, 0], [1, 2, 1], [7, 2, 1]], holes: [[3, 6]] });
  b.move(screwAt(b, 2, 9), holeAt(b, 3, 6));                 // a peg right in the long bar's swing
  b.unscrew(screwAt(b, 7, 2));
  const pink = b.planks[1], peg = screwAt(b, 3, 6);
  let worst = 0;
  for (let i = 0; i < 400; i++) { b.step(); worst = Math.max(worst, SCREW_R - b.dist(pink, peg.x, peg.y)); }
  assert.ok(worst > -1, 'the bar reached the peg');
  assert.ok(worst <= 2, `sank ${worst.toFixed(2)} px`);
});

test('tutorial (level 1): both moves work fast or slow, holes are off the swing, the plank falls cleanly', () => {
  const L1 = LEVELS[0];
  assert.equal(L1.planks.length, 1);
  const ANIM_STEPS = 35, LIFT_STEPS = 9;                      // ~584 ms screw flight, ~144 ms lift (60 steps/s)
  for (const wait of [0, 15, 60, 240, 900]) {                 // player's pause between the two moves (steps)
    const b = new Board(M, L1);
    const plank = b.planks[0];
    const free = () => b.holes.filter(h => h.open && b.validHole(h)).sort((p, q) => p.y - q.y)[0];   // the hand's hole
    // move 1: the hand's screw (screws[0]) into the hand's hole, finishing after the flight
    run(b, LIFT_STEPS);
    let s = b.screws[0], h = free();
    const pivot = b.screws[1];
    // the free holes are off the swing: farther from the pivot than the bar's reach, or above it
    for (const fh of b.holes.filter(o => o.open)) assert.ok(Math.hypot(fh.x - pivot.x, fh.y - pivot.y) > 240 + 40 || fh.y < pivot.y - 40);
    let nw = b.beginMove(s, h); assert.ok(nw); run(b, ANIM_STEPS); b.finishMove(s);
    assert.equal(b.pinCount(plank), 1, 'hangs on one screw');
    run(b, wait);
    // nothing rests on the placed screw: the swinging bar never comes near it
    let near = Infinity;
    for (let i = 0; i < 240; i++) { b.step(); near = Math.min(near, b.dist(plank, nw.x, nw.y)); }
    assert.ok(near > SCREW_R + 10, `bar came within ${near.toFixed(1)} px of the placed screw`);
    // move 2: the pivot screw into the hand's hole -> the plank falls off the board
    run(b, LIFT_STEPS);
    s = b.screws.find(o => o.pins.length); h = free();
    assert.ok(h, 'a hole for move 2');
    nw = b.beginMove(s, h); assert.ok(nw); run(b, ANIM_STEPS); b.finishMove(s);
    run(b, 240);
    assert.equal(plank.alive, false, `fell after a ${wait}-step pause`);
  }
});

test('+1 Hole: free spots are clear of planks, screws and holes; a new hole is open', () => {
  const b = new Board(M, { planks: [bar([1, 4], [5, 4])], screws: [[1, 4, 0], [5, 4, 0]], holes: [[3, 8]] });
  const spots = b.freeSpots();
  assert.ok(spots.length > 50);
  assert.ok(!spots.some(p => p.y === gy(4) && p.x >= gx(1) && p.x <= gx(5)));
  assert.ok(!spots.some(p => p.x === gx(3) && p.y === gy(8)));
  const h = b.addHoleAt(spots[0].x, spots[0].y);
  assert.ok(h.open && b.validHole(h));
});

test('real-wood balance: an upright post on its last screw topples; a plank across two screws, a leaning post, a seesaw and a hanging plank stay', () => {
  // upright post pinned only at its bottom: the simulation could balance it forever, real wood falls
  const post = new Board(M, { planks: [bar([4, 2], [4, 7])], screws: [[4, 2, 0], [4, 7, 0]], holes: [[8, 10]] });
  post.unscrew(screwAt(post, 4, 2));
  run(post, 120);
  assert.ok(Math.abs(post.planks[0].body.angle) > 0.5, `post still upright (${post.planks[0].body.angle.toFixed(3)} rad after 2 s)`);
  // loose plank lying across two screws: a real support, it rests
  const two = new Board(M, { planks: [bar([7, 10], [8, 10]), bar([1, 2], [7, 2], 'pink')], screws: [[7, 10, 0], [8, 10, 0], [1, 2, 1], [7, 2, 1]], holes: [[2, 3], [6, 3]] });
  two.move(screwAt(two, 8, 10), holeAt(two, 2, 3)); two.move(screwAt(two, 7, 10), holeAt(two, 6, 3));
  two.unscrew(screwAt(two, 1, 2)); two.unscrew(screwAt(two, 7, 2));
  run(two, 480);
  assert.ok(two.planks[1].alive && Math.abs(two.planks[1].body.angle) < 0.1, 'rests across the two screws');
  assert.ok(Math.abs(two.planks[1].body.position.x - gx(4)) < 15, `a little friction: drifted ${Math.round(two.planks[1].body.position.x - gx(4))} px (none: ~32)`);
  // diagonal post pinned at its bottom falls onto a screw and leans there
  const lean = new Board(M, { planks: [bar([7, 10], [8, 10]), bar([3, 8], [4, 3], 'pink')], screws: [[7, 10, 0], [8, 10, 0], [3, 8, 1], [4, 3, 1]], holes: [[6, 6]] });
  lean.move(screwAt(lean, 8, 10), holeAt(lean, 6, 6));
  lean.unscrew(screwAt(lean, 4, 3));
  run(lean, 300); const a1 = lean.planks[1].body.angle; run(lean, 300);
  assert.ok(Math.abs(lean.planks[1].body.angle - a1) < 0.01 && Math.abs(a1) < 1, 'leans on the screw and stays');
  // seesaw: screwed through its middle, stays where it is
  const saw = new Board(M, { planks: [bar([2, 3], [6, 3])], screws: [[2, 3, 0], [4, 3, 0], [6, 3, 0]], holes: [[8, 10], [8, 9]] });
  saw.unscrew(screwAt(saw, 2, 3)); saw.unscrew(screwAt(saw, 6, 3));
  run(saw, 300);
  assert.ok(Math.abs(saw.planks[0].body.angle) < 0.01, 'seesaw stays level');
  // hanging from its top screw: never pushed
  const hang = new Board(M, { planks: [bar([4, 2], [4, 6])], screws: [[4, 2, 0], [4, 6, 0]], holes: [[8, 10]] });
  hang.unscrew(screwAt(hang, 4, 6));
  run(hang, 300);
  assert.equal(hang.planks[0].tips || 0, 0);
  assert.ok(Math.abs(hang.planks[0].body.angle) < 0.01);
});

test('no creeping: a plank sliding down past a screw falls at nearly free-fall speed', () => {
  const b = new Board(M, { planks: [bar([7, 9], [8, 9]), bar([3, 1], [5, 6], 'pink')], screws: [[7, 9, 0], [8, 9, 0], [3, 1, 1], [5, 6, 1]], holes: [[3, 5]] });
  b.move(screwAt(b, 8, 9), holeAt(b, 3, 5));
  b.unscrew(screwAt(b, 5, 6));
  run(b, 600);                                                  // hangs, leaning on the screw at (3,5)
  const p = b.planks[1], y0 = p.body.position.y;
  b.unscrew(screwAt(b, 3, 1));
  let t = 0; for (; t < 300 && p.alive && p.body.position.y < y0 + 240; t++) b.step();
  assert.ok(t < 60, `took ${t} steps to fall 240 px (creeping)`);
});

test('determinism: the same moves give the same result (no Math.random in the physics)', () => {
  const play = () => { const b = new Board(M, LEVELS[44]); for (let i = 0; i < 6; i++) { const [s, h] = b.legalMoves()[0] || []; if (!s) break; b.move(s, h); run(b, 200); } return JSON.stringify(b.alive().map(p => [Math.round(p.body.position.x), Math.round(p.body.position.y)])); };
  assert.equal(play(), play());
});

// ---- "No way out!" solver (src/solver.js): proves dead ends, never fails a solvable position
import { solve } from '../src/solver.js';
test('solver: a bar on 3 screws with one free hole is a proven dead end (moves exist, none helps)', () => {
  const L = { planks: [bar([1, 3], [7, 3])], screws: [[1, 3, 0], [4, 3, 0], [7, 3, 0]], holes: [[4, 8]] };
  const b = new Board(M, L);
  run(b, 60);
  assert.ok(b.legalMoves().length > 0, 'there are legal moves');
  const r = solve(M, L, b.snapshot(), { maxMs: 20000 });
  assert.equal(r.verdict, 'dead', JSON.stringify(r));
});
test('solver: the start of a level is never called a dead end; a moving board is "unknown"', () => {
  for (const lv of [1, 2, 10, 20, 40]) {
    const b = new Board(M, LEVELS[lv - 1]);
    const r = solve(M, LEVELS[lv - 1], b.snapshot(), { maxMs: 15000 });
    assert.notEqual(r.verdict, 'dead', `level ${lv}: ${JSON.stringify(r)}`);
  }
  const L = { planks: [bar([1, 3], [5, 3])], screws: [[1, 3, 0], [5, 3, 0]], holes: [[8, 9]] };
  const b = new Board(M, L);
  b.move(screwAt(b, 5, 3), holeAt(b, 8, 9));                  // the bar starts to swing
  run(b, 5);
  assert.equal(solve(M, L, b.snapshot()).verdict, 'unknown');
});

// ---- level modes, limits and stars (src/modes.js)
import { levelMode, timeLimit, moveLimit, stars as modeStars, threeStarTarget } from '../src/modes.js';
test('modes: x1-x3 time, x4-x5 move, x6-x8 time, x9-x0 move; limits; stars', () => {
  const m = n => levelMode(n)[0];
  assert.equal([...Array(20)].map((_, i) => m(i + 1)).join(''), 'tttmmtttmmtttmmtttmm');
  assert.equal(timeLimit({ planks: [1, 2] }), 64);                   // 40 + 12 x 2
  assert.equal(timeLimit({ planks: [1] }), 60);                      // at least 1:00
  assert.equal(timeLimit({ planks: Array(20) }), 240);               // at most 4:00
  assert.equal(moveLimit({ screws: Array(5), planks: Array(2) }), 7);    // 5 + max(2, 2) beats 3 x 2
  assert.equal(moveLimit({ screws: Array(20), planks: Array(8) }), 26);  // 20 + 6 beats 3 x 8
  assert.equal(moveLimit({ screws: Array(13), planks: Array(11) }), 33);  // 3 moves per plank beats 13 + 4
  assert.equal(moveLimit({ screws: Array(20), planks: Array(8), slack: 2 }), 28);
  assert.equal(modeStars('time', 50, 100, 0), 3); assert.equal(modeStars('time', 49, 100, 0), 2);
  assert.equal(modeStars('time', 20, 100, 0), 2); assert.equal(modeStars('time', 19, 100, 0), 1);
  assert.equal(modeStars('move', 2, 10, 0), 3); assert.equal(modeStars('move', 1, 10, 0), 2);   // 20% left: 3, 5%: 2
  assert.equal(modeStars('move', 1, 20, 0), 2); assert.equal(modeStars('move', 0, 10, 0), 1);
  assert.equal(modeStars('time', 90, 100, 1), 2); assert.equal(modeStars('time', 0, 100, 5), 1);   // -1 per booster, min 1
  assert.equal(threeStarTarget('move', 11), 8); assert.equal(threeStarTarget('move', 21), 16); assert.equal(threeStarTarget('time', 100), 50);
});
