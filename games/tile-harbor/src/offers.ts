/*
 * File: games/tile-harbor/src/offers.ts (DareHop first-party game "Tile Harbor").
 *
 * What the game does with DareHop ads: a break ad between two runs, one extra Replace per
 * Adventure try, and Coins in the Coins popup. DareHop plays and paces the ads; the rules here
 * only decide when one may be asked for and what it gives. Every reward needs an ad watched to the end.
 */
import { TH } from "./state.ts";

/** Coins per Coin ad: about one first clear of an Adventure level (50 to 70). */
export const COIN_AD_COINS = 50;
export const COIN_AD_PER_DAY = 5;
export const COIN_AD_WAIT_MS = 10 * 60_000;
/** Extra Replaces for ads, per run. */
export const AD_REPLACES = 1;
/** At least this long between two reward ads (Replace ad and Coin ad share it), from the end of a watched one. */
export const REWARD_AD_WAIT_MS = 120_000;
/** When the last reward ad was watched to the end, and the clock (tests set both). */
export const rewardAds = { lastAt: -Infinity, now: () => Date.now() };
/** Milliseconds until the next reward ad may play (0: now). A closed-early or missing ad starts no wait. */
export function rewardWaitMs() {
  return Math.max(0, Math.min(REWARD_AD_WAIT_MS, rewardAds.lastAt + REWARD_AD_WAIT_MS - rewardAds.now()));
}
/** "Next ad in m:ss", rounded up so it never shows 0:00 while it still waits. */
export function nextAdIn(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return "Next ad in " + Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
/** The Coin ad's own limit (5 a day, 10 minutes apart) together with the shared wait. */
export function coinAdNow(record: CoinAdRecord): CoinAdState {
  const state = coinAdState(record, new Date(rewardAds.now()));
  if (!state.left) return state;
  const waitMs = Math.max(state.waitMs, rewardWaitMs());
  return { ready: waitMs === 0, left: state.left, waitMs };
}

/** No break ad after a run with less active play than this: a quick misplay or one of the first, tiny levels. */
export const BREAK_MIN_SECONDS = 20;

// ---------- The Coin ad limit (kept in the profile) ----------
export interface CoinAdRecord { at: number; day: number; count: number }
export interface CoinAdState { ready: boolean; left: number; waitMs: number }

/** A local calendar day as a number that grows by 1 a day. */
function dayNumber(d: Date) { return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000); }

export function coinAdState(record: CoinAdRecord, now: Date): CoinAdState {
  // A clock set back never gives more: only a later day starts a new count, and the wait stays.
  const left = dayNumber(now) > record.day ? COIN_AD_PER_DAY : Math.max(0, COIN_AD_PER_DAY - record.count);
  const waitMs = left ? Math.min(COIN_AD_WAIT_MS, Math.max(0, record.at + COIN_AD_WAIT_MS - now.getTime())) : 0;
  return { ready: left > 0 && waitMs === 0, left, waitMs };
}

/** Records a watched Coin ad and returns the Coins to add (0 when the limit is reached). */
export function claimCoinAd(record: CoinAdRecord, now: Date) {
  if (!coinAdState(record, now).ready) return 0;
  const today = dayNumber(now);
  record.count = today > record.day ? 1 : record.count + 1;
  record.day = Math.max(today, record.day);
  record.at = now.getTime();
  return COIN_AD_COINS;
}

/** Browser and cloud profile, or two devices: the stricter limit of the two. */
export function stricterLimit(a: CoinAdRecord, b: CoinAdRecord): CoinAdRecord {
  const day = Math.max(a.day, b.day);
  return { at: Math.max(a.at, b.at), day, count: Math.max(a.day === day ? a.count : 0, b.day === day ? b.count : 0) };
}

export function coinAdLabel(state: CoinAdState) {
  if (state.ready) return "Watch ad · +" + COIN_AD_COINS + " Coins";
  if (!state.left) return "Come back tomorrow";
  return nextAdIn(state.waitMs);
}

// ---------- Asking for an ad ----------
let busy = false;
export function adBusy() { return busy; }

/** One request at a time. Until it is answered, no button, key or drag on the stage does anything. */
async function ask(kind: "break" | "rewarded", placement: string) {
  busy = true;
  TH.hold("ad", true);
  TH.sdk.gameplay(false); // ads come at a break: play time stops first
  const result = await TH.sdk.ad(kind, placement);
  busy = false;
  TH.hold("ad", false);
  if (kind === "rewarded") {
    TH.sdk.event("ad_reward", { placement, status: result.status });
    if (result.status === "viewed") rewardAds.lastAt = rewardAds.now();
  }
  return result;
}
function refusal(shown: boolean, what: string) {
  return shown ? "The ad was closed early, so no " + what + "." : "No ad right now. Try again in a moment.";
}

/** From a result card to the next run. DareHop may play a break ad first; the run always starts. */
export async function nextRun(start: () => void) {
  if (busy) return;
  if (TH.game.over && TH.game.seconds >= BREAK_MIN_SECONDS) await ask("break", "run_end");
  start();
}

interface ReplaceRun { mode: string; on: boolean; over: boolean; replaces: number; adReplaces: number }

/**
 * Adventure only, after its own Replaces. Adventure is about clearing the blockers; Classic, Rush and Mini
 * keep best scores and Daily is the same challenge for everyone, so an extra Replace would be unfair there.
 */
export function canWatchForReplace(run: ReplaceRun): boolean {
  return run.mode === "adventure" && run.on && !run.over && run.replaces <= 0 && run.adReplaces < AD_REPLACES && TH.sdk.adsEnabled;
}

/** Returns a line for the player when there is no reward. */
export async function watchForReplace(run: ReplaceRun, closePopup: () => void): Promise<string> {
  if (busy || !canWatchForReplace(run) || rewardWaitMs() > 0) return "";
  const result = await ask("rewarded", "replace");
  // The run this ad was for must still be going.
  if (TH.game !== run || !run.on || run.over) return "";
  if (!result.rewarded) return refusal(result.shown, "new pieces");
  run.adReplaces++;
  run.replaces++;
  closePopup();
  TH.replacePieces();
  return "";
}

/** Returns a line for the player when there is no reward. */
export async function watchForCoins(): Promise<string> {
  if (busy || !coinAdNow(TH.profile.coinAd).ready) return "";
  const result = await ask("rewarded", "coins");
  if (!result.rewarded) return refusal(result.shown, "Coins");
  const coins = claimCoinAd(TH.profile.coinAd, new Date(rewardAds.now()));
  if (coins) {
    TH.changeCoins(coins);
    TH.save();
    TH.sfx.coin();
    TH.toast("+" + coins + " Coins", 1200);
  }
  return "";
}
