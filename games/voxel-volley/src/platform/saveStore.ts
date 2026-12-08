/**
 * One save object per game, written with expectedRevision every time, and Coins sent as coinsDelta.
 * Coins: on DareHop (signed in + grant) the balance lives on DareHop and the game sends changes;
 * otherwise (guests, playable test link) the Coins live inside the save.
 */
import type { Platform } from "./darehop";

export interface BaseSave {
  /** Coins kept in the save (guests / no grant). */
  coins: number;
  /** Random id of the last write, to detect a write that arrived but whose answer got lost. */
  _wid?: string;
}

const KEY = "save";

export class SaveStore<T extends BaseSave> {
  data: T;
  private revision = 0;
  /** Coins earned − spent since the last save (DareHop mode). */
  private pendingDelta = 0;
  /** Balance DareHop reported last. */
  private remoteCoins = 0;
  private writing: Promise<void> | null = null;
  private again = false;
  private listeners: (() => void)[] = [];

  constructor(
    private platform: Platform,
    private defaults: () => T,
    /** Combines the save on the server (another tab or device) with ours after a conflict. */
    private merge: (mine: T, theirs: T) => T,
  ) {
    this.data = defaults();
  }

  onChange(f: () => void) {
    this.listeners.push(f);
  }

  private changed() {
    this.listeners.forEach((f) => f());
  }

  async load() {
    try {
      const r = await this.platform.storageGet<T>(KEY);
      this.revision = r.revision;
      if (r.value) this.data = { ...this.defaults(), ...r.value };
    } catch (e) {
      console.warn("load failed", e);
    }
    const c = await this.platform.getCoins();
    if (c !== null) this.remoteCoins = c;
    this.changed();
  }

  get coins(): number {
    return this.platform.coinsOnDareHop ? Math.max(0, this.remoteCoins + this.pendingDelta) : this.data.coins;
  }

  addCoins(n: number) {
    if (this.platform.coinsOnDareHop) this.pendingDelta += n;
    else this.data.coins = Math.max(0, this.data.coins + n);
    this.changed();
  }

  /** Spends Coins if there are enough. */
  spend(n: number): boolean {
    if (this.coins < n) return false;
    this.addCoins(-n);
    return true;
  }

  /** After a DareHop purchase: the new balance from DareHop. */
  setRemoteCoins(total: number) {
    this.remoteCoins = total;
    this.changed();
  }

  /** Test helper: set the balance shown to n. */
  setCoins(n: number) {
    if (this.platform.coinsOnDareHop) this.pendingDelta = n - this.remoteCoins;
    else this.data.coins = n;
    this.changed();
    void this.save();
  }

  /** Writes now (queued behind a running write). */
  save(): Promise<void> {
    if (this.writing) {
      this.again = true;
      return this.writing;
    }
    this.writing = this.write().finally(() => {
      this.writing = null;
      if (this.again) {
        this.again = false;
        void this.save();
      }
    });
    return this.writing;
  }

  private async write() {
    for (let attempt = 0; attempt < 4; attempt++) {
      const wid = Math.random().toString(36).slice(2, 10);
      this.data._wid = wid;
      const sent = this.pendingDelta;
      try {
        const r = await this.platform.storageSet(KEY, this.data, this.revision, sent || undefined);
        this.revision = r.revision;
        this.pendingDelta -= sent;
        if (typeof r.coins === "number") this.remoteCoins = r.coins;
        this.changed();
        return;
      } catch (e: unknown) {
        const code = (e as { code?: string }).code;
        if (code !== "save_conflict") {
          console.warn("save failed", code ?? e);
          return; // keep pendingDelta for the next save
        }
        const cur = await this.platform.storageGet<T>(KEY);
        if (cur.value && cur.value._wid === wid) {
          // Our write arrived; only the answer was lost. Its coin change is already counted.
          this.revision = cur.revision;
          this.pendingDelta -= sent;
          const c = await this.platform.getCoins();
          if (c !== null) this.remoteCoins = c;
          return;
        }
        this.revision = cur.revision;
        if (cur.value) this.data = this.merge(this.data, { ...this.defaults(), ...cur.value });
      }
    }
  }

  async reset() {
    const coins = this.platform.coinsOnDareHop ? undefined : 0;
    this.data = this.defaults();
    if (coins !== undefined) this.data.coins = coins;
    this.changed();
    await this.save();
  }
}
