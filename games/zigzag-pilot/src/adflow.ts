/**
 * 1.6: 2 minutes between reward ads (`wait`, engine/adwait.ts); the login is only for a guest in the Coins window.
 * 1.4: the login from the Coins window is here too, so it never meets an ad.
 * 1.3 ads: the three requests and what follows them, without Phaser (tests run this file). One request at a time;
 * `lock` turns the scene's buttons off while it runs. DareHop plays the ad, pauses and mutes the game meanwhile.
 */
import { RewardAdWait } from './engine/adwait';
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
export interface LoginHost {
  readonly canLogin: boolean;
  login(): Promise<'done' | 'cancelled' | 'error'>;
  event(name: string, data?: Record<string, unknown>): void;
}
export type Lock = (on: boolean) => void;

/** The line for an ad that gave nothing. */
const noReward = (r: AdResult, what: string) => (r.shown ? `The ad was closed early, so no ${what}.` : 'No ad right now. Try again in a moment.');

export class AdFlow {
  /** An ad is asked for or playing, or the login is open. */
  busy = false;
  /** 1.6: the 2-minute wait after a reward ad watched to the end, for the ad revive and the Coin ad alike. */
  readonly wait = new RewardAdWait();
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
    if (this.busy || !canAdRevive(run, this.host.adsEnabled) || !this.wait.ready) return;
    const r = await this.ask(lock, () => this.host.adRewarded('revive'));
    this.wait.done(r.status);
    this.host.event('ad_reward', { placement: 'revive', mode: run.mode, status: r.status });
    if (!waiting()) return;
    if (!r.rewarded) { say(noReward(r, 'revive')); return; }
    if (run.revive(true)) back();
  }

  /** The Coin ad in the Coins window. Returns the coins paid into `save` and the line to show, or null if not possible now. */
  async coins(save: () => SaveData, lock: Lock): Promise<{ coins: number; line: string } | null> {
    if (this.busy || !this.host.adsEnabled || !coinAdState(save(), new Date()).ready || !this.wait.ready) return null;
    const r = await this.ask(lock, () => this.host.adRewarded('coins'));
    this.wait.done(r.status);
    this.host.event('ad_reward', { placement: 'coins', status: r.status });
    if (!r.rewarded) return { coins: 0, line: noReward(r, 'Coins') };
    const coins = claimCoinAd(save(), new Date());
    return { coins, line: coins ? `+${coins} Coins!` : '' };
  }

  /**
   * 1.4: saves, then opens DareHop's login window. Returns the line to show ('' when cancelled: the Coins window then
   * just closes), or null if not possible now. After a login DareHop starts the game again, so taps and saving stay off.
   */
  async login(host: LoginHost, store: { saveAndLock(): Promise<boolean>; unlock(): void }, lock: Lock): Promise<string | null> {
    if (this.busy || !host.canLogin) return null;
    this.busy = true;
    lock(true);
    const saved = await store.saveAndLock();
    const r = saved ? await host.login() : 'unsaved';
    host.event('login', { from: 'coins', status: r });
    if (r === 'done') return 'Loading your account…';
    if (saved) store.unlock();
    this.busy = false;
    lock(false);
    if (r === 'unsaved') return "Your game couldn't be saved, so you weren't logged in. Please try again.";
    return r === 'error' ? "Login didn't work. Please try again." : '';
  }
}
