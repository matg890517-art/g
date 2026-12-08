/**
 * Packs 4+ (ids 31..): bigger boards, longer solutions, still hard by the puzzle (traps, forced order, few winning lines).
 *
 *   npx tsx tools/gen-more-packs.ts climb <out.json> <ms> <seed> <HxW,HxW,...>   hill-climb candidates into a pool file
 *   npx tsx tools/gen-more-packs.ts pick <pool.json> [<pool.json> ...]            choose packs, write src/rules/levels-more.ts
 *
 * Every candidate is analysed over its full state space (see analyse() in gen-packs.ts) and re-checked with the game's
 * own BFS solver before it ships. Pack specs (size, floor count, minimum shortest solution) are in PACKS below.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

process.env.GEN_MAIN = '0';
const { analyse, scoreOf } = await import('./gen-packs');
const { solve } = await import('../src/rules/solver');
const { BASE_LEVELS } = await import('../src/rules/levels-base');

type Stats = NonNullable<ReturnType<typeof analyse>>;
type Cand = { rows: string[]; s: Stats; score: number };

/** One spec per pack: allowed sizes (incl. wall border), floor-cell range, minimum shortest solution. */
export const PACKS: { pack: number; sizes: string[]; floor: [number, number]; minShort: number }[] = [
  { pack: 4, sizes: ['7x7', '7x8', '8x7'], floor: [18, 26], minShort: 10 },
  { pack: 5, sizes: ['7x8', '8x7', '8x8'], floor: [20, 30], minShort: 11 },
  { pack: 6, sizes: ['8x8', '8x9', '9x8'], floor: [24, 34], minShort: 12 },
  { pack: 7, sizes: ['8x9', '9x8'], floor: [26, 38], minShort: 13 },
  { pack: 8, sizes: ['9x9'], floor: [28, 42], minShort: 14 },
  { pack: 9, sizes: ['9x10', '10x9'], floor: [30, 46], minShort: 15 },
  { pack: 10, sizes: ['10x10'], floor: [32, 46], minShort: 16 },
];
const MAX_N = 50;
const MEMO_CAP = 1_500_000;

let seed = 1;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const ri = (n: number) => Math.floor(rnd() * n);
const D: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function connected(g: string[]) {
  let sr = -1, sc = -1, n = 0;
  g.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '#') { n++; if (ch === 'S') { sr = r; sc = c; } } }));
  if (sr < 0) return false;
  const seen = new Set([`${sr},${sc}`]); const q = [[sr, sc]];
  while (q.length) {
    const [r, c] = q.pop()!;
    for (const [dr, dc] of D) {
      const ch = g[r + dr]?.[c + dc]; const k = `${r + dr},${c + dc}`;
      if (ch && ch !== '#' && !seen.has(k)) { seen.add(k); q.push([r + dr, c + dc]); }
    }
  }
  return seen.size === n;
}
function randomBoard(h: number, w: number, wallP: number): string[] {
  const g: string[][] = [];
  for (let r = 0; r < h; r++) { g.push([]); for (let c = 0; c < w; c++) g[r].push(r === 0 || c === 0 || r === h - 1 || c === w - 1 || rnd() < wallP ? '#' : '.'); }
  const fl: [number, number][] = [];
  for (let r = 1; r < h - 1; r++) for (let c = 1; c < w - 1; c++) if (g[r][c] === '.') fl.push([r, c]);
  if (fl.length < 12) return [];
  const [sr, sc] = fl[ri(fl.length)]; g[sr][sc] = 'S';
  const rows = g.map((r) => r.join(''));
  return connected(rows) ? rows : [];
}
/**
 * Solvable seed board: carve a random run of slides on an all-undecided grid. Each slide's cells become floor and the
 * cell just past its end becomes a wall (or is already body / wall), so the carved run is a solution by construction.
 * Random boards this size are almost never solvable, so big boards start from these instead.
 */
function snakeBoard(h: number, w: number, target: number): string[] {
  const g: string[][] = [];
  for (let r = 0; r < h; r++) { g.push([]); for (let c = 0; c < w; c++) g[r].push(r === 0 || c === 0 || r === h - 1 || c === w - 1 ? '#' : '?'); }
  let r = 1 + ri(h - 2), c = 1 + ri(w - 2); g[r][c] = 'S'; let n = 1;
  for (let step = 0; step < 200 && n < target; step++) {
    const opts: [number, number, number][] = [];
    for (const [dr, dc] of D) {
      let len = 0; let rr = r + dr, cc = c + dc;
      while (g[rr][cc] === '?') { len++; rr += dr; cc += dc; }
      for (let L = 1; L <= len; L++) {
        const er = r + dr * (L + 1), ec = c + dc * (L + 1); // the stop cell must be (or become) a wall
        if (g[er][ec] === '?' || g[er][ec] === '#' || g[er][ec] === '.' || g[er][ec] === 'S') opts.push([dr * 10 + dc, L, 0]);
      }
    }
    if (!opts.length) break;
    const [code, L] = opts[ri(opts.length)];
    const dr = Math.round(code / 10), dc = code - dr * 10;
    for (let i = 1; i <= L; i++) { g[r + dr * i][c + dc * i] = '.'; n++; }
    r += dr * L; c += dc * L;
    if (g[r + dr][c + dc] === '?') g[r + dr][c + dc] = '#';
  }
  for (const row of g) for (let i = 0; i < w; i++) if (row[i] === '?') row[i] = '#';
  return g.map((x) => x.join(''));
}

function mutate(rows: string[]): string[] {
  const g = rows.map((r) => r.split('')); const h = g.length, w = g[0].length;
  const r = 1 + ri(h - 2), c = 1 + ri(w - 2);
  if (rnd() < 0.2) {
    if (g[r][c] !== '.') return rows;
    for (const row of g) for (let i = 0; i < w; i++) if (row[i] === 'S') row[i] = '.';
    g[r][c] = 'S';
  } else if (g[r][c] === '#') g[r][c] = '.'; else if (g[r][c] === '.') g[r][c] = '#';
  return g.map((x) => x.join(''));
}
export const canon = (rows: string[]) => {
  const vars: string[] = []; let g = rows.map((r) => r.split(''));
  const rot = (a: string[][]) => a[0].map((_, c) => a.map((row) => row[c]).reverse());
  for (let i = 0; i < 4; i++) { vars.push(g.map((r) => r.join('')).join('|')); vars.push(g.map((r) => [...r].reverse().join('')).join('|')); g = rot(g); }
  return vars.sort()[0];
};
const dims = (rows: string[]) => `${rows.length}x${rows[0].length}`;
const floorRangeFor = (size: string): [number, number] => {
  const specs = PACKS.filter((p) => p.sizes.includes(size));
  return [Math.min(...specs.map((p) => p.floor[0])), Math.max(...specs.map((p) => p.floor[1]))];
};
const minShortFor = (size: string) => Math.min(...PACKS.filter((p) => p.sizes.includes(size)).map((p) => p.minShort));

function climb(out: string, ms: number, sizes: string[]) {
  const pool: Cand[] = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : [];
  const seenSig = new Set([...BASE_LEVELS.map((L) => canon(L.rows)), ...pool.map((c) => canon(c.rows))]);
  const t0 = Date.now(); let climbs = 0, kept = 0;
  while (Date.now() - t0 < ms) {
    climbs++;
    const size = sizes[ri(sizes.length)]; const [h, w] = size.split('x').map(Number);
    const [fMin, fMax] = floorRangeFor(size);
    const interior = (h - 2) * (w - 2);
    const target = fMin + rnd() * (fMax - fMin); // aim the random start at the floor range, not at an open board
    let rows = h * w >= 72 || rnd() < 0.5 ? snakeBoard(h, w, Math.round(target)) : randomBoard(h, w, Math.max(0.08, 1 - target / interior));
    if (!rows.length) continue;
    let s = analyse(rows, MAX_N, MEMO_CAP); if (!s) continue;
    let sc = scoreOf(s);
    const iters = h * w > 64 ? 260 : 360;
    for (let it = 0; it < iters; it++) {
      const nr = mutate(rows); if (nr === rows || !connected(nr)) continue;
      const ns = analyse(nr, MAX_N, MEMO_CAP); if (!ns || ns.floor < fMin || ns.floor > fMax) continue;
      const nsc = scoreOf(ns);
      if (nsc >= sc || rnd() < 0.03) { rows = nr; s = ns; sc = nsc; }
    }
    if (s.floor < fMin || s.floor > fMax || s.shortest < minShortFor(size)) continue;
    const sig = canon(rows); if (seenSig.has(sig)) continue; seenSig.add(sig);
    pool.push({ rows, s, score: sc }); kept++;
    if (kept % 5 === 0) writeFileSync(out, JSON.stringify(pool));
  }
  writeFileSync(out, JSON.stringify(pool));
  console.log(`${out}: ${climbs} climbs, +${kept} kept, pool ${pool.length}`);
}

const ham = (a: string[], b: string[]) => {
  if (a.length !== b.length || a[0].length !== b[0].length) return 99;
  let d = 0; for (let r = 0; r < a.length; r++) for (let c = 0; c < a[0].length; c++) if (a[r][c] !== b[r][c]) d++;
  return d;
};

function pick(files: string[]) {
  const all: Cand[] = files.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as Cand[]);
  const seen = new Set<string>(); const pool = all.filter((c) => { const k = canon(c.rows); if (seen.has(k)) return false; seen.add(k); return true; });
  const taken: Cand[] = [];
  const levels: { id: number; pack: number; rows: string[]; shortest: number; solution: string[] }[] = [];
  let id = BASE_LEVELS.length + 1;
  // Pack 4 starts at least as hard as Pack 3's median (packs 2-3 scores are in tools/packs-2-3.json); after that each
  // pack must start at least as hard as the previous pack starts, so no pack opens easier than the one before.
  const p3 = (JSON.parse(readFileSync('tools/packs-2-3.json', 'utf8')) as { pack: number; score: number }[]).filter((L) => L.pack === 3).map((L) => L.score).sort((a, b) => a - b);
  let floorScore = p3[Math.floor(p3.length / 2)];
  for (const spec of PACKS) {
    const ok = (c: Cand) => spec.sizes.includes(dims(c.rows)) && c.s.floor >= spec.floor[0] && c.s.floor <= spec.floor[1]
      && c.s.shortest >= spec.minShort && c.score >= floorScore && !taken.includes(c);
    const cands = pool.filter(ok).sort((a, b) => b.score - a.score);
    // 10 levels spread evenly over the top band (top 60) so the pack ramps up; never near-duplicates
    const want = 10;
    const band = cands.slice(0, Math.max(want * 6, 1));
    const chosen: Cand[] = [];
    for (let pass = 0; pass < 3 && chosen.length < want; pass++) {
      const stride = pass === 0 ? Math.max(1, Math.floor(band.length / want)) : 1;
      const src = pass < 2 ? band : cands;
      for (let i = 0; i < src.length && chosen.length < want; i += stride) {
        const c = src[i];
        if (chosen.includes(c) || [...taken, ...chosen].some((t) => ham(t.rows, c.rows) < 8)) continue;
        chosen.push(c);
      }
    }
    if (chosen.length < want) throw new Error(`pack ${spec.pack}: only ${chosen.length} candidates (pool ${cands.length})`);
    chosen.sort((a, b) => a.score - b.score);
    taken.push(...chosen);
    const scores = chosen.map((c) => c.score);
    floorScore = scores[0];
    for (const c of chosen) {
      const sol = solve(c.rows, 80);
      if (!sol || sol.length !== c.s.shortest) throw new Error(`solver mismatch ${c.rows.join('/')}`);
      levels.push({ id: id++, pack: spec.pack, rows: c.rows, shortest: sol.length, solution: sol });
      console.log(spec.pack, id - 1, dims(c.rows), 'floor', c.s.floor, 'short', sol.length, 'score', c.score.toFixed(2),
        'lines', c.s.lines, 'firstTraps', `${c.s.trapFirst}/${c.s.firstMoves}`, 'pWin', c.s.pWin.toExponential(1));
    }
  }
  const body = levels.map((L) => `  { id: ${L.id}, pack: ${L.pack}, rows: ${JSON.stringify(L.rows)}, shortest: ${L.shortest}, solution: ${JSON.stringify(L.solution)} as Dir[] },`).join('\n');
  writeFileSync('src/rules/levels-more.ts', `import type { Dir, LevelDef } from './engine';

/**
 * Packs ${PACKS[0].pack}-${PACKS[PACKS.length - 1].pack}: original solver-checked levels from tools/gen-more-packs.ts.
 * Boards grow from 7x7 to 10x10 (incl. the wall border); each pack's easiest level is at least as hard (by the
 * generator's score) as the previous pack's median, and levels ramp up inside each pack.
 */
export const MORE_LEVELS: LevelDef[] = [
${body}
];
`);
  console.log(`wrote ${levels.length} levels (ids ${BASE_LEVELS.length + 1}-${id - 1})`);
}

const [mode, ...args] = process.argv.slice(2);
if (mode === 'climb') { seed = Number(args[2]) >>> 0 || 1; climb(args[0], Number(args[1]), args[3].split(',')); }
else if (mode === 'pick') pick(args);
else console.log('usage: climb <out.json> <ms> <seed> <sizes> | pick <pool.json...>');
