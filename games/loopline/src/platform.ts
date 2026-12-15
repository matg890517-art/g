type GameApi = {
  loading(progress: number): void;
  gameplayStart(): void;
  gameplayStop(): void;
  start(): Promise<{ sessionId: string }>;
  end(id: string, result: { score?: number }): Promise<unknown>;
};

/** SDK 1.2; missing on older hosts. The calls never reject. */
interface AdsApi {
  enabled: boolean;
  break(placement: string): Promise<{ shown: boolean; status: string }>;
}

interface SDK {
  mode: string;
  init(): Promise<{ environment: string; settings?: { muted?: boolean } }>;
  game: GameApi;
  ads?: AdsApi;
  on(event: 'pause' | 'resume', callback: () => void): void;
  on(event: 'settings', callback: (settings: { muted?: boolean }) => void): void;
}

export async function connect(onPause: (paused: boolean) => void, onMute: (muted: boolean) => void) {
  let sdk = (window as Window & { DareHop?: SDK }).DareHop;
  let environment = 'local';
  if (sdk && sdk.mode !== 'none') {
    try {
      const init = await sdk.init();
      environment = init.environment;
      onMute(!!init.settings?.muted);
      sdk.on('settings', settings => onMute(!!settings.muted));
      sdk.on('pause', () => onPause(true));
      sdk.on('resume', () => onPause(false));
    } catch (error) {
      console.warn('DareHop SDK initialization failed', error);
      sdk = undefined;
    }
  } else {
    sdk = undefined;
  }

  const game = sdk?.game;
  let active = false;
  let round: Promise<{ sessionId: string } | null> = Promise.resolve(null);
  let settled: Promise<unknown> = Promise.resolve();

  return {
    environment,
    loading(progress: number) { game?.loading(progress); },
    gameplay(playing: boolean) {
      if (active === playing) return;
      active = playing;
      if (playing) game?.gameplayStart();
      else game?.gameplayStop();
    },
    start() {
      if (game) {
        round = settled.then(() => game.start()).catch(error => {
          console.warn('Could not start DareHop round', error);
          return null;
        });
      }
    },
    /** A break ad between two rounds. DareHop decides whether one plays and pauses and mutes the game meanwhile. Never throws. */
    async adBreak(placement: string): Promise<{ shown: boolean; status: string }> {
      const ads = sdk?.ads;
      if (!ads?.enabled || typeof ads.break !== 'function') return { shown: false, status: 'disabled' };
      try {
        const result = await ads.break(placement);
        return { shown: result?.shown === true, status: result?.status ?? 'error' };
      } catch {
        return { shown: false, status: 'error' };
      }
    },
    finish(score?: number) {
      if (!game) return;
      settled = round.then(result => result && game.end(result.sessionId, { score })).catch(error => {
        console.warn('Could not finish DareHop round', error);
      });
      round = Promise.resolve(null);
    },
  };
}
