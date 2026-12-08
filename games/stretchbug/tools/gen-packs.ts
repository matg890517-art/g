/**
 * Generate Pack 2 and Pack 3 (ids 11-30): small boards (<= 7x7 incl. border), hard by the puzzle.
 * Every candidate is analysed over its full state space (head + filled set):
 *  - shortest solution (BFS), checked again with the game's own solver
 *  - pWin: probability that a player choosing uniformly among legal slides wins (lower = harder)
 *  - trapFirst: how many legal first slides already make the level unwinnable
 *  - deadFrac: share of reachable non-won states from which a win is impossible
 * Usage: npx tsx tools/gen-packs.ts [seed]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { solve } from '../src/rules/solver';
import { LEVELS } from '../src/rules/levels';

let seed = Number(process.argv[2] ?? 20261204);
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const ri = (n: number) => Math.floor(rnd() * n);
const D: [number, number, string][] = [[-1, 0, 'U'], [1, 0, 'D'], [0, -1, 'L'], [0, 1, 'R']];

type Stats = { shortest: number; pWin: number; trapFirst: number; firstMoves: number; deadFrac: number; states: number; floor: number; decisions: number; trapDepth: number; lines: number };
export function analyse(rows: string[], maxN = 30, memoCap = 400000): Stats | null {
  const h = rows.length, w = rows[0].length;
  const idx: number[][] = rows.map(() => Array(w).fill(-1));
  let n = 0, sr = 0, sc = 0;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    if (rows[r][c] !== '#') { idx[r][c] = n++; if (rows[r][c] === 'S') { sr = r; sc = c; } }
  }
  if (n > maxN) return null;
  const full = (2 ** n) - 1;
  type V = { p: number; win: boolean; best: number; surv: number; lines: number };
  const memo = new Map<string, V>();
  let states = 0, dead = 0;
  const step = (r: number, c: number, m: number, d: number): [number, number, number] | null => {
    const [dr, dc] = D[d]; let rr = r, cc = c, mm = m, moved = false;
    for (;;) {
      const nr = rr + dr, nc = cc + dc;
      if (nr < 0 || nc < 0 || nr >= h || nc >= w || idx[nr][nc] < 0) break;
      const b = 2 ** idx[nr][nc];
      if (Math.floor(mm / b) % 2 === 1) break;
      mm += b; rr = nr; cc = nc; moved = true;
    }
    return moved ? [rr, cc, mm] : null;
  };
  const visit = (r: number, c: number, m: number): V => {
    if (m === full) return { p: 1, win: true, best: 0, surv: 0, lines: 1 };
    const k = `${r},${c},${m}`; const got = memo.get(k); if (got) return got;
    states++;
    let p = 0, cnt = 0, win = false, best = Infinity, surv = 0, lines = 0;
    for (let d = 0; d < 4; d++) {
      const s = step(r, c, m, d); if (!s) continue;
      cnt++; const v = visit(s[0], s[1], s[2]); p += v.p; lines += v.lines; surv = Math.max(surv, v.surv + 1);
      if (v.win) { win = true; best = Math.min(best, v.best + 1); }
    }
    const res = { p: cnt ? p / cnt : 0, win, best, surv, lines };
    if (!win) dead++;
    memo.set(k, res); if (memo.size > memoCap) throw new Error('too big');
    return res;
  };
  const m0 = 2 ** idx[sr][sc];
  let root;
  try { root = visit(sr, sc, m0); } catch { return null; }
  if (!root.win) return null;
  let trapFirst = 0, firstMoves = 0;
  for (let d = 0; d < 4; d++) { const s = step(sr, sc, m0, d); if (!s) continue; firstMoves++; if (!visit(s[0], s[1], s[2]).win) trapFirst++; }
  // walk one shortest solution; at every state count trap options and how long a trap lets you keep sliding
  let decisions = 0, trapDepth = 0, r = sr, c = sc, m = m0;
  while (m !== full) {
    let next: [number, number, number] | null = null, nb = Infinity, worst = -1;
    for (let d = 0; d < 4; d++) {
      const s2 = step(r, c, m, d); if (!s2) continue;
      const v = visit(s2[0], s2[1], s2[2]);
      if (v.win && v.best < nb) { nb = v.best; next = s2; }
      if (!v.win) worst = Math.max(worst, v.surv + 1);
    }
    if (worst >= 0) { decisions++; trapDepth += worst; }
    [r, c, m] = next!;
  }
  return { shortest: root.best, pWin: root.p, trapFirst, firstMoves, deadFrac: dead / states, states, floor: n, decisions, trapDepth, lines: root.lines };
}

function randomBoard(h: number, w: number, wallP: number): string[] {
  const g: string[][] = [];
  for (let r = 0; r < h; r++) { g.push([]); for (let c = 0; c < w; c++) g[r].push(r === 0 || c === 0 || r === h - 1 || c === w - 1 || rnd() < wallP ? '#' : '.'); }
  const fl: [number, number][] = [];
  for (let r = 1; r < h - 1; r++) for (let c = 1; c < w - 1; c++) if (g[r][c] === '.') fl.push([r, c]);
  if (fl.length < 8) return [];
  const [sr, sc] = fl[ri(fl.length)]; g[sr][sc] = 'S';
  // floor must be 4-connected
  const seen = new Set([`${sr},${sc}`]); const q = [[sr, sc]];
  while (q.length) { const [r, c] = q.pop()!; for (const [dr, dc] of D) { const k = `${r + dr},${c + dc}`; if (g[r + dr]?.[c + dc] && g[r + dr][c + dc] !== '#' && !seen.has(k)) { seen.add(k); q.push([r + dr, c + dc]); } } }
  if (seen.size !== fl.length) return [];
  return g.map((r) => r.join(''));
}
const canon = (rows: string[]) => {
  // all 8 symmetries -> min string, so near-duplicates (rotations/mirrors) are rejected
  const vars: string[] = []; let g = rows.map((r) => r.split(''));
  const rot = (a: string[][]) => a[0].map((_, c) => a.map((row) => row[c]).reverse());
  for (let i = 0; i < 4; i++) { vars.push(g.map((r) => r.join('')).join('|')); vars.push(g.map((r) => [...r].reverse().join('')).join('|')); g = rot(g); }
  return vars.sort()[0];
};

type Cand = { rows: string[]; s: Stats; score: number };
// hard = low random win chance, long solution for the floor count, first-move traps
export const scoreOf = (s: Stats) => 1.0 * s.decisions + 0.3 * s.trapDepth - 0.8 * Math.log10(s.pWin) - 0.6 * Math.log10(s.lines) + 1.2 * (s.shortest / s.floor) - 0.06 * s.floor;
function connected(rows: string[]) {
  const g = rows; let sr = -1, sc = -1, n = 0;
  g.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '#') { n++; if (ch === 'S') { sr = r; sc = c; } } }));
  if (sr < 0) return false;
  const seen = new Set([`${sr},${sc}`]); const q = [[sr, sc]];
  while (q.length) { const [r, c] = q.pop()!; for (const [dr, dc] of D) { const k = `${r + dr},${c + dc}`; if (g[r + dr]?.[c + dc] && g[r + dr][c + dc] !== '#' && !seen.has(k)) { seen.add(k); q.push([r + dr, c + dc]); } } }
  return seen.size === n;
}
function mutate(rows: string[]): string[] {
  const g = rows.map((r) => r.split('')); const h = g.length, w = g[0].length;
  const r = 1 + ri(h - 2), c = 1 + ri(w - 2);
  if (rnd() < 0.2) { // move start
    if (g[r][c] !== '.') return rows;
    for (const row of g) for (let i = 0; i < w; i++) if (row[i] === 'S') row[i] = '.';
    g[r][c] = 'S';
  } else if (g[r][c] === '#') g[r][c] = '.'; else if (g[r][c] === '.') g[r][c] = '#';
  return g.map((x) => x.join(''));
}
const maxFloor = (h: number, w: number) => Math.min(24, (h - 2) * (w - 2) - 2);

function climb(ms: number, seenSig: Set<string>): Cand[] {
  const pool: Cand[] = [];
  const sizes: [number, number][] = [[6, 6], [6, 6], [6, 7], [7, 6], [7, 7]];
const t0 = Date.now();
let climbs = 0;
while (Date.now() - t0 < ms) {
  climbs++;
  const [h, w] = sizes[ri(sizes.length)];
  let rows = randomBoard(h, w, 0.1 + rnd() * 0.15); if (!rows.length) continue;
  let s = analyse(rows); if (!s) continue;
  let sc = scoreOf(s);
  for (let it = 0; it < 500; it++) {
    const nr = mutate(rows); if (nr === rows || !connected(nr)) continue;
    const ns = analyse(nr); if (!ns || ns.floor < 9 || ns.floor > maxFloor(h, w)) continue;
    const nsc = scoreOf(ns);
    if (nsc >= sc || rnd() < 0.03) { rows = nr; s = ns; sc = nsc; }
  }
  if (s.shortest < 7) continue;
  const sig = canon(rows); if (seenSig.has(sig)) continue; seenSig.add(sig);
  pool.push({ rows, s, score: sc });
}
  return pool;
}

const ham = (a: string[], b: string[]) => {
  if (a.length !== b.length || a[0].length !== b[0].length) return 99;
  let d = 0; for (let r = 0; r < a.length; r++) for (let c = 0; c < a[0].length; c++) if (a[r][c] !== b[r][c]) d++;
  return d;
};
function pickTop(pool: Cand[], filter: (c: Cand) => boolean, n: number, taken: Cand[]) {
  const out: Cand[] = [];
  for (const c of pool.filter(filter).sort((a, b) => b.score - a.score)) {
    if (out.length >= n) break;
    if ([...taken, ...out].some((t) => ham(t.rows, c.rows) < 6)) continue; // keep levels visibly different
    out.push(c);
  }
  taken.push(...out);
  return out.sort((a, b) => a.score - b.score); // ramp up inside the pack
}

function main() {
  const seenSig = new Set(LEVELS.map((L) => canon(L.rows)));
  let pool: Cand[] = [];
  for (const f of (process.env.GEN_POOL ?? '').split(',').filter(Boolean)) pool.push(...JSON.parse(readFileSync(f, 'utf8')));
  pool.forEach((c) => seenSig.add(canon(c.rows)));
  pool.push(...climb(Number(process.env.GEN_MS ?? 0), seenSig));
  writeFileSync('tools/pool.json', JSON.stringify(pool));
  const dims = (c: Cand) => `${c.rows.length}x${c.rows[0].length}`;
  const taken: Cand[] = [];
  // Pack 3 first so it gets the hardest 7x7 boards; Pack 2 = hardest 6x6 + a ramp of 6x7/7x6 below Pack 3
  const p3 = pickTop(pool, (c) => dims(c) === '7x7' && c.s.floor <= 22, 10, taken);
  const cap = Math.min(...p3.map((c) => c.score));
  const p2a = pickTop(pool, (c) => dims(c) === '6x6', 4, taken);
  const p2b = pickTop(pool, (c) => (dims(c) === '6x7' || dims(c) === '7x6') && c.score < cap, 6, taken);
  const p2 = [...p2a, ...p2b].sort((a, b) => a.score - b.score);
  const out = [...p2.map((c, i) => ({ ...c, id: 11 + i, pack: 2 })), ...p3.map((c, i) => ({ ...c, id: 21 + i, pack: 3 }))];
  const final = out.map((L) => {
    const sol = solve(L.rows, 60);
    if (!sol || sol.length !== L.s.shortest) throw new Error(`solver mismatch ${L.id}`);
    return { id: L.id, pack: L.pack, rows: L.rows, shortest: sol.length, solution: sol, score: L.score, stats: L.s };
  });
  writeFileSync('tools/packs-2-3.json', JSON.stringify(final, null, 1));
  for (const L of final) console.log(L.id, dims(L), 'score', L.score.toFixed(2), 'floor', L.stats.floor, 'shortest', L.shortest, 'decisions', L.stats.decisions, 'trapDepth', L.stats.trapDepth, 'lines', L.stats.lines, 'pWin', L.stats.pWin.toFixed(3), 'firstTraps', `${L.stats.trapFirst}/${L.stats.firstMoves}`, L.rows.join(' '));
}
if (process.env.GEN_MAIN !== '0') main();
