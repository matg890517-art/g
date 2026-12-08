/*
 * save.ts — one save key per game, with Coins.
 *
 * Rules it follows (GAME ECOSYSTEM rules + docs/sdk.md):
 * - Every write uses expectedRevision, so a change is never counted twice.
 * - Coins: the game keeps a running change (earned − spent since the last save) and sends it as
 *   coinsDelta with the save, only when DareHop Coins are on (grant + signed-in player).
 *   Guests and the local fallback keep their Coins inside the save (`coins` field).
 * - Each write carries a random id (`sid`). On save_conflict the stored save is read: if it holds
 *   our id, the write did arrive (its answer was lost) and its Coins are already counted; otherwise
 *   the two saves are merged with the game's merge() and the write is tried again.
 * - Writes are queued: one in flight at a time; changes made meanwhile go in the next write.
 */
import type { Platform } from "./platform";

/** What the shell stores around the game's own data. */
export interface SaveEnvelope<T> {
  v: number;       // save format version of the game data (for migrate)
  sid: string;     // random id of the write that stored this save
  coins: number;   // Coins balance for guests / local mode (ignored when DareHop Coins are on)
  data: T;
}

export interface SaveOptions<T> {
  key?: string;                          // default "progress"
  version: number;                       // bump when the data shape changes
  defaults: () => T;
  /** Turn an older or partial save into the current shape. Default: defaults() merged with the stored object. */
  migrate?: (stored: any, storedVersion: number) => T;
  /** Combine a save written elsewhere (other tab/device) with ours. Default: ours wins. */
  merge?: (remote: T, local: T) => T;
  /** Starting Coins for a new guest save. */
  startCoins?: number;
  /** Milliseconds to wait before writing after a change (batches quick changes). Default 300. */
  debounceMs?: number;
}

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export class SaveStore<T> {
  private key: string;
  private rev = 0;
  private env!: SaveEnvelope<T>;
  /** Coins earned − spent not yet sent (DareHop Coins mode only). */
  private pending = 0;
  /** Balance DareHop last reported (DareHop Coins mode only). */
  private server = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight: Promise<void> | null = null;
  private dirty = false;
  private coinFns = new Set<(c: number) => void>();
  /** Last write error that was not a conflict (shown by the console helper). */
  lastError: unknown = null;

  constructor(private platform: Platform, private o: SaveOptions<T>) {
    this.key = o.key ?? "progress";
  }

  /** Reads the save (and the Coin balance). Call once after Platform.create. */
  async load(): Promise<T> {
    let stored: { value: any; revision: number } = { value: null, revision: 0 };
    try { stored = await this.platform.sdk.storage.get(this.key); } catch (e) { console.warn("[shell] save read failed", e); }
    this.rev = stored.revision;
    this.env = this.fromStored(stored.value);
    if (this.platform.coinsEnabled) {
      try { this.server = (await this.platform.sdk.economy.getCoins()).coins; } catch { this.server = 0; }
    }
    return this.env.data;
  }

  private fromStored(value: any): SaveEnvelope<T> {
    const fresh = (): SaveEnvelope<T> => ({ v: this.o.version, sid: "", coins: this.o.startCoins ?? 0, data: this.o.defaults() });
    if (!value || typeof value !== "object" || !("data" in value)) return fresh();
    const data = this.o.migrate ? this.o.migrate(value.data, value.v ?? 0) : ({ ...this.o.defaults(), ...value.data } as T);
    return { v: this.o.version, sid: String(value.sid ?? ""), coins: Math.max(0, Number(value.coins) || 0), data };
  }

  /** The game's data. Change it only through update() so it gets saved. */
  get data(): T { return this.env.data; }
  get revision() { return this.rev; }

  /** Change the data and schedule a save. */
  update(fn: (d: T) => void) { fn(this.env.data); this.schedule(); }

  // ---------- Coins ----------
  get coins(): number { return this.platform.coinsEnabled ? Math.max(0, this.server + this.pending) : this.env.coins; }
  onCoins(fn: (c: number) => void) { this.coinFns.add(fn); fn(this.coins); return () => this.coinFns.delete(fn); }
  private coinsChanged() { const c = this.coins; this.coinFns.forEach((f) => f(c)); }
  /** Adds earned Coins (whole number > 0) and schedules a save. */
  earn(n: number, reason = "") {
    n = Math.floor(n); if (n <= 0) return;
    if (this.platform.coinsEnabled) this.pending += n; else this.env.coins += n;
    this.platform.event("coins_earn", { n, reason });
    this.coinsChanged(); this.schedule();
  }
  /** Spends Coins if the player has enough. Returns false (and changes nothing) otherwise. */
  spend(n: number, reason = ""): boolean {
    n = Math.floor(n); if (n <= 0) return true;
    if (this.coins < n) return false;
    if (this.platform.coinsEnabled) this.pending -= n; else this.env.coins -= n;
    this.platform.event("coins_spend", { n, reason });
    this.coinsChanged(); this.schedule();
    return true;
  }
  /** Test helper: makes the balance exactly n (sends the difference as a change). */
  setCoins(n: number) {
    n = Math.max(0, Math.floor(n));
    if (this.platform.coinsEnabled) this.pending += n - this.coins; else this.env.coins = n;
    this.coinsChanged(); this.schedule();
  }
  /** Coin packages from DareHop (empty when Coins can't be bought here). Prices are never hardcoded. */
  async packages() {
    if (!this.platform.canBuyCoins) return [];
    try { return (await this.platform.sdk.economy.getPackages()).packages; } catch { return []; }
  }
  /** Asks DareHop to sell a package. Returns true when bought; false when cancelled or refused. */
  async buy(packageId: string): Promise<boolean> {
    if (!this.platform.canBuyCoins) return false;
    await this.flush();
    try {
      const r = await this.platform.sdk.economy.buyPackage(packageId);
      this.server = r.coinsTotal;
      this.coinsChanged();
      return true;
    } catch (e: any) {
      if (e?.code !== "cancelled") console.warn("[shell] buyPackage", e?.code ?? e);
      return false;
    }
  }

  // ---------- writing ----------
  private schedule() {
    this.dirty = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, this.o.debounceMs ?? 300);
  }

  /** Writes now (waits for a write in flight first). Safe to call any time, e.g. on level end. */
  async flush(): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    while (this.inFlight) await this.inFlight;
    if (!this.dirty) return;
    this.dirty = false;
    this.inFlight = this.write().finally(() => { this.inFlight = null; });
    await this.inFlight;
  }

  /** A write whose answer never came: its id and the Coins change it carried. */
  private unconfirmed: { sid: string; sent: number } | null = null;

  private async write() {
    const st = this.platform.sdk.storage;
    for (let attempt = 0; attempt < 4; attempt++) {
      const sent = this.platform.coinsEnabled ? this.pending : 0;
      const sid = rid();
      const value: SaveEnvelope<T> = { ...this.env, sid };
      try {
        const r = await st.set(this.key, value, sent ? { expectedRevision: this.rev, coinsDelta: sent } : { expectedRevision: this.rev });
        this.rev = r.revision; this.env.sid = sid; this.pending -= sent; this.unconfirmed = null;
        if (r.coins !== undefined) this.server = r.coins;
        this.lastError = null;
        if (sent) this.coinsChanged();
        return;
      } catch (e: any) {
        if (e?.code !== "save_conflict") {
          // No usable answer: the write may or may not have arrived. Remember it; the next
          // write will get save_conflict if it did, and we will recognise our own id.
          this.unconfirmed = { sid, sent };
          this.lastError = e; this.dirty = true;
          if (e?.retryable) setTimeout(() => void this.flush(), 3000);
          else console.warn("[shell] save failed", e?.code ?? e);
          return;
        }
        let cur: { value: any; revision: number };
        try { cur = await st.get(this.key); } catch (e2) { this.lastError = e2; this.dirty = true; return; }
        this.rev = cur.revision;
        if (this.unconfirmed && cur.value?.sid === this.unconfirmed.sid) {
          // The earlier write arrived; only its answer was lost. Its Coins change is already counted.
          this.pending -= this.unconfirmed.sent;
          this.env.sid = this.unconfirmed.sid;
          this.unconfirmed = null;
          if (this.platform.coinsEnabled) { try { this.server = (await this.platform.sdk.economy.getCoins()).coins; this.pending = Math.max(this.pending, -this.server); } catch { /* keep */ } }
          this.coinsChanged();
          continue; // write the newer data (and any newer change) on top
        }
        this.unconfirmed = null;
        const remote = this.fromStored(cur.value);
        const merge = this.o.merge ?? ((_r: T, l: T) => l);
        this.env.data = merge(remote.data, this.env.data);
        if (!this.platform.coinsEnabled) this.env.coins = Math.max(this.env.coins, remote.coins);
      }
    }
    this.dirty = true;
    console.warn("[shell] save kept conflicting; will try again on the next change");
  }

  /** Deletes the save (console helper resetSave). Coins held by DareHop are not touched. */
  async reset() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    while (this.inFlight) await this.inFlight;
    try { await this.platform.sdk.storage.remove(this.key); } catch { /* ignore */ }
    this.rev = 0; this.pending = 0; this.dirty = false;
    this.env = this.fromStored(null);
    this.coinsChanged();
  }
}
