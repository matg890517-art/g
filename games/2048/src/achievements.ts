/*
 * achievements.ts: the 17 achievements (pure, tested). Each pays its coins once.
 * (1.6.0: the three Daily achievements went with the Daily mode.)
 * Spec: claude/2048-v1.4-spec.md, "1.4.0 — goals".
 */
import type { Game, Size } from "./engine";
import type { Mode } from "./modes";

/** What a check can see: the game just played (if any) and the lifetime numbers. */
export interface AchCtx {
  game: Game | null;
  mode: Mode;
  size: Size;
  totals: { games: number; coinsEarned: number };
}

export interface Achievement {
  id: string;
  name: string;
  text: string;
  coins: number;
  done: (c: AchCtx) => boolean;
  /** Optional [now, goal] for a progress bar. */
  progress?: (c: AchCtx) => [number, number];
}

const tile = (c: AchCtx) => c.game?.maxTile ?? 0;

export const ACHIEVEMENTS: Achievement[] = [
  { id: "t128", name: "First steps", text: "Make a 128 tile", coins: 10, done: (c) => tile(c) >= 128 },
  { id: "t512", name: "Halfway", text: "Make a 512 tile", coins: 20, done: (c) => tile(c) >= 512 },
  { id: "t2048", name: "2048!", text: "Make a 2048 tile", coins: 100, done: (c) => tile(c) >= 2048 },
  { id: "t4096", name: "Beyond", text: "Make a 4096 tile", coins: 200, done: (c) => tile(c) >= 4096 },
  { id: "s3-512", name: "Small but mighty", text: "Make 512 on 3×3", coins: 50, done: (c) => c.size === 3 && tile(c) >= 512 },
  { id: "s3-1024", name: "Tight squeeze", text: "Make 1024 on 3×3", coins: 150, done: (c) => c.size === 3 && tile(c) >= 1024 },
  { id: "s4-2048", name: "Classic win", text: "Make 2048 on 4×4", coins: 150, done: (c) => c.size === 4 && tile(c) >= 2048 },
  { id: "big-4096", name: "Wide open", text: "Make 4096 on 5×5 or 6×6", coins: 100, done: (c) => c.size >= 5 && tile(c) >= 4096 },
  { id: "noundo-1024", name: "Steady hands", text: "Make 1024 without undo in that game", coins: 50, done: (c) => !!c.game && !c.game.usedUndo && tile(c) >= 1024 },
  { id: "pure-2048", name: "No safety net", text: "Make 2048 without undo or second chance", coins: 200, done: (c) => !!c.game && !c.game.usedUndo && c.game.chances === 0 && tile(c) >= 2048 },
  { id: "second-wind", name: "Second wind", text: "Play 50 moves after a second chance", coins: 30, done: (c) => !!c.game && c.game.chanceAt !== null && c.game.moves - c.game.chanceAt >= 50 },
  { id: "rush-2000", name: "Quick start", text: "Score 2,000 in Rush", coins: 20, done: (c) => c.mode === "rush" && (c.game?.score ?? 0) >= 2000 },
  { id: "rush-512", name: "Speed merger", text: "Make 512 in Rush", coins: 50, done: (c) => c.mode === "rush" && tile(c) >= 512 },
  { id: "rush-10k", name: "Rush master", text: "Score 10,000 in Rush", coins: 150, done: (c) => c.mode === "rush" && (c.game?.score ?? 0) >= 10000 },
  { id: "moves-1000", name: "Marathon", text: "1,000 moves in one game", coins: 50, done: (c) => (c.game?.moves ?? 0) >= 1000 },
  { id: "games-25", name: "Regular", text: "Play 25 games", coins: 30, done: (c) => c.totals.games >= 25, progress: (c) => [Math.min(c.totals.games, 25), 25] },
  { id: "coins-1000", name: "Collector", text: "Earn 1,000 coins in total", coins: 50, done: (c) => c.totals.coinsEarned >= 1000, progress: (c) => [Math.min(c.totals.coinsEarned, 1000), 1000] },
];

/** Achievements reached now that weren't unlocked before. */
export function newlyUnlocked(unlocked: Record<string, number>, c: AchCtx): Achievement[] {
  return ACHIEVEMENTS.filter((a) => !unlocked[a.id] && a.done(c));
}
