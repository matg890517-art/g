/** The Coin ad in the Get Coins popup: how many Coins, how often, and the limit kept in the save. */

/** Coins for one ad watched to the end. */
export const COIN_AD_COINS = 25;
/** Coin ads per local day. */
export const COIN_AD_PER_DAY = 5;
/** Wait between two Coin ads. */
export const COIN_AD_WAIT_MS = 10 * 60_000;

/** Kept in the save. */
export interface CoinAdSave {
  /** When the last one paid (ms, 0 = never). */
  coinAdAt: number;
  /** Its local day number (-1 = never). */
  coinAdDay: number;
  /** How many paid that day. */
  coinAdCount: number;
}

export interface CoinAdState {
  /** An ad may be watched now. */
  ready: boolean;
  /** Ads left today. */
  left: number;
  /** Milliseconds until the next one (0 when ready or when today's are used up). */
  waitMs: number;
}

/** Local calendar day number (days since 1970-01-01 in the player's time zone). */
export const dayNumber = (d: Date): number => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);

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

/** The stricter limit of two saves, so another tab or device never gives extra ads. */
export function mergeCoinAds(a: CoinAdSave, b: CoinAdSave): CoinAdSave {
  const coinAdDay = Math.max(a.coinAdDay, b.coinAdDay);
  return {
    coinAdAt: Math.max(a.coinAdAt, b.coinAdAt),
    coinAdDay,
    coinAdCount: Math.max(a.coinAdDay === coinAdDay ? a.coinAdCount : 0, b.coinAdDay === coinAdDay ? b.coinAdCount : 0),
  };
}

/** The button's label and the line under it: ready, counting down, or used up for today. */
export function coinAdTexts(st: CoinAdState): { label: string; note: string } {
  const t = Math.ceil(st.waitMs / 1000); // rounded up: never 0:00 while it still waits
  const label = st.ready ? `▶ Watch ad · +${COIN_AD_COINS} Coins` : st.left ? `Next ad in ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}` : "Come back tomorrow";
  return { label, note: st.left ? `${st.left} left today` : "No more Coin ads today" };
}
