/**
 * 1.3 ads: the three requests and what follows them, without Phaser (tests run this file). One request at a time;
 * `lock` turns the scene's buttons off while it runs. DareHop plays the ad, pauses and mutes the game meanwhile.
 */
import { breakAdFits, canAdRevive, claimCoinAd, coinAdState } from './engine/rules';
import type { Run } from './engine/run';
import type { SaveData } from './engine/save';
import type { AdResult } from './platform';

export interface AdHost {
  readonly adsEnabled: boolean;
  adBreak(placement: string): Promise<AdResult>;
  adRewarded(placement: string): Promise<AdResult>;
  event(name: string, data?: Record<string, unknown>): void;
}
export type Lock = (on: boolean) => void;

/** The line for an ad that gave nothing. */
const noReward = (r: AdResult, what: string) => (r.shown ? `The ad was closed early, so no ${what}.` : 'No ad right now. Try again in a moment.');

export class AdFlow {
  /** An ad is asked for or playing. */
  busy = false;
  constructor(private host: AdHost) {}

  private async ask(lock: Lock, request: () => Promise<AdResult>): Promise<AdResult> {
    this.busy = true;
    lock(true);
    try { return await request(); } finally { this.busy = false; lock(false); }
  }

  /**
   * From a result window to the next run: a natural pause, so a break ad may play first. `go` always follows
   * (unless an ad is already running), whatever the answer. Not after a short crash, not with test tools (`noAds`).
   */
  async nextRun(run: Run, noAds: boolean, lock: Lock, go: () => void): Promise<void> {
    if (this.busy) return;
    if (!noAds && this.host.adsEnabled && breakAdFits(run)) {
      const r = await this.ask(lock, () => this.host.adBreak('run_end'));
      if (r.shown) this.host.event('ad_break', { placement: 'run_end', mode: run.mode, status: r.status });
    }
    go();
  }

  /** "Watch ad" next to the Coin revive. `back` flies on (only if the same run still waits); `say` shows why not. */
  async revive(run: Run, waiting: () => boolean, lock: Lock, back: () => void, say: (line: string) => void): Promise<void> {
    if (this.busy || !canAdRevive(run, this.host.adsEnabled)) return;
    const r = await this.ask(lock, () => this.host.adRewarded('revive'));
    this.host.event('ad_reward', { placement: 'revive', mode: run.mode, status: r.status });
    if (!waiting()) return;
    if (!r.rewarded) { say(noReward(r, 'revive')); return; }
    if (run.revive(true)) back();
  }

  /** The Coin ad in the Coins window. Returns the coins paid into `save` and the line to show, or null if not possible now. */
  async coins(save: () => SaveData, lock: Lock): Promise<{ coins: number; line: string } | null> {
    if (this.busy || !this.host.adsEnabled || !coinAdState(save(), new Date()).ready) return null;
    const r = await this.ask(lock, () => this.host.adRewarded('coins'));
    this.host.event('ad_reward', { placement: 'coins', status: r.status });
    if (!r.rewarded) return { coins: 0, line: noReward(r, 'Coins') };
    const coins = claimCoinAd(save(), new Date());
    return { coins, line: coins ? `+${coins} Coins!` : '' };
  }
}
