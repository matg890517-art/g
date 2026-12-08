/** Greedy test player: tries every valid move on a copy and keeps the one that does the most for the goals. */
import { Game } from "../src/engine/game";
import type { Pos } from "../src/engine/types";

/** Sum of the rows of collectibles on the board (higher = closer to the bottom). */
function depth(g: Game): number {
  let d = 0;
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) if (g.cells[r][c].piece?.collect) d += r;
  // A collected item counts as having reached the bottom.
  g.level.objectives.forEach((o, i) => { if (o.kind === "collect") d += g.progress[i] * g.rows; });
  return d;
}

export function bestMove(g: Game, rand: () => number): [Pos, Pos] | null {
  let best: [Pos, Pos] | null = null, bestScore = -Infinity;
  const before = g.progress.reduce((a, b) => a + b, 0);
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
    for (const b of [{ r, c: c + 1 }, { r: r + 1, c }]) {
      const a = { r, c };
      if (!g.inBounds(b) || !g.isValidSwap(a, b)) continue;
      const t = g.clone(Math.floor(rand() * 1e9) + 1);
      const res = t.swap(a, b);
      let score = (t.progress.reduce((x, y) => x + y, 0) - before) * 10 + rand();
      for (const s of res.steps) if (s.t === "clear") score += s.created.length * 6 + s.removed.length * 0.2 + (s.blockerHits.length + s.cageHits.length) * 4;
      // Prefer moves low on the board when goals sit there (players aim at blockers).
      score += (a.r + b.r) * 0.05;
      score += (depth(t) - depth(g)) * 3;
      if (t.isComplete()) score += 1000;
      if (score > bestScore) { bestScore = score; best = [a, b]; }
    }
  }
  return best;
}

/** Plays a level to the end. Returns moves left (>= 0) on a win, or -1 on a loss. */
export function playLevel(g: Game, seed = 1): number {
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 200 && !g.isComplete() && g.movesLeft > 0; i++) {
    const m = bestMove(g, rand);
    if (!m) break;
    g.swap(m[0], m[1]);
  }
  return g.isComplete() ? g.movesLeft : -1;
}
