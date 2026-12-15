/**
 * DareHop ads: when the game asks for one and what it gives. DareHop plays the ad over the game, paces break ads,
 * and pauses and mutes the game meanwhile (src/platform/darehop.ts). No Phaser here, so the tests run this code.
 */
import { claimCoinAd, coinAdState } from './coin-ad-limit';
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

/** Whether the level shows "Watch ad" beside the Coin Hint. `testing`: tester mode or ?autoplay. */
export function hintAdOffered(v: Visit, testing: boolean): boolean {
  return platform.adsEnabled && !testing && v.hintAds < HINT_ADS;
}

/**
 * An ad for one hint step. `hint`: give the step now. `note`: what to tell the player when there is none. Null: another
 * request runs, or the player is no longer on that visit to the level.
 */
export async function watchForHint(v: Visit, level: number, stillThere: () => boolean, lock: Lock): Promise<{ hint: boolean; note: string } | null> {
  if (v.hintAds >= HINT_ADS) return null;
  const r = await ask(lock, () => platform.adRewarded('hint'));
  if (!r) return null;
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
  if (!coinAdState(getProgress()).ready) return null;
  const r = await ask(lock, () => platform.adRewarded('coins'));
  if (!r) return null;
  platform.event('ad_reward', { placement: 'coins', status: r.status });
  if (!r.rewarded) return { coins: 0, note: r.shown ? 'The ad was closed early, so no Coins.' : 'No ad right now. Try again in a moment.' };
  const coins = claimCoinAd(getProgress());
  if (coins) { wallet.earn(coins); void saveProgress(); }
  return { coins, note: coins ? `+${coins} Coins!` : '' };
}
