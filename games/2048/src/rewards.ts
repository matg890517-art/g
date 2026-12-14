/*
 * rewards.ts: what DareHop ads may give in 2048 (pure, tested). DareHop plays the ads and paces them;
 * this file only says when the game may ask and what a watched ad gives.
 *
 * - Break ad between games: after a game with at least BREAK_AFTER_MOVES moves, when the player starts the next one.
 * - Rewarded "free second chance" (Classic, "No moves left"): once per game. It clears tiles like the paid
 *   second chance but doesn't raise the Coin price of the next paid one.
 * - Rewarded "+1 undo" (Classic, free undos used up): up to UNDO_REWARDS_PER_GAME per game.
 * Rush has no undo and no second chance, so it only gets the break ad.
 */
import { canBuyUndo, secondChance, type Game } from "./engine";
import type { Mode } from "./modes";

/** A game this short gets no break ad after it (a quick restart isn't a natural break). */
export const BREAK_AFTER_MOVES = 10;
/** Free second chances from ads in one game. */
export const CHANCE_REWARDS_PER_GAME = 1;
/** Free undos from ads in one game. */
export const UNDO_REWARDS_PER_GAME = 3;

/** May a break ad play before the next game, after this one? */
export function breakDue(g: Game | null): boolean {
  return !!g && g.moves >= BREAK_AFTER_MOVES;
}

/** May "Watch an ad: free second chance" be offered now? */
export function canWatchForChance(g: Game, mode: Mode): boolean {
  return mode === "classic" && g.over && g.chanceRewards < CHANCE_REWARDS_PER_GAME;
}

/** May "Watch an ad: +1 undo" be offered now? */
export function canWatchForUndo(g: Game, mode: Mode): boolean {
  return mode === "classic" && canBuyUndo(g) && g.undoRewards < UNDO_REWARDS_PER_GAME;
}

/** The free second chance after a watched ad: same clearing as the paid one, paid price unchanged. Returns the cleared cells. */
export function rewardChance(g: Game): number[] {
  if (!g.over) return [];
  const paid = g.chances;
  const cleared = secondChance(g);
  g.chances = paid;
  g.chanceRewards += 1;
  return cleared;
}

/** The free undo after a watched ad. */
export function rewardUndo(g: Game): void {
  g.undos += 1;
  g.undoRewards += 1;
}
