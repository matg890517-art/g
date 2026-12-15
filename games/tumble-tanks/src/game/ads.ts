/** DareHop ads: when they are offered, one request at a time, and the Coin ad. DareHop plays, paces and covers them. */
import { platform, type AdResult } from "../platform/platform";
import { SW } from "../debug/switches";
import { claimCoinAd, coinAdState, coinAdTexts } from "../core/coinAd";
import { store } from "./app";

/** Ads are on: DareHop shows them here and no test switch changes play. */
export const adsOn = (): boolean => platform.adsEnabled && !SW.active;

/** The Get Coins popup has something in it (packages or the Coin ad). */
export const coinsOffered = (): boolean => platform.shopEnabled || adsOn();

let busy = false;
/** An ad request is running: keys that leave the screen must wait. */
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

/** Watches a Coin ad and pays it. Returns the Coins paid and the line to show, or null when none may be watched now. */
export async function watchCoinAd(scene: { input: { enabled: boolean } }): Promise<{ coins: number; note: string } | null> {
  if (!adsOn() || !coinAdState(store.data, new Date()).ready) return null;
  const r = await runAd(scene, () => platform.adRewarded("coins"));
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
