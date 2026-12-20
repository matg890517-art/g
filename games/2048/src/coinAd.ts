/*
 * coinAd.ts: "Watch an ad: +30 coins" in the Coins popup (pure, tested). 5 a day, 10 minutes apart.
 * The limit is kept in the save; two saves that meet keep the stricter one (mergeCoinAds).
 */
import type { RewardedResult } from "./platform";
import type { SaveData } from "./store";
import { noteRewardAd, rewardWaitMs } from "./rewards";

/** Coins for one ad watched to the end: one extra undo at its first price. */
export const COIN_AD_COINS = 30;
/** Coin ads per local day. */
export const COIN_AD_PER_DAY = 5;
/** Wait between two coin ads. */
export const COIN_AD_WAIT_MS = 10 * 60_000;

export type CoinAdSave = Pick<SaveData, "coinAdAt" | "coinAdDay" | "coinAdCount" | "rewardAdAt">;

export interface CoinAdState {
  /** An ad may be watched now. */
  ready: boolean;
  /** Ads left today. */
  left: number;
  /** Milliseconds until the next one (0 when ready or when today's are used up). */
  waitMs: number;
}

/** The local calendar day as a number (1 higher every day). */
export function dayNumber(d: Date): number {
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

export function coinAdState(s: CoinAdSave, now: Date): CoinAdState {
  // A clock set back never gives more: only a later day starts a new count, and the wait stays.
  const left = dayNumber(now) > s.coinAdDay ? COIN_AD_PER_DAY : Math.max(0, COIN_AD_PER_DAY - s.coinAdCount);
  // its own 10 minutes, and the 2 minutes every reward ad waits after the last one (rewards.ts)
  const own = Math.min(COIN_AD_WAIT_MS, Math.max(0, s.coinAdAt + COIN_AD_WAIT_MS - now.getTime()));
  const waitMs = left > 0 ? Math.max(own, rewardWaitMs(s, now.getTime())) : 0;
  return { ready: left > 0 && waitMs === 0, left, waitMs };
}

/** After an ad watched to the end: counts it and returns the coins to add (0 if the limit is reached). */
export function claimCoinAd(s: CoinAdSave, now: Date): number {
  if (!coinAdState(s, now).ready) return 0;
  const today = dayNumber(now);
  s.coinAdCount = today > s.coinAdDay ? 1 : s.coinAdCount + 1;
  s.coinAdDay = Math.max(today, s.coinAdDay);
  s.coinAdAt = now.getTime();
  return COIN_AD_COINS;
}

/** Another tab or device saved too: `s` takes over the stricter limit of the two. */
export function mergeCoinAds(s: CoinAdSave, other: CoinAdSave): void {
  const day = Math.max(s.coinAdDay, other.coinAdDay);
  s.coinAdCount = Math.max(s.coinAdDay === day ? s.coinAdCount : 0, other.coinAdDay === day ? other.coinAdCount : 0);
  s.coinAdDay = day;
  s.coinAdAt = Math.max(s.coinAdAt, other.coinAdAt);
  s.rewardAdAt = Math.max(s.rewardAdAt, other.rewardAdAt);
}

/** A wait as m:ss, rounded up so it never shows 0:00 while the button still waits. */
export function clock(ms: number): string {
  const t = Math.ceil(ms / 1000);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/** The button's text and the line under it. */
export function coinAdText(st: CoinAdState): { label: string; note: string } {
  if (!st.left) return { label: "Come back tomorrow", note: "No more coin ads today" };
  return { label: st.ready ? `Watch an ad: +${COIN_AD_COINS} coins` : `Next ad in ${clock(st.waitMs)}`, note: `${st.left} left today` };
}

/**
 * Asks for one coin ad. `gate.busy` is the game's one-ad-at-a-time flag. Returns null when nothing was asked
 * (busy or not ready); otherwise DareHop's answer and the coins to add (0 unless watched to the end).
 */
export async function watchCoinAd(
  s: CoinAdSave, gate: { busy: boolean }, ask: () => Promise<RewardedResult>, now: () => Date = () => new Date(),
): Promise<{ answer: RewardedResult; coins: number } | null> {
  if (gate.busy || !coinAdState(s, now()).ready) return null;
  gate.busy = true;
  const answer = await ask();
  gate.busy = false;
  const coins = answer.rewarded ? claimCoinAd(s, now()) : 0;
  noteRewardAd(s, answer, now().getTime());
  return { answer, coins };
}
