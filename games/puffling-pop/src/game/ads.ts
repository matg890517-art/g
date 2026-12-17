import type { LevelRun } from "../logic/game";
import { coinAdState } from "../logic/coin-ad";
import { platform, RewardedResult } from "../platform/platform";
import { switches } from "../platform/switches";
import { store } from "./save";

/** A try with fewer shots than this gets no break ad after it (a very short try is not a natural pause). */
export const BREAK_MIN_SHOTS = 5;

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
    if (this.busy || !this.shotsOffered(run)) return null;
    const r = await this.ask(() => platform.adRewarded("extra_shots"));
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

  /** "Watch ad: +25 coins" in the Coins popup. Null: nothing was asked. */
  async coins(): Promise<(RewardedResult & { coins: number }) | null> {
    if (this.busy || !this.on || !coinAdState(store.p, new Date()).ready) return null;
    const r = await this.ask(() => platform.adRewarded("coins"));
    platform.event("ad_reward", { item: "coins", status: r.status });
    return { ...r, coins: r.rewarded ? store.claimCoinAd(new Date()) : 0 };
  }
}

export const ads = new Ads();

/** The line shown when no reward came. */
export function adMiss(r: { shown: boolean }, what: string): string {
  return r.shown ? `The ad was closed early, so no ${what}.` : "No ad right now. Try again later.";
}
