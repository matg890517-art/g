/*
 * coin-ad.ts — "Watch an ad: +30 Coins" in the Coins popup: 5 a day, 10 minutes apart (pure, tested).
 * The limit is part of the save; when two saves are merged, the stricter one stays.
 */

/** Coins for one ad watched to the end: the first paid hint of a level. */
export const COIN_AD_COINS = 30;
/** Coin ads per local day. */
export const COIN_AD_PER_DAY = 5;
/** Wait between two Coin ads. */
export const COIN_AD_WAIT_MS = 10 * 60_000;

/** What the save keeps: time of the last Coin ad (ms), its local day number, and how many that day. */
export interface CoinAdSave { coinAdAt: number; coinAdDay: number; coinAdCount: number }

export interface CoinAdState {
  /** An ad may be watched now. */
  ready: boolean;
  /** Ads left today. */
  left: number;
  /** Milliseconds until the next one (0 when ready or when today's are used up). */
  waitMs: number;
}

/** The local calendar day as a number (1 higher every day). */
export const dayNumber = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);

export function coinAdState(s: CoinAdSave, now: Date): CoinAdState {
  // A clock set back never gives more: only a later day starts a new count, and the wait stays.
  const left = dayNumber(now) > s.coinAdDay ? COIN_AD_PER_DAY : Math.max(0, COIN_AD_PER_DAY - s.coinAdCount);
  const waitMs = left > 0 ? Math.min(COIN_AD_WAIT_MS, Math.max(0, s.coinAdAt + COIN_AD_WAIT_MS - now.getTime())) : 0;
  return { ready: left > 0 && waitMs === 0, left, waitMs };
}

/** After an ad watched to the end: counts it and returns the Coins to add (0 if the limit is reached). */
export function claimCoinAd(s: CoinAdSave, now: Date): number {
  if (!coinAdState(s, now).ready) return 0;
  const today = dayNumber(now);
  s.coinAdCount = today > s.coinAdDay ? 1 : s.coinAdCount + 1;
  s.coinAdDay = Math.max(today, s.coinAdDay);
  s.coinAdAt = now.getTime();
  return COIN_AD_COINS;
}

/** The stricter limit of two saves. */
export function mergeCoinAds(a: CoinAdSave, b: CoinAdSave): CoinAdSave {
  const coinAdDay = Math.max(a.coinAdDay, b.coinAdDay);
  return {
    coinAdAt: Math.max(a.coinAdAt, b.coinAdAt),
    coinAdDay,
    coinAdCount: Math.max(a.coinAdDay === coinAdDay ? a.coinAdCount : 0, b.coinAdDay === coinAdDay ? b.coinAdCount : 0),
  };
}

/** A wait as m:ss, rounded up so it never shows 0:00 while the button still waits. */
export function clock(ms: number): string {
  const t = Math.ceil(ms / 1000);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/** The button's text and the line under it. */
export function coinAdText(st: CoinAdState): { label: string; note: string } {
  if (!st.left) return { label: "Come back tomorrow", note: "No more Coin ads today" };
  return { label: st.ready ? `Watch an ad: +${COIN_AD_COINS} Coins` : `Next Coin ad in ${clock(st.waitMs)}`, note: `${st.left} left today` };
}
