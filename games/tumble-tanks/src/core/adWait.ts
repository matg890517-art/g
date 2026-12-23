/**
 * The wait between reward ads: none since 2026-12-23 (owner); pure, tested. One wait for every reward ad of the game
 * (repair and Coin ad). It starts only after an ad watched to the end (status "viewed"); an ad closed early or no ad
 * starts nothing. The Coin ad keeps its own 10 minutes and 5 a day on top.
 */

/** Wait after a reward ad watched to the end; 0 = none. */
export const REWARD_AD_WAIT_MS = 0;

/** A wait as m:ss, rounded up so it never shows 0:00 while it still waits. */
export function clock(ms: number): string {
  const t = Math.ceil(ms / 1000);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

export class RewardAdWait {
  /** When the last reward ad was watched to the end (ms), or 0. */
  private at = 0;
  /** Milliseconds until the next reward ad may play (0 = now). */
  waitMs(now = Date.now()): number {
    return this.at ? Math.max(0, Math.min(REWARD_AD_WAIT_MS, this.at + REWARD_AD_WAIT_MS - now)) : 0;
  }
  get ready(): boolean {
    return this.waitMs() === 0;
  }
  /** "Next ad in m:ss" while it waits, else null. */
  label(now = Date.now()): string | null {
    const w = this.waitMs(now);
    return w ? `Next ad in ${clock(w)}` : null;
  }
  /** Call with the ad's status: only "viewed" starts the wait. */
  done(status: string, now = Date.now()): void {
    if (status === "viewed") this.at = now;
  }
  reset(): void {
    this.at = 0;
  }
}
