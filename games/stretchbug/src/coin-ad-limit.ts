/** The Coin ad in the Coins popup: how many Coins, how often. The limit is kept in the progress save. */

/** Coins for one ad watched to the end: two levels at 3 stars, or one Hint step and a little more. */
export const COIN_AD_COINS = 30;
/** Coin ads per local day. */
export const COIN_AD_PER_DAY = 5;
/** Wait between two Coin ads. */
export const COIN_AD_WAIT_MS = 10 * 60_000;

/** When the last Coin ad paid (ms), its local day number, and how many paid that day. Missing in saves before 1.4. */
export interface CoinAdLimit { coinAdAt?: number; coinAdDay?: number; coinAdCount?: number }

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const read = (p: CoinAdLimit) => ({ at: num(p.coinAdAt, 0), day: num(p.coinAdDay, -1), count: num(p.coinAdCount, 0) });

/** Local calendar day number (days since 1970-01-01 in the player's time zone). */
export function dayNumber(d: Date): number { return Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000); }

export interface CoinAdState {
  /** An ad may be watched now. */
  ready: boolean;
  /** Ads left today. */
  left: number;
  /** Milliseconds until the next one (0 when ready or when today's are used up). */
  waitMs: number;
}

export function coinAdState(p: CoinAdLimit, now = new Date()): CoinAdState {
  const l = read(p);
  // A clock set back never gives more: only a later day starts a new count, and the wait stays.
  const left = dayNumber(now) > l.day ? COIN_AD_PER_DAY : Math.max(0, COIN_AD_PER_DAY - l.count);
  const waitMs = left > 0 ? Math.min(COIN_AD_WAIT_MS, Math.max(0, l.at + COIN_AD_WAIT_MS - now.getTime())) : 0;
  return { ready: left > 0 && waitMs === 0, left, waitMs };
}

/** Records a Coin ad watched to the end and returns the Coins to add (0 at the limit). */
export function claimCoinAd(p: CoinAdLimit, now = new Date()): number {
  if (!coinAdState(p, now).ready) return 0;
  const l = read(p), today = dayNumber(now);
  p.coinAdCount = today > l.day ? 1 : l.count + 1;
  p.coinAdDay = Math.max(today, l.day);
  p.coinAdAt = now.getTime();
  return COIN_AD_COINS;
}

/** Puts the stricter limit of both saves into `p`, so another tab or device never gives extra Coin ads. */
export function stricterCoinAds(p: CoinAdLimit, other: CoinAdLimit | null | undefined) {
  if (!other || typeof other !== 'object') return;
  const a = read(p), b = read(other), day = Math.max(a.day, b.day);
  p.coinAdAt = Math.max(a.at, b.at);
  p.coinAdDay = day;
  p.coinAdCount = Math.max(a.day === day ? a.count : 0, b.day === day ? b.count : 0);
}

/** A wait as m:ss, rounded up so it never shows 0:00 while the button still waits. */
export function clock(ms: number): string {
  const t = Math.ceil(ms / 1000);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** The Coin ad button's label and the line beside it. */
export function coinAdLabel(s: CoinAdState): { label: string; note: string } {
  return {
    label: s.ready ? `Watch ad · +${COIN_AD_COINS}` : s.left ? `Next ad in ${clock(s.waitMs)}` : 'Come back tomorrow',
    note: s.left ? `${s.left} left today` : 'None left today',
  };
}
