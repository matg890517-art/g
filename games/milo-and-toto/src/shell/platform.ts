// DareHop SDK 1.3 hookup with a local fallback.
// SHARED-SHELL SLOT: session 7's darehop-game-shell.zip can replace this file; the rest of the game
// only uses the methods below (init, loading, gameplay, round, load/save, coins, events).
/// <reference path="./sdk.d.ts" />
import type { DareHopAdStatus, DareHopSDK, DareHopCoinPackage } from "./sdk.d";

export type Env = "portal" | "preview" | "test" | "local";

type Listener = () => void;

class Platform {
  sdk: DareHopSDK | null = null;
  env: Env = "local";
  signedIn = false;
  caps: string[] = [];
  muted = false;
  /** DareHop has paused the game (hidden tab, a dialog or an ad). */
  paused = false;
  private playing = false;
  private session: string | null = null;
  private pauseL: Listener[] = [];
  private resumeL: Listener[] = [];
  private muteL: ((m: boolean) => void)[] = [];
  private playerL: ((signedIn: boolean) => void)[] = [];
  private rounds: Promise<unknown> = Promise.resolve();

  async init(): Promise<void> {
    const dh = (window as unknown as { DareHop?: DareHopSDK }).DareHop;
    if (dh && dh.mode !== "none") {
      // Before init, so a pause or mute that comes while the game loads is not missed.
      let muteSeen = false;
      dh.on("pause", () => this.setPaused(true));
      dh.on("resume", () => this.setPaused(false));
      dh.on("settings", (s) => { muteSeen = true; this.muted = s.muted; this.muteL.forEach((f) => f(s.muted)); });
      dh.on("player", (p) => this.playerL.forEach((f) => f(p.status === "signed_in")));
      try {
        const info = await dh.init();
        this.sdk = dh;
        this.env = info.environment;
        this.signedIn = info.player.status === "signed_in";
        this.caps = info.capabilities;
        if (!muteSeen) this.muted = info.settings.muted;
        return;
      } catch (e) { console.warn("[milo-toto] DareHop init failed, running locally", e); }
    }
    this.sdk = null;
    this.env = "local";
    // Without DareHop: pause when the tab is hidden.
    document.addEventListener("visibilitychange", () => this.setPaused(document.hidden));
  }
  /** Two pauses in a row, or a resume without a pause, do nothing. */
  private setPaused(on: boolean) {
    if (this.paused === on) return;
    this.paused = on;
    (on ? this.pauseL : this.resumeL).forEach((f) => f());
  }

  /** A guest on a DareHop that can log players in from the game (SDK 1.3). */
  get canLogin() { return !!this.sdk && !this.signedIn && typeof this.sdk.player?.login === "function"; }

  /** Real players on DareHop: test switches are ignored. */
  get isPortal() { return this.env === "portal"; }

  loading(p: number) { try { (window as unknown as { DareHop?: DareHopSDK }).DareHop?.game.loading(p); } catch { /* fire and forget */ } }

  /** Not while DareHop pauses the game: the game starts play again when it resumes. */
  gameplayStart() { if (!this.playing && !this.paused) { this.playing = true; this.sdk?.game.gameplayStart(); } }
  gameplayStop() { if (this.playing) { this.playing = false; this.sdk?.game.gameplayStop(); } }

  /** One after the other, so a round that ends at once is not left open. */
  roundStart(): Promise<void> {
    const r = this.rounds.then(() => this.openRound()); this.rounds = r; return r;
  }
  roundEnd(score: number | null): Promise<string | null> {
    const r = this.rounds.then(() => this.closeRound(score)); this.rounds = r; return r;
  }
  private async openRound() {
    if (!this.sdk) return;
    if (this.session) await this.closeRound(null);
    const start = async () => { this.session = (await this.sdk!.game.start()).sessionId; };
    try { await start(); } catch (e) {
      const d = (e as { details?: { sessionId?: string } }).details;   // left open by an earlier page
      if (d?.sessionId) { try { await this.sdk.game.end(d.sessionId); await start(); } catch { /* no round */ } }
    }
  }
  private async closeRound(score: number | null): Promise<string | null> {
    if (!this.sdk || !this.session) return null;
    const id = this.session; this.session = null;
    try { const r = await this.sdk.game.end(id, score === null ? {} : { score }); return r.note; } catch { return null; }
  }

  // ---------- storage ----------
  async load(key: string): Promise<{ value: unknown; revision: number }> {
    if (this.sdk) {
      try { const r = await this.sdk.storage.get(key); return { value: r.value, revision: r.revision }; } catch (e) { console.warn("[milo-toto] load failed", e); }
    }
    try {
      const raw = localStorage.getItem(key);
      if (raw) { const o = JSON.parse(raw); return { value: o.value, revision: o.revision ?? 0 }; }
    } catch { /* storage blocked */ }
    return { value: null, revision: 0 };
  }

  /** Saves with expectedRevision; on a conflict, `merge` combines the newer stored value with ours and we retry. */
  async save(key: string, value: unknown, revision: number, coinsDelta: number, merge: (stored: unknown) => unknown): Promise<{ revision: number; coins?: number } | null> {
    if (this.sdk) {
      let v = value, rev = revision;
      for (let i = 0; i < 3; i++) {
        try {
          const opts: { expectedRevision: number; coinsDelta?: number } = { expectedRevision: rev };
          if (coinsDelta !== 0 && this.hasDareHopCoins) opts.coinsDelta = coinsDelta;
          const r = await this.sdk.storage.set(key, v, opts);
          return { revision: r.revision, coins: r.coins };
        } catch (e) {
          const err = e as { code?: string };
          if (err.code !== "save_conflict") { console.warn("[milo-toto] save failed", e); return null; }
          try { const cur = await this.sdk.storage.get(key); v = merge(cur.value); rev = cur.revision; } catch { return null; }
        }
      }
      return null;
    }
    try { localStorage.setItem(key, JSON.stringify({ value, revision: revision + 1 })); } catch { /* storage blocked */ }
    return { revision: revision + 1 };
  }

  async remove(key: string) {
    if (this.sdk) { try { await this.sdk.storage.remove(key); } catch { /* ignore */ } }
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  }

  // ---------- coins ----------
  /** DareHop keeps this game's Coins (needs the grant and a signed-in player); otherwise Coins live in our save. */
  get hasDareHopCoins() { return !!this.sdk && this.signedIn && this.caps.includes("economy.balance.read"); }
  get canBuy() { return this.hasDareHopCoins && this.caps.includes("economy.exchange"); }
  async getCoins(): Promise<number | null> { if (!this.hasDareHopCoins) return null; try { return (await this.sdk!.economy.getCoins()).coins; } catch { return null; } }
  async getPackages(): Promise<DareHopCoinPackage[]> { if (!this.hasDareHopCoins) return []; try { return (await this.sdk!.economy.getPackages()).packages; } catch { return []; } }
  async buy(id: string): Promise<{ ok: boolean; coinsTotal?: number; reason?: string }> {
    if (!this.canBuy) return { ok: false, reason: "not_available" };
    try { const r = await this.sdk!.economy.buyPackage(id); return { ok: true, coinsTotal: r.coinsTotal }; } catch (e) { return { ok: false, reason: (e as { code?: string }).code }; }
  }

  // ---------- ads (SDK 1.2) ----------
  /** A break ad at a natural pause. DareHop decides whether one plays, and pauses and mutes the game meanwhile. Never throws. */
  async adBreak(placement: string): Promise<{ shown: boolean; status: DareHopAdStatus }> {
    const a = this.sdk?.ads;
    if (!a || a.enabled !== true || typeof a.break !== "function") return { shown: false, status: "disabled" };
    try { const r = await a.break(placement); return { shown: r?.shown === true, status: r?.status ?? "error" }; } catch { return { shown: false, status: "error" }; }
  }

  event(name: string, data?: Record<string, unknown>) { try { void this.sdk?.analytics.event(name, data); } catch { /* ignore */ } }

  onPause(f: Listener) { this.pauseL.push(f); }
  onResume(f: Listener) { this.resumeL.push(f); }
  onMute(f: (m: boolean) => void) { this.muteL.push(f); }
  onPlayer(f: (signedIn: boolean) => void) { this.playerL.push(f); }
}

export const platform = new Platform();
