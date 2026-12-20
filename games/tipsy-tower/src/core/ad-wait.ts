/*
 * ad-wait.ts — DareHop's ad limit: at least 2 minutes between reward ads (pure, tested).
 * One wait for every reward ad of the game (free hint and Coin ad). It starts only after an ad watched to the end
 * (status "viewed"); an ad closed early or no ad starts nothing. The Coin ad keeps its own 10 minutes on top.
 */

/** Wait after a reward ad watched to the end. */
export const REWARD_AD_WAIT_MS = 120_000;

export class RewardAdWait {
  /** When the last reward ad was watched to the end (ms), or 0. */
  private at = 0;
  /** Milliseconds until the next reward ad may play (0 = now). */
  waitMs(now = Date.now()) { return this.at ? Math.max(0, Math.min(REWARD_AD_WAIT_MS, this.at + REWARD_AD_WAIT_MS - now)) : 0; }
  get ready() { return this.waitMs() === 0; }
  /** Call with the ad's status: only "viewed" starts the wait. */
  done(status: string, now = Date.now()) { if (status === "viewed") this.at = now; }
}
