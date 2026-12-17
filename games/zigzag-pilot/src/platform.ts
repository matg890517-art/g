/**
 * DareHop SDK 1.3 integration, the same shape as Ludo's: init first, revision-checked storage,
 * pause / resume / settings events, rounds, gameplay markers, analytics. Outside DareHop (SDK
 * missing or in "none" mode) saves fall back to browser storage and the rest does nothing.
 */
import type { Backend } from './engine/store';

/** 1.2: a Coin package as DareHop sells it (prices are set in the developer console). */
export interface CoinPack { id: string; title: string; credits: number; coins: number }
/** Why a Coins call failed, in the player's words (shown in the Coins window). */
export type CoinsError = 'guest' | 'no_grant' | 'outside' | 'empty' | 'slow' | 'network' | 'cancelled' | 'insufficient_credits' | 'wallet_locked' | 'package_not_found' | 'error';

type SDK = Window['DareHop'];

const sdk = (): SDK | null => {
  const d = (window as unknown as { DareHop?: SDK }).DareHop;
  return d && d.mode !== 'none' ? d : null;
};

/** Browser-storage backend with the same revision rules (local test without the SDK). */
class LocalBackend implements Backend {
  private ls: Storage | null = null;
  private mem = new Map<string, string>();
  constructor() { try { this.ls = window.localStorage; this.ls.getItem('x'); } catch { this.ls = null; } }
  private read(k: string) { return this.ls ? this.ls.getItem(k) : this.mem.get(k) ?? null; }
  private write(k: string, v: string) { try { if (this.ls) this.ls.setItem(k, v); else this.mem.set(k, v); } catch { this.mem.set(k, v); } }
  /** Browser saves from before the monorepo (key 'zp:zigzag-pilot-save') are read once and rewritten under the new key. */
  private static LEGACY: Record<string, string> = { 'zigzag-pilot:save': 'zp:zigzag-pilot-save' };
  async get(key: string) {
    const raw = this.read(key) ?? (LocalBackend.LEGACY[key] ? this.read(LocalBackend.LEGACY[key]) : null);
    if (!raw) return { value: null, revision: 0 };
    try { const o = JSON.parse(raw); return { value: o.value, revision: o.revision | 0 }; } catch { return { value: null, revision: 0 }; }
  }
  async set(key: string, value: unknown, expectedRevision: number) {
    const cur = (await this.get(key)).revision;
    if (cur !== expectedRevision) throw Object.assign(new Error('save_conflict'), { code: 'save_conflict' });
    this.write(key, JSON.stringify({ value, revision: cur + 1 }));
    return { revision: cur + 1 };
  }
}

class SdkBackend implements Backend {
  constructor(private d: SDK) {}
  async get(key: string) { const r = await this.d.storage.get(key); return { value: r.value, revision: r.revision }; }
  async set(key: string, value: unknown, expectedRevision: number, coinsDelta?: number) {
    // 1.2: with DareHop Coins, the save carries how the Coins changed since the last save.
    const r = await this.d.storage.set(key, value, coinsDelta === undefined ? { expectedRevision } : { expectedRevision, coinsDelta });
    return { revision: r.revision, coins: r.coins };
  }
}

type Fn<T> = (v: T) => void;

/** How an ad request ended. `shown`: an ad covered the game; `rewarded`: the player watched it to the end. */
export interface AdResult { shown: boolean; status: string; rewarded: boolean }

class Platform {
  muted = false;
  ready = false;
  private pauseFns: Fn<void>[] = [];
  private resumeFns: Fn<void>[] = [];
  private muteFns: Fn<boolean>[] = [];
  private playing = false;
  private round: Promise<string | null> | null = null;
  private d: SDK | null = null;
  /** 1.2 DareHop Coins: the grants this game has, and whether the player is signed in. */
  caps: string[] = [];
  /** How the game was started. A login elsewhere counts from the next start: save and Coins stay where they are until then. */
  signedIn = false;
  /** Paused by DareHop, or the tab is hidden. */
  paused = false;
  private hostPaused = false;
  /** The player logged in outside the game (DareHop's player event): no Log in button any more. */
  private loggedInOutside = false;
  private loggingIn = false;
  environment: 'portal' | 'preview' | 'test' | 'none' = 'none';
  /** Coins are DareHop Coins (signed in + economy.balance.read); else they live in the save. */
  get dareCoins() { return !!this.d && this.signedIn && this.caps.includes('economy.balance.read'); }
  /** Coin packages can be bought here (also needs economy.exchange). */
  get canBuy() { return this.dareCoins && this.caps.includes('economy.exchange'); }
  /** The SDK script was present (even if its handshake failed). */
  private sdkSeen = false;
  /**
   * The real DareHop site for real players (test tools stay off there): the SDK is present and
   * the SDK says the environment is 'portal'. Preview (console preview, the test portal), test and no SDK keep
   * the test tools on.
   */
  get live() { return this.sdkSeen && this.environment === 'portal'; }

  loading(p: number) { try { sdk()?.game.loading(Math.max(0, Math.min(1, p))); } catch { /* not in DareHop */ } }

  /** Handshake. Returns the storage backend to use. Never throws. */
  async init(): Promise<Backend> {
    document.addEventListener('visibilitychange', () => this.syncPause());
    this.syncPause();
    this.d = sdk();
    this.sdkSeen = !!this.d;
    if (this.d) {
      try {
        // Before init: a pause that comes while the game loads must hold too.
        this.d.on('pause', () => { this.hostPaused = true; this.syncPause(); });
        this.d.on('resume', () => { this.hostPaused = false; this.syncPause(); });
        this.d.on('settings', (s) => { this.muted = !!s.muted; this.muteFns.forEach((f) => f(this.muted)); });
        this.d.on('player', (p) => { this.loggedInOutside = p.status === 'signed_in'; });
        const info = await this.d.init();
        this.muted = !!info.settings?.muted;
        this.caps = [...(info.capabilities ?? [])];
        this.signedIn = info.player?.status === 'signed_in';
        this.environment = info.environment ?? 'portal';
        this.ready = true;
        return new SdkBackend(this.d);
      } catch {
        this.d = null;
      }
    }
    return new LocalBackend();
  }

  /** Paused while DareHop says so or the tab is hidden; listeners hear only changes. */
  private syncPause() {
    const p = this.hostPaused || document.hidden;
    if (p === this.paused) return;
    this.paused = p;
    (p ? this.pauseFns : this.resumeFns).forEach((f) => f());
  }

  onPause(f: Fn<void>) { this.pauseFns.push(f); }
  onResume(f: Fn<void>) { this.resumeFns.push(f); }
  onMute(f: Fn<boolean>) { this.muteFns.push(f); }

  /** Gameplay as DareHop was told. */
  get isPlaying() { return this.playing; }
  /** Live flying on/off (gameplayStart / gameplayStop), sent only on change. */
  setPlaying(on: boolean) {
    if (on === this.playing) return;
    this.playing = on;
    try { if (on) this.d?.game.gameplayStart(); else this.d?.game.gameplayStop(); } catch { /* ignore */ }
  }

  /** Opens a round (ends one still open first). */
  roundStart() {
    const prev = this.round;
    this.round = (async () => {
      if (prev) await this.endOpen(prev);
      if (!this.d) return null;
      try { return (await this.d.game.start()).sessionId; } catch { return null; }
    })();
  }
  /** Ends the open round, if any. */
  roundEnd(score?: number) {
    const r = this.round;
    this.round = null;
    if (r) void this.endOpen(r, score);
  }
  private async endOpen(r: Promise<string | null>, score?: number) {
    const id = await r;
    if (id && this.d) { try { await this.d.game.end(id, score == null ? {} : { score: Math.floor(score) }); } catch { /* ignore */ } }
  }

  // ---------- 1.2 DareHop Coins ----------
  /** This game's Coins on DareHop (server truth), or null when not available. */
  async getCoins(): Promise<number | null> {
    if (!this.dareCoins) return null;
    try { return (await this.d!.economy.getCoins()).coins; } catch { return null; }
  }

  /** Why packages can't be shown here, before asking DareHop (null: go ahead). */
  coinsBlock(): CoinsError | null {
    if (!this.d) return 'outside';
    if (!this.signedIn) return 'guest';
    if (!this.canBuy) return 'no_grant';
    return null;
  }

  /**
   * The Coin packages, asked fresh each time (a busy or lost connection is retried once after
   * 1.5 s; after 10 s the answer is "slow"). Never throws.
   */
  async packages(): Promise<{ packs: CoinPack[] } | { error: CoinsError }> {
    const block = this.coinsBlock();
    if (block) return { error: block };
    const once = () => this.d!.economy.getPackages();
    const timeout = new Promise<'slow'>((r) => setTimeout(() => r('slow'), 10000));
    const go = (async () => {
      try { return await once(); } catch (e) {
        if (!(e as { retryable?: boolean })?.retryable) throw e;
        await new Promise((r) => setTimeout(r, 1500));
        return await once();
      }
    })();
    try {
      const r = await Promise.race([go, timeout]);
      if (r === 'slow') return { error: 'slow' };
      const packs = (r.packages ?? []).filter((p) => p && p.id && p.coins > 0);
      return packs.length ? { packs } : { error: 'empty' };
    } catch (e) { return { error: codeOf(e) }; }
  }

  /** Opens DareHop's purchase dialog for one package. Resolves with the new DareHop balance. */
  async buy(id: string): Promise<{ coins: number; total: number } | { error: CoinsError }> {
    const block = this.coinsBlock();
    if (block) return { error: block };
    try {
      const r = await this.d!.economy.buyPackage(id);
      return { coins: r.coins, total: r.coinsTotal };
    } catch (e) { return { error: codeOf(e) }; }
  }

  // ---------- 1.4 login (SDK 1.3) ----------
  /** A guest on a DareHop that can log players in from the game. */
  get canLogin(): boolean {
    return !!this.d && !this.signedIn && !this.loggedInOutside && typeof this.d.player?.login === 'function';
  }
  /** DareHop's login window is open, or the login worked and DareHop is about to start the game again. */
  get loginOpen() { return this.loggingIn; }
  /** Opens DareHop's login window. After "done" DareHop starts the game again, signed in. Never throws. */
  async login(): Promise<'done' | 'cancelled' | 'error'> {
    if (!this.canLogin || this.loggingIn) return 'cancelled';
    this.loggingIn = true;
    try {
      await this.d!.player.login();
      return 'done';
    } catch (e) {
      this.loggingIn = false;
      return (e as { code?: string })?.code === 'cancelled' ? 'cancelled' : 'error';
    }
  }

  // ---------- 1.3 ads (DareHop plays them over the game, paces break ads, and pauses and mutes us meanwhile) ----------
  /** DareHop shows ads here: offer "Watch ad" only then. False on older hosts and without the SDK. */
  get adsEnabled(): boolean {
    const a = this.d?.ads;
    return !!a && typeof a.rewarded === 'function' && a.enabled === true;
  }
  /** A break ad between two runs; DareHop decides whether one plays. Never throws. */
  adBreak(placement: string): Promise<AdResult> { return this.ad('break', placement); }
  /** An ad the player chose to watch. Give the reward only when `rewarded` is true. Never throws. */
  adRewarded(placement: string): Promise<AdResult> { return this.ad('rewarded', placement); }
  private async ad(kind: 'break' | 'rewarded', placement: string): Promise<AdResult> {
    if (!this.adsEnabled) return { rewarded: false, shown: false, status: 'disabled' };
    try {
      const r: { shown?: boolean; status?: string; rewarded?: boolean } = await this.d!.ads![kind](placement);
      return { rewarded: kind === 'rewarded' && r?.rewarded === true, shown: r?.shown === true, status: r?.status ?? 'error' };
    } catch { return { rewarded: false, shown: false, status: 'error' }; }
  }

  event(name: string, data?: Record<string, unknown>) {
    try { void this.d?.analytics.event(name, data)?.catch?.(() => undefined); } catch { /* ignore */ }
  }
}

export const platform = new Platform();

/** SDK error → the Coins window's message key. */
function codeOf(e: unknown): CoinsError {
  const c = (e as { code?: string })?.code;
  if (c === 'cancelled' || c === 'insufficient_credits' || c === 'wallet_locked' || c === 'package_not_found') return c;
  if (c === 'not_signed_in') return 'guest';
  if (c === 'capability_denied') return 'no_grant';
  if (c === 'not_in_portal') return 'outside';
  if (c === 'timeout' || c === 'network_error' || c === 'server_error' || c === 'rate_limited') return 'network';
  return 'error';
}
