/**
 * DareHop SDK 1.3 wrapper with a local fallback, so the same build runs on DareHop, on localhost
 * (SDK test mode) and as a plain playable test link without the SDK.
 */
/// <reference path="./darehop-sdk.d.ts" />
import type { DareHopAdStatus, DareHopCoinPackage, DareHopInit, DareHopSDK } from "./darehop-sdk";

export type Env = "portal" | "preview" | "test" | "local";

type Handler = () => void;

/** How an ad request ended. `shown`: an ad covered the game. */
export interface AdResult {
  shown: boolean;
  status: DareHopAdStatus;
}
/** `rewarded` only when the player watched the ad to the end. */
export interface RewardedResult extends AdResult {
  rewarded: boolean;
}

export class Platform {
  env: Env = "local";
  muted = false;
  /** How the game was started. A login elsewhere counts from the next start: saves and Coins stay where they are until then. */
  signedIn = false;
  caps: string[] = [];
  private sdk: DareHopSDK | null = null;
  private pauseFns: Handler[] = [];
  private resumeFns: Handler[] = [];
  private muteFns: ((m: boolean) => void)[] = [];
  private playerFns: ((reload: boolean) => void)[] = [];
  private playing = false;
  private hostPaused = false;
  private tabHidden = false;
  /** The player logged in outside the game (DareHop's player event): no Log in button any more. */
  private loggedInOutside = false;
  private loggingIn = false;

  constructor(private gameKey: string) {}

  /** True when real players run the game on DareHop: test switches are off then. */
  get isLive() {
    return this.env === "portal";
  }

  loading(p: number) {
    try {
      this.sdk?.game.loading(p);
    } catch {
      /* ignore */
    }
  }

  async init(): Promise<void> {
    const w = window as unknown as { DareHop?: DareHopSDK };
    const sdk = w.DareHop;
    if (sdk && sdk.mode !== "none") {
      try {
        // Before init: a pause that comes while the game loads must hold too.
        sdk.on("pause", () => {
          this.hostPaused = true;
          this.firePause();
        });
        sdk.on("resume", () => {
          this.hostPaused = false;
          if (!this.tabHidden) this.resumeFns.forEach((f) => f());
        });
        sdk.on("settings", (s) => {
          this.muted = !!s.muted;
          this.muteFns.forEach((f) => f(this.muted));
        });
        sdk.on("player", (p) => {
          this.loggedInOutside = p.status === "signed_in";
          this.playerFns.forEach((f) => f(!!p.reloadRecommended));
        });
        const info: DareHopInit = await sdk.init();
        this.sdk = sdk;
        this.env = info.environment;
        this.muted = !!info.settings?.muted;
        this.signedIn = info.player?.status === "signed_in";
        this.caps = info.capabilities ?? [];
      } catch (e) {
        console.warn("DareHop init failed, running locally", e);
        this.sdk = null;
        this.env = "local";
      }
    }
    // Hidden tab pauses everywhere (also outside DareHop).
    this.tabHidden = document.hidden;
    document.addEventListener("visibilitychange", () => {
      this.tabHidden = document.hidden;
      if (document.hidden) this.firePause();
      else if (!this.hostPaused) this.resumeFns.forEach((f) => f());
    });
  }

  private firePause() {
    this.pauseFns.forEach((f) => f());
  }

  get paused() {
    return this.hostPaused || this.tabHidden;
  }

  onPause(f: Handler) {
    this.pauseFns.push(f);
  }
  onResume(f: Handler) {
    this.resumeFns.push(f);
  }
  onMute(f: (m: boolean) => void) {
    this.muteFns.push(f);
  }
  onPlayer(f: (reload: boolean) => void) {
    this.playerFns.push(f);
  }

  get isPlaying() {
    return this.playing;
  }

  gameplayStart() {
    if (this.playing) return;
    this.playing = true;
    try {
      this.sdk?.game.gameplayStart();
    } catch {
      /* ignore */
    }
  }

  gameplayStop() {
    if (!this.playing) return;
    this.playing = false;
    try {
      this.sdk?.game.gameplayStop();
    } catch {
      /* ignore */
    }
  }

  private openRound: string | null = null;
  /** Round calls run one after the other, so an end never overtakes the start it belongs to. */
  private rounds: Promise<unknown> = Promise.resolve();

  private inTurn<T>(f: () => Promise<T>): Promise<T> {
    const p = this.rounds.then(f);
    this.rounds = p.catch(() => {});
    return p;
  }

  /** Starts a round (one at a time; an open one is ended first). */
  roundStart(): Promise<void> {
    return this.inTurn(() => this.startRound());
  }

  /** Ends the open round. Returns the note to show (preview builds), or null. */
  roundEnd(score: number | null): Promise<string | null> {
    return this.inTurn(() => this.endRound(score));
  }

  private async startRound(): Promise<void> {
    if (!this.sdk) return;
    if (this.openRound) await this.endRound(null);
    try {
      const r = await this.sdk.game.start();
      this.openRound = r.sessionId;
    } catch (e: unknown) {
      const err = e as { code?: string; details?: { sessionId?: string } };
      if (err.code === "session_already_open" && err.details?.sessionId) {
        try {
          await this.sdk.game.end(err.details.sessionId, {});
          const r = await this.sdk.game.start();
          this.openRound = r.sessionId;
        } catch {
          this.openRound = null;
        }
      }
    }
  }

  private async endRound(score: number | null): Promise<string | null> {
    if (!this.sdk || !this.openRound) return null;
    const id = this.openRound;
    this.openRound = null;
    try {
      const r = await this.sdk.game.end(id, score === null ? {} : { score: Math.max(0, Math.floor(score)) });
      return r.note;
    } catch {
      return null;
    }
  }

  // ---------------- Storage ----------------

  async storageGet<T>(key: string): Promise<{ value: T | null; revision: number }> {
    if (this.sdk) {
      const r = await this.sdk.storage.get<T>(key);
      return { value: r.value, revision: r.revision };
    }
    try {
      const raw = localStorage.getItem(this.gameKey + ":" + key);
      if (!raw) return { value: null, revision: 0 };
      const o = JSON.parse(raw);
      return { value: o.value as T, revision: o.revision | 0 };
    } catch {
      return { value: null, revision: 0 };
    }
  }

  /** Throws an error with code "save_conflict" when the revision does not match. */
  async storageSet(key: string, value: unknown, expectedRevision: number, coinsDelta?: number): Promise<{ revision: number; coins?: number }> {
    if (this.sdk) {
      const opts: { expectedRevision: number; coinsDelta?: number } = { expectedRevision };
      if (coinsDelta && this.coinsOnDareHop) opts.coinsDelta = coinsDelta;
      const r = await this.sdk.storage.set(key, value, opts);
      return { revision: r.revision, coins: r.coins };
    }
    const k = this.gameKey + ":" + key; // slug-prefixed: games share one origin on the test site
    let cur = 0;
    try {
      cur = JSON.parse(localStorage.getItem(k) || "{}").revision | 0;
    } catch {
      cur = 0;
    }
    if (cur !== expectedRevision) {
      const e = new Error("save_conflict") as Error & { code: string };
      e.code = "save_conflict";
      throw e;
    }
    try {
      localStorage.setItem(k, JSON.stringify({ value, revision: cur + 1 }));
    } catch {
      /* storage full or blocked: keep playing */
    }
    return { revision: cur + 1 };
  }

  // ---------------- Login (SDK 1.3) ----------------

  /** A guest on a DareHop that can log players in from the game. */
  get canLogin(): boolean {
    return !!this.sdk && !this.signedIn && !this.loggedInOutside && typeof this.sdk.player?.login === "function";
  }

  /** DareHop's login window is open, or the login worked and DareHop is about to start the game again. */
  get loginOpen(): boolean {
    return this.loggingIn;
  }

  /** Opens DareHop's login window. After "done" DareHop starts the game again, signed in. Never throws. */
  async login(): Promise<"done" | "cancelled" | "error"> {
    if (!this.canLogin || this.loggingIn) return "cancelled";
    this.loggingIn = true;
    try {
      await this.sdk!.player.login();
      return "done";
    } catch (e: unknown) {
      this.loggingIn = false;
      return (e as { code?: string })?.code === "cancelled" ? "cancelled" : "error";
    }
  }

  // ---------------- Coins ----------------

  /** Coins live on DareHop (signed in + grant). Otherwise the game keeps them in its save. */
  get coinsOnDareHop() {
    return !!this.sdk && this.signedIn && this.caps.includes("economy.balance.read");
  }

  get canBuyCoins() {
    return !!this.sdk && this.signedIn && this.caps.includes("economy.exchange") && this.caps.includes("economy.balance.read");
  }

  async getCoins(): Promise<number | null> {
    if (!this.coinsOnDareHop) return null;
    try {
      return (await this.sdk!.economy.getCoins()).coins;
    } catch {
      return null;
    }
  }

  async getPackages(): Promise<DareHopCoinPackage[]> {
    if (!this.canBuyCoins) return [];
    try {
      return (await this.sdk!.economy.getPackages()).packages;
    } catch {
      return [];
    }
  }

  /** Returns the new DareHop balance, or null if cancelled / failed (with the error code). */
  async buyPackage(id: string): Promise<{ coinsTotal: number } | { error: string }> {
    try {
      const r = await this.sdk!.economy.buyPackage(id);
      return { coinsTotal: r.coinsTotal };
    } catch (e: unknown) {
      return { error: (e as { code?: string }).code ?? "error" };
    }
  }

  // ---------------- Ads (SDK 1.2) ----------------

  /** DareHop shows ads here: offer "Watch an ad" only then. False on older hosts and without the SDK. */
  get adsEnabled(): boolean {
    const a = this.sdk?.ads;
    return !!a && typeof a.rewarded === "function" && a.enabled === true;
  }

  /** A break ad at a natural pause. DareHop decides whether one plays and pauses the game meanwhile. Never throws. */
  async adBreak(placement: string): Promise<AdResult> {
    if (!this.adsEnabled) return { shown: false, status: "disabled" };
    try {
      const r = await this.sdk!.ads!.break(placement);
      return { shown: r?.shown === true, status: r?.status ?? "error" };
    } catch {
      return { shown: false, status: "error" };
    }
  }

  /** An ad the player chose to watch. Give the reward only when `rewarded` is true. Never throws. */
  async adRewarded(placement: string): Promise<RewardedResult> {
    if (!this.adsEnabled) return { rewarded: false, shown: false, status: "disabled" };
    try {
      const r = await this.sdk!.ads!.rewarded(placement);
      return { rewarded: r?.rewarded === true, shown: r?.shown === true, status: r?.status ?? "error" };
    } catch {
      return { rewarded: false, shown: false, status: "error" };
    }
  }

  event(name: string, data?: Record<string, unknown>) {
    try {
      void this.sdk?.analytics.event(name, data)?.catch?.(() => {});
    } catch {
      /* ignore */
    }
  }
}
