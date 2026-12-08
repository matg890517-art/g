// Dead-end check for "No way out!". Runs in a background worker in the game (src/solver-worker.js) and in
// Node for the tests. From a settled position it tries every legal move, lets the board settle, and keeps
// going (depth first, likeliest moves first) until it finds a win or has visited every position it can
// reach. It answers:
//   'solvable' - it found a way to clear the board;
//   'dead'     - it visited EVERY reachable position and none clears the board (a proof, never a guess);
//   'unknown'  - it ran out of time or positions to try, or the board didn't settle somewhere. The game
//                does nothing then: a solvable level must never auto-fail.
// It assumes the player waits for the board to settle between moves (the same physics, step by step, as
// the game: Board is shared). Positions are compared by screw spots and plank poses (1 px, 0.01 rad).
import { Board } from './board.js';

// maxMoves (optional): only wins within that many moves count (Move levels); `moves` = the win found.
export function solve(M, level, snap, { maxStates = 600, maxMs = 8000, maxMoves = Infinity, now = () => Date.now() } = {}) {
  const b = new Board(M, level, { quiet: true });
  const t0 = now();
  const settle = () => { let t = 0; do { b.step(); t++; } while ((t < 50 || !b.settled()) && t < 900); return b.settled(); };
  const sig = () => b.screws.map(s => `${s.x},${s.y}`).sort().join(';') + '|' +
    b.planks.map(p => (p.alive ? `${Math.round(p.body.position.x)},${Math.round(p.body.position.y)},${Math.round(p.body.angle * 100)}` : '-')).join(';');
  b.restore(snap);
  // the position must already be at rest: if anything still drifts, the player could act before it
  // arrives, so this is not the position to judge (the game asks again once it has stopped)
  const pose = () => b.planks.map(p => (p.alive ? [p.body.position.x, p.body.position.y, p.body.angle] : null));
  const before = pose();
  if (!b.alive().length) return { verdict: 'solvable', states: 0, moves: 0 };
  if (!settle()) return { verdict: 'unknown', states: 0, why: 'start not settled' };
  const moved = pose().some((q, i) => !q !== !before[i] || (q && (Math.hypot(q[0] - before[i][0], q[1] - before[i][1]) > 1.5 || Math.abs(q[2] - before[i][2]) > 0.01)));
  if (moved) return { verdict: 'unknown', states: 0, why: 'still moving' };
  if (!b.alive().length) return { verdict: 'solvable', states: 0 };
  const seen = new Map([[sig(), 0]]);                                     // position -> fewest moves to reach it
  const stack = [{ st: b.snapshot(), d: 0 }];
  let states = 0, unsure = false;
  while (stack.length) {
    if (states >= maxStates || now() - t0 > maxMs) return { verdict: 'unknown', states, why: 'budget' };
    const { st, d } = stack.pop();
    states++;
    if (d >= maxMoves) continue;                                          // no moves left on this path
    b.restore(st);
    // likeliest first: moves that take a pin off a plank with few pins, into holes no plank covers
    const moves = b.legalMoves().map(([s, h]) => {
      let sc = 0;
      for (const q of s.pins) { const c = b.pinCount(q.plank); sc += c === 1 ? 3 : c === 2 ? 1.5 : 0.5; }
      sc -= b.checkHole(h).length * 2;
      return { sid: s.id, hid: h.id, sc };
    }).sort((x, y) => x.sc - y.sc);                                      // best last: popped first
    const next = [];
    for (const mv of moves) {
      b.restore(st);
      const s = b.screws.find(o => o.id === mv.sid), h = b.holes.find(o => o.id === mv.hid);
      if (!s || !h || !b.move(s, h)) continue;
      if (!settle()) unsure = true;                                       // still moving after 15 s: not a proof
      if (!b.alive().length) return { verdict: 'solvable', states, moves: d + 1 };
      const g = sig();
      if (seen.has(g) && seen.get(g) <= d + 1) continue;
      seen.set(g, d + 1);
      next.push({ st: b.snapshot(), d: d + 1 });
    }
    stack.push(...next);
  }
  return unsure ? { verdict: 'unknown', states, why: 'unsettled' } : { verdict: 'dead', states };
}
