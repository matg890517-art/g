type GameApi = {
  loading(progress: number): void;
  gameplayStart(): void;
  gameplayStop(): void;
  start(): Promise<{ sessionId: string }>;
  end(id: string, result: { score?: number }): Promise<unknown>;
};

interface SDK {
  mode: string;
  init(): Promise<{ environment: string }>;
  game: GameApi;
  on(event: 'pause' | 'resume', callback: () => void): void;
}

export async function connect(onPause: (paused: boolean) => void) {
  let sdk = (window as Window & { DareHop?: SDK }).DareHop;
  let environment = 'local';
  if (sdk && sdk.mode !== 'none') {
    try {
      environment = (await sdk.init()).environment;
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
    finish(score?: number) {
      if (!game) return;
      settled = round.then(result => result && game.end(result.sessionId, { score })).catch(error => {
        console.warn('Could not finish DareHop round', error);
      });
      round = Promise.resolve(null);
    },
  };
}
