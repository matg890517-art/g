/** DareHop ads: when they are offered, one request at a time, and the Coin ad. DareHop plays, paces and covers them. */
import { platform, type AdResult, type RewardedResult } from "../platform/platform";
import { RewardAdWait } from "../core/adWait";
import { SW } from "../debug/switches";
import { claimCoinAd, coinAdState, coinAdTexts } from "../core/coinAd";
import { store } from "./app";

/** Ads are on: DareHop shows them here and no test switch changes play. */
export const adsOn = (): boolean => platform.adsEnabled && !SW.active;

/** The Get Coins popup has something in it (packages, the Coin ad or Log in). */
export const coinsOffered = (): boolean => platform.shopEnabled || adsOn() || loginOn();

let busy = false;
/** An ad request is running or the login is open: keys that leave the screen must wait. */
export const adBusy = (): boolean => busy;

/** Runs one ad request; the scene takes no taps until it is answered. Null = another one is still running. */
export async function runAd<T extends AdResult>(scene: { input: { enabled: boolean } }, ask: () => Promise<T>): Promise<T | null> {
  if (busy) return null;
  busy = true;
  scene.input.enabled = false;
  try {
    return await ask();
  } finally {
    busy = false;
    scene.input.enabled = true;
  }
}

/** DareHop's ad limit: 2 minutes between reward ads watched to the end, shared by the repair and the Coin ad. */
export const adWait = new RewardAdWait();

/** A reward ad, only when the 2-minute wait is over; a "viewed" answer starts the next wait. Null = not now. */
export async function rewardedAd(scene: { input: { enabled: boolean } }, placement: string): Promise<RewardedResult | null> {
  if (!adWait.ready) return null;
  const r = await runAd(scene, () => platform.adRewarded(placement));
  if (r) adWait.done(r.status);
  return r;
}

/**
 * Guests (not in a test session: it saves nothing) see "Log in to use Coins" in the Get Coins popups, in place of the
 * packs. There is no other Log in in the game: the DareHop site's bar has one.
 */
export const loginOn = (): boolean => platform.canLogin && !SW.active;

/**
 * Saves, then opens DareHop's login window; the scene takes no taps meanwhile. Returns the line to show ("" when the
 * player cancelled: the popup just closes), or null when another request is running. After a login DareHop starts
 * the game again, so taps and saving stay off.
 */
export async function logIn(scene: { input: { enabled: boolean } }): Promise<string | null> {
  if (busy || !loginOn()) return null;
  busy = true;
  scene.input.enabled = false;
  const saved = await store.saveAndLock();
  const r = saved ? await platform.login() : "unsaved";
  platform.event("login", { from: "coins", status: r });
  if (r === "done") return "Loading your account…";
  if (saved) store.unlock();
  busy = false;
  scene.input.enabled = true;
  if (r === "unsaved") return "Your game couldn't be saved, so you weren't logged in. Please try again.";
  return r === "error" ? "Login didn't work. Please try again." : "";
}

/** Watches a Coin ad and pays it. Returns the Coins paid and the line to show, or null when none may be watched now. */
export async function watchCoinAd(scene: { input: { enabled: boolean } }): Promise<{ coins: number; note: string } | null> {
  if (!adsOn() || !coinAdState(store.data, new Date()).ready) return null;
  const r = await rewardedAd(scene, "coins");
  if (!r) return null;
  platform.event("ad_reward", { placement: "coins", status: r.status });
  if (!r.rewarded) return { coins: 0, note: r.shown ? "The ad was closed early, so no Coins." : "No ad right now. Try again in a moment." };
  const coins = claimCoinAd(store.data, new Date());
  if (coins > 0) {
    store.addCoins(coins);
    void store.save();
  }
  const left = coinAdTexts(coinAdState(store.data, new Date())).note;
  return { coins, note: coins > 0 ? `+${coins} Coins! ${left}` : left };
}
