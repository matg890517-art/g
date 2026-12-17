/*
 * platform.ts: DareHop SDK 1.0 (loaded by index.html from /__darehop/sdk.js), with a local
 * fallback when the game runs outside DareHop (plain web page, artifact preview).
 *
 * - init() handshake, loading(1), pause / resume / settings events
 * - one save key with revision checks; writes are coalesced so every move is saved
 *   without piling up requests (the newest state always wins)
 * - rounds: game.start / game.end with the score, gameplayStart / gameplayStop
 * - analytics events
 * - ads (SDK 1.2): DareHop.ads.break / ads.rewarded. DareHop plays the ad over the game, paces it and pauses
 *   and mutes the game meanwhile (pause reason "ad"). Hosts and SDK files without ads answer "disabled".
 * - Coins (signed-in players; grant economy.balance.read): the balance is DareHop's; coins earned
 *   or spent are added up and sent with the next save as coinsDelta, once each. Guests and the
 *   local fallback keep coins in the game's own save instead (main.ts).
 * - login (SDK 1.3): DareHop.player.login() opens DareHop's login window. After a login DareHop starts the game
 *   again and moves the guest save to the account if it has none; takeSavedCoins then hands over its coins.
 * Nothing here ever blocks the game: every SDK failure is caught.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Handler = (d: any) => void;

/** Calls an SDK function that may throw or return a promise that may reject; ignores both. */
function quiet(fn: () => unknown): void {
  try {
    const r = fn() as Promise<unknown> | undefined;
    if (r && typeof (r as Promise<unknown>).catch === "function") r.catch(() => {});
  } catch { /* ignore */ }
}

const LOCAL_KEY = "2048:save";

export interface PlatformInfo { mode: "darehop" | "local"; muted: boolean }
/** DareHop's answer to an ad request (SDK 1.2); never thrown. */
export interface AdResult { shown: boolean; status: string }
export interface RewardedResult extends AdResult { rewarded: boolean }

export interface CoinPackage { id: string; title: string; credits: number; coins: number }

class Platform {
  private dh: any = null;
  private revision = 0;
  private pending: unknown = undefined; // newest value waiting to be written
  private writing = false;
  private session: string | null = null;
  private sessionBusy: Promise<void> = Promise.resolve();
  private playing = false;
  private memory: string | null = null; // when localStorage is blocked
  mode: "darehop" | "local" = "local";
  /** True when coins are DareHop Coins (signed in + economy.balance.read). */
  coinsOn = false;
  /** True when coin packages can be bought with Credits (also needs economy.exchange). */
  packsOn = false;
  /**
   * Where the coins live and why: "darehop" = the player's DareHop Coins; the rest keep coins in
   * the game's own save: "outside" (not running on DareHop, e.g. the playtest link), "guest"
   * (not signed in), "not_granted" (DareHop hasn't turned Coins on for this game yet), "error"
   * (DareHop's Coins couldn't be read at start).
   */
  coinSource: "darehop" | "outside" | "guest" | "not_granted" | "error" = "outside";
  private coinBase = 0;      // DareHop's balance as last reported
  private coinPending = 0;   // earned − spent, not yet sent
  private unsure: { wid: string; delta: number } | null = null; // a save that got no answer
  private taken = 0;         // coins from the save (takeSavedCoins) inside coinPending, not yet sent
  private loggingIn = false; // saves wait: this page must not write the guest save again after it moved
  /** Called when DareHop's balance changes (after a save or a purchase). */
  onCoins: () => void = () => {};
  /** Called with the stored save when another tab or device wrote in between, before this one is written over it. */
  onConflict: (stored: unknown) => void = () => {};
  signedIn = false;
  /** DareHop's environment ("portal" = real players, "preview" = console preview or the test portal, "test"); null without the SDK. */
  environment: string | null = null;

  /** Starts the SDK (or the local fallback). Never throws. */
  async init(on: { pause: Handler; resume: Handler; settings: Handler; player?: Handler }): Promise<PlatformInfo> {
    const DH = (window as any).DareHop;
    if (DH && DH.mode !== "none") {
      try {
        DH.game.loading(0.3);
        // Before init(), so a pause or mute that comes while the game loads counts too.
        DH.on("pause", on.pause);
        DH.on("resume", on.resume);
        DH.on("settings", on.settings);
        if (on.player) DH.on("player", on.player);
        const info = await DH.init();
        this.dh = DH;
        this.mode = "darehop";
        this.environment = info?.environment ?? null;
        this.signedIn = info?.player?.status === "signed_in";
        const caps: string[] = info?.capabilities ?? [];
        if (!this.signedIn) this.coinSource = "guest";
        else if (!caps.includes("economy.balance.read")) {
          this.coinSource = "not_granted";
          console.warn("[2048] DareHop Coins are off for this game (no economy.balance.read grant); coins stay in the save");
        } else {
          try {
            this.coinBase = Math.max(0, Math.floor((await DH.economy.getCoins()).coins ?? 0));
            this.coinsOn = true;
            this.packsOn = caps.includes("economy.exchange");
            this.coinSource = "darehop";
          } catch (e) { this.coinSource = "error"; console.warn("[2048] coins unavailable", e); }
        }
        this.event("coins_source", { source: this.coinSource, packs: this.packsOn });
        return { mode: "darehop", muted: !!info?.settings?.muted };
      } catch (e) {
        console.warn("[2048] DareHop init failed, using local saves", e);
        this.dh = null;
      }
    }
    // Outside DareHop: a hidden tab pauses the game too.
    document.addEventListener("visibilitychange", () => (document.hidden ? on.pause({ reason: "hidden" }) : on.resume({})));
    return { mode: "local", muted: false };
  }

  /** Tells DareHop the game is ready (hides its loading screen). */
  loaded(): void {
    quiet(() => this.dh?.game.loading(1));
  }

  // ---------- saves ----------

  async load(key: string): Promise<unknown> {
    if (this.dh) {
      try {
        const r = await this.dh.storage.get(key);
        this.revision = r.revision ?? 0;
        return r.value;
      } catch (e) {
        console.warn("[2048] load failed", e);
        return null;
      }
    }
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return this.memory ? JSON.parse(this.memory) : null;
    }
  }

  /** Saves the newest value. Calls made while a write is running are merged into one more write. */
  save(key: string, value: unknown): void {
    if (!this.dh) {
      const raw = JSON.stringify(value);
      try { localStorage.setItem(LOCAL_KEY, raw); } catch { this.memory = raw; }
      return;
    }
    this.pending = value;
    if (!this.writing && !this.loggingIn) void this.flush(key);
  }

  // ---------- login ----------

  /** True for a guest on a DareHop that can log players in from the game (SDK 1.3). */
  get canLogin(): boolean { return !!this.dh && !this.signedIn && typeof this.dh.player?.login === "function"; }

  /** True while DareHop's login window is open, and after a login until DareHop starts the game again. */
  get loginOpen(): boolean { return this.loggingIn; }

  /**
   * Waits for the last save, then opens DareHop's login window. Returns null after a login (DareHop starts the game again),
   * "" when the player closed the window, or a message.
   */
  async login(key: string): Promise<string | null> {
    if (!this.canLogin || this.loggingIn) return "";
    for (let i = 0; i < 60 && (this.writing || this.pending !== undefined); i++) await new Promise((r) => setTimeout(r, 50));
    if (this.writing || this.pending !== undefined) return "Your game couldn't be saved, so you weren't logged in. Please try again.";
    this.loggingIn = true;
    try {
      await this.dh.player.login();
      return null;
    } catch (e: any) {
      this.loggingIn = false;
      if (this.pending !== undefined && !this.writing) void this.flush(key);
      return e?.code === "cancelled" ? "" : "Login didn't work. Please try again.";
    }
  }

  private async flush(key: string): Promise<void> {
    this.writing = true;
    while (this.pending !== undefined) {
      const value = this.pending as Record<string, unknown>;
      this.pending = undefined;
      for (let attempt = 0; attempt < 4; attempt++) {
        // Each write carries a random id, so a write that got no answer can be recognised later.
        const wid = Math.random().toString(36).slice(2, 12);
        const delta = this.coinsOn ? this.coinPending : 0;
        const opts: Record<string, number> = { expectedRevision: this.revision };
        if (delta) opts.coinsDelta = delta;
        try {
          const r = await this.dh.storage.set(key, { ...value, wid }, opts);
          this.revision = r.revision;
          this.unsure = null;
          this.taken = 0;
          if (delta) {
            this.coinPending -= delta;
            this.coinBase = typeof r.coins === "number" ? r.coins : Math.max(0, this.coinBase + delta);
            this.onCoins();
          }
          break;
        } catch (e: any) {
          if (e?.code === "save_conflict") {
            // A write with no answer that did arrive has its coins counted already: take them off.
            if (this.unsure) {
              try {
                const cur = await this.dh.storage.get(key);
                if (cur?.value?.wid === this.unsure.wid) {
                  this.coinPending -= this.unsure.delta;
                  this.coinBase = Math.max(0, this.coinBase + this.unsure.delta);
                  this.taken = 0;
                  this.onCoins();
                } else this.checkTaken(cur?.value);
                this.revision = cur?.revision ?? this.revision;
                this.onConflict(cur?.value);
              } catch { /* keep going */ }
              this.unsure = null;
            } else {
              // Another tab or device wrote in between: this device's newest state wins.
              this.revision = Number(e.details?.currentRevision ?? this.revision);
              try {
                const cur = await this.dh.storage.get(key);
                this.revision = cur?.revision ?? this.revision;
                this.checkTaken(cur?.value);
                this.onConflict(cur?.value);
              } catch { /* keep going */ }
            }
            continue;
          }
          if (e?.retryable) {
            // No answer: we can't tell if it arrived. Try again soon; a conflict will tell.
            if (delta) this.unsure = { wid, delta };
            if (this.pending === undefined) this.pending = value;
            setTimeout(() => { if (!this.writing && this.pending !== undefined) void this.flush(key); }, 3000);
            this.writing = false;
            return;
          }
          console.warn("[2048] save failed", e);
          break;
        }
      }
    }
    this.writing = false;
  }

  // ---------- coins (DareHop) ----------

  /** DareHop balance plus changes not yet sent. */
  get coins(): number { return Math.max(0, this.coinBase + this.coinPending); }

  /** Adds earned (plus) or spent (minus) coins; they go out with the next save. */
  changeCoins(delta: number): void { this.coinPending += Math.trunc(delta); }

  /**
   * Moves coins kept in the save (earned as a guest) to the DareHop balance, with the next save. The caller sets them
   * to 0 in that save, so DareHop stores both changes together.
   */
  takeSavedCoins(n: number): void {
    this.taken += n;
    this.changeCoins(n);
  }

  /** Another tab or device saved first: when it already moved the save's coins, this one must not add them again. */
  private checkTaken(stored: any): void {
    if (!this.taken || stored?.coins > 0) return;
    this.coinPending -= this.taken;
    this.taken = 0;
    this.onCoins();
  }

  async packages(): Promise<CoinPackage[]> {
    if (!this.coinsOn || !this.packsOn) return [];
    try { return (await this.dh.economy.getPackages()).packages ?? []; } catch { return []; }
  }

  /** Buys a coin package through DareHop's own dialog. Returns null on success, or a message. */
  async buy(id: string): Promise<string | null> {
    try {
      const r = await this.dh.economy.buyPackage(id);
      if (typeof r?.coinsTotal === "number") this.coinBase = r.coinsTotal;
      this.onCoins();
      this.event("package_bought", { package: id, coins: r?.coins });
      return null;
    } catch (e: any) {
      if (e?.code === "cancelled" || e?.code === "insufficient_credits") return ""; // DareHop's dialog already told them
      if (e?.code === "wallet_locked") return "Your DareHop wallet is locked right now.";
      return "The purchase didn't go through. Please try again.";
    }
  }

  // ---------- rounds ----------

  /** Opens a round (ending any round still open first) and marks gameplay as started. */
  roundStart(): void {
    this.sessionBusy = this.sessionBusy.then(async () => {
      if (!this.dh) return;
      try {
        const r = await this.dh.game.start();
        this.session = r.sessionId;
      } catch (e: any) {
        if (e?.code === "session_already_open" && e.details?.sessionId) {
          try { await this.dh.game.end(e.details.sessionId); } catch { /* ignore */ }
          try { this.session = (await this.dh.game.start()).sessionId; } catch { this.session = null; }
        }
      }
    });
    this.gameplay(true);
  }

  /** Ends the open round with the score (if a round is open). */
  roundEnd(score: number): void {
    this.gameplay(false);
    this.sessionBusy = this.sessionBusy.then(async () => {
      if (!this.dh || !this.session) return;
      const id = this.session;
      this.session = null;
      try { await this.dh.game.end(id, { score: Math.max(0, Math.floor(score)) }); } catch (e) { console.warn("[2048] round end failed", e); }
    });
  }

  /** gameplayStart / gameplayStop, sent only on a change. */
  gameplay(on: boolean): void {
    if (on === this.playing) return;
    this.playing = on;
    quiet(() => (on ? this.dh?.game.gameplayStart() : this.dh?.game.gameplayStop()));
  }

  /** True when DareHop will show ads in this launch (SDK 1.2 and the portal has ads on). */
  get adsEnabled(): boolean {
    const a = this.dh?.ads;
    return !!(a && typeof a.break === "function" && typeof a.rewarded === "function" && a.enabled);
  }

  /** A break ad at a natural pause; DareHop decides whether one plays. */
  async adBreak(placement: string): Promise<AdResult> {
    if (!this.adsEnabled) return { shown: false, status: "disabled" };
    try {
      const r = await this.dh.ads.break(placement);
      return { shown: !!r?.shown, status: String(r?.status ?? "error") };
    } catch { return { shown: false, status: "error" }; }
  }

  /** A rewarded ad the player asked for; give the reward only when rewarded is true. */
  async adRewarded(placement: string): Promise<RewardedResult> {
    if (!this.adsEnabled) return { rewarded: false, shown: false, status: "disabled" };
    try {
      const r = await this.dh.ads.rewarded(placement);
      return { rewarded: !!r?.rewarded, shown: !!r?.shown, status: String(r?.status ?? "error") };
    } catch { return { rewarded: false, shown: false, status: "error" }; }
  }

  event(name: string, data?: Record<string, unknown>): void {
    quiet(() => this.dh?.analytics.event(name, data));
  }
}

export const platform = new Platform();
