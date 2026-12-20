/**
 * DareHop ads: when the game asks for one and what it gives. DareHop plays the ad over the game, paces break ads,
 * and pauses and mutes the game meanwhile (src/platform/darehop.ts). No Phaser here, so the tests run this code.
 */
import { claimCoinAd, coinAdState, type CoinAdState } from './coin-ad-limit';
import { wallet } from './coins';
import { platform } from './platform/darehop';
import { getProgress, saveProgress } from './save';

/** One visit to a level. The same object lives on when the level is rebuilt after turning the device. */
export interface Visit {
  /** Slides the player made (a hint's replay does not count). */
  slides: number;
  /** Hint steps from a watched ad. */
  hintAds: number;
}
export const newVisit = (): Visit => ({ slides: 0, hintAds: 0 });

/** Hint steps from an ad per visit to a level. They never change the Coin price. */
export const HINT_ADS = 1;
/** A break ad may follow a level only after this many slides by the player (the shortest level needs 5). */
export const BREAK_MIN_SLIDES = 5;

/** Stops (true) and frees (false) the scene's input while an ad is loading or playing. */
export type Lock = (on: boolean) => void;

/** At least this long between two reward ads (the hint ad and the Coin ad share it), from the end of a watched one. */
export const REWARD_AD_WAIT_MS = 120_000;
let lastRewardAt = -Infinity;
/** Milliseconds until the next reward ad may play (0: now). Only an ad watched to the end starts the wait. */
export const rewardWaitMs = (now = Date.now()) => Math.max(0, Math.min(REWARD_AD_WAIT_MS, lastRewardAt + REWARD_AD_WAIT_MS - now));
const rewardEnded = (status: string) => { if (status === 'viewed') lastRewardAt = Date.now(); };

/** The Coin ad's own limit (5 a day, 10 minutes apart) together with the shared wait. */
export function coinAdNow(now = new Date()): CoinAdState {
  const st = coinAdState(getProgress(), now);
  if (!st.left) return st;
  const waitMs = Math.max(st.waitMs, rewardWaitMs(now.getTime()));
  return { ready: waitMs === 0, left: st.left, waitMs };
}

let busy = false;
/** An ad is loading or playing: keys must do nothing (taps are stopped by the Lock). */
export const adBusy = () => busy;

/** One ad request at a time: null when another one is still running. */
async function ask<T>(lock: Lock, call: () => Promise<T>): Promise<T | null> {
  if (busy) return null;
  busy = true;
  lock(true);
  try { return await call(); } finally { busy = false; lock(false); }
}

/** Whether the Hint button is the ad this visit (in place of the Coin Hint). `testing`: tester mode or ?autoplay. */
export function hintAdOffered(v: Visit, testing: boolean): boolean {
  return platform.adsEnabled && !testing && v.hintAds < HINT_ADS;
}

/**
 * An ad for one hint step. `hint`: give the step now. `note`: what to tell the player when there is none. Null: another
 * request runs, or the player is no longer on that visit to the level.
 */
export async function watchForHint(v: Visit, level: number, stillThere: () => boolean, lock: Lock): Promise<{ hint: boolean; note: string } | null> {
  if (v.hintAds >= HINT_ADS || rewardWaitMs() > 0) return null;
  const r = await ask(lock, () => platform.adRewarded('hint'));
  if (!r) return null;
  rewardEnded(r.status);
  platform.event('ad_reward', { placement: 'hint', level, status: r.status });
  if (!stillThere()) return null;
  if (!r.rewarded) return { hint: false, note: r.shown ? 'The ad was closed early, so no hint.' : 'No ad right now. Try again in a moment.' };
  v.hintAds++;
  return { hint: true, note: '' };
}

/** From Level Complete to the next try: DareHop may play a break ad. False: another request runs, so do nothing. */
export async function breakAd(v: Visit, level: number, testing: boolean, lock: Lock): Promise<boolean> {
  if (busy) return false;
  if (testing || v.slides < BREAK_MIN_SLIDES) return true;
  const r = await ask(lock, () => platform.adBreak('level_end'));
  if (r?.shown) platform.event('ad_break', { placement: 'level_end', level, status: r.status });
  return r !== null;
}

/** The Coin ad: Coins (already in the wallet and on their way with the save) and a line for the player. Null: nothing was asked. */
export async function watchForCoins(lock: Lock): Promise<{ coins: number; note: string } | null> {
  if (!coinAdNow().ready) return null;
  const r = await ask(lock, () => platform.adRewarded('coins'));
  if (!r) return null;
  rewardEnded(r.status);
  platform.event('ad_reward', { placement: 'coins', status: r.status });
  if (!r.rewarded) return { coins: 0, note: r.shown ? 'The ad was closed early, so no Coins.' : 'No ad right now. Try again in a moment.' };
  const coins = claimCoinAd(getProgress());
  if (coins) { wallet.earn(coins); void saveProgress(); }
  return { coins, note: coins ? `+${coins} Coins!` : '' };
}
