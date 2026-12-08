// Checks every level against its mode (src/modes.js) with the solver (src/solver.js) and writes the
// results into tools/levels-report.json / .md:
//   Move levels: the solver must win within the move limit. If it proves there is no win within the limit,
//                the level gets `slack` (2 more moves, up to 3 times) in src/levels.js and is checked again.
//                'unknown' (out of search time) changes nothing: such a level needs another proof (a bot win).
//   Time levels: the solver must find a win at all.
// Usage: node tools/modecheck.mjs [--levels=4,5,9]     (two levels at a time, ~15 s budget each)
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { Matter } from './matter.mjs';
import { Board } from '../src/board.js';
import { solve } from '../src/solver.js';
import { levelMode, moveLimit, timeLimit } from '../src/modes.js';

const BUDGET = { maxMs: +(process.env.MS || 15000), maxStates: +(process.env.STATES || 3000) };

if (!isMainThread) {
  parentPort.on('message', ({ lv, level }) => {
    const mode = levelMode(lv), out = { lv, mode, slack: level.slack || 0 };
    for (let tries = 0; tries <= 3; tries++) {
      const L = { ...level, slack: out.slack };
      const limit = mode === 'move' ? moveLimit(L) : timeLimit(L);
      const r = solve(Matter, L, new Board(Matter, L, { quiet: true }).snapshot(), { ...BUDGET, maxMoves: mode === 'move' ? limit : Infinity });
      Object.assign(out, { limit, solver: r.verdict, solverMoves: r.moves ?? null, states: r.states });
      if (mode !== 'move' || r.verdict !== 'dead') break;                   // 'unknown' = out of search time, not a reason
      out.slack += 2;                                                     // proven: no win within the limit -> more moves
    }
    parentPort.postMessage(out);
  });
} else {
  const { LEVELS } = await import('../src/levels.js');
  const only = (process.argv.find(a => a.startsWith('--levels=')) || '').slice(9).split(',').filter(Boolean).map(Number);
  const queue = LEVELS.map((level, i) => ({ lv: i + 1, level })).filter(x => !only.length || only.includes(x.lv));
  const res = [];
  await new Promise(done => {
    let running = 0;
    for (let w = 0; w < Math.min(cpus().length, queue.length); w++) {
      const wk = new Worker(new URL(import.meta.url));
      const next = () => { if (!queue.length) { wk.terminate(); if (--running === 0) done(); return; } wk.postMessage(queue.shift()); };
      wk.on('message', m => { res.push(m); console.log(`L${m.lv} ${m.mode} limit ${m.limit}${m.slack ? ` (slack +${m.slack})` : ''}: ${m.solver}${m.solverMoves != null ? ` in ${m.solverMoves} moves` : ''} (${m.states} positions)`); next(); });
      running++; next();
    }
  });
  // slack into levels.js, results into the report
  let changed = false;
  for (const m of res) {
    const L = LEVELS[m.lv - 1];
    if ((L.slack || 0) !== m.slack) { if (m.slack) L.slack = m.slack; else delete L.slack; changed = true; }
  }
  if (changed) {
    const src = readFileSync(new URL('../src/levels.js', import.meta.url), 'utf8');
    writeFileSync(new URL('../src/levels.js', import.meta.url), src.slice(0, src.indexOf('export const LEVELS')) + `export const LEVELS = ${JSON.stringify(LEVELS)};\n`);
  }
  const repUrl = new URL('./levels-report.json', import.meta.url), rep = JSON.parse(readFileSync(repUrl, 'utf8'));
  for (const m of res) {
    const st = rep.levels[m.lv - 1], L = LEVELS[m.lv - 1];
    Object.assign(st, { mode: m.mode, limit: m.limit, planks: L.planks.length, screws: L.screws.length, slack: m.slack, solver: m.solver, solverMoves: m.solverMoves });
  }
  writeFileSync(repUrl, JSON.stringify(rep, null, 1));
  const bad = res.filter(m => m.solver !== 'solvable');
  console.log(`checked ${res.length}: solvable ${res.length - bad.length}${bad.length ? `, not proven: ${bad.map(m => `L${m.lv} ${m.solver}`).join(', ')}` : ''}; slack added to ${res.filter(m => m.slack).map(m => 'L' + m.lv).join(', ') || 'none'}`);
}
