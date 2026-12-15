/**
 * No break ad after a shorter round: a quick crash, or Levels 1 to 5, which are won in about 8 seconds.
 * DareHop paces the rest (none in the first minute, then one every 2 minutes at most).
 */
export const BREAK_MIN_SECONDS = 10;

/** The step from a result card to the next round. DareHop may play a break ad there; the round always follows. */
export function createLevelBreak(ask: () => Promise<unknown>, changed: () => void) {
  let busy = false;
  let hostPaused = false;
  let wake: (() => void) | undefined;
  return {
    /** An ad is loading or playing: taps and buttons do nothing. */
    get busy() { return busy; },
    hostPause(paused: boolean) {
      hostPaused = paused;
      if (!paused) wake?.();
    },
    async next(playedSeconds: number, go: () => void) {
      if (busy) return;
      if (playedSeconds >= BREAK_MIN_SECONDS) {
        busy = true;
        changed();
        await ask();
        // The answer may arrive before the host's resume, and a paused game cannot start a round.
        if (hostPaused) await new Promise<void>(resolve => { wake = resolve; });
        wake = undefined;
        busy = false;
        changed();
      }
      go();
    },
  };
}
