/// <reference path="./sdk.d.ts" />
/**
 * DareHop SDK 1.0 hookup with a local fallback, so the same build runs inside DareHop,
 * in local debug mode (npm run dev serves the debug SDK) and on the playable test link (no SDK).
 */
import type { DareHopCoinPackage, DareHopSDK } from "./sdk.d";

type Listener = () => void;

export interface PlatformInfo {
  environment: "portal" | "preview" | "debug" | "local";
  signedIn: boolean;
  /** DareHop keeps the Coins (signed in + grants); otherwise Coins live in our save. */
  platformCoins: boolean;
  canBuy: boolean;
}

const SAVE_KEY = "puffling-pop:progress";
const LOCAL_KEY = "puffling-pop:progress";

class Platform {
  sdk: DareHopSDK | null = null;
  info: PlatformInfo = { environment: "local", signedIn: false, platformCoins: false, canBuy: false };
  muted = false;
  private revision = 0;
  /** Coins earned minus spent since the last save that reached DareHop. */
  private pendingCoins = 0;
  private serverCoins = 0;
  private saving: Promise<void> = Promise.resolve();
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
      this.sdk.on("pause", () => this.onPause.forEach((f) => f()));
      this.sdk.on("resume", () => this.onResume.forEach((f) => f()));
      this.sdk.on("settings", (s) => { this.muted = s.muted; this.onMute.forEach((f) => f(s.muted)); });
      this.sdk.on("player", (p) => { if (p.reloadRecommended) this.onPlayer.forEach((f) => f()); });
      if (this.info.platformCoins) {
        try { this.serverCoins = (await this.sdk.economy.getCoins()).coins; } catch { this.info.platformCoins = false; }
      }
    } catch (e) {
      console.warn("[puffling] DareHop init failed, running locally", e);
      this.sdk = null;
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
    this.saving = this.saving.then(() => this.doSave(value)).catch((e) => console.warn("[puffling] save failed", e));
    return this.saving;
  }

  private async doSave(value: unknown): Promise<void> {
    if (!this.sdk) {
      try { localStorage.setItem(LOCAL_KEY, JSON.stringify(value)); } catch { /* full or blocked */ }
      return;
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const delta = this.info.platformCoins ? this.pendingCoins : 0;
      try {
        const r = await this.sdk.storage.set(SAVE_KEY, value, delta ? { expectedRevision: this.revision, coinsDelta: delta } : { expectedRevision: this.revision });
        this.revision = r.revision;
        if (delta) {
          this.pendingCoins -= delta;
          if (typeof r.coins === "number") this.serverCoins = r.coins;
        }
        return;
      } catch (e) {
        const err = e as { code?: string; details?: { currentRevision?: number } };
        if (err.code === "save_conflict") {
          // Another tab or device saved; ours is the newer state of this game, so write over it.
          this.revision = err.details?.currentRevision ?? (await this.sdk.storage.get(SAVE_KEY)).revision;
          continue;
        }
        throw e;
      }
    }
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

  gameplayStart(): void { try { this.sdk?.game.gameplayStart(); } catch { /* ignore */ } }
  gameplayStop(): void { try { this.sdk?.game.gameplayStop(); } catch { /* ignore */ } }

  event(name: string, data?: Record<string, unknown>): void {
    try { void this.sdk?.analytics.event(name, data)?.catch(() => undefined); } catch { /* ignore */ }
  }
}

export const platform = new Platform();
