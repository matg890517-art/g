// Revision-checked key/value saves. Two backends: the DareHop SDK (storage.get/set with
// expectedRevision, docs/sdk.md) and browser localStorage for local tests without the SDK.
// Writes to one key run one at a time; a save_conflict (another tab or device wrote) is resolved by
// reading the new revision and writing again, because this game's newest state always wins.

export interface Saved { value: unknown; revision: number }

export interface Backend {
  get(key: string): Promise<Saved>;
  /**
   * Rejects with an error whose `code` is "save_conflict" when the revision does not match. `coinsDelta` (DareHop
   * only) is added to the player's Coins together with the save; the answer's `coins` is DareHop's new balance.
   */
  set(key: string, value: unknown, expectedRevision: number, coinsDelta?: number): Promise<{ revision: number; coins?: number }>;
}

/**
 * How a save carries the player's Coin change (DareHop Coins). `pending` is the change since the last accepted
 * save; `accepted` is told of every save that was stored, with the change it carried (0 too) and DareHop's balance,
 * when known; `refresh` re-reads the balance.
 */
export interface CoinChannel {
  pending(): number;
  accepted(sent: number, balance?: number): void;
  refresh(): Promise<void>;
}

type KV = Pick<Storage, 'getItem' | 'setItem'>;

/** localStorage backend with real revisions, so it behaves like DareHop's storage. */
export class LocalBackend implements Backend {
  constructor(private kv: KV | null, private prefix = 'stretchbug:') {}
  private read(key: string): Saved {
    try {
      const raw = this.kv?.getItem(this.prefix + key);
      if (!raw) return { value: null, revision: 0 };
      const p = JSON.parse(raw) as Saved;
      return { value: p.value ?? null, revision: Number(p.revision) || 0 };
    } catch {
      return { value: null, revision: 0 };
    }
  }
  async get(key: string) { return this.read(key); }
  async set(key: string, value: unknown, expectedRevision: number, _coinsDelta?: number) {
    const cur = this.read(key);
    if (cur.revision !== expectedRevision) {
      const e = new Error('save_conflict') as Error & { code: string };
      e.code = 'save_conflict';
      throw e;
    }
    const revision = cur.revision + 1;
    try { this.kv?.setItem(this.prefix + key, JSON.stringify({ value, revision })); } catch { /* storage full or blocked */ }
    return { revision };
  }
}

/** The DareHop SDK's storage as a Backend. */
export class SdkBackend implements Backend {
  constructor(private sdk: DareHopLike) {}
  async get(key: string) {
    const r = await this.sdk.storage.get(key);
    return { value: r.value, revision: r.revision || 0 };
  }
  async set(key: string, value: unknown, expectedRevision: number, coinsDelta?: number) {
    const opts: { expectedRevision: number; coinsDelta?: number } = { expectedRevision };
    if (coinsDelta) opts.coinsDelta = coinsDelta;
    const r = await this.sdk.storage.set(key, value, opts);
    return { revision: r.revision, coins: r.coins };
  }
}

export interface DareHopLike {
  storage: {
    get(key: string): Promise<{ value: unknown; revision: number }>;
    set(key: string, value: unknown, opts?: { expectedRevision?: number; coinsDelta?: number }): Promise<{ revision: number; coins?: number }>;
  };
}

export class Store {
  private revs = new Map<string, number>();
  private chains = new Map<string, Promise<unknown>>();
  constructor(public backend: Backend) {}

  async load<T = unknown>(key: string): Promise<T | null> {
    try {
      const r = await this.backend.get(key);
      this.revs.set(key, r.revision);
      return (r.value ?? null) as T | null;
    } catch (e) {
      console.warn('[stretchbug] load failed', key, (e as { code?: string })?.code);
      return null;
    }
  }

  /** The revision of `key` as last seen (0: nothing is stored). */
  revision(key: string): number { return this.revs.get(key) ?? 0; }

  private gate: Promise<void> | null = null;
  private openGate: (() => void) | null = null;
  /** While on, nothing is written: saves wait in their queue. Off again: they go out. (Login, see darehop.ts.) */
  hold(on: boolean) {
    if (on && !this.gate) this.gate = new Promise((r) => { this.openGate = r; });
    if (!on) { this.openGate?.(); this.gate = this.openGate = null; }
  }

  /** Saves that got no answer, per key: the random id written into each and the Coin change it carried. */
  private unanswered = new Map<string, { sid: string; sent: number }[]>();

  /**
   * Queues a write of `value` (null clears it). Resolves true when written, false when given up.
   *
   * With `coins`, the save also carries the player's Coin change since the last accepted save (DareHop adds it to
   * the balance together with the save). A change is added, so it must reach DareHop once: every write uses the
   * last revision seen, so a second copy fails with save_conflict; and an object value gets a random `sid`. When a
   * write gets no answer, the next one conflicts, and if the stored save holds that `sid` the lost write did arrive
   * and its change is already counted (DareHop's own games do the same, docs/ECONOMY.md section 9).
   *
   * `onConflict` gets the save another tab or device stored, and may change `value` before it is written again.
   */
  save(key: string, value: unknown, coins?: CoinChannel, onConflict?: (stored: unknown) => void): Promise<boolean> {
    const run = async () => {
      for (let tries = 0; tries < 4; tries++) {
        while (this.gate) await this.gate;
        const sent = coins ? coins.pending() : 0;
        const sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
        const body = value && typeof value === 'object' ? { ...(value as object), sid } : value;
        try {
          const r = await this.backend.set(key, body, this.revs.get(key) ?? 0, sent || undefined);
          this.revs.set(key, r.revision);
          this.unanswered.delete(key);
          coins?.accepted(sent, r.coins);
          return true;
        } catch (e) {
          const err = e as { code?: string; retryable?: boolean; };
          if (err?.code === 'save_conflict') {
            try {
              const cur = await this.backend.get(key);
              const storedSid = (cur.value as { sid?: string } | null)?.sid;
              for (const u of this.unanswered.get(key) ?? []) if (coins && u.sid === storedSid) coins.accepted(u.sent);
              this.unanswered.delete(key);
              this.revs.set(key, cur.revision);
              onConflict?.(cur.value);
              if (coins) await coins.refresh();
            } catch {
              // Not read: keep the old revision, so the next try conflicts again instead of writing over a save
              // that may already hold this Coin change.
              await new Promise((r) => setTimeout(r, 800 * (tries + 1)));
            }
            continue;
          }
          // no answer or another error: remember what this write carried; the next write sorts out whether it arrived
          const list = this.unanswered.get(key) ?? [];
          list.push({ sid, sent });
          this.unanswered.set(key, list);
          if (err?.retryable || err?.code === 'timeout' || err?.code === 'network_error') {
            await new Promise((r) => setTimeout(r, 800 * (tries + 1)));
            continue;
          }
          console.warn('[stretchbug] save failed', key, err?.code);
          return false;
        }
      }
      return false;
    };
    const prev = this.chains.get(key) ?? Promise.resolve();
    const p = prev.then(run, run);
    this.chains.set(key, p.catch(() => {}));
    return p;
  }

  /** Waits for every queued write. */
  async flush(): Promise<void> {
    await Promise.all([...this.chains.values()]);
  }
}
