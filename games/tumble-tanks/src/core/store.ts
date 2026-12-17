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

/** Prefixed with the slug: every game shares one origin on the test site (and in the SDK's test storage). */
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
  /** Something is not stored yet (a write is due, running or failed). */
  private unsaved = false;
  /** Nothing is written: the login window is open, or the player logged in and this page is about to go. */
  private locked = false;
  /** Guest Coins inside `delta` that the stored save still holds. */
  private guestCoins = 0;
  /** Writes that got no answer: they may have arrived. */
  private lost: { id: string; delta: number }[] = [];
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

  /**
   * After loading: Coins in the save of a signed-in player were earned as a guest (data.coins is never a copy of
   * DareHop's balance). They go to the balance once, in the write that empties them.
   */
  takeGuestCoins(): void {
    if (!this.be.serverCoins || !(this.data.coins > 0)) return;
    this.countGuestCoins(this.data.coins);
    this.data.coins = 0;
    this.changed();
    void this.save();
  }
  /** `n` = the guest Coins the stored save holds now; the next write moves exactly these. */
  private countGuestCoins(n: number): void {
    this.delta += n - this.guestCoins;
    this.guestCoins = n;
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
    this.serverBalance = total; // what is not sent yet comes on top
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

  /** Writes the save (queued; never two writes at once, none while a login window is open). */
  save(): Promise<void> {
    if (this.readOnly) return Promise.resolve();
    this.unsaved = true;
    if (this.locked) return Promise.resolve();
    if (this.saving) {
      this.again = true;
      return this.saving;
    }
    this.unsaved = false;
    this.saving = this.write()
      .catch(() => false)
      .then((ok) => {
        if (!ok) this.unsaved = true;
        this.saving = null;
        if (this.again) {
          this.again = false;
          void this.save();
        }
      });
    return this.saving;
  }

  /**
   * Before a login: waits until everything is stored, then writes nothing more until unlock(), because DareHop
   * moves this save to the account. False (and not locked) when it could not be stored in time.
   */
  async saveAndLock(ms = 3000): Promise<boolean> {
    const stored = (async () => {
      if (this.unsaved && !this.saving) void this.save();
      while (this.saving) await this.saving;
    })();
    await Promise.race([stored, new Promise((r) => setTimeout(r, ms))]);
    if (this.saving || this.unsaved) return false;
    this.locked = true;
    return true;
  }
  /** The login was cancelled or failed: saving goes on, with anything that waited. */
  unlock(): void {
    this.locked = false;
    if (this.unsaved) void this.save();
  }

  /** True once everything is stored. */
  private async write(): Promise<boolean> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const sent = this.delta;
      const id = randomId();
      const value: SaveData = { ...this.data, id };
      if (!this.be.serverCoins) value.coins = Math.max(0, this.data.coins + sent);
      try {
        const r = await this.be.set(KEY, value, this.revision, this.be.serverCoins ? sent : undefined);
        this.revision = r.revision;
        if (this.be.serverCoins) this.serverBalance = typeof r.coins === "number" ? r.coins : this.serverBalance + sent;
        this.landed(id, sent, value.coins);
        return true;
      } catch (e: any) {
        this.lost.push({ id, delta: sent });
        if (e?.code !== "save_conflict") return false; // offline etc.: keep the change for the next save
        const cur = await this.be.get<SaveData>(KEY);
        const stored = normalize(cur.value);
        this.revision = cur.revision;
        const mine = stored.id ? this.lost.find((w) => w.id === stored.id) : undefined;
        if (mine) {
          // that write landed but its answer was lost: its coins are counted
          if (this.be.serverCoins) this.serverBalance = Math.max(0, this.serverBalance + mine.delta);
          this.landed(mine.id, mine.delta, stored.coins);
          if (mine.id === id) return true;
          continue; // an older write: the newest progress still has to go
        }
        if (!cur.value) continue;
        // another tab or device wrote: guest Coins are moved only as far as that save still holds them
        this.lost = [];
        this.data = merge(this.data, stored);
        if (this.be.serverCoins) {
          this.countGuestCoins(stored.coins);
          this.data.coins = 0;
        }
      }
    }
    return false;
  }

  /** Our write `id` is stored: its coin change counts; anything earned meanwhile stays for the next save. */
  private landed(id: string, sent: number, coins: number): void {
    this.data.id = id;
    if (!this.be.serverCoins) this.data.coins = coins;
    this.delta -= sent;
    this.guestCoins = 0;
    this.lost = [];
    this.changed();
  }
}
