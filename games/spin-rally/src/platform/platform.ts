// DareHop SDK 1.2 hookup (ads included) with a local fallback, saves with coinsDelta, the Coin wallet, pause and mute.
// When session 7's shared shell arrives, this file is the one place to swap.
import type { DareHopAdStatus, DareHopCoinPackage, DareHopSDK } from './sdk';
import { mergeCoinAds } from '../core/coin-ad';
import { loadSave, SaveData } from '../core/save';

const SAVE_KEY = 'save';
const LOCAL_KEY = 'spin-rally:save';

export type Env = 'portal' | 'preview' | 'debug' | 'local';

/** How an ad request ended. `shown`: an ad covered the game. */
export interface AdResult { shown: boolean; status: DareHopAdStatus }
/** `rewarded` only when the player watched the ad to the end. */
export interface RewardedResult extends AdResult { rewarded: boolean }

export class Platform {
  env: Env = 'local';
  private sdk: DareHopSDK | null = null;
  private revision = 0;
  private hostMuted = false;
  /** DareHop keeps the Coins (signed-in player + economy grants); otherwise Coins live in the save. */
  dareHopCoins = false;
  canBuy = false;
  private serverCoins = 0;
  private pending = 0; // earned − spent since the last save
  private saving: Promise<void> = Promise.resolve();
  private playing = false;
  private roundId: string | null = null;
  private listeners: { pause: (() => void)[]; resume: (() => void)[]; mute: ((m: boolean) => void)[]; player: (() => void)[] } = { pause: [], resume: [], mute: [], player: [] };

  get muted() { return this.hostMuted; }

  loading(p: number) {
    try { this.sdk?.game.loading(p); } catch { /* ignore */ }
  }

  async init(): Promise<void> {
    const w = window as unknown as { DareHop?: DareHopSDK };
    if (w.DareHop && w.DareHop.mode !== 'none') this.sdk = w.DareHop;
    if (!this.sdk) {
      this.env = 'local';
      return;
    }
    try {
      const info = await this.sdk.init();
      this.env = info.environment;
      this.hostMuted = info.settings.muted;
      const caps = info.capabilities;
      const signedIn = info.player.status === 'signed_in';
      this.dareHopCoins = signedIn && caps.includes('economy.balance.read');
      this.canBuy = this.dareHopCoins && caps.includes('economy.exchange');
      this.sdk.on('pause', () => this.listeners.pause.forEach((f) => f()));
      this.sdk.on('resume', () => this.listeners.resume.forEach((f) => f()));
      this.sdk.on('settings', (s) => { this.hostMuted = s.muted; this.listeners.mute.forEach((f) => f(s.muted)); });
      this.sdk.on('player', (p) => { if (p.reloadRecommended) this.listeners.player.forEach((f) => f()); });
      if (this.dareHopCoins) {
        try { this.serverCoins = (await this.sdk.economy.getCoins()).coins; } catch { this.dareHopCoins = false; this.canBuy = false; }
      }
    } catch {
      this.sdk = null;
      this.env = 'local';
    }
  }

  on(name: 'pause' | 'resume' | 'player', fn: () => void): void;
  on(name: 'mute', fn: (m: boolean) => void): void;
  on(name: string, fn: (m: boolean) => void) {
    (this.listeners as Record<string, ((m: boolean) => void)[]>)[name].push(fn);
  }

  // ---------- saves ----------
  async load(): Promise<SaveData> {
    if (this.sdk) {
      try {
        const r = await this.sdk.storage.get(SAVE_KEY);
        this.revision = r.revision;
        return loadSave(r.value);
      } catch { /* fall through to local */ }
    }
    try { return loadSave(JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null')); } catch { return loadSave(null); }
  }

  /** Saves; Coins earned or spent since the last save go along as coinsDelta (DareHop Coins only). */
  save(data: SaveData): Promise<void> {
    const snapshot = JSON.parse(JSON.stringify(data)) as SaveData;
    this.saving = this.saving.then(() => this.write(snapshot, data)).catch(() => undefined);
    return this.saving;
  }

  private async write(data: SaveData, live: SaveData) {
    if (!this.sdk) {
      try { localStorage.setItem(LOCAL_KEY, JSON.stringify(data)); } catch { /* private mode */ }
      return;
    }
    const sent = this.dareHopCoins ? this.pending : 0;
    for (let i = 0; i < 3; i++) {
      try {
        const opts: { expectedRevision: number; coinsDelta?: number } = { expectedRevision: this.revision };
        if (sent !== 0) opts.coinsDelta = sent;
        const r = await this.sdk.storage.set(SAVE_KEY, data, opts);
        this.revision = r.revision;
        if (sent !== 0) {
          this.pending -= sent;
          if (typeof r.coins === 'number') this.serverCoins = r.coins;
        }
        return;
      } catch (e) {
        const err = e as { code?: string; details?: { currentRevision?: number } };
        if (err.code !== 'save_conflict') return;
        // Another tab or device saved: take its revision and write ours (this device's progress wins).
        // Only the Coin ad limit is taken over from it, so two tabs never give extra ads.
        try {
          const stored = await this.sdk.storage.get(SAVE_KEY);
          this.revision = stored.revision;
          const other = loadSave(stored.value);
          mergeCoinAds(data, other);
          mergeCoinAds(live, other);
        } catch { return; }
      }
    }
  }

  // ---------- coins ----------
  coins(save: SaveData): number {
    return this.dareHopCoins ? Math.max(0, this.serverCoins + this.pending) : save.coins;
  }

  earn(save: SaveData, n: number) {
    if (n <= 0) return;
    if (this.dareHopCoins) this.pending += n; else save.coins += n;
  }

  spend(save: SaveData, n: number): boolean {
    if (this.coins(save) < n) return false;
    if (this.dareHopCoins) this.pending -= n; else save.coins -= n;
    return true;
  }

  /** Test switch only: set the balance. */
  setCoins(save: SaveData, n: number) {
    if (this.dareHopCoins) this.pending = n - this.serverCoins; else save.coins = n;
  }

  async packages(): Promise<DareHopCoinPackage[]> {
    if (!this.sdk || !this.dareHopCoins) return [];
    try { return (await this.sdk.economy.getPackages()).packages; } catch { return []; }
  }

  async buy(id: string): Promise<'ok' | 'cancelled' | 'failed'> {
    if (!this.sdk || !this.canBuy) return 'failed';
    try {
      const r = await this.sdk.economy.buyPackage(id);
      this.serverCoins = r.coinsTotal; // DareHop's balance; unsaved earnings stay in `pending`
      return 'ok';
    } catch (e) {
      return (e as { code?: string }).code === 'cancelled' ? 'cancelled' : 'failed';
    }
  }

  // ---------- rounds and play ----------
  gameplay(on: boolean) {
    if (on === this.playing) return;
    this.playing = on;
    try { if (on) this.sdk?.game.gameplayStart(); else this.sdk?.game.gameplayStop(); } catch { /* ignore */ }
  }

  async startRound() {
    if (!this.sdk) return;
    if (this.roundId) await this.endRound(null);
    try { this.roundId = (await this.sdk.game.start()).sessionId; } catch (e) {
      const id = (e as { details?: { sessionId?: string } }).details?.sessionId;
      if (id) { try { await this.sdk.game.end(id); } catch { /* ignore */ } try { this.roundId = (await this.sdk.game.start()).sessionId; } catch { this.roundId = null; } }
    }
  }

  async endRound(score: number | null): Promise<string | null> {
    if (!this.sdk || !this.roundId) return null;
    const id = this.roundId;
    this.roundId = null;
    try {
      const r = await this.sdk.game.end(id, score === null ? {} : { score: Math.max(0, Math.floor(score)) });
      return r.note;
    } catch { return null; }
  }

  // ---------- ads (SDK 1.2) ----------
  /** DareHop shows ads here: offer "Watch an ad" only then. False on older hosts and without the SDK. */
  get adsEnabled(): boolean {
    const a = this.sdk?.ads;
    return !!a && typeof a.rewarded === 'function' && a.enabled === true;
  }

  /** A break ad at a natural pause. DareHop decides whether one plays and pauses the game meanwhile. Never throws. */
  async adBreak(placement: string): Promise<AdResult> {
    if (!this.adsEnabled) return { shown: false, status: 'disabled' };
    try {
      const r = await this.sdk!.ads!.break(placement);
      return { shown: r?.shown === true, status: r?.status ?? 'error' };
    } catch { return { shown: false, status: 'error' }; }
  }

  /** An ad the player chose to watch. Give the reward only when `rewarded` is true. Never throws. */
  async adRewarded(placement: string): Promise<RewardedResult> {
    if (!this.adsEnabled) return { rewarded: false, shown: false, status: 'disabled' };
    try {
      const r = await this.sdk!.ads!.rewarded(placement);
      return { rewarded: r?.rewarded === true, shown: r?.shown === true, status: r?.status ?? 'error' };
    } catch { return { rewarded: false, shown: false, status: 'error' }; }
  }

  event(name: string, data?: Record<string, unknown>) {
    try { void this.sdk?.analytics.event(name, data); } catch { /* ignore */ }
  }
}
