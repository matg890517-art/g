// Shared UI and session state. Gameplay rules are exported separately from engine.ts.
export const TH: Record<string, any> = {};

declare global {
  interface Window {
    DareHop?: DareHopSdk;
    webkitAudioContext?: typeof AudioContext;
  }
  const DareHop: DareHopSdk;
}

export interface CoinPackage {
  id: string;
  title: string;
  coins: number;
  credits: number;
}

interface DareHopSdk {
  init(): Promise<{ player: { status: string; storage?: string }; settings?: { muted: boolean }; capabilities?: string[] }>;
  game: {
    loading(progress: number): void;
    gameplayStart(): void;
    gameplayStop(): void;
    start(): Promise<{ sessionId: string }>;
    end(sessionId: string, result?: { score: number }): Promise<unknown>;
  };
  storage: {
    get(key: string): Promise<{ value: unknown; revision: number }>;
    set(key: string, value: unknown, options: { expectedRevision: number; coinsDelta?: number }): Promise<{ revision: number; coins?: number }>;
  };
  economy: {
    getCoins(): Promise<{ coins: number }>;
    getPackages(): Promise<{ packages: CoinPackage[] }>;
    buyPackage(id: string): Promise<{ coinsTotal: number }>;
  };
  /** SDK 1.2; missing on older hosts. The calls never reject. */
  ads?: {
    enabled: boolean;
    break(placement: string): Promise<{ shown: boolean; status: string }>;
    rewarded(placement: string): Promise<{ rewarded: boolean; shown: boolean; status: string }>;
  };
  /** login: SDK 1.3; missing on older hosts. After a login DareHop starts the game again and it never settles. */
  player?: { login?(): Promise<unknown> };
  analytics: { event(name: string, data: object): Promise<unknown> };
  on(event: string, callback: (data?: any) => void): void;
}
