// Revision-checked key/value saves. Two backends: the DareHop SDK (storage.get/set with
// expectedRevision, docs/sdk.md) and browser localStorage for local tests without the SDK.
// Writes to one key run one at a time; a save_conflict (another tab or device wrote) is resolved by
// reading the new revision and writing again, because this game's newest state always wins.

export interface Saved { value: unknown; revision: number }

export interface Backend {
  get(key: string): Promise<Saved>;
  /** Rejects with an error whose `code` is "save_conflict" when the revision does not match. */
  set(key: string, value: unknown, expectedRevision: number): Promise<{ revision: number }>;
}

type KV = Pick<Storage, 'getItem' | 'setItem'>;

/** localStorage backend with real revisions, so it behaves like DareHop's storage. */
export class LocalBackend implements Backend {
  constructor(private kv: KV | null, private prefix = '') {}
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
  async set(key: string, value: unknown, expectedRevision: number) {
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
  async set(key: string, value: unknown, expectedRevision: number) {
    const r = await this.sdk.storage.set(key, value, { expectedRevision });
    return { revision: r.revision };
  }
}

export interface DareHopLike {
  storage: {
    get(key: string): Promise<{ value: unknown; revision: number }>;
    set(key: string, value: unknown, opts?: { expectedRevision?: number }): Promise<{ revision: number }>;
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
      console.warn('[ludo] load failed', key, (e as { code?: string })?.code);
      return null;
    }
  }

  /** Queues a write of `value` (null clears it). Resolves when written (or given up). */
  save(key: string, value: unknown): Promise<void> {
    const run = async () => {
      for (let tries = 0; tries < 4; tries++) {
        try {
          const r = await this.backend.set(key, value, this.revs.get(key) ?? 0);
          this.revs.set(key, r.revision);
          return;
        } catch (e) {
          const err = e as { code?: string; retryable?: boolean; details?: { currentRevision?: number } };
          if (err?.code === 'save_conflict') {
            const cur = err.details?.currentRevision;
            if (typeof cur === 'number') this.revs.set(key, cur);
            else { try { this.revs.set(key, (await this.backend.get(key)).revision); } catch { /* retry below */ } }
            continue;
          }
          if (err?.retryable) { await new Promise((r) => setTimeout(r, 800 * (tries + 1))); continue; }
          console.warn('[ludo] save failed', key, err?.code);
          return;
        }
      }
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
