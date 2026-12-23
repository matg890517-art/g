/*
 * ad-wait.ts — The wait between reward ads: none since 2026-12-23 (owner); pure, tested.
 * One wait for every reward ad of the game (free hint and Coin ad). It starts only after an ad watched to the end
 * (status "viewed"); an ad closed early or no ad starts nothing. The Coin ad keeps its own 10 minutes on top.
 */

/** Wait after a reward ad watched to the end; 0 = none. */
export const REWARD_AD_WAIT_MS = 0;

/** A break ad may follow a level only after this much time in it (DareHop rule: some real play first). */
export const BREAK_MIN_MS = 20_000;

/** May a break ad play after a level begun at `startedAt` (ms)? A clock set back counts as no play. */
export function breakAllowed(startedAt: number, now: number): boolean {
  return now - startedAt >= BREAK_MIN_MS;
}

export class RewardAdWait {
  /** When the last reward ad was watched to the end (ms), or 0. */
  private at = 0;
  /** Milliseconds until the next reward ad may play (0 = now). */
  waitMs(now = Date.now()) { return this.at ? Math.max(0, Math.min(REWARD_AD_WAIT_MS, this.at + REWARD_AD_WAIT_MS - now)) : 0; }
  get ready() { return this.waitMs() === 0; }
  /** Call with the ad's status: only "viewed" starts the wait. */
  done(status: string, now = Date.now()) { if (status === "viewed") this.at = now; }
}
