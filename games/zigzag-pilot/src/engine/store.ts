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
  /** Called whenever the coins shown should change (a save came back, a package was bought). */
  onCoins: ((coins: number) => void) | null = null;

  constructor(private backend: Backend) {}

  /** Turns DareHop Coins on with the balance from economy.getCoins(). Coins kept in an older save move over once. */
  useDareCoins(balance: number) {
    const carry = this.data.coinsMoved ? 0 : this.data.coins;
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

  /** Saves the current data (coalesces rapid calls). */
  save(): Promise<void> {
    this.dirty = true;
    if (!this.writing) this.writing = this.flush().finally(() => { this.writing = null; });
    return this.writing;
  }

  private async flush() {
    while (this.dirty) {
      this.dirty = false;
      const value = JSON.parse(JSON.stringify(this.data));
      const delta = this.dare ? this.data.coins - this.acked : 0;
      try {
        const r = await this.backend.set(SAVE_KEY, value, this.revision, delta ? delta : undefined);
        this.revision = r.revision;
        if (this.dare && delta) {
          // Keep changes made while this save was on its way; DareHop's balance never goes below 0.
          const since = this.data.coins - (this.acked + delta);
          this.acked = r.coins ?? this.acked + delta;
          this.data.coins = Math.max(0, this.acked + since);
          this.onCoins?.(this.data.coins);
        }
      } catch (e) {
        if ((e as { code?: string })?.code === 'save_conflict') {
          // Another tab wrote in between: take its revision and write ours on top (1.3: with the stricter Coin ad limit).
          try {
            const theirs = await this.backend.get(SAVE_KEY);
            this.revision = theirs.revision;
            mergeCoinAds(this.data, migrate(theirs.value));
            this.dirty = true;
          } catch { /* give up this round */ }
        }
      }
    }
  }
}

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
