import { platform } from './platform/darehop';
import type { CoinChannel } from './platform/store';

/** What a guest sees in the Coins popup in place of the packs (the only place the game asks for a login). */
export const GUEST_COINS_LINE = 'Log in to use Coins.';

/** Prices and rewards (Coins). */
export const PRICE = { undo: 10, hint: 25 } as const;
/** Coins for a level's best result; a better result later pays only the difference. */
export const REWARD: Record<number, number> = { 0: 0, 1: 5, 2: 10, 3: 15 };
/** Welcome gift, once per player (DareHop account) or device. */
export const START_COINS = 50;

/** Coins earned by clearing a level with `stars` when the best so far was `prevBest`. */
export function rewardFor(prevBest: number, stars: number): number {
  return Math.max(0, (REWARD[stars] ?? 0) - (REWARD[prevBest] ?? 0));
}

export interface CoinPackage { id: string; title: string; credits: number; coins: number }
export type PackagesResult = { ok: true; packages: CoinPackage[] } | { ok: false; code: string; message: string };
const RETRY = new Set(['timeout', 'rate_limited', 'network_error', 'server_error']);
/** What to tell the player when the Coin packs didn't load (codes from the DareHop SDK). */
export function packsError(code: string, message: string): string {
  if (code === 'capability_denied' || code === 'not_available') return "Buying Coins isn't turned on for this game yet.";
  if (code === 'rate_limited') return 'Too many requests. Wait a moment, then try again.';
  if (code === 'timeout' || code === 'network_error') return "Couldn't reach DareHop. Check the connection and try again.";
  if (/expired|reload/i.test(message)) return 'This game session expired. Reload the game to buy Coins.';
  return `Couldn't load the Coin packs (${code}). Try again.`;
}

export type BuyResult = { ok: true; coins: number } | { ok: false; code: string };

/** Before 1.5 the Coins of guests and players outside DareHop were kept here, apart from the save. Read once more, then removed. */
const OLD_KEY = 'stretchbug:coins';
const OLD_ID_KEY = 'stretchbug:coins:id';
const kv = (() => { try { const k = window.localStorage; k.getItem('x'); return k; } catch { return null; } })();

/** The wallet's part of the progress save. */
export interface Purse {
  /**
   * Coins kept in the save: guests, players outside DareHop, or Coins not turned on yet. Missing when DareHop holds the
   * balance (never a copy of it) and in saves before 1.5.
   */
  coins?: number;
  /** The old device Coins (OLD_KEY) that are already in this save or in this account's balance, by their id. */
  coinsFrom?: string;
  /** The welcome gift is in the DareHop balance. */
  coinGift?: boolean;
}

/**
 * The player's Coins.
 *  - "darehop": a signed-in player on DareHop with the Coins grant (economy.balance.read). DareHop holds the balance;
 *    `change` is the change since the last accepted save and goes to DareHop with the next progress save.
 *  - "device": guests, outside DareHop, or Coins not enabled yet. The balance is in the progress save. After a login
 *    DareHop moves that save to the account (when it has none), and setup() then moves its Coins to the DareHop
 *    balance: the save without them and the change go out in one write, so they count once.
 */
class Wallet implements CoinChannel {
  mode: 'darehop' | 'device' = 'device';
  private total = 0;
  private change = 0;
  private purse: Purse = {};
  /** What setup() put into `change` that another tab or device may have moved first. All 0 once a save is stored. */
  private moving = { coins: 0, old: 0, gift: 0 };
  /** Device mode: the balance was guessed because no save with Coins was loaded. */
  private guessed: number | null = null;
  /** Why Coins can't be bought here, or '' when they can. */
  buyNote = 'Coins can be bought when you play on DareHop.';
  private listeners = new Set<() => void>();

  get balance() { return Math.max(0, this.total + this.change); }
  get canBuy() { return this.buyNote === ''; }

  onChange(fn: () => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  private emit() { for (const fn of [...this.listeners]) { try { fn(); } catch { /* a closed scene */ } } }

  /** The old device Coins and their id, or null when there are none or `p` already has them. */
  private readOld(p: Purse): { coins: number; id: string } | null {
    try {
      const raw = kv?.getItem(OLD_KEY);
      if (raw == null) return null;
      let id = kv!.getItem(OLD_ID_KEY);
      if (!id) kv!.setItem(OLD_ID_KEY, id = Math.random().toString(36).slice(2));
      if (id === p.coinsFrom) return null;
      const n = Math.floor(Number(raw));
      return { coins: Number.isFinite(n) && n > 0 ? n : 0, id };
    } catch { return null; }
  }
  /** Once a save that has the old device Coins is stored, they are removed. */
  private dropOld() {
    try {
      if (!this.purse.coinsFrom || kv?.getItem(OLD_ID_KEY) !== this.purse.coinsFrom) return;
      kv.removeItem(OLD_KEY); kv.removeItem(OLD_ID_KEY);
    } catch { /* blocked */ }
  }

  /** Test tools only (__sb.setCoins): set the balance in the save. Does nothing for DareHop Coins. */
  testSet(n: number) { if (this.mode !== 'device') return; this.setTotal(Math.max(0, Math.floor(n))); this.emit(); }
  private setTotal(n: number) { this.total = n; this.purse.coins = n; }
  /** The progress object was replaced (Reset progress): keep writing the Coins into the one that is saved. */
  follow(p: Purse) { this.purse = p; }

  /**
   * Picks the mode and loads the balance; may change the Coin fields of `progress`. Returns true when `progress` holds
   * Coins (or the gift) to move to DareHop: save it when there is a stored save. A player without one gets no save
   * just for opening the game, because an empty save in an account keeps guest progress from moving there.
   */
  async setup(progress: Purse): Promise<boolean> {
    const d = platform.sdk;
    const signedIn = platform.player?.status === 'signed_in' && platform.player?.storage === 'cloud';
    const m = this.moving = { coins: 0, old: 0, gift: 0 };
    this.purse = progress;
    this.guessed = null;
    this.change = 0;
    if (d && signedIn && platform.can('economy.balance.read')) {
      try {
        this.total = (await d.economy.getCoins()).coins;
        this.mode = 'darehop';
        const had = typeof progress.coins === 'number';
        const old = this.readOld(progress);
        m.coins = Math.max(0, progress.coins ?? 0);
        delete progress.coins;
        if (old) { m.old = old.coins; progress.coinsFrom = old.id; }
        if (!progress.coinGift && !had && !old) m.gift = START_COINS;   // a purse from before had the gift in it
        this.change = m.coins + m.old + m.gift;
        const needSave = had || !!old || !progress.coinGift;
        progress.coinGift = true;
        this.buyNote = platform.can('economy.exchange') ? '' : "Buying Coins isn't turned on for this game yet.";
        this.emit();
        return needSave;
      } catch (e) {
        console.warn('[stretchbug] Coins unavailable, keeping Coins in the save', (e as { code?: string })?.code);
      }
    }
    this.mode = 'device';
    if (typeof progress.coins !== 'number') {
      const old = this.readOld(progress);
      if (old) progress.coinsFrom = old.id;
      // the welcome gift, unless this account already got it on DareHop
      this.guessed = old ? old.coins : progress.coinGift ? 0 : START_COINS;
      progress.coins = this.guessed;
    }
    this.total = Math.max(0, progress.coins);
    this.buyNote = !d ? 'Coins can be bought when you play on DareHop.'
      : !signedIn ? (platform.canLogin ? GUEST_COINS_LINE
        : 'Sign in to DareHop to buy Coins. Coins you earn now stay on this device and move to your account when you sign in.')
        : "Buying Coins isn't turned on for this game yet.";
    this.emit();
    return false;
  }

  /** Adds Coins the player earned. They are stored with the next progress save. */
  earn(n: number) {
    if (n <= 0) return;
    if (this.mode === 'darehop') this.change += n; else this.setTotal(this.total + n);
    platform.event('coins_earn', { coins: n });
    this.emit();
  }

  /** Takes `n` Coins if the player has them. The change is stored with the next progress save. */
  spend(n: number, item: string): boolean {
    if (this.balance < n) return false;
    if (this.mode === 'darehop') this.change -= n; else this.setTotal(this.total - n);
    platform.event('coins_spend', { coins: n, item });
    this.emit();
    return true;
  }

  /**
   * Asks DareHop for this game's Coin packages, fresh each time the Coins popup opens (1.3.8: before, the first
   * answer was kept for the whole session, so one failed call showed "no packs" until a reload, and the reason was
   * thrown away). A busy server or a lost connection is retried once after 1.5 s.
   */
  async loadPackages(): Promise<PackagesResult> {
    const d = platform.sdk;
    if (!d || !this.canBuy || this.mode !== 'darehop') return { ok: false, code: 'not_available', message: this.buyNote };
    let last: { code?: string; message?: string } = {};
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await d.economy.getPackages();
        const list = Array.isArray(r?.packages) ? r.packages.filter((p) => p && p.id && p.coins > 0) : [];
        return { ok: true, packages: list };
      } catch (e) {
        last = (e ?? {}) as { code?: string; message?: string };
        console.warn('[stretchbug] Coin packages did not load:', last.code, last.message);
        platform.event('coins_packages_error', { code: String(last.code ?? 'error') });
        if (!RETRY.has(String(last.code)) || attempt === 1) break;
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
    return { ok: false, code: String(last.code ?? 'error'), message: String(last.message ?? '') };
  }

  /** Opens DareHop's purchase dialog for a Coin package. */
  async buy(pkg: CoinPackage): Promise<BuyResult> {
    const d = platform.sdk;
    if (!d || this.mode !== 'darehop' || !this.canBuy) return { ok: false, code: 'not_available' };
    try {
      const r = await d.economy.buyPackage(pkg.id);
      this.total = r.coinsTotal;                    // DareHop's balance after the purchase; `change` still to send
      platform.event('coins_buy', { package: pkg.id, coins: r.coins });
      this.emit();
      return { ok: true, coins: r.coins };
    } catch (e) {
      return { ok: false, code: (e as { code?: string })?.code ?? 'error' };
    }
  }

  // ---- CoinChannel: how progress saves carry the change (DareHop mode only), and what a stored save settles ----
  pending() { return this.mode === 'darehop' ? this.change : 0; }
  accepted(sent: number, balance?: number) {
    this.moving = { coins: 0, old: 0, gift: 0 };
    this.guessed = null;
    this.dropOld();
    if (this.mode !== 'darehop') return;
    this.change -= sent;
    if (typeof balance === 'number') this.total = balance;
    this.emit();
  }
  /**
   * Another tab or device saved first (`stored`). What it already moved to DareHop must not be added again; Coins
   * still in its save are moved by this tab, because this tab's save replaces it.
   */
  otherSaved(stored: Purse | null) {
    if (!stored || typeof stored !== 'object') return;
    const theirs = typeof stored.coins === 'number' ? Math.max(0, stored.coins) : 0;
    if (this.mode === 'device') {
      if (this.guessed !== null && typeof stored.coins === 'number') this.setTotal(Math.max(0, this.total - this.guessed + theirs));
      this.guessed = null;
    } else {
      const m = this.moving;
      this.change += theirs - m.coins;
      m.coins = theirs;
      if (m.old && stored.coinsFrom === this.purse.coinsFrom) { this.change -= m.old; m.old = 0; }
      if (m.gift && (stored.coinGift || typeof stored.coins === 'number')) { this.change -= m.gift; m.gift = 0; }
    }
    this.emit();
  }
  async refresh() {
    const d = platform.sdk;
    if (this.mode !== 'darehop' || !d) return;
    try { this.total = (await d.economy.getCoins()).coins; this.emit(); } catch { /* keep the last known balance */ }
  }
}

export const wallet = new Wallet();
