import { applySlide, canMove, DIRS, Dir, freshState, parseLevel, GameState } from './engine';

function key(s: GameState): string {
  const parts: string[] = [`${s.head.r},${s.head.c}`];
  for (let r = 0; r < s.board.h; r++) {
    for (let c = 0; c < s.board.w; c++) {
      if (s.filled[r][c]) parts.push(`${r},${c}`);
    }
  }
  return parts.sort().join('|');
}

export function solve(rows: string[], maxDepth = 40): Dir[] | null {
  const board = parseLevel(rows);
  const start = freshState(board);
  if (start.won) return [];
  type Node = { state: GameState; path: Dir[] };
  const q: Node[] = [{ state: start, path: [] }];
  const seen = new Set<string>([key(start)]);
  while (q.length) {
    const { state, path } = q.shift()!;
    if (path.length >= maxDepth) continue;
    for (const d of DIRS) {
      if (!canMove(state, d)) continue;
      // clone
      const ns: GameState = {
        board: state.board,
        filled: state.filled.map((row) => row.slice()),
        head: { ...state.head },
        filledCount: state.filledCount,
        swipes: state.swipes,
        history: [],
        won: false,
        stuck: false,
      };
      const res = applySlide(ns, d);
      if (res.kind !== 'moved') continue;
      if (ns.won) return [...path, d];
      if (ns.stuck) continue;
      const k = key(ns);
      if (seen.has(k)) continue;
      seen.add(k);
      q.push({ state: ns, path: [...path, d] });
    }
  }
  return null;
}

/** Count forced turns: number of times consecutive solution dirs differ. */
export function forcedTurns(solution: Dir[]): number {
  let n = 0;
  for (let i = 1; i < solution.length; i++) if (solution[i] !== solution[i - 1]) n++;
  return n;
}

function cloneState(s: GameState): GameState {
  return {
    board: s.board, filled: s.filled.map((row) => row.slice()), head: { ...s.head }, filledCount: s.filledCount,
    swipes: s.swipes, history: [], won: false, stuck: false,
  };
}

/**
 * A believable wrong line for the Home demo: moves from the start that end stuck. Prefers lines that open
 * differently from `solution`, are 3-7 slides long and fill as much of the board as possible, then picks one of
 * the best few at random (`rnd`). Null if the level has no stuck line (every line wins).
 */
export function stuckLine(rows: string[], solution: Dir[], rnd: () => number = Math.random): Dir[] | null {
  const start = freshState(parseLevel(rows));
  const found: { path: Dir[]; filled: number }[] = [];
  let nodes = 0;
  const walk = (s: GameState, path: Dir[]) => {
    if (++nodes > 40000 || path.length >= 7) return;
    for (const d of DIRS) {
      if (!canMove(s, d)) continue;
      const ns = cloneState(s);
      if (applySlide(ns, d).kind !== 'moved' || ns.won) continue;
      const p = [...path, d];
      if (ns.stuck) { if (p.length >= 3) found.push({ path: p, filled: ns.filledCount }); continue; }
      walk(ns, p);
    }
  };
  walk(start, []);
  if (!found.length) return null;
  const score = (f: { path: Dir[]; filled: number }) =>
    f.filled / start.board.floorCount + (f.path[0] !== solution[0] ? 0.5 : 0) - Math.abs(f.path.length - 5) * 0.05;
  found.sort((a, b) => score(b) - score(a));
  const top = found.slice(0, 5);
  return top[Math.floor(rnd() * top.length)].path;
}
