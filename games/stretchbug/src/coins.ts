import { platform } from './platform/darehop';
import type { CoinChannel } from './platform/store';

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

const DEVICE_KEY = 'stretchbug:coins';
const kv = (() => { try { const k = window.localStorage; k.getItem('x'); return k; } catch { return null; } })();

/**
 * The player's Coins.
 *  - "darehop": a signed-in player on DareHop with the Coins grant (economy.balance.read). DareHop holds the balance;
 *    `pending` is the change since the last accepted save and goes to DareHop with the next progress save.
 *  - "device": guests, outside DareHop, or Coins not enabled yet. The balance lives on this device. When the same
 *    device later launches signed in, these Coins move to the DareHop account (the device balance becomes 0).
 */
class Wallet implements CoinChannel {
  mode: 'darehop' | 'device' = 'device';
  private total = 0;
  private change = 0;
  /** Why Coins can't be bought here, or '' when they can. */
  buyNote = 'Coins can be bought when you play on DareHop.';
  private listeners = new Set<() => void>();

  get balance() { return Math.max(0, this.total + this.change); }
  get canBuy() { return this.buyNote === ''; }

  onChange(fn: () => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  private emit() { for (const fn of [...this.listeners]) { try { fn(); } catch { /* a closed scene */ } } }

  private readDevice(): number | null {
    const raw = kv?.getItem(DEVICE_KEY);
    if (raw == null) return null;
    const n = Math.floor(Number(raw));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  /** Test tools only (__sb.setCoins): set the device balance. Does nothing for DareHop Coins. */
  testSet(n: number) { if (this.mode !== 'device') return; this.total = Math.max(0, Math.floor(n)); this.writeDevice(this.total); }

  private writeDevice(n: number) { try { kv?.setItem(DEVICE_KEY, String(Math.max(0, Math.floor(n)))); } catch { /* blocked */ } }

  /**
   * Picks the mode and loads the balance. `progress.coinGift` records the welcome gift on a DareHop account.
   * Returns true when the progress save must be written (a gift or device Coins moved to DareHop are pending).
   */
  async setup(progress: { coinGift?: boolean }): Promise<boolean> {
    const d = platform.sdk;
    const signedIn = platform.player?.status === 'signed_in' && platform.player?.storage === 'cloud';
    let needSave = false;
    if (d && signedIn && platform.can('economy.balance.read')) {
      try {
        this.total = (await d.economy.getCoins()).coins;
        this.mode = 'darehop';
        this.change = 0;
        const dev = this.readDevice();
        if (dev !== null) {                         // this device played before: its Coins (gift included) move over
          if (dev > 0) { this.change += dev; needSave = true; }
          this.writeDevice(0);
          if (!progress.coinGift) { progress.coinGift = true; needSave = true; }
        } else if (!progress.coinGift) {            // first time on this account: welcome gift
          this.change += START_COINS; progress.coinGift = true; needSave = true;
        }
        this.buyNote = platform.can('economy.exchange') ? '' : "Buying Coins isn't turned on for this game yet.";
        this.emit();
        return needSave;
      } catch (e) {
        console.warn('[stretchbug] Coins unavailable, using device Coins', (e as { code?: string })?.code);
      }
    }
    this.mode = 'device';
    const dev = this.readDevice();
    this.total = dev ?? START_COINS;               // first launch on this device: welcome gift
    if (dev === null) this.writeDevice(this.total);
    this.change = 0;
    this.buyNote = !d ? 'Coins can be bought when you play on DareHop.'
      : !signedIn ? 'Sign in to DareHop to buy Coins. Coins you earn now stay on this device and move to your account when you sign in.'
        : "Buying Coins isn't turned on for this game yet.";
    this.emit();
    return false;
  }

  /** Adds Coins the player earned. In DareHop mode they reach DareHop with the next progress save. */
  earn(n: number) {
    if (n <= 0) return;
    if (this.mode === 'darehop') this.change += n; else { this.total += n; this.writeDevice(this.total); }
    platform.event('coins_earn', { coins: n });
    this.emit();
  }

  /** Takes `n` Coins if the player has them. In DareHop mode the change reaches DareHop with the next progress save. */
  spend(n: number, item: string): boolean {
    if (this.balance < n) return false;
    if (this.mode === 'darehop') this.change -= n; else { this.total -= n; this.writeDevice(this.total); }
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

  // ---- CoinChannel: how progress saves carry the change (DareHop mode only) ----
  pending() { return this.mode === 'darehop' ? this.change : 0; }
  accepted(sent: number, balance?: number) {
    this.change -= sent;
    if (typeof balance === 'number') this.total = balance;
    this.emit();
  }
  async refresh() {
    const d = platform.sdk;
    if (this.mode !== 'darehop' || !d) return;
    try { this.total = (await d.economy.getCoins()).coins; this.emit(); } catch { /* keep the last known balance */ }
  }
}

export const wallet = new Wallet();
