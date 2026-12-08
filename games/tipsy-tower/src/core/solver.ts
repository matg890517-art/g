/*
 * solver.ts — breadth-first search over (tower or cubes, bridges). Gives the shortest route,
 * used for: each level's `best` (checked by npm test), hints (first move from the current
 * state), ?autoplay, and the level tools.
 */
import { move, movesFrom, stateKey, type Level, type Move, type State, startState } from "./rules";

export interface SolveInfo { path: Move[] | null; explored: number }

export function solveInfo(l: Level, from: State = startState(l), limit = 2_000_000): SolveInfo {
  const start: State = { ...from, moves: 0 };
  const seen = new Map<string, { prev: string | null; m: Move | null }>();
  const k0 = stateKey(start);
  seen.set(k0, { prev: null, m: null });
  let q: { s: State; k: string }[] = [{ s: start, k: k0 }];
  while (q.length && seen.size < limit) {
    const nq: { s: State; k: string }[] = [];
    for (const { s, k } of q) {
      for (const m of movesFrom(s)) {
        const r = move(l, s, m);
        if (!r || r.outcome === "fall") continue;
        const nk = stateKey(r.state);
        if (seen.has(nk)) continue;
        seen.set(nk, { prev: k, m });
        if (r.outcome === "win") {
          const path: Move[] = [];
          let cur: string | null = nk;
          while (cur && seen.get(cur)!.m) { const e: { prev: string | null; m: Move | null } = seen.get(cur)!; path.unshift(e.m!); cur = e.prev; }
          return { path, explored: seen.size };
        }
        nq.push({ s: r.state, k: nk });
      }
    }
    q = nq;
  }
  return { path: null, explored: seen.size };
}

export const solve = (l: Level, from?: State) => solveInfo(l, from).path;

/** Plays a route from the start; returns the final outcome and the states passed. */
export function replay(l: Level, path: Move[], from: State = startState(l)) {
  let s = from;
  for (let i = 0; i < path.length; i++) {
    const r = move(l, s, path[i]);
    if (!r) return { outcome: "blocked" as const, at: i, state: s };
    s = r.state;
    if (r.outcome !== "ok") return { outcome: r.outcome, at: i, state: s };
  }
  return { outcome: "ok" as const, at: path.length, state: s };
}
