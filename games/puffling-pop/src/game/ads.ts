import type { LevelRun } from "../logic/game";
import { coinAdState, CoinAdState } from "../logic/coin-ad";
import { platform, RewardedResult } from "../platform/platform";
import { switches } from "../platform/switches";
import { store } from "./save";

/** A try with fewer shots than this gets no break ad after it (a very short try is not a natural pause). */
export const BREAK_MIN_SHOTS = 5;
/** At least this long between two reward ads (+5 shots and the Coin ad share it), from the end of a watched one. */
export const REWARD_AD_WAIT_MS = 120_000;

/**
 * When the game asks DareHop for an ad, and what a watched one gives (no drawing here). DareHop plays the ad over
 * the game, paces it, and pauses and mutes the game meanwhile. One request at a time: while one runs, `busy` is
 * true and the game takes no input (`lockInput`, set in main.ts).
 */
class Ads {
  busy = false;
  /** The login that is open now or was the last one, for a Coins popup rebuilt meanwhile (the window was turned). */
  login: Promise<string | null> = Promise.resolve("");
  lockInput: (on: boolean) => void = () => undefined;
  /** When the last reward ad was watched to the end (ms); a closed-early or missing ad does not count. */
  lastRewardAt = -Infinity;
  /** The clock (tests set it). */
  now: () => number = () => Date.now();

  /** Milliseconds until the next reward ad may play (0: now). */
  rewardWaitMs(): number {
    return Math.max(0, Math.min(REWARD_AD_WAIT_MS, this.lastRewardAt + REWARD_AD_WAIT_MS - this.now()));
  }

  private rewardEnded(r: RewardedResult): void {
    if (r.status === "viewed") this.lastRewardAt = this.now();
  }

  /** Offer ads at all: DareHop shows them here, and no bot or editor is running. */
  get on(): boolean {
    return platform.adsEnabled && !switches.autoplay && !switches.edit;
  }

  private async ask<T>(request: () => Promise<T>): Promise<T> {
    this.busy = true;
    this.lockInput(true);
    try { return await request(); } finally {
      this.busy = false;
      this.lockInput(false);
    }
  }

  /** On the way from a finished try to the next one: may a break ad play? */
  breakDue(run: LevelRun): boolean {
    return this.on && run.state !== "play" && run.shotsTaken >= BREAK_MIN_SHOTS;
  }

  async levelBreak(run: LevelRun): Promise<void> {
    if (this.busy || !this.breakDue(run)) return;
    const r = await this.ask(() => platform.adBreak("level_end"));
    platform.event("ad_break", { level: run.def.id, status: r.status });
  }

  /** "Watch ad: +5 shots": out of shots, the free +5 used, once per try. */
  shotsOffered(run: LevelRun): boolean {
    return this.on && run.adReviveOpen;
  }

  /** Gives the shots only for an ad watched to the end while the same try still waits. Null: nothing was asked. */
  async extraShots(run: LevelRun): Promise<RewardedResult | null> {
    if (this.busy || !this.shotsOffered(run) || this.rewardWaitMs() > 0) return null;
    const r = await this.ask(() => platform.adRewarded("extra_shots"));
    this.rewardEnded(r);
    platform.event("ad_reward", { item: "extra_shots", level: run.def.id, status: r.status });
    if (r.rewarded) run.reviveByAd();
    return r;
  }

  /** Log in from the Coins popup, under the same lock as an ad: one at a time, no input, no pause popup. Null: nothing was asked. */
  async logIn(): Promise<{ done: boolean; message: string } | null> {
    if (this.busy || !platform.canLogin || platform.loginOpen) return null;
    const msg = await (this.login = this.ask(() => platform.login()));
    platform.event("login", { from: "coins", status: msg === null ? "done" : msg ? "error" : "cancelled" });
    return { done: msg === null, message: msg ?? "" };
  }

  /** The Coin ad's own limit (5 a day, 10 minutes apart) together with the shared wait between reward ads. */
  coinAd(): CoinAdState {
    const st = coinAdState(store.p, new Date(this.now()));
    const wait = st.left > 0 ? Math.max(st.waitMs, this.rewardWaitMs()) : 0;
    return { ...st, waitMs: wait, ready: st.left > 0 && wait === 0 };
  }

  /** "Watch ad: +25 coins" in the Coins popup. Null: nothing was asked. */
  async coins(): Promise<(RewardedResult & { coins: number }) | null> {
    if (this.busy || !this.on || !this.coinAd().ready) return null;
    const r = await this.ask(() => platform.adRewarded("coins"));
    this.rewardEnded(r);
    platform.event("ad_reward", { item: "coins", status: r.status });
    return { ...r, coins: r.rewarded ? store.claimCoinAd(new Date()) : 0 };
  }
}

export const ads = new Ads();

/** The line shown when no reward came. */
export function adMiss(r: { shown: boolean }, what: string): string {
  return r.shown ? `The ad was closed early, so no ${what}.` : "No ad right now. Try again later.";
}
