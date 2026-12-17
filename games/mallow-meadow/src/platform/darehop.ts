/**
 * DareHop SDK 1.3 adapter (docs/sdk.md in the DareHop repo).
 *
 * - init, loading progress, pause / resume / settings events (portal mute wins over game sound)
 * - one DareHop round per level attempt (game.start / game.end), gameplayStart / gameplayStop
 * - progress saved under the key "progress" with expectedRevision; save_conflict is merged and retried
 * - analytics events (fire and forget)
 * - DareHop Coins: each save carries the coin change since the last save (coinsDelta, src/state/wallet.ts)
 * - the "player" event (signed in or out): the game offers a reload
 * - ads (SDK 1.2): a break ad between levels and ads the player chooses to watch; the rules are in src/state/ads.ts
 * - login (SDK 1.3): a guest can log in from the Coins window; DareHop then moves the guest save to the account
 *   (when it has none) and starts the game again, so this page saves nothing more from then on
 * When the SDK is missing or not in a portal / test mode (mode "none"), the game still runs and keeps
 * progress in this browser's localStorage, so a page opened on its own is playable.
 */
import { merge, newProgress, normalize, type Progress } from "../state/progress";
import { wallet } from "../state/wallet";
import type { DareHopAdStatus, DareHopInit, DareHopSDK } from "./sdk-types";

const KEY = "mallow-meadow:progress";
/** Storage key before the monorepo (1.4.1 and earlier); read once if the new key is empty. */
const OLD_KEY = "progress";
const newSid = () => Math.random().toString(36).slice(2, 10);
const LOCAL_KEY = "mallow-meadow:progress";

/** How an ad request ended. `shown`: an ad covered the game. */
export interface AdResult { shown: boolean; status: DareHopAdStatus }
/** `rewarded` only when the player watched the ad to the end. */
export interface RewardedResult extends AdResult { rewarded: boolean }

type Listener = () => void;
type Ev = "pause" | "resume" | "mute" | "coins" | "player";

class Platform {
  sdk: DareHopSDK | null = null;
  info: DareHopInit | null = null;
  environment: string = "local";
  portalMuted = false;
  paused = false;
  private revision = 0;
  private sessionId: string | null = null;
  private sessionOpening: Promise<void> | null = null;
  private saveTimer: number | null = null;
  private saving: Promise<void> = Promise.resolve();
  private pending: Progress | null = null;
  /** The login window is open, or the player logged in: nothing may be written. */
  private loggingIn = false;
  /** load() found a save. A new player's first save waits until something really changes. */
  hadSave = false;
  private listeners: Record<Ev, Listener[]> = { pause: [], resume: [], mute: [], coins: [], player: [] };

  on(ev: Ev, fn: Listener): () => void {
    this.listeners[ev].push(fn);
    return () => { this.listeners[ev] = this.listeners[ev].filter((f) => f !== fn); };
  }
  private emit(ev: Ev) { for (const f of this.listeners[ev]) f(); }

  loading(p: number) { try { window.DareHop?.game.loading(p); } catch { /* not available */ } }

  /** Connects to DareHop (or its test mode). Never throws. */
  async init(): Promise<void> {
    const dh = window.DareHop;
    if (!dh || dh.mode === "none") return;
    // Before init(), so an event that comes while the game still starts is not missed.
    let muteSeen = false;
    dh.on("settings", (s) => { muteSeen = true; this.portalMuted = !!s.muted; this.emit("mute"); });
    dh.on("pause", () => { if (!this.paused) { this.paused = true; this.emit("pause"); } });
    dh.on("resume", () => { if (this.paused) { this.paused = false; this.emit("resume"); } });
    dh.on("player", (d) => { if (d.reloadRecommended && !this.loggingIn) this.emit("player"); });
    try {
      const info = await dh.init();
      this.sdk = dh;
      this.info = info;
      this.environment = info.environment;
      if (!muteSeen) this.portalMuted = !!info.settings.muted;
    } catch {
      this.sdk = null;
    }
  }

  async load(): Promise<Progress> {
    if (this.sdk) {
      try {
        const r = await this.sdk.storage.get<Progress>(KEY);
        this.revision = r.revision;
        this.hadSave = r.value !== null;
        if (r.value === null) {
          const old = await this.sdk.storage.get<Progress>(OLD_KEY).catch(() => null);
          this.hadSave = !!old && old.value !== null;
          if (old && old.value !== null) return normalize(old.value); // saved under the new key from now on
        }
        return normalize(r.value);
      } catch { /* fall through to local */ }
    }
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      this.hadSave = raw !== null && !this.sdk;
      return normalize(JSON.parse(raw ?? "null"));
    } catch { return newProgress(); }
  }

  /** Saves soon (writes are coalesced and sent one at a time). */
  save(p: Progress) {
    this.pending = p;
    if (this.saveTimer !== null || this.loggingIn) return;
    this.saveTimer = window.setTimeout(() => { this.saveTimer = null; this.flush(); }, 250);
  }

  /** Sends the pending save now. A save that fails stays pending and goes out with the next one. */
  flush(): Promise<void> {
    const p = this.pending;
    if (!p || this.loggingIn) return this.saving;
    this.pending = null;
    this.saving = this.saving.then(() => this.write(p)).catch(() => { this.pending ??= p; });
    return this.saving;
  }

  /** True for a guest on a DareHop that can log players in from the game (SDK 1.3). */
  get canLogin(): boolean {
    return !!this.sdk && this.info?.player.status === "guest" && typeof this.sdk.player?.login === "function";
  }

  /** True while DareHop's login window is open, and after a login until DareHop starts the game again. */
  get loginOpen(): boolean { return this.loggingIn; }

  /**
   * Saves, then opens DareHop's login window. "done": DareHop starts the game again, signed in, and this page saves
   * nothing more. After "cancelled" and "error" the game goes on and saves as before. Never throws.
   */
  async login(): Promise<"done" | "cancelled" | "not_saved" | "error"> {
    if (!this.canLogin || this.loggingIn) return "cancelled";
    let saved = false;
    await Promise.race([this.flush().then(() => { saved = this.pending === null; }), new Promise((r) => setTimeout(r, 3000))]);
    if (!saved) return "not_saved";
    this.loggingIn = true;
    try {
      await this.sdk!.player.login();
      return "done";
    } catch (e) {
      this.loggingIn = false;
      void this.flush();
      return (e as { code?: string })?.code === "cancelled" ? "cancelled" : "error";
    }
  }

  private async write(p: Progress) {
    p.sid = newSid();
    if (!this.sdk) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(p)); } catch { /* storage full or blocked */ } return; }
    for (let i = 0; i < 4; i++) {
      // With DareHop Coins, send how the coins changed since DareHop last answered (plus earned, minus spent).
      const sentCoins = p.coins;
      const delta = wallet.deltaFor(sentCoins);
      const opts: { expectedRevision: number; coinsDelta?: number } = { expectedRevision: this.revision };
      if (delta !== 0) opts.coinsDelta = delta;
      try {
        const r = await this.sdk.storage.set(KEY, p, opts);
        this.revision = r.revision;
        wallet.unanswered = [];
        wallet.moving = 0;
        if (delta !== 0 && typeof r.coins === "number") { p.coins = wallet.settle(r.coins, sentCoins, p.coins); this.emit("coins"); }
        return;
      } catch (e) {
        const err = e as { code?: string };
        if (err.code === "capability_denied" && delta !== 0) { wallet.denied(p); this.emit("coins"); continue; } // keep coins in the save
        if (err.code !== "save_conflict") {
          // No answer: the save (and its coin change) may or may not have arrived. The next save will
          // conflict if it did, and the save's id tells us so.
          if (wallet.source === "darehop") wallet.unanswered.push({ sid: p.sid, sentCoins });
          throw e;
        }
        // Another tab or device saved first, or an earlier unanswered save did arrive: read, merge, retry.
        const cur = await this.sdk.storage.get<Progress>(KEY);
        this.revision = cur.revision;
        const stored = normalize(cur.value);
        const lost = wallet.unanswered.find((u) => u.sid === stored.sid);
        wallet.unanswered = [];
        if (lost) { // it arrived, so its coin change is already counted
          const held = await wallet.refresh();
          p.coins = wallet.settle(held ?? Math.max(0, lost.sentCoins), lost.sentCoins, p.coins);
          wallet.moving = 0;
          this.emit("coins");
        } else if (wallet.moving && cur.value !== null) {
          p.coins = await wallet.otherSaved(stored, p.coins);
          this.emit("coins");
        }
        Object.assign(p, merge(p, stored));
        p.sid = newSid();
      }
    }
    throw new Error("save_conflict"); // 4 times in a row: try again with the next save
  }

  /** Starts a DareHop round for a level attempt (one open round at a time). */
  startRound() {
    if (!this.sdk) return;
    const sdk = this.sdk;
    this.sessionOpening = (async () => {
      if (this.sessionId) await this.endRound(null);
      try { this.sessionId = (await sdk.game.start()).sessionId; } catch (e) {
        const err = e as { code?: string; details?: { sessionId?: string } };
        if (err.code === "session_already_open" && err.details?.sessionId) {
          try { await sdk.game.end(err.details.sessionId, {}); this.sessionId = (await sdk.game.start()).sessionId; } catch { this.sessionId = null; }
        }
      }
    })();
    // After the line above: closing a round that Restart left open sends gameplayStop first.
    this.gameplay(true);
  }

  /** Ends the open round. Scoring is TBD in the doc, so no score is sent. */
  async endRound(_result: "win" | "fail" | "quit" | null): Promise<string | null> {
    if (!this.sdk) return null;
    try { this.sdk.game.gameplayStop(); } catch { /* ignore */ }
    if (this.sessionOpening) { const o = this.sessionOpening; this.sessionOpening = null; await o; }
    const id = this.sessionId;
    this.sessionId = null;
    if (!id) return null;
    try { return (await this.sdk.game.end(id, {})).note; } catch { return null; }
  }

  gameplay(active: boolean) {
    try { if (active) this.sdk?.game.gameplayStart(); else this.sdk?.game.gameplayStop(); } catch { /* ignore */ }
  }

  /** DareHop shows ads here: offer "Watch ad" only then. False on older hosts and without the SDK. */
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

  event(name: string, data?: Record<string, unknown>) {
    try { void this.sdk?.analytics.event(name, data)?.catch(() => undefined); } catch { /* ignore */ }
  }
}

export const platform = new Platform();
