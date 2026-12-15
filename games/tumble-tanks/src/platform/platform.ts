/**
 * DareHop SDK 1.2 hookup (ads included) with a local fallback.
 *
 * - Inside DareHop (or on localhost with /__darehop/sdk.js, debug mode) every call goes to the SDK.
 * - Without the SDK (the playable test link, or file opened elsewhere) saves go to localStorage and
 *   rounds, analytics and Coins purchases are no-ops.
 * - gameplayStart/Stop are de-duplicated, so the game can call them freely.
 *
 * When session 7's shared game shell arrives this file is the only place to swap.
 */


import type { DareHopAdStatus } from "./sdk";

/** How an ad request ended. `shown`: an ad covered the game. */
export interface AdResult {
  shown: boolean;
  status: DareHopAdStatus;
}
/** `rewarded` only when the player watched the ad to the end. */
export interface RewardedResult extends AdResult {
  rewarded: boolean;
}

type Listener<T> = (v: T) => void;

export interface CoinPackage {
  id: string;
  title: string;
  credits: number;
  coins: number;
}

/** Keys are already prefixed with the slug ("tumble-tanks:progress"). */
const LOCAL_PREFIX = "";

class Platform {
  /** "portal" | "preview" | "debug" | "local" (no SDK). */
  env: "portal" | "preview" | "debug" | "local" = "local";
  muted = false;
  signedIn = false;
  caps: string[] = [];
  private sdk: any = null;
  private playing = false;
  private pauseL: Listener<string>[] = [];
  private resumeL: Listener<void>[] = [];
  private muteL: Listener<boolean>[] = [];
  private playerL: Listener<boolean>[] = [];

  /** Real players on DareHop: test switches are ignored. */
  get isLivePortal(): boolean {
    return this.env === "portal";
  }
  /** DareHop Coin balance is used (grant economy.balance.read + signed-in player). */
  get serverCoins(): boolean {
    return !!this.sdk && this.caps.includes("economy.balance.read") && this.signedIn;
  }
  /** Coin packages can be bought (grant economy.exchange + signed-in player). */
  get shopEnabled(): boolean {
    return !!this.sdk && this.caps.includes("economy.exchange") && this.signedIn;
  }

  loading(p: number): void {
    try {
      (window as any).DareHop?.game?.loading(p);
    } catch {
      /* no SDK */
    }
  }

  async init(): Promise<void> {
    const D = (window as any).DareHop;
    if (!D || D.mode === "none") {
      this.env = "local";
      document.addEventListener("visibilitychange", () => (document.hidden ? this.emitPause("hidden") : this.emitResume()));
      return;
    }
    try {
      const info = await D.init();
      this.sdk = D;
      this.env = info.environment;
      this.caps = info.capabilities ?? [];
      this.muted = !!info.settings?.muted;
      this.signedIn = info.player?.status === "signed_in";
      D.on("pause", (d: { reason: string }) => this.emitPause(d?.reason ?? "dialog"));
      D.on("resume", () => this.emitResume());
      D.on("settings", (s: { muted: boolean }) => {
        this.muted = !!s.muted;
        this.muteL.forEach((f) => f(this.muted));
      });
      D.on("player", (p: { status: string; reloadRecommended: boolean }) => {
        this.signedIn = p.status === "signed_in";
        this.playerL.forEach((f) => f(!!p.reloadRecommended));
      });
    } catch (e) {
      console.warn("[tumble-tanks] DareHop init failed, running locally", e);
      this.sdk = null;
      this.env = "local";
    }
  }

  onPause(f: Listener<string>): void {
    this.pauseL.push(f);
  }
  onResume(f: Listener<void>): void {
    this.resumeL.push(f);
  }
  /** Platform mute changes (DareHop's sound button). */
  onMute(f: Listener<boolean>): void {
    this.muteL.push(f);
  }
  /** Sign-in changes; the argument is reloadRecommended. */
  onPlayer(f: Listener<boolean>): void {
    this.playerL.push(f);
  }
  private emitPause(reason: string): void {
    this.pauseL.forEach((f) => f(reason));
  }
  private emitResume(): void {
    this.resumeL.forEach((f) => f());
  }

  gameplayStart(): void {
    if (this.playing) return;
    this.playing = true;
    try {
      this.sdk?.game.gameplayStart();
    } catch {
      /* ignore */
    }
  }
  gameplayStop(): void {
    if (!this.playing) return;
    this.playing = false;
    try {
      this.sdk?.game.gameplayStop();
    } catch {
      /* ignore */
    }
  }

  private openRound: string | null = null;
  /** Starts a DareHop round (one at a time). Ends any open one first. */
  async roundStart(): Promise<void> {
    if (!this.sdk) return;
    try {
      if (this.openRound) await this.roundEnd(0);
      const r = await this.sdk.game.start();
      this.openRound = r.sessionId;
    } catch (e: any) {
      if (e?.code === "session_already_open" && e.details?.sessionId) {
        try {
          await this.sdk.game.end(e.details.sessionId, { score: 0 });
          const r = await this.sdk.game.start();
          this.openRound = r.sessionId;
        } catch {
          this.openRound = null;
        }
      }
    }
  }
  /** Ends the open round with a score. Returns DareHop's note (preview text) if any. */
  async roundEnd(score: number): Promise<string | null> {
    if (!this.sdk || !this.openRound) return null;
    const id = this.openRound;
    this.openRound = null;
    try {
      const r = await this.sdk.game.end(id, { score: Math.max(0, Math.floor(score)) });
      return r?.note ?? null;
    } catch {
      return null;
    }
  }

  event(name: string, data?: Record<string, unknown>): void {
    try {
      this.sdk?.analytics.event(name, data);
    } catch {
      /* ignore */
    }
  }

  // ───────────── ads (SDK 1.2)

  /** DareHop shows ads here: offer "Watch ad" only then. False on older hosts and without the SDK. */
  get adsEnabled(): boolean {
    const a = this.sdk?.ads;
    return !!a && typeof a.rewarded === "function" && a.enabled === true;
  }

  /** A break ad at a natural pause. DareHop decides whether one plays and pauses the game meanwhile. Never throws. */
  async adBreak(placement: string): Promise<AdResult> {
    if (!this.adsEnabled) return { shown: false, status: "disabled" };
    try {
      const r = await this.sdk.ads.break(placement);
      return { shown: r?.shown === true, status: r?.status ?? "error" };
    } catch {
      return { shown: false, status: "error" };
    }
  }

  /** An ad the player chose to watch. Give the reward only when `rewarded` is true. Never throws. */
  async adRewarded(placement: string): Promise<RewardedResult> {
    if (!this.adsEnabled) return { rewarded: false, shown: false, status: "disabled" };
    try {
      const r = await this.sdk.ads.rewarded(placement);
      return { rewarded: r?.rewarded === true, shown: r?.shown === true, status: r?.status ?? "error" };
    } catch {
      return { rewarded: false, shown: false, status: "error" };
    }
  }

  // ───────────── storage

  async get<T>(key: string): Promise<{ value: T | null; revision: number }> {
    if (this.sdk) {
      const r = await this.sdk.storage.get(key);
      return { value: r.value as T | null, revision: r.revision };
    }
    try {
      const raw = localStorage.getItem(LOCAL_PREFIX + key);
      if (!raw) return { value: null, revision: 0 };
      const o = JSON.parse(raw);
      return { value: o.value, revision: o.revision ?? 1 };
    } catch {
      return { value: null, revision: 0 };
    }
  }

  /**
   * Writes with expectedRevision. Throws {code:"save_conflict"} like the SDK on a stale revision.
   * @returns the new revision and (with coinsDelta) DareHop's coin balance.
   */
  async set<T>(key: string, value: T, expectedRevision: number, coinsDelta?: number): Promise<{ revision: number; coins?: number }> {
    if (this.sdk) {
      const opts: Record<string, number> = { expectedRevision };
      if (coinsDelta !== undefined && this.serverCoins) opts.coinsDelta = coinsDelta;
      const r = await this.sdk.storage.set(key, value, opts);
      return { revision: r.revision, coins: r.coins };
    }
    const cur = await this.get(key);
    if (cur.revision !== expectedRevision) {
      const err: any = new Error("save_conflict");
      err.code = "save_conflict";
      err.details = { currentRevision: cur.revision };
      throw err;
    }
    try {
      localStorage.setItem(LOCAL_PREFIX + key, JSON.stringify({ value, revision: expectedRevision + 1 }));
    } catch {
      /* storage full or blocked: play on without saving */
    }
    return { revision: expectedRevision + 1 };
  }

  async remove(key: string): Promise<void> {
    if (this.sdk) {
      try {
        await this.sdk.storage.remove(key);
      } catch {
        /* ignore */
      }
    }
    try {
      localStorage.removeItem(LOCAL_PREFIX + key);
    } catch {
      /* ignore */
    }
  }

  // ───────────── coins

  async getCoins(): Promise<number | null> {
    if (!this.serverCoins) return null;
    try {
      return (await this.sdk.economy.getCoins()).coins;
    } catch {
      return null;
    }
  }
  async getPackages(): Promise<CoinPackage[]> {
    if (!this.shopEnabled) return [];
    try {
      return (await this.sdk.economy.getPackages()).packages ?? [];
    } catch {
      return [];
    }
  }
  /** Buys a package; DareHop shows its own dialog. Returns the new total, or null (cancelled / failed). */
  async buyPackage(id: string): Promise<number | null> {
    if (!this.shopEnabled) return null;
    try {
      const r = await this.sdk.economy.buyPackage(id);
      return r.coinsTotal;
    } catch {
      return null;
    }
  }
}

export const platform = new Platform();
