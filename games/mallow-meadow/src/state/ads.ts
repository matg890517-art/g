/**
 * DareHop ads: when one may be offered or asked for, and what it gives. DareHop plays the ad over the game,
 * paces break ads, and pauses and mutes the game meanwhile (src/platform/darehop.ts). No Phaser here, so the
 * unit tests run this code; PopupScene only draws the buttons.
 */
import { AD_RULES, ECONOMY } from "../config/rules";
import { platform } from "../platform/darehop";
import { secondChancePrice, today, type Progress } from "./progress";

/** Stops (true) and frees (false) the popup's input while an ad is loading or playing. */
export type Lock = (on: boolean) => void;

let busy = false;
/** True while an ad is loading or playing. */
export const adBusy = (): boolean => busy;

/** One ad request at a time: null when another one is still running. */
async function ask<T>(lock: Lock, call: () => Promise<T>): Promise<T | null> {
  if (busy) return null;
  busy = true;
  lock(true);
  try { return await call(); } finally { busy = false; lock(false); }
}

/* ------------------------------------------------------------ the wait between reward ads */

/**
 * Milliseconds until the next reward ad may play: AD_RULES.rewardWaitMs (2 minutes) after the last one watched to the
 * end, shared by +5 moves and the Coin ad. A closed-early ad or no ad starts no wait. A clock set back never waits longer.
 */
export function rewardAdWait(p: Progress, now = Date.now()): number {
  return Math.min(AD_RULES.rewardWaitMs, Math.max(0, p.rewardAdAt + AD_RULES.rewardWaitMs - now));
}

/* ------------------------------------------------------------ +5 moves */

/**
 * Whether Out of Moves offers "Watch ad · +5": after the free daily chance, once per level attempt. While it is offered
 * the popup has no Coin price for the same +5 moves (an ad reward is given only by ad); after it the 300-coin price is back.
 */
export function movesAdOffered(p: Progress, adsUsed: number, adsOn: boolean, day = today()): boolean {
  return adsOn && secondChancePrice(p, day) > 0 && adsUsed < AD_RULES.movesPerLevel;
}

/** The +5 moves ad button: ready, or "Next ad in m:ss" during the wait. */
export function movesAdLabel(p: Progress, now = Date.now()): { ready: boolean; label: string } {
  const wait = rewardAdWait(p, now);
  return { ready: wait === 0, label: wait ? `Next ad in ${clock(wait)}` : "Watch ad · +5" };
}

/**
 * Moves to add (0: none) and a line for the player. Null: another request runs, the wait is not over, or the level no
 * longer waits for moves. An ad watched to the end starts the wait (in `p`; the caller saves it).
 */
export async function watchForMoves(p: Progress, level: number | undefined, stillWaiting: () => boolean, lock: Lock): Promise<{ moves: number; note: string } | null> {
  if (rewardAdWait(p) > 0) return null;
  const r = await ask(lock, () => platform.adRewarded("extra_moves"));
  if (!r) return null;
  platform.event("ad_reward", { placement: "extra_moves", level, status: r.status });
  if (r.rewarded) p.rewardAdAt = Date.now();
  if (!stillWaiting()) return null;
  if (r.rewarded) return { moves: ECONOMY.extraMoves.moves, note: "" };
  return { moves: 0, note: r.shown ? "The ad was closed early, so no extra moves." : "No ad right now. Try again in a moment." };
}

/* ------------------------------------------------------------ between levels */

/** From a finished level to the next one: DareHop may play a break ad. False: another request runs, so do nothing. */
export async function breakAd(level: number | undefined, movesMade: number, testMode: boolean, lock: Lock): Promise<boolean> {
  if (busy) return false;
  if (testMode || movesMade < AD_RULES.breakMinMoves) return true;
  const r = await ask(lock, () => platform.adBreak("level_end"));
  if (r?.shown) platform.event("ad_break", { placement: "level_end", level, status: r.status });
  return r !== null;
}

/* ------------------------------------------------------------ Coins */

export interface CoinAdState {
  /** An ad may be watched now. */
  ready: boolean;
  /** Ads left today. */
  left: number;
  /** Milliseconds until the next one (0 when ready or when today's are used up). */
  waitMs: number;
}

export function coinAdState(p: Progress, now = new Date()): CoinAdState {
  // A clock set back never gives more: only a later day starts a new count, and the wait stays.
  const left = today(now) > p.coinAdDay ? AD_RULES.coinsPerDay : Math.max(0, AD_RULES.coinsPerDay - p.coinAdCount);
  const own = Math.min(AD_RULES.coinsWaitMs, Math.max(0, p.coinAdAt + AD_RULES.coinsWaitMs - now.getTime()));
  const waitMs = left > 0 ? Math.max(own, rewardAdWait(p, now.getTime())) : 0;
  return { ready: left > 0 && waitMs === 0, left, waitMs };
}

/** After a Coin ad watched to the end: adds the coins and records the ad. Returns the coins added (0 at the limit). */
export function claimCoinAd(p: Progress, now = new Date()): number {
  if (!coinAdState(p, now).ready) return 0;
  const day = today(now);
  if (day > p.coinAdDay) { p.coinAdDay = day; p.coinAdCount = 0; }
  p.coinAdCount++;
  p.coinAdAt = p.rewardAdAt = now.getTime();
  p.coins += AD_RULES.coins;
  return AD_RULES.coins;
}

/** Coins added (0: none; the caller saves them) and a line for the player. Null: nothing was asked for. */
export async function watchForCoins(p: Progress, lock: Lock): Promise<{ coins: number; note: string } | null> {
  if (!coinAdState(p).ready) return null;
  const r = await ask(lock, () => platform.adRewarded("coins"));
  if (!r) return null;
  platform.event("ad_reward", { placement: "coins", status: r.status });
  if (!r.rewarded) return { coins: 0, note: r.shown ? "The ad was closed early, so no coins." : "No ad right now. Try again in a moment." };
  const coins = claimCoinAd(p);
  return { coins, note: coins ? `${coins} coins added!` : "" };
}

/** A wait as m:ss, rounded up so it never shows 0:00 while the button still waits. */
export function clock(ms: number): string {
  const t = Math.ceil(ms / 1000);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/** The Coin ad button's label and the line under it. */
export function coinAdLabel(s: CoinAdState): { label: string; note: string } {
  return {
    label: s.ready ? `Watch ad · +${AD_RULES.coins}` : s.left ? `Next ad in ${clock(s.waitMs)}` : "Come back tomorrow",
    note: s.left ? `${s.left} left today` : "No more coin ads today",
  };
}
