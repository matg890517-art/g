/*
 * coins.ts: how coins are earned and what things cost (pure, tested).
 * Coins only buy help inside the classic rules: an extra undo, or a second chance at game over.
 */
import type { Size } from "./engine";

/** Bigger boards are easier, so milestones and the end bonus pay less there. */
export const BOARD_FACTOR: Record<Size, number> = { 3: 2, 4: 1, 5: 0.6, 6: 0.4 };

/** Coins for one merge: 128 → 1, 256 → 2 … +1 per doubling; nothing below 128. */
export function mergeCoins(v: number): number {
  return v >= 128 ? Math.round(Math.log2(v)) - 6 : 0;
}

/** Most coins one milestone pays (keeps 5×5 / 6×6 marathons from paying millions). */
export const MILESTONE_MAX = 1000;

/** Base coins the first time a game reaches a tile: 512 → 10, 1024 → 25, 2048 → 100, 4096 → 200, then ×2 up to 1,000. */
export function milestoneBase(v: number): number {
  if (v < 512) return 0;
  if (v === 512) return 10;
  if (v === 1024) return 25;
  return Math.min(MILESTONE_MAX, 100 * 2 ** (Math.round(Math.log2(v)) - 11));
}

/** Coins for reaching tile v for the first time in a game, on an n×n board. */
export function milestoneFor(v: number, n: Size): number {
  return Math.round(milestoneBase(v) * BOARD_FACTOR[n]);
}

/** Each new highest tile from prevMax (exclusive) to newMax (inclusive) that pays, with its coins. */
export function milestonesReached(prevMax: number, newMax: number, n: Size): { v: number; coins: number }[] {
  const out: { v: number; coins: number }[] = [];
  for (let v = 512; v <= newMax; v *= 2) if (v > prevMax) out.push({ v, coins: milestoneFor(v, n) });
  return out;
}

/** Coins for every new highest tile from prevMax (exclusive) to newMax (inclusive). */
export function milestoneCoins(prevMax: number, newMax: number, n: Size): number {
  return milestonesReached(prevMax, newMax, n).reduce((a, m) => a + m.coins, 0);
}

/** Short note for boards that don't pay the normal rate, e.g. " (3×3 pays ×2)". */
export function boardNote(n: Size): string {
  return BOARD_FACTOR[n] === 1 ? "" : ` (${n}×${n} pays ×${BOARD_FACTOR[n]})`;
}

/** End-of-game coins for a score: 1 per 200 points, times the board factor. */
export function endBonus(score: number, n: Size): number {
  return Math.floor((score / 200) * BOARD_FACTOR[n]);
}

/** Price of the next extra undo in this game: 30, 60, 120 … */
export const undoPrice = (bought: number) => 30 * 2 ** bought;
/** Price of the next second chance in this game: 100, 200, 400 … */
export const chancePrice = (used: number) => 100 * 2 ** used;
