import { platform } from "../platform/platform";
import { switches } from "../platform/switches";
import { claimCoinAd, mergeCoinAds, type CoinAdSave } from "../logic/coin-ad";
import { LEVELS } from "../levels/levels";

export interface Progress extends CoinAdSave {
  v: 1;
  /** Best stars per level id (a skipped level has 0 and is listed in `skipped`). */
  stars: Record<number, number>;
  best: Record<number, number>;
  skipped: number[];
  /** Failed tries per level since its last win (5 → free skip). */
  fails: Record<number, number>;
  /** Coins for guests and games without DareHop Coins. */
  coins: number;
  /** The 50-Coin welcome gift has been given. */
  starter: boolean;
  tips: number[]; // level tips already shown
  sound: boolean;
}

export const START_COINS = 50;
/** Coins for a win: 10 per new star (first clear or a better result), otherwise 5. */
export const EARN = { perNewStar: 10, replayWin: 5 } as const;

function fresh(): Progress {
  return { v: 1, stars: {}, best: {}, skipped: [], fails: {}, coins: 0, starter: false, tips: [], sound: true, coinAdAt: 0, coinAdDay: 0, coinAdCount: 0 };
}

class Store {
  p: Progress = fresh();

  constructor() {
    // Another tab or device saved in between: ours is written over it, but the stricter Coin ad limit stays.
    platform.onConflict = (stored) => { if (stored && typeof stored === "object") mergeCoinAds(this.p, stored as Partial<Progress>); };
  }

  async load(): Promise<void> {
    const loaded = await platform.load<Progress>();
    this.p = loaded && loaded.v === 1 ? { ...fresh(), ...loaded } : fresh();
    if (!this.p.starter) {
      this.p.starter = true;
      this.addCoins(START_COINS);
      this.save();
    }
  }

  save(): void {
    void platform.save(this.p);
  }

  get coins(): number {
    return platform.info.platformCoins ? platform.platformBalance : this.p.coins;
  }

  addCoins(n: number): void {
    if (platform.info.platformCoins) platform.addCoins(n);
    else this.p.coins = Math.max(0, this.p.coins + n);
  }

  /** Spends Coins if there are enough; the caller saves. */
  spend(n: number): boolean {
    if (n <= 0) return true;
    if (this.coins < n) return false;
    this.addCoins(-n);
    return true;
  }

  done(id: number): boolean {
    return (this.p.stars[id] ?? 0) > 0 || this.p.skipped.includes(id);
  }

  /** Highest level that can be opened. */
  get unlockedUpTo(): number {
    if (switches.unlock) return LEVELS.length;
    let n = 1;
    while (n < LEVELS.length && this.done(n)) n++;
    return n;
  }

  isOpen(id: number): boolean {
    return id <= this.unlockedUpTo;
  }

  /** Records a win; returns the Coins earned. */
  win(id: number, stars: number, score: number): number {
    const before = this.p.stars[id] ?? 0;
    const earned = stars > before ? (stars - before) * EARN.perNewStar : EARN.replayWin;
    this.p.stars[id] = Math.max(before, stars);
    this.p.best[id] = Math.max(this.p.best[id] ?? 0, score);
    this.p.skipped = this.p.skipped.filter((s) => s !== id);
    delete this.p.fails[id];
    this.addCoins(earned);
    this.save();
    return earned;
  }

  /** After a Coin ad watched to the end: adds the Coins and saves; 0 when the limit is reached. */
  claimCoinAd(now: Date): number {
    const n = claimCoinAd(this.p, now);
    if (n) { this.addCoins(n); this.save(); }
    return n;
  }

  fail(id: number): number {
    this.p.fails[id] = (this.p.fails[id] ?? 0) + 1;
    this.save();
    return this.p.fails[id];
  }

  skip(id: number): void {
    if (!this.p.skipped.includes(id) && !(this.p.stars[id] > 0)) this.p.skipped.push(id);
    delete this.p.fails[id];
    this.save();
  }

  totalStars(): number {
    return Object.values(this.p.stars).reduce((a, b) => a + b, 0);
  }

  reset(): void {
    this.p = fresh();
    this.p.starter = true;
    this.p.coins = platform.info.platformCoins ? 0 : START_COINS;
    this.save();
  }
}

export const store = new Store();
