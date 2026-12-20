/** DareHop ads: when they are offered, one request at a time, and the Coin ad. DareHop plays, paces and covers them. */
import { platform } from "./platform";
import { SW } from "./switches";
import { claimCoinAd, coinAdState, coinAdTexts, noteRewardAd, rewardWaitMs } from "../core/coinAd";

/** Get-ups from a watched ad per stage, on top of the free one. */
export const AD_REVIVES = 1;
/** A break ad may follow a stage only after this many seconds of fighting (never after a quick loss). */
export const BREAK_AD_MIN_SECONDS = 20;

/** Ads are on: DareHop shows them here and the stage is played by hand at normal speed. */
export const adsOn = (): boolean => platform.adsEnabled && !SW.autoplay && !SW.god && SW.speed === 1;

let busy = false;
/** An ad request or the login window is open: keys must wait too. */
export const adBusy = (): boolean => busy;

/** Runs one ad request (or the login); the scene takes no taps until it is answered. Null = another one is still running. */
export async function runAd<T>(scene: { input: { enabled: boolean } }, ask: () => Promise<T>): Promise<T | null> {
  if (busy) return null; // so no ad during a login and no login during an ad
  busy = true;
  scene.input.enabled = false;
  try {
    return await ask();
  } finally {
    busy = false;
    scene.input.enabled = true;
  }
}

/** Milliseconds before the next reward ad may play: one wait for all of them (get-up and Coins), 2 minutes. */
export const adWaitMs = (): number => rewardWaitMs(platform.save, Date.now());

/** Watches a Coin ad and pays it. Returns the Coins paid and the line to show, or null when none may be watched now. */
export async function watchCoinAd(scene: { input: { enabled: boolean } }): Promise<{ coins: number; note: string } | null> {
  if (!adsOn() || !coinAdState(platform.save, new Date()).ready) return null;
  const r = await runAd(scene, () => platform.adRewarded("coins"));
  if (!r) return null;
  platform.event("ad_reward", { placement: "coins", status: r.status });
  const coins = r.rewarded ? claimCoinAd(platform.save, new Date()) : 0;
  noteRewardAd(platform.save, r, Date.now()); // after the claim: the Coin ad's own wait counts first
  if (!r.rewarded) return { coins: 0, note: r.shown ? "The ad was closed early, so no Coins." : "No ad right now. Try again in a moment." };
  if (coins > 0) platform.addCoins(coins);
  platform.persist();
  const left = coinAdTexts(coinAdState(platform.save, new Date())).note;
  return { coins, note: coins > 0 ? `+${coins} Coins! ${left}` : left };
}
