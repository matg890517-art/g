// DareHop SDK 1.3 hookup (ads and login included) with a local fallback, saves with coinsDelta, the Coin wallet, pause
// and mute. After a login DareHop moves the guest save to the account and starts the game again; its Coins then go to
// the DareHop balance once (takeSavedCoins).
// When session 7's shared shell arrives, this file is the one place to swap.
import type { DareHopAdStatus, DareHopCoinPackage, DareHopSDK } from './sdk';
import { mergeCoinAds } from '../core/coin-ad';
import { loadSave, newSave, SaveData } from '../core/save';

const SAVE_KEY = 'save';
const LOCAL_KEY = 'spin-rally:save';
/** How long a login waits for the last save. */
const LOGIN_SAVE_MS = 3000;
const EMPTY = JSON.stringify(newSave());

export type Env = 'portal' | 'preview' | 'test' | 'local';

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
  private queued = 0; // saves waiting or on their way
  private unsaved: SaveData | null = null; // the live save, when its last write failed or waits for the end of a login
  private unsure: { wid: string; sent: number }[] = []; // writes without an answer: they may have arrived
  /** Coins from the save (earned as a guest) inside `pending`. */
  private guestCoins = 0;
  private guestCoinsOpen = true; // until it is known that the stored save holds no guest Coins any more
  private signedIn = false;
  private loggingIn = false;
  private locked = false; // saves wait: after a login this page must not write the guest save again
  /** DareHop has paused the game (also when that came while the game loaded). */
  paused = false;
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
      // before init, so a pause during the start is not missed
      this.sdk.on('pause', () => { this.paused = true; this.listeners.pause.forEach((f) => f()); });
      this.sdk.on('resume', () => { this.paused = false; this.listeners.resume.forEach((f) => f()); });
      const info = await this.sdk.init();
      this.env = info.environment;
      this.hostMuted = info.settings.muted;
      const caps = info.capabilities;
      this.signedIn = info.player.status === 'signed_in';
      this.dareHopCoins = this.signedIn && caps.includes('economy.balance.read');
      this.canBuy = this.dareHopCoins && caps.includes('economy.exchange');
      this.sdk.on('settings', (s) => { this.hostMuted = s.muted; this.listeners.mute.forEach((f) => f(s.muted)); });
      this.sdk.on('player', (p) => { if (p.reloadRecommended && !this.loggingIn) this.listeners.player.forEach((f) => f()); });
      if (this.dareHopCoins) {
        try { this.serverCoins = (await this.sdk.economy.getCoins()).coins; } catch { this.dareHopCoins = false; this.canBuy = false; }
      }
    } catch {
      this.sdk = null;
      this.env = 'local';
      this.paused = false;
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
        const s = loadSave(r.value);
        this.guestCoinsOpen = s.coins > 0;
        if (this.dareHopCoins && s.coins > 0) {
          this.takeSavedCoins(s.coins);
          s.coins = 0;
          void this.save(s);
        }
        return s;
      } catch { /* fall through to local */ }
    }
    try {
      const s = loadSave(JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null'));
      if (this.dareHopCoins) s.coins = 0; // not from this account: never counted as its guest Coins
      return s;
    } catch { return loadSave(null); }
  }

  /** Saves; Coins earned or spent since the last save go along as coinsDelta (DareHop Coins only). */
  save(data: SaveData): Promise<void> {
    if (this.locked) { this.unsaved = data; return Promise.resolve(); }
    const snapshot = JSON.parse(JSON.stringify(data)) as SaveData;
    this.queued++;
    this.saving = this.saving.then(() => this.write(snapshot, data))
      .then(() => { this.unsaved = null; }, () => { this.unsaved = data; })
      .then(() => { this.queued--; });
    return this.saving;
  }

  // ---------- login (SDK 1.3) ----------
  /** A guest on a DareHop that can log players in from the game. */
  get canLogin(): boolean { return !!this.sdk && !this.signedIn && typeof this.sdk.player?.login === 'function'; }
  /** From the tap on Log in until it was cancelled or failed; stays true after a login (DareHop starts the game again). */
  get loginOpen(): boolean { return this.loggingIn; }

  /** Saves, then opens DareHop's login window. Null = logged in, '' = the player closed it, else a message. Never throws. */
  async login(): Promise<string | null> {
    if (!this.canLogin || this.loggingIn) return '';
    this.loggingIn = true;
    if (this.unsaved) void this.save(this.unsaved);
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
      const waiting = this.unsaved as SaveData | null; // set by save() meanwhile
      if (waiting) void this.save(waiting);
      return (e as { code?: string }).code === 'cancelled' ? '' : "Login didn't work. Please try again.";
    }
  }

  private async write(data: SaveData, live: SaveData) {
    if (!this.sdk) {
      try { localStorage.setItem(LOCAL_KEY, JSON.stringify(data)); } catch { /* private mode */ }
      return;
    }
    for (let i = 0; i < 3; i++) {
      const sent = this.dareHopCoins ? this.pending : 0;
      // Nothing played and nothing stored: an empty save in an account would keep guest progress from moving there.
      if (this.revision === 0 && sent === 0 && JSON.stringify(data) === EMPTY) return;
      const wid = Math.random().toString(36).slice(2, 10);
      try {
        const opts: { expectedRevision: number; coinsDelta?: number } = { expectedRevision: this.revision };
        if (sent !== 0) opts.coinsDelta = sent;
        this.unsure.push({ wid, sent });
        const r = await this.sdk.storage.set(SAVE_KEY, { ...data, wid }, opts);
        this.revision = r.revision;
        this.arrived(sent);
        if (sent !== 0 && typeof r.coins === 'number') this.serverCoins = r.coins;
        return;
      } catch (e) {
        const err = e as { code?: string; details?: { currentRevision?: number } };
        if (err.code !== 'save_conflict') throw e;
        // Another tab or device saved: take its revision and write ours (this device's progress wins).
        // Only the Coin ad limit is taken over from it, so two tabs never give extra ads.
        const stored = await this.sdk.storage.get(SAVE_KEY);
        this.revision = stored.revision;
        const other = loadSave(stored.value);
        const ours = this.unsure.find((u) => u.wid === (stored.value as { wid?: string } | null)?.wid);
        this.unsure = [];
        if (ours) this.arrived(ours.sent); // an earlier write arrived without an answer: its Coins are counted
        else {
          mergeCoinAds(data, other);
          mergeCoinAds(live, other);
          if (this.dareHopCoins) {
            // Guest Coins move only while the stored save still holds them: another tab may have moved them first.
            if (this.guestCoinsOpen) this.takeSavedCoins(other.coins);
            this.guestCoinsOpen = this.guestCoins > 0;
          }
        }
        if (this.dareHopCoins) {
          try { this.serverCoins = (await this.sdk.economy.getCoins()).coins; } catch { if (ours) this.serverCoins += ours.sent; }
        }
      }
    }
    throw new Error('save_conflict');
  }

  /** A write is in DareHop's storage: its Coin change is counted there. */
  private arrived(sent: number) {
    this.unsure = [];
    this.pending -= sent;
    if (this.dareHopCoins) { this.guestCoins = 0; this.guestCoinsOpen = false; }
  }

  /**
   * The save's own Coins were always earned without DareHop's balance (it is never copied into the save). They move to
   * the balance with the write that empties them. `stored`: the Coins in the save which that write replaces.
   */
  private takeSavedCoins(stored: number) {
    this.pending += stored - this.guestCoins;
    this.guestCoins = stored;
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
