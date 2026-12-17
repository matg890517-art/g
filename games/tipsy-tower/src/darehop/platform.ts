/*
 * platform.ts — one object between the game and DareHop.
 *
 * - Picks the real SDK (inside DareHop, or test mode on localhost) or the local fallback.
 * - init() never throws: if the real SDK fails, the game keeps running on the local fallback.
 * - Pause and mute: one state built from DareHop's pause/resume/settings, the browser tab being
 *   hidden, and the game's own pause button / sound toggle. Engines subscribe with onState().
 * - gameplayStart/Stop are sent only when the state really changes, and never while paused.
 * - Rounds: roundStart()/roundEnd() keep exactly one round open and swallow round errors
 *   (a lost round must never break play).
 * - Ads (SDK 1.2): adBreak()/adRewarded() ask DareHop, which plays the ad over the game and sends
 *   pause/resume around it (handled like any host pause). They never throw, and answer "no ad" on hosts
 *   or SDK files without ads and in the local fallback.
 * - Login (SDK 1.3): canLogin says whether a guest can log in from the game; SaveStore.login() does it.
 */
import type { DareHopAdStatus, DareHopInit } from "./sdk-types";
import { LocalSdk, type SdkLike } from "./local-sdk";

export type Environment = "portal" | "preview" | "test" | "local";

export interface PlayState {
  /** Gameplay must be frozen (any pause reason active). */
  paused: boolean;
  /** Every sound must be silent (DareHop mute, or the game's own sound off, or paused). */
  silent: boolean;
  /** DareHop's mute button. */
  hostMuted: boolean;
  /** The game's own sound toggle. */
  soundOn: boolean;
  /** Active pause reasons: "host" (DareHop asked), "hidden" (tab hidden), "menu" (game's own pause). */
  reasons: string[];
}

/** How an ad request ended. `shown`: an ad covered the game. */
export interface AdResult { shown: boolean; status: DareHopAdStatus }
/** A rewarded ad: `rewarded` only when the player watched it to the end. */
export interface RewardedResult extends AdResult { rewarded: boolean }

export interface PlatformOptions {
  /** Short id used for local saves, e.g. "bloxorz". */
  gameId: string;
  /** Force an SDK (tests). Default: window.DareHop if usable, else LocalSdk. */
  sdk?: SdkLike;
  /** Listen to document visibility (default true in browsers). */
  watchVisibility?: boolean;
}

export class Platform {
  readonly sdk: SdkLike;
  info!: DareHopInit;
  /** "local" when running on the fallback. */
  environment: Environment = "local";
  private reasons = new Set<string>();
  private hostMuted = false;
  private soundOn = true;
  private stateFns = new Set<(s: PlayState) => void>();
  private playerFns = new Set<(d: { status: string; reloadRecommended: boolean }) => void>();
  private wantPlay = false;
  private sentPlay = false;
  private roundId: string | null = null;
  private roundBusy: Promise<unknown> = Promise.resolve();

  private constructor(private opts: PlatformOptions, sdk: SdkLike) {
    this.sdk = sdk;
  }

  /** Creates the platform and runs DareHop.init (or the fallback). Never throws. */
  static async create(opts: PlatformOptions): Promise<Platform> {
    const g = typeof window !== "undefined" ? (window.DareHop as unknown as SdkLike | undefined) : undefined;
    let sdk: SdkLike = opts.sdk ?? (g && g.mode !== "none" ? g : new LocalSdk(opts.gameId));
    let p = new Platform(opts, sdk);
    p.wire(); // before init: a pause that comes while the game loads must hold
    try {
      p.info = await sdk.init();
    } catch (e) {
      console.warn("[shell] DareHop.init failed, running on the local fallback", e);
      sdk = new LocalSdk(opts.gameId);
      p = new Platform(opts, sdk);
      p.wire();
      p.info = await sdk.init();
    }
    p.environment = sdk.mode === "local" ? "local" : p.info.environment;
    p.hostMuted = !!p.info.settings?.muted;
    p.watchTab();
    return p;
  }

  private wire() {
    this.sdk.on("pause", () => this.setReason("host", true));
    this.sdk.on("resume", () => this.setReason("host", false));
    this.sdk.on("settings", (s: { muted: boolean }) => { this.hostMuted = !!s.muted; this.emit(); });
    this.sdk.on("player", (d: { status: string; reloadRecommended: boolean }) => this.playerFns.forEach((f) => f(d)));
  }
  private watchTab() {
    if (this.opts.watchVisibility === false || typeof document === "undefined") return;
    const look = () => this.setReason("hidden", document.hidden);
    document.addEventListener("visibilitychange", look);
    look();
  }

  // ---------- info ----------
  get isPortal() { return this.environment === "portal"; }
  get signedIn() { return this.info.player.status === "signed_in"; }
  has(cap: string) { return (this.info.capabilities as string[]).includes(cap); }
  /** DareHop Coins can be used: grant + signed-in player. Otherwise Coins live in the save. */
  get coinsEnabled() { return this.has("economy.balance.read") && this.signedIn; }
  /** A guest, on a DareHop that can log players in from the game. */
  get canLogin() { return !this.signedIn && this.has("storage.write") && typeof this.sdk.player?.login === "function"; }
  get canBuyCoins() { return this.coinsEnabled && this.has("economy.exchange"); }

  // ---------- loading ----------
  loading(p: number) { try { this.sdk.game.loading(Math.max(0, Math.min(1, p))); } catch { /* fire and forget */ } }

  // ---------- pause / mute ----------
  /** The game's own pause (pause button, menu over gameplay). */
  setMenuPause(on: boolean) { this.setReason("menu", on); }
  /** The game's own sound toggle. DareHop's mute still wins. */
  setSoundOn(on: boolean) { this.soundOn = on; this.emit(); }
  get state(): PlayState {
    const paused = this.reasons.size > 0;
    return { paused, silent: paused || this.hostMuted || !this.soundOn, hostMuted: this.hostMuted, soundOn: this.soundOn, reasons: [...this.reasons] };
  }
  /** DareHop or the hidden tab paused the game (not the game's own menu): no taps or keys count. */
  get hostPaused() { return this.reasons.has("host") || this.reasons.has("hidden"); }
  /** Subscribe to pause/mute changes; called once right away. Returns an unsubscribe function. */
  onState(fn: (s: PlayState) => void) { this.stateFns.add(fn); fn(this.state); return () => this.stateFns.delete(fn); }
  /** Sign-in changes: offer a reload when reloadRecommended. */
  onPlayer(fn: (d: { status: string; reloadRecommended: boolean }) => void) { this.playerFns.add(fn); return () => this.playerFns.delete(fn); }
  private setReason(r: string, on: boolean) {
    const had = this.reasons.has(r);
    if (on === had) return;
    if (on) this.reasons.add(r); else this.reasons.delete(r);
    this.emit();
  }
  private emit() { const s = this.state; this.syncPlay(); this.stateFns.forEach((f) => f(s)); }

  // ---------- gameplay markers ----------
  /** Call when active play begins (level running) and ends (level end, game over, back to menu). */
  setPlaying(on: boolean) { this.wantPlay = on; this.syncPlay(); }
  private syncPlay() {
    const should = this.wantPlay && this.reasons.size === 0;
    if (should === this.sentPlay) return;
    this.sentPlay = should;
    try { if (should) this.sdk.game.gameplayStart(); else this.sdk.game.gameplayStop(); } catch { /* fire and forget */ }
  }

  // ---------- rounds ----------
  /** Opens a round (closing an open one first, with no score). */
  roundStart(): Promise<void> {
    this.roundBusy = this.roundBusy.then(async () => {
      if (this.roundId) await this.endOpen(null);
      try { this.roundId = (await this.sdk.game.start()).sessionId; }
      catch (e: any) {
        if (e?.code === "session_already_open" && e.details?.sessionId) {
          this.roundId = String(e.details.sessionId);
          await this.endOpen(null);
          try { this.roundId = (await this.sdk.game.start()).sessionId; } catch { this.roundId = null; }
        } else this.roundId = null;
      }
    });
    return this.roundBusy as Promise<void>;
  }
  /** Ends the open round with a score (whole number ≥ 0) or none. Returns DareHop's note, if any. */
  roundEnd(score: number | null = null): Promise<string | null> {
    let note: string | null = null;
    this.roundBusy = this.roundBusy.then(async () => { note = await this.endOpen(score); });
    return this.roundBusy.then(() => note);
  }
  get roundOpen() { return this.roundId != null; }
  private async endOpen(score: number | null): Promise<string | null> {
    const id = this.roundId;
    this.roundId = null;
    if (!id) return null;
    try {
      const r = await this.sdk.game.end(id, score == null ? {} : { score: Math.max(0, Math.floor(score)) });
      return r.note;
    } catch { return null; }
  }

  // ---------- ads ----------
  /** DareHop shows ads here: offer "Watch an ad" only then. False on older hosts and in the local fallback. */
  get adsEnabled(): boolean {
    const a = this.sdk.ads;
    return !!(a && typeof a.break === "function" && a.enabled);
  }
  /** A break ad at a natural pause. DareHop decides whether one plays (pacing) and pauses the game meanwhile. */
  async adBreak(placement: string): Promise<AdResult> {
    const a = this.sdk.ads;
    if (!a || typeof a.break !== "function") return { shown: false, status: "disabled" };
    try {
      const r = await a.break(placement);
      return { shown: !!r?.shown, status: r?.status ?? "error" };
    } catch { return { shown: false, status: "error" }; }
  }
  /** A rewarded ad the player chose. Give the reward only when `rewarded` is true. */
  async adRewarded(placement: string): Promise<RewardedResult> {
    const a = this.sdk.ads;
    if (!a || typeof a.rewarded !== "function") return { rewarded: false, shown: false, status: "disabled" };
    try {
      const r = await a.rewarded(placement);
      return { rewarded: !!r?.rewarded, shown: !!r?.shown, status: r?.status ?? "error" };
    } catch { return { rewarded: false, shown: false, status: "error" }; }
  }

  // ---------- analytics ----------
  event(name: string, data?: Record<string, unknown>) { this.sdk.analytics.event(name, data).catch(() => {}); }
}
