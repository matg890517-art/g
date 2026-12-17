/**
 * DareHop SDK 1.3 hookup (ads and login included) with a local fallback.
 *
 * - Inside DareHop (or on localhost with /__darehop/sdk.js, test mode) every call goes to the SDK.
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
  /** "portal" | "preview" | "test" | "local" (no SDK). */
  env: "portal" | "preview" | "test" | "local" = "local";
  muted = false;
  /** How the game was started. A login elsewhere counts from the next start: saves and Coins stay where they are until then. */
  signedIn = false;
  /** Paused by DareHop, or the tab is hidden. */
  paused = false;
  caps: string[] = [];
  private sdk: any = null;
  private playing = false;
  private hostPaused = false;
  /** The player logged in outside the game (DareHop's player event): no Log in button any more. */
  private loggedInOutside = false;
  private loggingIn = false;
  private pauseL: Listener<void>[] = [];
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
    document.addEventListener("visibilitychange", () => this.syncPause());
    this.syncPause();
    const D = (window as any).DareHop;
    if (!D || D.mode === "none") return;
    try {
      // Before init: a pause that comes while the game loads must hold too.
      const host = (paused: boolean) => () => {
        this.hostPaused = paused;
        this.syncPause();
      };
      D.on("pause", host(true));
      D.on("resume", host(false));
      D.on("settings", (s: { muted: boolean }) => {
        this.muted = !!s.muted;
        this.muteL.forEach((f) => f(this.muted));
      });
      D.on("player", (p: { status: string; reloadRecommended: boolean }) => {
        this.loggedInOutside = p.status === "signed_in";
        this.playerL.forEach((f) => f(!!p.reloadRecommended));
      });
      const info = await D.init();
      this.sdk = D;
      this.env = info.environment;
      this.caps = info.capabilities ?? [];
      this.muted = !!info.settings?.muted;
      this.signedIn = info.player?.status === "signed_in";
    } catch (e) {
      console.warn("[tumble-tanks] DareHop init failed, running locally", e);
      this.sdk = null;
      this.env = "local";
    }
  }

  /** Paused while DareHop says so or the tab is hidden; listeners hear only changes. */
  private syncPause(): void {
    const p = this.hostPaused || document.hidden;
    if (p === this.paused) return;
    this.paused = p;
    (p ? this.pauseL : this.resumeL).forEach((f) => f());
  }

  onPause(f: Listener<void>): void {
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

  /** Gameplay as DareHop was told. */
  get isPlaying(): boolean {
    return this.playing;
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
  /** Round calls run one after the other, so an end never overtakes the start it belongs to. */
  private rounds: Promise<unknown> = Promise.resolve();
  private inTurn<T>(f: () => Promise<T>): Promise<T> {
    const p = this.rounds.then(f);
    this.rounds = p.catch(() => undefined);
    return p;
  }
  /** Starts a DareHop round (one at a time). Ends any open one first. */
  roundStart(): Promise<void> {
    return this.inTurn(() => this.startRound());
  }
  /** Ends the open round, if any, with a score. Returns DareHop's note (preview text) if any. */
  roundEnd(score: number): Promise<string | null> {
    return this.inTurn(() => this.endRound(score));
  }
  private async startRound(): Promise<void> {
    if (!this.sdk) return;
    try {
      if (this.openRound) await this.endRound(0);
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
  private async endRound(score: number): Promise<string | null> {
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

  // ───────────── login (SDK 1.3)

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
      await this.sdk.player.login();
      return "done";
    } catch (e: any) {
      this.loggingIn = false;
      return e?.code === "cancelled" ? "cancelled" : "error";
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
