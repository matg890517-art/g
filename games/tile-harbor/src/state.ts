// Shared UI and session state. Gameplay rules are exported separately from engine.ts.
export const TH: Record<string, any> = {};

declare global {
  interface Window {
    DareHop?: DareHopSdk;
    webkitAudioContext?: typeof AudioContext;
  }
  const DareHop: DareHopSdk;
}

interface DareHopSdk {
  init(): Promise<{ signedIn?: boolean }>;
  loading(progress: number): void;
  sessionStart(): Promise<unknown>;
  sessionEnd(result: { score: number }): Promise<unknown>;
  save: {
    get(key: string): Promise<unknown>;
    set(key: string, value: unknown): Promise<unknown>;
  };
  event(name: string, data: object): void;
  ad(options: { kind: 'rewarded' }): Promise<{ ok?: boolean }>;
  on(event: string, callback: (data?: any) => void): void;
}
