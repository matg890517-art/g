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

// ---------- one wait for all reward ads (owner's rule, 2026-12-20) ----------

/** At least this long between two reward ads (second chance, undo, coins); the coin ad keeps its own 10 minutes too. */
export const REWARD_AD_WAIT_MS = 120_000;

/** The save's part for the wait: when the last reward ad was watched to the end (ms). */
export interface RewardWaitSave { rewardAdAt: number }

/** Milliseconds left before the next reward ad (0 = one may play). A clock set back never shortens it. */
export function rewardWaitMs(s: RewardWaitSave, now: number): number {
  if (!s.rewardAdAt) return 0;
  return Math.min(REWARD_AD_WAIT_MS, Math.max(0, s.rewardAdAt + REWARD_AD_WAIT_MS - now));
}

/** After a reward ad's answer: only an ad watched to the end ("viewed") starts the wait; closed early or no ad don't. */
export function noteRewardAd(s: RewardWaitSave, r: { status: string; rewarded?: boolean }, now: number): void {
  if (r.status === "viewed" || r.rewarded) s.rewardAdAt = now;
}

/** "Next ad in m:ss", rounded up so it never reads 0:00 while it still waits. */
export function nextAdText(ms: number): string {
  const t = Math.ceil(ms / 1000);
  return `Next ad in ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/**
 * How the help is had: by ad only while the ad reward is still on offer, so a window never shows an ad and a Coin
 * price for the same thing. "coins" once the ads for it are used up in this game, or where DareHop shows no ads.
 */
export function chanceWay(adsOn: boolean, g: Game, mode: Mode): "ad" | "coins" {
  return adsOn && canWatchForChance(g, mode) ? "ad" : "coins";
}
export function undoWay(adsOn: boolean, g: Game, mode: Mode): "ad" | "coins" {
  return adsOn && canWatchForUndo(g, mode) ? "ad" : "coins";
}

/** What the packs spot of the Coins popup shows: the packs, the guest's "Log in to use Coins", or why there are none. */
export function packsView(p: { coinsOn: boolean; packsOn: boolean; canLogin: boolean }): "packs" | "login" | "none" {
  if (p.canLogin) return "login";
  return p.coinsOn && p.packsOn ? "packs" : "none";
}
