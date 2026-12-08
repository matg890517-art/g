// Independent check of src/levels.js (does not trust the generator's report).
// Usage: node tools/checklevels.mjs [maxGames=200] [--levels=90,97]
// For every level: no lock hole; no hidden screw (every plank within SCREW_R + 4 px of a screw's centre
// is pinned by it); at load no plank within 4 px of a screw or hole it doesn't own (a hole may sit fully
// under a plank: a designed hidden hole); every
// plank falls off once its screws (and, if needed, the screws it lands on) are removed; a bot clears it
// (it plays until its first win, up to maxGames games; hard levels can need many tries).
import { Matter } from './matter.mjs';
import { Board } from '../src/board.js';
import { LEVELS } from '../src/levels.js';
import { ALIGN, GRID, HOLE_R, PLANK_R, SCREW_R } from '../src/geom.js';

const ARGS = process.argv.slice(2);
const GAMES = +(ARGS.find(a => !a.startsWith('--')) || 200);
const ONLY = (ARGS.find(a => a.startsWith('--levels=')) || '').slice(9).split(',').filter(Boolean).map(Number);
const CLEAR = 4;
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

function owns(b, p, x, y) {
  const s = b.screws.find(o => Math.abs(o.x - x) < 1 && Math.abs(o.y - y) < 1);
  if (s && s.pins.some(q => q.plank === p)) return true;
  return b.holeWorld(p).some(([hx, hy]) => Math.abs(hx - x) <= ALIGN && Math.abs(hy - y) <= ALIGN);
}
const cellOf = (x, y) => `(${(x - GRID) / GRID},${(y - GRID) / GRID})`;
// screws covered (even partly) by a plank they don't pin
function hiddenScrews(level) {
  const b = new Board(Matter, level, { quiet: true }), out = [];
  for (const s of b.screws) for (const p of b.planks) {
    if (s.pins.some(q => q.plank === p)) continue;
    if (b.dist(p, s.x, s.y) < SCREW_R + 4) out.push(`screw ${cellOf(s.x, s.y)} under plank ${p.id}`);
  }
  return out;
}
function clearance(level) {
  const b = new Board(Matter, level, { quiet: true });
  let worst = Infinity, hiddenHoles = 0;
  for (const p of b.planks) {
    for (const s of b.screws) if (!owns(b, p, s.x, s.y)) worst = Math.min(worst, b.dist(p, s.x, s.y) - SCREW_R);
    for (const h of b.holes) {
      if (owns(b, p, h.x, h.y)) continue;
      const d = b.dist(p, h.x, h.y);
      if (d <= -PLANK_R + 1 && !b.screws.some(s => s.x === h.x && s.y === h.y)) { hiddenHoles++; continue; }   // fully under the plank
      worst = Math.min(worst, d - HOLE_R);
    }
  }
  return { worst, hiddenHoles };
}
function falls(level) {
  for (let i = 0; i < level.planks.length; i++) {
    const b = new Board(Matter, level, { quiet: true }), p = b.planks[i];
    for (const s of [...b.screws]) if (s.pins.some(q => q.plank === p)) b.unscrew(s);
    for (let round = 0; round <= 4 && p.alive; round++) {
      for (let t = 0; t < 420 && p.alive; t++) b.step();
      if (!p.alive) break;
      const bl = b.screws.filter(s => !s.pins.some(q => q.plank === p) && !s.over.has(p.id) && b.dist(p, s.x, s.y) < SCREW_R + 3);
      if (!bl.length) break;
      for (const s of bl) b.unscrew(s);
    }
    if (p.alive) return i;
  }
  return null;
}
function settle(b) { let t = 0; do { b.step(); t++; } while ((t < 50 || !b.settled()) && t < 420); }
function play(level) {
  const b = new Board(Matter, level, { quiet: true }), snap = b.snapshot();
  let best = null;
  for (let g = 0; g < GAMES; g++) {
    b.restore(snap); settle(b);
    let last = null, m = 0;
    for (; m < level.screws.length * 4 + 10 && b.alive().length; m++) {
      const moves = b.legalMoves();
      if (!moves.length) break;
      let pick = null, ps = -Infinity;
      for (const [s, h] of moves) {
        let v = 0;
        for (const q of s.pins) { const c = b.pinCount(q.plank); v += c === 1 ? 3 : c === 2 ? 1.6 : 0.5; }
        if (!s.pins.length) v += b.planks.some(p => p.alive && !p.isStatic && b.dist(p, s.x, s.y) < 24) ? 2 : -1.5;
        v -= b.checkHole(h).length * 2.2;
        if (h.y > 520) v += 0.3;                     // same heuristic as the generator's bot
        if (s === last) v -= 2;
        v += -Math.log(-Math.log(rnd() + 1e-9)) * 1.1;
        if (v > ps) { ps = v; pick = [s, h]; }
      }
      last = b.move(pick[0], pick[1]);
      settle(b);
    }
    if (!b.alive().length) { best = m; return { games: g + 1, best }; }
  }
  return { games: null, best: null };
}

let bad = 0;
const rows = [];
for (let i = 0; i < LEVELS.length; i++) {
  if (ONLY.length && !ONLY.includes(i + 1)) continue;
  const L = LEVELS[i];
  const lock = 'lock' in L;
  const hid = hiddenScrews(L);
  const { worst: c, hiddenHoles } = clearance(L);
  const j = falls(L);
  const pl = play(L);
  const ok = !lock && !hid.length && c >= CLEAR && j === null && pl.games !== null;
  if (!ok) bad++;
  rows.push({ lv: i + 1, planks: L.planks.length, hiddenScrews: hid.length, clearance: +c.toFixed(1), jammed: j, games: pl.games, moves: pl.best, ok });
  console.log(`L${i + 1} ${ok ? 'ok ' : 'BAD'} planks=${L.planks.length} hiddenScrews=${hid.length}${hid.length ? ' [' + hid.join('; ') + ']' : ''} clearance=${c === Infinity ? '-' : c.toFixed(1) + 'px'}${hiddenHoles ? ` hiddenHoles=${hiddenHoles}` : ''} jammed=${j ?? '-'} lock=${lock} cleared after ${pl.games ?? '>' + GAMES} game(s), ${pl.best ?? '-'} moves`);
}
console.log(bad ? `${bad} level(s) FAILED` : `all ${rows.length} levels pass`);
process.exitCode = bad ? 1 : 0;
