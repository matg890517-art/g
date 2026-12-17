/**
 * Keeps the SaveData and writes it through a storage backend (DareHop storage with revision
 * checks, or browser storage outside DareHop). Writes are queued: one in flight, the latest wins.
 */
import { mergeCoinAds } from './rules';
import { type SaveData, defaultSave, migrate } from './save';

export const SAVE_KEY = 'zigzag-pilot:save';

export interface Backend {
  get(key: string): Promise<{ value: unknown; revision: number }>;
  /**
   * Rejects with { code: 'save_conflict' } when expectedRevision is stale. With coinsDelta (DareHop
   * Coins) the save also changes the Coin balance and returns the new balance as `coins`.
   */
  set(key: string, value: unknown, expectedRevision: number, coinsDelta?: number): Promise<{ revision: number; coins?: number }>;
}

export class Store {
  data: SaveData = defaultSave();
  private revision = 0;
  private writing: Promise<void> | null = null;
  private dirty = false;
  /**
   * 1.2 DareHop Coins. When on, data.coins = the balance DareHop last confirmed (acked) plus the
   * coins earned and spent since; each save sends that change as coinsDelta and adopts the
   * balance DareHop returns. The save's own coins field is then only a copy.
   */
  dare = false;
  private acked = 0;
  /** 1.4: guest coins inside the unsent change that the stored save still holds. */
  private carry = 0;
  /** 1.4: writes that got no answer: they may have arrived. */
  private lost: { id: string; delta: number }[] = [];
  /** 1.4: something is not stored yet. */
  private unsaved = false;
  /** 1.4: nothing is written: the login window is open, or the player logged in and this page is about to go. */
  private locked = false;
  /** Called whenever the coins shown should change (a save came back, a package was bought). */
  onCoins: ((coins: number) => void) | null = null;

  constructor(private backend: Backend) {}

  /** Turns DareHop Coins on with the balance from economy.getCoins(). Coins kept in an older save move over once. */
  useDareCoins(balance: number) {
    const carry = this.carry = guestCoins(this.data);
    this.dare = true;
    this.acked = Math.max(0, Math.floor(balance));
    this.data.coins = this.acked + carry;
    this.data.coinsMoved = true;
    if (carry) void this.save();
  }

  /** A Coin package was bought: total is DareHop's new balance (without changes not yet saved). */
  bought(total: number) {
    const pending = this.data.coins - this.acked;
    this.acked = Math.max(0, Math.floor(total));
    this.data.coins = Math.max(0, this.acked + pending);
    this.onCoins?.(this.data.coins);
  }

  async load(): Promise<SaveData> {
    try {
      const r = await this.backend.get(SAVE_KEY);
      this.revision = r.revision;
      this.data = migrate(r.value);
    } catch {
      this.data = defaultSave();
    }
    return this.data;
  }

  /** Saves the current data (coalesces rapid calls; nothing while a login window is open). */
  save(): Promise<void> {
    this.unsaved = this.dirty = true;
    if (this.locked) return Promise.resolve();
    if (!this.writing) this.writing = this.flush().finally(() => { this.writing = null; });
    return this.writing;
  }

  /**
   * 1.4, before a login: waits until everything is stored, then writes nothing more until unlock(), because DareHop
   * moves this save to the account. False (and not locked) when it could not be stored in time.
   */
  async saveAndLock(ms = 3000): Promise<boolean> {
    const stored = (async () => {
      if (this.unsaved && !this.writing) void this.save();
      while (this.writing) await this.writing;
    })();
    await Promise.race([stored, new Promise((r) => setTimeout(r, ms))]);
    if (this.writing || this.unsaved) return false;
    this.locked = true;
    return true;
  }
  /** The login was cancelled or failed: saving goes on, with anything that waited. */
  unlock() {
    this.locked = false;
    if (this.unsaved) void this.save();
  }

  private async flush() {
    let asked = false; // after another tab's write the balance is asked again, with a change of 0 if need be
    while (this.dirty) {
      this.dirty = false;
      const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
      const value: SaveData = { ...JSON.parse(JSON.stringify(this.data)), id };
      const delta = this.dare ? this.data.coins - this.acked : 0;
      try {
        const r = await this.backend.set(SAVE_KEY, value, this.revision, this.dare && (delta || asked) ? delta : undefined);
        this.revision = r.revision;
        this.carry = 0;
        this.lost = [];
        if (!this.dirty) this.unsaved = false;
        if (this.dare && (delta || asked)) {
          // Keep changes made while this save was on its way; DareHop's balance never goes below 0.
          const since = this.data.coins - (this.acked + delta);
          this.acked = r.coins ?? this.acked + delta;
          this.data.coins = Math.max(0, this.acked + since);
          this.onCoins?.(this.data.coins);
        }
      } catch (e) {
        this.lost.push({ id, delta });
        if ((e as { code?: string })?.code === 'save_conflict') {
          // Another write came first: take its revision and write ours on top (1.3: with the stricter Coin ad limit).
          try {
            const r = await this.backend.get(SAVE_KEY), theirs = migrate(r.value);
            this.revision = r.revision;
            mergeCoinAds(this.data, theirs);
            if (this.dare) this.recount(theirs);
            asked = true;
            this.lost = [];
            this.dirty = true;
          } catch { /* give up this round */ }
        }
      }
    }
  }

  /** 1.4, after a conflict: what is already on DareHop, and which guest coins the stored save still holds. */
  private recount(theirs: SaveData) {
    const mine = this.lost.find((w) => w.id === theirs.id);
    // Our own write landed and only its answer was lost: its change, guest coins included, has been counted.
    if (mine) {
      this.acked = Math.max(0, this.acked + mine.delta);
      this.carry = 0;
      return;
    }
    const now = guestCoins(theirs);
    this.data.coins = Math.max(0, this.data.coins + now - this.carry);
    this.carry = now;
    this.onCoins?.(this.data.coins);
  }
}

/** Coins a save still holds from playing as a guest. After coinsMoved they are only a copy of DareHop's balance. */
const guestCoins = (s: SaveData) => (s.coinsMoved ? 0 : s.coins);

/** In-memory backend with real revisions (tests, and the last fallback). */
export class MemoryBackend implements Backend {
  map = new Map<string, { value: unknown; revision: number }>();
  async get(key: string) { return this.map.get(key) ?? { value: null, revision: 0 }; }
  /** A fake DareHop Coin balance (tests): coinsDelta is added, never below 0. */
  coins = 0;
  async set(key: string, value: unknown, expectedRevision: number, coinsDelta?: number) {
    const cur = this.map.get(key)?.revision ?? 0;
    if (cur !== expectedRevision) throw Object.assign(new Error('conflict'), { code: 'save_conflict' });
    this.map.set(key, { value: JSON.parse(JSON.stringify(value)), revision: cur + 1 });
    if (coinsDelta === undefined) return { revision: cur + 1 };
    this.coins = Math.max(0, this.coins + coinsDelta);
    return { revision: cur + 1, coins: this.coins };
  }
}
