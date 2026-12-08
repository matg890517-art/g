/**
 * Save + coins manager. Talks to a Backend (the DareHop platform wrapper in the game; a fake in tests).
 */
import { merge, newSave, normalize, randomId, type SaveData } from "./progress";
import { isBossLevel, LEVEL_COUNT } from "../data/levels";
import { levelReward, SKIP_AFTER_FAILS } from "./economy";
import { PLAYER_TANKS } from "../data/tanks";

export interface Backend {
  serverCoins: boolean;
  get<T>(key: string): Promise<{ value: T | null; revision: number }>;
  set<T>(key: string, value: T, expectedRevision: number, coinsDelta?: number): Promise<{ revision: number; coins?: number }>;
  getCoins(): Promise<number | null>;
}

/** Prefixed with the slug: every game shares one origin on the test site (and in the SDK's debug storage). */
export const SAVE_KEY = "tumble-tanks:progress";
const KEY = SAVE_KEY;

export class Store {
  data: SaveData = newSave();
  /** Nothing is written (test switches active). */
  readOnly = false;
  /** Whether a save existed when the game started. */
  existed = false;
  private revision = 0;
  /** DareHop balance as last reported (server coins only). */
  private serverBalance = 0;
  /** Coins earned − spent since the last successful save. */
  private delta = 0;
  private saving: Promise<void> | null = null;
  private again = false;
  private listeners: (() => void)[] = [];

  constructor(private be: Backend) {}

  async load(): Promise<void> {
    try {
      const r = await this.be.get<SaveData>(KEY);
      this.existed = r.value !== null;
      this.data = normalize(r.value);
      this.revision = r.revision;
    } catch {
      this.data = newSave();
    }
    if (this.be.serverCoins) this.serverBalance = (await this.be.getCoins()) ?? 0;
  }

  /** Coins shown to the player. */
  get coins(): number {
    return Math.max(0, (this.be.serverCoins ? this.serverBalance : this.data.coins) + this.delta);
  }

  onChange(f: () => void): void {
    this.listeners.push(f);
  }
  private changed(): void {
    this.listeners.forEach((f) => f());
  }

  addCoins(n: number): void {
    this.delta += n;
    this.changed();
  }
  /** Spends coins if there are enough. */
  spend(n: number): boolean {
    if (this.coins < n) return false;
    this.delta -= n;
    this.changed();
    return true;
  }
  /** After a DareHop package purchase: the new total from buyPackage. */
  setServerBalance(total: number): void {
    this.serverBalance = total - this.delta;
    this.changed();
  }

  isUnlocked(n: number): boolean {
    return n <= this.data.unlocked;
  }

  /** Level won: stars, unlock next, coins. Returns the coins earned. */
  recordWin(n: number, stars: number): number {
    const d = this.data;
    d.stars[n - 1] = Math.max(d.stars[n - 1], stars);
    d.fails[n - 1] = 0;
    d.unlocked = Math.max(d.unlocked, Math.min(LEVEL_COUNT, n + 1));
    const coins = levelReward(stars, isBossLevel(n));
    this.addCoins(coins);
    return coins;
  }

  recordFail(n: number): number {
    this.data.fails[n - 1]++;
    return this.data.fails[n - 1];
  }

  canSkip(n: number): boolean {
    return this.data.fails[n - 1] >= SKIP_AFTER_FAILS && n < LEVEL_COUNT && this.data.stars[n - 1] === 0;
  }

  skip(n: number): void {
    if (!this.canSkip(n)) return;
    this.data.skipped.push(n);
    this.data.fails[n - 1] = 0;
    this.data.unlocked = Math.max(this.data.unlocked, n + 1);
  }

  buyTank(id: string): boolean {
    const t = PLAYER_TANKS.find((x) => x.id === id);
    if (!t || this.data.tanks.includes(id)) return false;
    if (!this.spend(t.price)) return false;
    this.data.tanks.push(id);
    this.data.tank = id;
    return true;
  }

  /** Writes the save (queued; never two writes at once). */
  save(): Promise<void> {
    if (this.readOnly) return Promise.resolve();
    if (this.saving) {
      this.again = true;
      return this.saving;
    }
    this.saving = this.write().finally(() => {
      this.saving = null;
      if (this.again) {
        this.again = false;
        void this.save();
      }
    });
    return this.saving;
  }

  private async write(): Promise<void> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const sent = this.delta;
      const id = randomId();
      const value: SaveData = { ...this.data, id };
      if (!this.be.serverCoins) value.coins = Math.max(0, this.data.coins + sent);
      try {
        const r = await this.be.set(KEY, value, this.revision, this.be.serverCoins ? sent : undefined);
        this.revision = r.revision;
        this.data.id = id;
        if (this.be.serverCoins) {
          if (typeof r.coins === "number") this.serverBalance = r.coins;
          else this.serverBalance += sent;
        } else this.data.coins = value.coins;
        this.delta -= sent; // anything earned while saving stays for the next save
        this.changed();
        return;
      } catch (e: any) {
        if (e?.code !== "save_conflict") return; // offline etc.: keep the change for the next save
        const cur = await this.be.get<SaveData>(KEY);
        const stored = normalize(cur.value);
        this.revision = cur.revision;
        if (stored.id === id) {
          // our write landed but the answer was lost: its coins are counted
          this.data.id = id;
          if (this.be.serverCoins) this.serverBalance += sent;
          else this.data.coins = stored.coins;
          this.delta -= sent;
          return;
        }
        this.data = merge(this.data, stored);
      }
    }
  }
}
