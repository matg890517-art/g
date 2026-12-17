/// <reference path="./sdk.d.ts" />
/**
 * DareHop SDK 1.3 hookup with a local fallback, so the same build runs inside DareHop,
 * in the SDK's test mode (npm run dev serves the SDK) and on the playable test link (no SDK).
 * After a login DareHop moves the guest save to the account and starts the game again; its Coins then go to the
 * DareHop balance once (takeSavedCoins).
 */
import type { DareHopAdStatus, DareHopCoinPackage, DareHopSDK } from "./sdk.d";

type Listener = () => void;

export interface PlatformInfo {
  environment: "portal" | "preview" | "test" | "local";
  signedIn: boolean;
  /** DareHop keeps the Coins (signed in + grants); otherwise Coins live in our save. */
  platformCoins: boolean;
  canBuy: boolean;
}

/** How an ad request ended. `shown`: an ad covered the game. */
export interface AdResult { shown: boolean; status: DareHopAdStatus }
/** `rewarded` only when the player watched the ad to the end. */
export interface RewardedResult extends AdResult { rewarded: boolean }

const SAVE_KEY = "puffling-pop:progress";
const LOCAL_KEY = "puffling-pop:progress";
/** How long a login waits for the last save. */
const LOGIN_SAVE_MS = 3000;

/** What the save must have for the Coins: guests' own Coins, and the id of the write that stored it. */
interface Saved { coins?: number; wid?: string }

class Platform {
  sdk: DareHopSDK | null = null;
  info: PlatformInfo = { environment: "local", signedIn: false, platformCoins: false, canBuy: false };
  muted = false;
  /** DareHop asked the game to pause and has not let it go on yet. */
  paused = false;
  /**
   * Called when another tab or device saved in between, before ours is written over it: the stored save, and the last
   * one this page read or wrote (null: none).
   */
  onConflict: (stored: unknown, known: unknown) => void = () => undefined;
  private revision = 0;
  /** Coins earned minus spent since the last save that reached DareHop. */
  private pendingCoins = 0;
  private serverCoins = 0;
  private saving: Promise<void> = Promise.resolve();
  private queued = 0; // saves waiting or on their way
  private unsaved: { value: unknown } | null = null; // failed, or waiting for the end of a login
  private known: unknown = null;
  private unsure: { wid: string; delta: number; json: string }[] = []; // writes without an answer: they may have arrived
  /** Coins from the save (earned as a guest) inside pendingCoins. */
  private guestCoins = 0;
  private guestCoinsOpen = true; // until it is known that the stored save holds no guest Coins any more
  private loggingIn = false;
  private locked = false; // saves wait: after a login this page must not write the guest save again
  private playing = false;
  private sessionId: string | null = null;
  private onPause: Listener[] = [];
  private onResume: Listener[] = [];
  private onMute: ((m: boolean) => void)[] = [];
  private onPlayer: Listener[] = [];

  loading(p: number): void {
    try { this.sdk?.game.loading(p); } catch { /* ignore */ }
  }

  async init(): Promise<void> {
    const w = window as unknown as { DareHop?: DareHopSDK };
    if (w.DareHop && w.DareHop.mode !== "none") this.sdk = w.DareHop;
    this.loading(0.1);
    if (!this.sdk) return;
    try {
      // before init, so a pause during the start is not missed
      this.sdk.on("pause", () => { this.paused = true; this.onPause.forEach((f) => f()); });
      this.sdk.on("resume", () => { this.paused = false; this.onResume.forEach((f) => f()); });
      const init = await this.sdk.init();
      const caps = init.capabilities;
      const signedIn = init.player.status === "signed_in";
      this.info = {
        environment: init.environment,
        signedIn,
        platformCoins: signedIn && caps.includes("economy.balance.read"),
        canBuy: signedIn && caps.includes("economy.exchange") && caps.includes("economy.balance.read"),
      };
      this.muted = init.settings.muted;
      this.sdk.on("settings", (s) => { this.muted = s.muted; this.onMute.forEach((f) => f(s.muted)); });
      this.sdk.on("player", (p) => { if (p.reloadRecommended && !this.loggingIn) this.onPlayer.forEach((f) => f()); });
      if (this.info.platformCoins) {
        try { this.serverCoins = (await this.sdk.economy.getCoins()).coins; } catch { this.info.platformCoins = false; }
      }
    } catch (e) {
      console.warn("[puffling] DareHop init failed, running locally", e);
      this.sdk = null;
      this.paused = false;
    }
  }

  on(ev: "pause" | "resume" | "player", f: Listener): void {
    (ev === "pause" ? this.onPause : ev === "resume" ? this.onResume : this.onPlayer).push(f);
  }
  onMuteChange(f: (m: boolean) => void): void { this.onMute.push(f); }

  // ---- saves -------------------------------------------------------------
  async load<T>(): Promise<T | null> {
    if (this.sdk) {
      try {
        const s = await this.sdk.storage.get<T>(SAVE_KEY);
        this.revision = s.revision;
        this.known = structuredClone(s.value);
        this.guestCoinsOpen = ((s.value as Saved | null)?.coins ?? 0) > 0;
        return s.value;
      } catch (e) { console.warn("[puffling] load failed", e); }
    }
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch { return null; }
  }

  /** Saves the whole progress object, carrying the Coins change since the last save. */
  save(value: unknown): Promise<void> {
    if (this.locked) { this.unsaved = { value }; return Promise.resolve(); }
    this.queued++;
    this.saving = this.saving.then(() => this.doSave(value))
      .then(() => { this.unsaved = null; }, (e) => { this.unsaved = { value }; console.warn("[puffling] save failed", e); })
      .then(() => { this.queued--; });
    return this.saving;
  }

  // ---- login (SDK 1.3) -----------------------------------------------------
  /** A guest on a DareHop that can log players in from the game. */
  get canLogin(): boolean { return !!this.sdk && !this.info.signedIn && typeof this.sdk.player?.login === "function"; }
  /** From the tap on Log in until it was cancelled or failed; stays true after a login (DareHop starts the game again). */
  get loginOpen(): boolean { return this.loggingIn; }

  /** Saves, then opens DareHop's login window. Null = logged in, "" = the player closed it, else a message. Never throws. */
  async login(): Promise<string | null> {
    if (!this.canLogin || this.loggingIn) return "";
    this.loggingIn = true;
    if (this.unsaved) void this.save(this.unsaved.value);
    const until = Date.now() + LOGIN_SAVE_MS;
    while (this.queued > 0 && Date.now() < until) await Promise.race([this.saving, new Promise((r) => setTimeout(r, 50))]);
    if (this.queued > 0 || this.unsaved) {
      this.loggingIn = false;
      return "Your game couldn't be saved, so you weren't logged in. Please try again.";
    }
    this.locked = true;
    try {
      await this.sdk!.player.login();
      return null;
    } catch (e) {
      this.locked = this.loggingIn = false;
      const waiting = this.unsaved as { value: unknown } | null; // set by save() meanwhile
      if (waiting) void this.save(waiting.value);
      return (e as { code?: string }).code === "cancelled" ? "" : "Login didn't work. Please try again.";
    }
  }

  private async doSave(value: unknown): Promise<void> {
    if (!this.sdk) {
      try { localStorage.setItem(LOCAL_KEY, JSON.stringify(value)); } catch { /* full or blocked */ }
      return;
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const delta = this.info.platformCoins ? this.pendingCoins : 0;
      const wid = Math.random().toString(36).slice(2, 10);
      const json = JSON.stringify({ ...(value as object), wid });
      try {
        this.unsure.push({ wid, delta, json });
        const r = await this.sdk.storage.set(SAVE_KEY, JSON.parse(json), delta ? { expectedRevision: this.revision, coinsDelta: delta } : { expectedRevision: this.revision });
        this.revision = r.revision;
        this.arrived({ delta, json });
        if (delta) {
          if (typeof r.coins === "number") this.serverCoins = r.coins;
        }
        return;
      } catch (e) {
        const err = e as { code?: string };
        if (err.code === "save_conflict") {
          const stored = await this.sdk.storage.get<Saved>(SAVE_KEY);
          this.revision = stored.revision;
          const ours = this.unsure.find((u) => u.wid === stored.value?.wid);
          if (ours) {
            // An earlier write arrived without an answer: its Coins are counted, only newer changes still have to go out.
            if (this.info.platformCoins) {
              try { this.serverCoins = (await this.sdk.economy.getCoins()).coins; } catch { this.serverCoins = Math.max(0, this.serverCoins + ours.delta); }
            }
            this.arrived(ours);
            if (ours.wid === wid) return;
            continue;
          }
          // Another tab or device saved; ours is the newer state of this game, so write over it.
          this.unsure = [];
          if (this.info.platformCoins) {
            // Guest Coins move only while the stored save still holds them: another tab may have moved them first.
            if (this.guestCoinsOpen) this.takeSavedCoins(stored.value?.coins ?? 0);
            this.guestCoinsOpen = this.guestCoins > 0;
            try { this.serverCoins = (await this.sdk.economy.getCoins()).coins; } catch { /* keep */ }
          }
          this.onConflict(stored.value, this.known);
          this.known = structuredClone(stored.value);
          continue;
        }
        throw e;
      }
    }
  }

  /** A write is in DareHop's storage: its Coin change is counted there. */
  private arrived(w: { delta: number; json: string }): void {
    this.unsure = [];
    this.pendingCoins -= w.delta;
    this.known = JSON.parse(w.json);
    if (this.info.platformCoins) { this.guestCoins = 0; this.guestCoinsOpen = false; }
  }

  /**
   * The save's own Coins are always Coins earned without DareHop's balance (it is never copied into the save). They move
   * to the balance with the write that empties them; the caller sets them to 0. `stored`: the Coins in the save that
   * write replaces.
   */
  takeSavedCoins(stored: number): void {
    this.pendingCoins += stored - this.guestCoins;
    this.guestCoins = stored;
  }

  // ---- coins (DareHop side) ---------------------------------------------
  /** Balance to show when DareHop keeps the Coins. */
  get platformBalance(): number {
    return Math.max(0, this.serverCoins + this.pendingCoins);
  }
  addCoins(n: number): void {
    this.pendingCoins += n;
  }

  async packages(): Promise<DareHopCoinPackage[]> {
    if (!this.sdk || !this.info.canBuy) return [];
    try { return (await this.sdk.economy.getPackages()).packages; } catch { return []; }
  }

  /** Returns the new total, or null if the player cancelled or it failed. */
  async buy(id: string): Promise<number | null> {
    if (!this.sdk) return null;
    try {
      const r = await this.sdk.economy.buyPackage(id);
      this.serverCoins = r.coinsTotal; // DareHop's balance; our unsent change is added on top
      return this.platformBalance;
    } catch (e) {
      console.warn("[puffling] purchase", (e as { code?: string }).code);
      return null;
    }
  }

  // ---- rounds --------------------------------------------------------------
  async roundStart(): Promise<void> {
    if (!this.sdk) return;
    try {
      if (this.sessionId) await this.roundEnd(null);
      this.sessionId = (await this.sdk.game.start()).sessionId;
    } catch (e) {
      const err = e as { code?: string; details?: { sessionId?: string } };
      if (err.code === "session_already_open" && err.details?.sessionId) {
        try { await this.sdk.game.end(err.details.sessionId); this.sessionId = (await this.sdk.game.start()).sessionId; } catch { /* give up */ }
      }
    }
  }

  async roundEnd(score: number | null): Promise<void> {
    const id = this.sessionId;
    this.sessionId = null;
    if (!this.sdk || !id) return;
    try { await this.sdk.game.end(id, score === null ? {} : { score: Math.max(0, Math.floor(score)) }); } catch { /* ignore */ }
  }

  /** Sent once per change; no start while DareHop has paused the game. */
  gameplayStart(): void { if (this.playing || this.paused) return; this.playing = true; try { this.sdk?.game.gameplayStart(); } catch { /* ignore */ } }
  gameplayStop(): void { if (!this.playing) return; this.playing = false; try { this.sdk?.game.gameplayStop(); } catch { /* ignore */ } }

  // ---- ads (SDK 1.2) -------------------------------------------------------
  /** DareHop shows ads here: offer "Watch ad" only then. False on older hosts and without the SDK. */
  get adsEnabled(): boolean {
    const a = this.sdk?.ads;
    return !!a && typeof a.break === "function" && typeof a.rewarded === "function" && a.enabled === true;
  }

  /** A break ad at a natural pause; DareHop decides whether one plays. Never throws. */
  async adBreak(placement: string): Promise<AdResult> {
    if (!this.adsEnabled) return { shown: false, status: "disabled" };
    try {
      const r = await this.sdk!.ads!.break(placement);
      return { shown: r?.shown === true, status: r?.status ?? "error" };
    } catch { return { shown: false, status: "error" }; }
  }

  /** An ad the player chose to watch. Give the reward only when `rewarded` is true. Never throws. */
  async adRewarded(placement: string): Promise<RewardedResult> {
    if (!this.adsEnabled) return { rewarded: false, shown: false, status: "disabled" };
    try {
      const r = await this.sdk!.ads!.rewarded(placement);
      return { rewarded: r?.rewarded === true, shown: r?.shown === true, status: r?.status ?? "error" };
    } catch { return { rewarded: false, shown: false, status: "error" }; }
  }

  event(name: string, data?: Record<string, unknown>): void {
    try { void this.sdk?.analytics.event(name, data)?.catch(() => undefined); } catch { /* ignore */ }
  }
}

export const platform = new Platform();
