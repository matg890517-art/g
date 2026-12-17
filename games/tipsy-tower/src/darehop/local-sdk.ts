/*
 * local-sdk.ts — the local fallback used when the DareHop SDK is missing (the playable test link,
 * which is the same build without the SDK line) or answers "none" (a page on another host).
 *
 * It answers the same calls with the same rules as the real SDK, so the game code has one path:
 * saves go to localStorage with real revisions and save_conflict, one round at a time, no Coins
 * economy (the player counts as a guest, so Coins stay in the save), no ads and no login.
 */
import type { DareHopAdStatus, DareHopCapability, DareHopErrorCode, DareHopInit, DareHopSettings } from "./sdk-types";

/** The part of the SDK the shell uses. Both the real `window.DareHop` and LocalSdk fit it. */
export interface SdkLike {
  readonly mode: "host" | "test" | "none" | "local";
  init(): Promise<DareHopInit>;
  /** SDK 1.3: login() opens DareHop's login window. Missing in older SDK files and in the local fallback. */
  player?: { login?(): Promise<unknown> };
  storage: {
    get<T = unknown>(key: string): Promise<{ key: string; value: T | null; revision: number }>;
    set(key: string, value: unknown, opts?: { expectedRevision?: number; coinsDelta?: number }): Promise<{ key: string; revision: number; coins?: number }>;
    remove(key: string, opts?: { expectedRevision?: number }): Promise<{ key: string; removed: boolean }>;
  };
  game: {
    loading(progress: number): void;
    gameplayStart(): void;
    gameplayStop(): void;
    start(): Promise<{ sessionId: string }>;
    end(sessionId: string, result?: { score?: number | null }): Promise<{ sessionId: string; status: string; note: string | null; credits: number }>;
  };
  economy: {
    getCoins(): Promise<{ coins: number }>;
    getPackages(): Promise<{ packages: { id: string; title: string; credits: number; coins: number }[] }>;
    buyPackage(id: string): Promise<{ packageId: string; coins: number; coinsTotal: number; creditsSpent: number }>;
  };
  analytics: { event(name: string, data?: Record<string, unknown>): Promise<unknown> };
  /** SDK 1.2 ads, shown by DareHop. Missing on older SDK files and in the local fallback (no ads there). */
  ads?: {
    readonly enabled: boolean;
    break(placement?: string): Promise<{ shown: boolean; status: DareHopAdStatus }>;
    rewarded(placement?: string): Promise<{ rewarded: boolean; shown: boolean; status: DareHopAdStatus }>;
  };
  on(name: string, fn: (data: any) => void): () => void;
}

/** Error with the same shape as DareHopError. */
export class ShellError extends Error {
  name = "DareHopError" as const;
  constructor(public code: DareHopErrorCode, message: string, public details: Record<string, unknown> | null = null, public retryable = false) {
    super(message);
  }
}

/** Minimal Storage interface so tests can pass an in-memory store. */
export interface KeyValue { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

/** In-memory KeyValue (tests, or browsers with storage blocked). */
export function memoryStore(): KeyValue {
  const m = new Map<string, string>();
  return { getItem: (k) => (m.has(k) ? m.get(k)! : null), setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

/** localStorage when usable, otherwise memory. */
export function browserStore(): KeyValue {
  try {
    const s = globalThis.localStorage;
    const t = "__dh_probe";
    s.setItem(t, "1");
    s.removeItem(t);
    return s;
  } catch {
    return memoryStore();
  }
}

export class LocalSdk implements SdkLike {
  readonly mode = "local" as const;
  private open: string | null = null;
  private n = 0;
  private listeners = new Map<string, Set<(d: any) => void>>();
  private settings: DareHopSettings = { muted: false, language: "en" };

  /** @param gameId Used to keep each game's local saves apart (prefix `dh:local:<gameId>:`). */
  constructor(private gameId: string, private store: KeyValue = browserStore()) {}

  private k(kind: "v" | "r", key: string) { return `dh:local:${this.gameId}:${kind}:${key}`; }
  private rev(key: string) { return Number(this.store.getItem(this.k("r", key)) || 0); }

  async init(): Promise<DareHopInit> {
    const caps: DareHopCapability[] = ["player.read", "storage.read", "storage.write", "game.session", "game.score.submit", "analytics.event"];
    return {
      playerId: "p_local", signedIn: false, protocol: 1, hostVersion: "local", environment: "test", capabilities: caps,
      player: { id: "p_local", status: "guest", storage: "local" }, settings: { ...this.settings },
    };
  }

  storage = {
    get: async <T,>(key: string) => {
      const raw = this.store.getItem(this.k("v", key));
      return { key, value: raw == null ? null : (JSON.parse(raw) as T), revision: this.rev(key) };
    },
    set: async (key: string, value: unknown, opts: { expectedRevision?: number; coinsDelta?: number } = {}) => {
      if (!key || key.length > 64) throw new ShellError("invalid_request", "key must be 1–64 characters");
      const json = JSON.stringify(value);
      if (json.length > 64 * 1024) throw new ShellError("save_too_large", "save is over 64 KB");
      const cur = this.rev(key);
      if (opts.expectedRevision !== undefined && opts.expectedRevision !== cur)
        throw new ShellError("save_conflict", "the save changed", { currentRevision: cur });
      // A guest: coinsDelta is dropped, like the real SDK does for guests.
      this.store.setItem(this.k("v", key), json);
      this.store.setItem(this.k("r", key), String(cur + 1));
      return { key, revision: cur + 1 };
    },
    remove: async (key: string, opts: { expectedRevision?: number } = {}) => {
      const cur = this.rev(key);
      if (opts.expectedRevision !== undefined && opts.expectedRevision !== cur)
        throw new ShellError("save_conflict", "the save changed", { currentRevision: cur });
      const had = this.store.getItem(this.k("v", key)) != null;
      this.store.removeItem(this.k("v", key));
      this.store.removeItem(this.k("r", key));
      return { key, removed: had };
    },
  };

  game = {
    loading: (_p: number) => {},
    gameplayStart: () => {},
    gameplayStop: () => {},
    start: async () => {
      if (this.open) throw new ShellError("session_already_open", "a round is open", { sessionId: this.open });
      this.open = `local-${++this.n}`;
      return { sessionId: this.open };
    },
    end: async (sessionId: string) => {
      if (sessionId !== this.open) throw new ShellError("session_not_found", "no such round");
      this.open = null;
      return { sessionId, status: "test", note: null, credits: 0 };
    },
  };

  economy = {
    getCoins: async (): Promise<{ coins: number }> => { throw new ShellError("capability_denied", "no Coins economy in local mode"); },
    getPackages: async (): Promise<{ packages: { id: string; title: string; credits: number; coins: number }[] }> => { throw new ShellError("capability_denied", "no Coins economy in local mode"); },
    buyPackage: async (_id: string): Promise<{ packageId: string; coins: number; coinsTotal: number; creditsSpent: number }> => { throw new ShellError("capability_denied", "no Coins economy in local mode"); },
  };

  analytics = { event: async () => null };

  on(name: string, fn: (d: any) => void) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name)!.add(fn);
    return () => this.listeners.get(name)!.delete(fn);
  }

  /** Simulates a DareHop event (tests and the console helper's `emit`). */
  emit(name: string, data: any = {}) {
    if (name === "settings") this.settings = { ...this.settings, ...data };
    this.listeners.get(name)?.forEach((f) => f(data));
  }
}
