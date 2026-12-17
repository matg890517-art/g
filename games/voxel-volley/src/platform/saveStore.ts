/**
 * One save object per game, written with expectedRevision every time, and Coins sent as coinsDelta.
 * Coins: on DareHop (signed in + grant) the balance lives on DareHop and the game sends changes;
 * otherwise (guests, playable test link) the Coins live inside the save. `data.coins` is never a copy of
 * DareHop's balance, so Coins found in an account's save were earned as a guest: takeGuestCoins moves them
 * to the balance, once, in the write that empties them.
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
  /** Something is not stored yet (a write is due, running or failed). */
  private unsaved = false;
  /** Nothing is written: the login window is open, or the player logged in and this page is about to go. */
  private locked = false;
  /** Guest Coins inside pendingDelta that the stored save still holds. */
  private guestCoins = 0;
  /** Writes that got no answer: they may have arrived. */
  private lost: { wid: string; delta: number }[] = [];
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

  /** After loading: Coins in the save of a signed-in player go to the DareHop balance. */
  takeGuestCoins() {
    if (!this.platform.coinsOnDareHop || !(this.data.coins > 0)) return;
    this.countGuestCoins(this.data.coins);
    this.data.coins = 0;
    this.changed();
    void this.save();
  }

  /** `n` = the guest Coins the stored save holds now; the next write moves exactly these. */
  private countGuestCoins(n: number) {
    this.pendingDelta += n - this.guestCoins;
    this.guestCoins = n;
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
    if (this.platform.coinsOnDareHop) {
      this.pendingDelta = n - this.remoteCoins;
      this.guestCoins = 0;
    }
    else this.data.coins = n;
    this.changed();
    void this.save();
  }

  /** Writes now (queued behind a running write, or until a login window closes). */
  save(): Promise<void> {
    this.unsaved = true;
    if (this.locked) return Promise.resolve();
    if (this.writing) {
      this.again = true;
      return this.writing;
    }
    this.unsaved = false;
    this.writing = this.write()
      .catch(() => false)
      .then((ok) => {
        if (!ok) this.unsaved = true;
        this.writing = null;
        if (this.again) {
          this.again = false;
          void this.save();
        }
      });
    return this.writing;
  }

  /**
   * Before a login: waits until everything is stored, then writes nothing more until unlock(), because DareHop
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

  /** True once everything is stored. */
  private async write(): Promise<boolean> {
    for (let attempt = 0; attempt < 4; attempt++) {
      const wid = Math.random().toString(36).slice(2, 10);
      this.data._wid = wid;
      const sent = this.pendingDelta;
      try {
        const r = await this.platform.storageSet(KEY, this.data, this.revision, sent || undefined);
        this.revision = r.revision;
        this.pendingDelta -= sent;
        this.guestCoins = 0;
        this.lost = [];
        if (typeof r.coins === "number") this.remoteCoins = r.coins;
        this.changed();
        return true;
      } catch (e: unknown) {
        this.lost.push({ wid, delta: sent });
        const code = (e as { code?: string }).code;
        if (code !== "save_conflict") {
          console.warn("save failed", code ?? e);
          return false; // pendingDelta stays for the next save
        }
        const cur = await this.platform.storageGet<T>(KEY);
        this.revision = cur.revision;
        const mine = cur.value ? this.lost.find((w) => w.wid === cur.value!._wid) : undefined;
        if (mine) {
          // That write arrived; only its answer was lost. Its Coin change is already counted.
          this.pendingDelta -= mine.delta;
          this.guestCoins = 0;
          this.lost = [];
          const c = await this.platform.getCoins();
          this.remoteCoins = c ?? Math.max(0, this.remoteCoins + mine.delta);
          this.changed();
          if (mine.wid === wid) return true;
          continue; // an older write: the newest progress still has to go
        }
        if (!cur.value) continue;
        // Another tab or device wrote. Guest Coins are moved only as far as that save still holds them.
        this.lost = [];
        const theirs = { ...this.defaults(), ...cur.value };
        this.data = this.merge(this.data, theirs);
        if (this.platform.coinsOnDareHop) {
          this.countGuestCoins(Math.max(0, theirs.coins));
          this.data.coins = 0;
        }
      }
    }
    return false;
  }

  async reset() {
    const coins = this.platform.coinsOnDareHop ? undefined : 0;
    this.data = this.defaults();
    if (coins !== undefined) this.data.coins = coins;
    this.changed();
    await this.save();
  }
}
