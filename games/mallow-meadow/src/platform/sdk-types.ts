/* Copied from the DareHop repo (packages/game-sdk/public/sdk.d.ts) as its guide says; only the global is made optional. */
/**
 * Type declarations for the DareHop game SDK (`/__darehop/sdk.js`).
 *
 * Standalone: copy this file into a TypeScript game (or reference it) to type `window.DareHop`.
 * Protocol: docs/SDK_Protocol.md. Guide: docs/sdk.md.
 */

/** Protocol error codes (SDK_Protocol.md §9). */
export type DareHopErrorCode =
  | "invalid_request" | "unknown_method" | "not_supported" | "capability_denied" | "not_initialized"
  | "unsupported_version" | "not_in_portal" | "timeout" | "session_already_open" | "session_not_found"
  | "save_conflict" | "save_too_large" | "not_signed_in" | "rate_limited" | "network_error" | "server_error" | "cancelled"
  | "package_not_found" | "insufficient_credits" | "wallet_locked";

/** Every rejected SDK promise rejects with this error. */
export interface DareHopError extends Error {
  name: "DareHopError";
  /** Machine-readable reason. */
  code: DareHopErrorCode;
  /** Whether trying again later may succeed (timeout, rate_limited, network_error, server_error). */
  retryable: boolean;
  /** Extras, e.g. `{ currentRevision }` for save_conflict or `{ sessionId }` for session_already_open. */
  details: Record<string, unknown> | null;
}

/** Things a game may be allowed to do. */
export type DareHopCapability =
  | "player.read" | "storage.read" | "storage.write" | "game.session" | "game.score.submit" | "analytics.event"
  // Granted per game by DareHop; not part of the default grant.
  | "economy.balance.read" | "economy.exchange";

/** The player as this game sees them. */
export interface DareHopPlayer {
  /** Per-game pseudonym ("p_…"): stable for this player in this game, different in every other game. Never the account id. */
  id: string;
  /** Signed in to DareHop, or a guest. */
  status: "guest" | "signed_in";
  /** Where saves go for this launch: this browser ("local") or the player's account ("cloud"). Fixed until the game reloads. */
  storage: "local" | "cloud";
}

/** Platform settings. `muted` takes priority over the game's own sound setting. */
export interface DareHopSettings { muted: boolean; language: string }

/**
 * Settings of test mode. Anything left out keeps its default (the first value). An unknown setting or value
 * makes `init` reject with "invalid_request" and a message that lists the correct ones.
 */
export interface DareHopTestMode {
  /** Who plays: "signed_in" (default) or "guest". */
  player?: "signed_in" | "guest";
  /** The Coins the player has each time the page loads: a whole number from 0 (default 1000). Guests have no Coins. */
  coins?: number;
  /** What `player.login()` does: "ask" (default) shows a test login window; the others answer at once. */
  login?: "ask" | "success" | "cancelled";
  /** How `economy.buyPackage()` ends: "success" (default), or rejected with that error code. */
  purchase?: "success" | "cancelled" | "insufficient_credits";
  /** How ads end: "viewed" (default), "dismissed" (closed early, no reward), "no_fill" (no ad), "disabled" (ads are off). */
  ads?: "viewed" | "dismissed" | "no_fill" | "disabled";
}

/** Options of `DareHop.init()`. */
export interface DareHopInitOptions {
  /**
   * The settings of test mode, where the SDK answers every call itself and nothing is sent to DareHop. `true` uses
   * every default. Test mode is always on when the game runs on your own computer; inside
   * DareHop, the developer console's preview included, it is ignored with a console warning and DareHop answers. These are the starting settings:
   * a click on the "Test mode" label in the game changes them while you test. With Vite, `testMode: import.meta.env.DEV` turns it off in the build by itself.
   */
  testMode?: boolean | DareHopTestMode;
}

/** Result of `DareHop.init()`. */
export interface DareHopInit {
  /** @deprecated Use player.id. */
  playerId: string;
  /** @deprecated Use player.status === "signed_in". */
  signedIn: boolean;
  protocol: number;
  hostVersion: string;
  /** "portal" for real players, "preview" in the developer console or ops review, "test" in test mode. */
  environment: "portal" | "preview" | "test";
  capabilities: DareHopCapability[];
  player: DareHopPlayer;
  settings: DareHopSettings;
  /** Whether this portal shows ads (SDK 1.2). When false, hide your "watch an ad" buttons. */
  ads: { enabled: boolean };
}

/**
 * How an ad request ended:
 * "viewed" (played to the end), "dismissed" (the player closed it early), "too_soon" (DareHop's pacing skipped it),
 * "no_fill" (no ad available), "disabled" (this portal shows no ads), "busy" (another ad of this game is running),
 * "error" (it failed or took too long).
 */
export type DareHopAdStatus = "viewed" | "dismissed" | "too_soon" | "no_fill" | "disabled" | "busy" | "error";

/** One stored save. `revision` is 0 when nothing is stored and grows by 1 on every write. */
export interface DareHopSave<T = unknown> { key: string; value: T | null; revision: number }

/** Result of ending a session. */
export interface DareHopSessionResult {
  sessionId: string;
  /** Where the round was recorded: "none" (a signed-in player), "guest", or "preview" when nothing is recorded. Test mode answers as for real players. */
  status: string;
  /** Text worth showing the player, or null. */
  note: string | null;
  /** Always 0: a round pays no Credits. Coins earned in the game are sent with `storage.set` (`coinsDelta`). */
  credits: number;
}

/**
 * A Coin package: a fixed price in Credits for a fixed number of Coins. Players cannot buy single
 * Coins. DareHop's dialog is the authority on the price; use these numbers for your own labels.
 */
export interface DareHopCoinPackage { id: string; title: string; credits: number; coins: number }

/** Host events and their data. */
export interface DareHopEvents {
  /** Pause gameplay and sound. "ad": an ad covers the game; a resume follows when it ends. */
  pause: { reason: "hidden" | "dialog" | "ad" };
  /** You may continue. */
  resume: Record<string, never>;
  /** A setting changed. */
  settings: DareHopSettings;
  /** The player signed in or out. Storage stays where it was until the game reloads. */
  player: { status: DareHopPlayer["status"]; storage: DareHopPlayer["storage"]; reloadRecommended: boolean };
}

/** The global `DareHop` object. */
export interface DareHopSDK {
  /** Build number of the SDK script. */
  readonly version: string;
  /** "host" inside DareHop, "test" in test mode, "none" otherwise (every call fails with not_in_portal). */
  readonly mode: "host" | "test" | "none";
  readonly DareHopError: new (code: DareHopErrorCode, message: string, details?: Record<string, unknown>) => DareHopError;

  /** Handshake. Call once before anything else; later calls return the same promise. */
  init(options?: DareHopInitOptions): Promise<DareHopInit>;

  player: {
    get(): Promise<DareHopPlayer>;
    /**
     * Asks a guest to log in. Resolves at once for a signed-in player. After a login the game's page reloads with the
     * player signed in (the promise then never settles), so save first. Rejects with "cancelled" when the player closes
     * the window. The guest's saves move to the account only when it has none in this game. Call it from a click on a
     * login button.
     */
    login(): Promise<DareHopPlayer>;
  };

  storage: {
    get<T = unknown>(key: string): Promise<DareHopSave<T>>;
    /**
     * With `expectedRevision`, the write fails with save_conflict unless the stored revision still equals it (0 = only if empty).
     *
     * With `coinsDelta`, the save also carries how the player's Coins in this game changed since your last
     * save: plus for Coins earned in the game, minus for Coins spent on items. DareHop adds it to the Coin
     * balance in the same step as the save and keeps no record of each item or reward. The balance never goes
     * below 0. The result's `coins` is the balance DareHop now holds; show that from then on.
     *
     * Send each change once. A save with `expectedRevision` does that for you: if the request is repeated, the
     * revision no longer matches and nothing changes. Needs economy.balance.read and a signed-in player; for a
     * guest the change is ignored.
     */
    set(key: string, value: unknown, opts?: { expectedRevision?: number; coinsDelta?: number }): Promise<{ key: string; revision: number; coins?: number }>;
    remove(key: string, opts?: { expectedRevision?: number }): Promise<{ key: string; removed: boolean }>;
  };

  game: {
    /** Loading progress, 0 to 1. Fire and forget; allowed before init. */
    loading(progress: number): void;
    /** The player is actively playing. Fire and forget. */
    gameplayStart(): void;
    /** A break (menu, pause, level end, game over). Fire and forget. */
    gameplayStop(): void;
    /** Starts a round. Only one may be open at a time. */
    start(): Promise<{ sessionId: string }>;
    /** Ends a round with a whole-number score (rounded down), or no score. */
    end(sessionId: string, result?: { score?: number | null }): Promise<DareHopSessionResult>;
  };

  settings: { get(): Promise<DareHopSettings> };

  analytics: {
    /** Fire and forget. `persisted` tells whether DareHop stored it (false until analytics storage exists). */
    event(name: string, data?: Record<string, unknown>): Promise<{ accepted: true; persisted: boolean } | null>;
  };

  /**
   * Game Coins. Need the matching grant from DareHop and a signed-in player (guests have no Coins).
   * Games never see the player's Credits.
   */
  economy: {
    /** This game's Coins for this player. Needs economy.balance.read. */
    getCoins(): Promise<{ coins: number }>;
    /** The Coin packages this game sells. Needs economy.balance.read. */
    getPackages(): Promise<{ packages: DareHopCoinPackage[] }>;
    /**
     * Asks the player to buy one package; DareHop shows the confirmation, so this waits for the player.
     * Rejects with "cancelled", "insufficient_credits", "wallet_locked" or "package_not_found". Needs economy.exchange.
     */
    buyPackage(packageId: string): Promise<{ purchaseId: string; packageId: string; coins: number; coinsTotal: number; creditsSpent: number }>;
  };

  /**
   * Ads, shown by DareHop over the game: your build never loads an ad network. DareHop paces them, pauses and
   * mutes the game while one plays (pause event, reason "ad", then resume), and the calls never reject.
   */
  ads: {
    /** Whether this portal shows ads (false before init). */
    readonly enabled: boolean;
    /**
     * A break ad at a natural pause (level end, game over, before a restart), after gameplayStop(). DareHop decides
     * whether one plays now: none in the first minute, then at most one every 2 minutes. Continue when it settles.
     * @param placement Where in the game, for reports: 1 to 32 letters, digits, _ or - (default "default").
     */
    break(placement?: string): Promise<{ shown: boolean; status: DareHopAdStatus }>;
    /**
     * A rewarded ad, only after the player chose to watch one ("Watch an ad for a hint"). Give the reward only
     * when `rewarded` is true.
     * @param placement Where in the game, for reports (default "default").
     */
    rewarded(placement?: string): Promise<{ rewarded: boolean; shown: boolean; status: DareHopAdStatus }>;
  };

  rewards: {
    /** @deprecated Reward tables are gone; this always rejects with "not_supported". Send earned Coins as `coinsDelta` with `storage.set`. */
    claim(rewardId: string, sessionId: string): Promise<never>;
  };

  /** Listens to a host event; returns a function that stops listening. */
  on<K extends keyof DareHopEvents>(name: K, fn: (data: DareHopEvents[K]) => void): () => void;
  /** @deprecated Use on("settings", s => s.muted). */
  on(name: "mute", fn: (data: { muted: boolean }) => void): () => void;
  off<K extends keyof DareHopEvents>(name: K, fn: (data: DareHopEvents[K]) => void): void;

  /** @deprecated Use game.loading(). */
  loading(progress: number): void;
  /** @deprecated Use game.start(). Ends a round still open from an earlier sessionStart() first. */
  sessionStart(): Promise<{ sessionId: string }>;
  /** @deprecated Use game.end(sessionId, { score }). */
  sessionEnd(result?: { score?: number | null }): Promise<{ credits: number; status: string; note: string | null }>;
  /** @deprecated Use storage.get() / storage.set(). */
  save: { get(key: string): Promise<unknown>; set(key: string, value: unknown): Promise<{ ok: true }> };
  /** @deprecated Use analytics.event(). */
  event(name: string, data?: Record<string, unknown>): void;
  /** @deprecated Use ads.break() / ads.rewarded(). With kind "rewarded", `shown` is true only when the reward is earned. */
  ad(o?: { kind?: "interstitial" | "rewarded" }): Promise<{ shown: boolean }>;
  /** @deprecated Credits can no longer buy game items directly; always rejects with not_supported. Use economy.buyPackage(). */
  spend(o: { amount: number; itemId: string }): Promise<never>;

  /** Only in test mode. */
  readonly test?: DareHopTestTools;
  /** @deprecated The earlier name of `test`. */
  readonly debug?: DareHopTestTools;
}

/** Helpers for testing, `DareHop.test`. */
export interface DareHopTestTools {
  /** Simulates a host event. */
  emit<K extends keyof DareHopEvents>(name: K, data?: DareHopEvents[K]): void;
  /** Deletes every test save on this origin and gives the starting Coins back. */
  clearStorage(): void;
}

declare global {
  /** Present when index.html loaded /__darehop/sdk.js. */
  interface Window { DareHop?: DareHopSDK }
}
