/*
 * levels.ts — level tool:  npx tsx scripts/levels.ts [id]
 * Solves every level (or one), prints best, explored states, the route, and which features the
 * route really uses (switch presses, splits, merges, ice crossed), so a level can be checked
 * for "one new idea per level".
 */
import { LEVEL_TEXTS, LEVELS } from "../src/core/levels";
import { move, startState, T, tileAt, pieceCells, type Move } from "../src/core/rules";
import { solveInfo } from "../src/core/solver";

const only = process.argv[2] ? Number(process.argv[2]) : null;
for (const l of LEVELS) {
  if (only && l.id !== only) continue;
  const t0 = performance.now();
  const { path, explored } = solveInfo(l);
  const ms = (performance.now() - t0).toFixed(0);
  if (!path) { console.log(`#${l.id} ${l.name}: NO SOLUTION (${explored} states)`); continue; }
  let s = startState(l);
  const used = { presses: 0, splits: 0, merges: 0, ice: 0 };
  for (const m of path) {
    const r = move(l, s, m)!;
    used.presses += r.fired.length; if (r.split) used.splits++; if (r.merged) used.merges++;
    for (const [x, y] of pieceCells(r.state.p)) if (tileAt(l, x, y) === T.Ice) used.ice++;
    s = r.state;
  }
  const route = path.map((m: Move) => (m.cube === undefined ? m.d : `${m.d}${m.cube}`)).join(" ");
  const ok = path.length === LEVEL_TEXTS[LEVELS.indexOf(l)].best ? "ok" : `BEST SHOULD BE ${path.length}`;
  console.log(`#${l.id} ${l.name} ${l.w}x${l.h}: ${path.length} moves (${ok}), ${explored} states, ${ms} ms, presses ${used.presses}, splits ${used.splits}, merges ${used.merges}, ice ${used.ice}\n   ${route}`);
}
