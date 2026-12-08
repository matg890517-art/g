/** Generate 10 original Stretchbug levels; write src/rules/levels.ts */
import { writeFileSync } from 'node:fs';
import { solve, forcedTurns } from '../src/rules/solver.ts';

function rand(n) { return Math.floor(Math.random() * n); }

function makeOpen(h, w, startR, startC) {
  const rows = [];
  for (let r = 0; r < h; r++) {
    let s = '';
    for (let c = 0; c < w; c++) {
      if (r === 0 || c === 0 || r === h - 1 || c === w - 1) s += '#';
      else if (r === startR && c === startC) s += 'S';
      else s += '.';
    }
    rows.push(s);
  }
  return rows;
}

function addWalls(rows, count) {
  const h = rows.length, w = rows[0].length;
  const out = rows.map((r) => r.split(''));
  let tries = 0;
  while (count > 0 && tries < 400) {
    tries++;
    const r = 1 + rand(h - 2), c = 1 + rand(w - 2);
    if (out[r][c] !== '.') continue;
    out[r][c] = '#';
    count--;
  }
  return out.map((r) => r.join(''));
}

function floorCount(rows) {
  let n = 0;
  for (const row of rows) for (const ch of row) if (ch === '.' || ch === 'S') n++;
  return n;
}

const levels = [];

{
  const rows = ['...', '.S.', '...'];
  const sol = solve(rows, 30);
  levels.push({ id: 1, rows, solution: sol });
  console.error('ok', 1, sol.length, forcedTurns(sol));
}

const specs = [
  { h: 5, w: 5, walls: [0, 1, 2], minT: 2, minS: 4, maxS: 8 },
  { h: 5, w: 5, walls: [1, 2, 3], minT: 2, minS: 4, maxS: 9 },
  { h: 6, w: 6, walls: [2, 3, 4], minT: 2, minS: 5, maxS: 10 },
  { h: 6, w: 6, walls: [2, 3, 4], minT: 2, minS: 5, maxS: 12 },
  { h: 7, w: 7, walls: [3, 4, 5], minT: 2, minS: 6, maxS: 14 },
  { h: 7, w: 7, walls: [4, 5, 6], minT: 2, minS: 6, maxS: 16 },
  { h: 7, w: 7, walls: [4, 5, 6], minT: 2, minS: 7, maxS: 18 },
  { h: 8, w: 8, walls: [5, 6, 7, 8], minT: 2, minS: 7, maxS: 22 },
  { h: 8, w: 8, walls: [4, 5, 6, 7, 8], minT: 2, minS: 6, maxS: 24 },
];

for (let i = 0; i < specs.length; i++) {
  const t = specs[i];
  let found = null;
  for (const walls of t.walls) {
    for (let attempt = 0; attempt < 1500 && !found; attempt++) {
      const sr = 1 + rand(t.h - 2), sc = 1 + rand(t.w - 2);
      let rows = makeOpen(t.h, t.w, sr, sc);
      rows = addWalls(rows, walls);
      if (floorCount(rows) < 6) continue;
      const sol = solve(rows, 50);
      if (!sol) continue;
      if (forcedTurns(sol) < t.minT) continue;
      if (sol.length < t.minS || sol.length > t.maxS) continue;
      const sig = rows.join('|');
      if (levels.some((L) => L.rows.join('|') === sig)) continue;
      found = { id: i + 2, rows, solution: sol };
    }
    if (found) break;
  }
  if (!found) {
    // last resort: open-ish board
    for (let attempt = 0; attempt < 3000 && !found; attempt++) {
      const sr = 1 + rand(t.h - 2), sc = 1 + rand(t.w - 2);
      let rows = makeOpen(t.h, t.w, sr, sc);
      rows = addWalls(rows, 2 + (attempt % 5));
      const sol = solve(rows, 60);
      if (!sol || forcedTurns(sol) < 2) continue;
      found = { id: i + 2, rows, solution: sol };
    }
  }
  if (!found) throw new Error('could not gen level ' + (i + 2));
  levels.push(found);
  console.error('ok', found.id, found.solution.length, forcedTurns(found.solution), found.rows.join('/'));
}

const body = levels.map((L) => `  {
    id: ${L.id},
    pack: 1,
    rows: ${JSON.stringify(L.rows)},
    shortest: ${L.solution.length},
    solution: ${JSON.stringify(L.solution)} as Dir[],
  }`).join(',\n');

const ts = `import type { Dir, LevelDef } from './engine';

/**
 * Pack 1 — 10 original solver-checked Stretchbug levels.
 * Generated/authored for this game only. Not from any reference pack.
 * v1.0.0 ships these 10 only (proposed 300/30 packs not claimed).
 */

export const LEVELS: LevelDef[] = [
${body},
];

export const LEVEL_COUNT = LEVELS.length;
export const PACK_SIZE = 10;

export function levelById(id: number): LevelDef {
  const L = LEVELS.find((x) => x.id === id);
  if (!L) throw new Error(\`missing level \${id}\`);
  return L;
}
`;

writeFileSync('src/rules/levels.ts', ts);
console.error('wrote levels.ts', levels.length);
