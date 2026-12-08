// Scan levels for planks sinking into screws they should hit (not pinned by, not covered at start).
// Usage: node tools/overlapscan.mjs [games=3] [--levels=24] [--substeps=N]
import { Matter as M } from './matter.mjs';
import { Board } from '../src/board.js';
import { LEVELS } from '../src/levels.js';
import { SCREW_R } from '../src/geom.js';
const ARGS = process.argv.slice(2);
const GAMES = +(ARGS.find(a => !a.startsWith('--')) || 3);
const ONLY = ((ARGS.find(a => a.startsWith('--levels=')) || '').slice(9)).split(',').filter(Boolean).map(Number);
const SUB = +((ARGS.find(a => a.startsWith('--substeps=')) || '').slice(11)) || 0;
let seed = 99;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
export function penetration(b) {
  let worst = 0, at = null;
  for (const p of b.planks) {
    if (!p.alive || p.isStatic) continue;
    for (const s of b.screws) {
      if (s.pins.some(q => q.plank === p) || s.over.has(p.id)) continue;
      const d = SCREW_R - b.dist(p, s.x, s.y);
      if (d > worst) { worst = d; at = { plank: p.id, screw: [s.x, s.y], pins: b.pinCount(p) }; }
    }
  }
  return { worst, at };
}
const out = [];
for (let i = 0; i < LEVELS.length; i++) {
  if (ONLY.length && !ONLY.includes(i + 1)) continue;
  let worst = 0, at = null;
  for (let g = 0; g < GAMES; g++) {
    const b = new Board(M, LEVELS[i]);
    if (SUB) b.substeps = SUB;
    let last = null;
    for (let m = 0; m < 80 && b.alive().length; m++) {
      for (let t = 0; t < 90; t++) { b.step(); const p = penetration(b); if (p.worst > worst) { worst = p.worst; at = p.at; } }
      const moves = b.legalMoves(); if (!moves.length) break;
      let pick = null, ps = -1e9;
      for (const [s, h] of moves) { let v = 0; for (const q of s.pins) { const c = b.pinCount(q.plank); v += c === 1 ? 3 : c === 2 ? 1.6 : 0.5; } v -= b.checkHole(h).length * 2.2; if (s === last) v -= 2; v += rnd() * 2.5; if (v > ps) { ps = v; pick = [s, h]; } }
      last = b.move(pick[0], pick[1]);
    }
  }
  out.push({ lv: i + 1, worst: +worst.toFixed(1), at });
  if (worst > 2 || ONLY.length) console.log(`L${i + 1} deepest overlap ${worst.toFixed(1)} px`, JSON.stringify(at));
}
const bad = out.filter(o => o.worst > 6);
console.log(`levels scanned ${out.length}; deepest ${Math.max(...out.map(o => o.worst)).toFixed(1)} px; over 2 px: ${out.filter(o => o.worst > 2).length}; over 6 px: ${bad.length}`);
process.exitCode = bad.length ? 1 : 0;
