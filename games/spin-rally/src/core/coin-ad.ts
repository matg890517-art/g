// The Coin ad in the Coin shop: how many Coins, how often, and the limit kept in the save.

/** Coins for one ad watched to the end. */
export const COIN_AD_COINS = 30;
/** Coin ads per local day. */
export const COIN_AD_PER_DAY = 5;
/** Wait between two Coin ads. */
export const COIN_AD_WAIT_MS = 10 * 60_000;

/** At least this long between two reward ads (second chance and Coin ad share it), from the end of a watched one. */
export const REWARD_AD_WAIT_MS = 120_000;

/** Until the next reward ad may play, after one watched to the end at `lastAt` (ms; -Infinity = none yet). */
export const rewardWaitMs = (lastAt: number, now: number) => Math.max(0, Math.min(REWARD_AD_WAIT_MS, lastAt + REWARD_AD_WAIT_MS - now));

/** The Coin ad's own limit together with the shared wait between reward ads. */
export function withRewardWait(st: CoinAdState, waitMs: number): CoinAdState {
  if (!st.left) return st;
  const w = Math.max(st.waitMs, waitMs);
  return { ready: w === 0, left: st.left, waitMs: w };
}

/** Kept in the save. */
export interface CoinAdSave {
  coinAdAt: number; // when the last one paid (ms, 0 = never)
  coinAdDay: number; // its local day number (-1 = never)
  coinAdCount: number; // how many paid that day
}

export interface CoinAdState {
  ready: boolean; // an ad may be watched now
  left: number; // ads left today
  waitMs: number; // until the next one (0 when ready or when today's are used up)
}

/** Local calendar day number (days since 1970-01-01 in the player's time zone). */
export const dayNumber = (d: Date) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);

export function coinAdState(s: CoinAdSave, now: Date): CoinAdState {
  // A clock set back never gives more: only a later day starts a new count, and the wait stays.
  const left = dayNumber(now) > s.coinAdDay ? COIN_AD_PER_DAY : Math.max(0, COIN_AD_PER_DAY - s.coinAdCount);
  const waitMs = left > 0 ? Math.min(COIN_AD_WAIT_MS, Math.max(0, s.coinAdAt + COIN_AD_WAIT_MS - now.getTime())) : 0;
  return { ready: left > 0 && waitMs === 0, left, waitMs };
}

/** After an ad watched to the end: records it and returns the Coins to add (0 if the limit is reached). */
export function claimCoinAd(s: CoinAdSave, now: Date): number {
  if (!coinAdState(s, now).ready) return 0;
  const today = dayNumber(now);
  s.coinAdCount = today > s.coinAdDay ? 1 : s.coinAdCount + 1;
  s.coinAdDay = today;
  s.coinAdAt = now.getTime();
  return COIN_AD_COINS;
}

/** Brings the stricter limit of both saves into `s`, so another tab or device never gives extra ads. */
export function mergeCoinAds(s: CoinAdSave, other: CoinAdSave) {
  const day = Math.max(s.coinAdDay, other.coinAdDay);
  s.coinAdCount = Math.max(s.coinAdDay === day ? s.coinAdCount : 0, other.coinAdDay === day ? other.coinAdCount : 0);
  s.coinAdDay = day;
  s.coinAdAt = Math.max(s.coinAdAt, other.coinAdAt);
}

/** A wait as m:ss, rounded up so it never shows 0:00 while the button still waits. */
export function waitText(ms: number): string {
  const t = Math.ceil(ms / 1000);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
