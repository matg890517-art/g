/**
 * 1.6 DareHop's ad limit (owner, 2026-12-19): at least 2 minutes between reward ads (pure, tested). One wait for every
 * reward ad of the game (ad revive and Coin ad). It starts only after an ad watched to the end (status "viewed"); an
 * ad closed early or no ad starts nothing. The Coin ad keeps its own 10 minutes and 5 a day on top.
 */
import { clock } from './rules';

/** Wait after a reward ad watched to the end. */
export const REWARD_AD_WAIT_MS = 120_000;

export class RewardAdWait {
  /** When the last reward ad was watched to the end (ms), or 0. */
  private at = 0;
  /** Milliseconds until the next reward ad may play (0 = now). */
  waitMs(now = Date.now()): number {
    return this.at ? Math.max(0, Math.min(REWARD_AD_WAIT_MS, this.at + REWARD_AD_WAIT_MS - now)) : 0;
  }
  get ready(): boolean { return this.waitMs() === 0; }
  /** "Next ad in m:ss" while it waits, else null. */
  label(now = Date.now()): string | null {
    const w = this.waitMs(now);
    return w ? `Next ad in ${clock(w)}` : null;
  }
  /** Call with the ad's status: only "viewed" starts the wait. */
  done(status: string, now = Date.now()): void { if (status === 'viewed') this.at = now; }
}
