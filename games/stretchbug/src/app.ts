import type { Visit } from './ads';
import type { Dir, GameState, RunHelp } from './rules/engine';

/** A level in progress, kept while Play restarts (rotation) or while How to Play / Settings are open from Pause. */
export interface PlaySnapshot {
  levelId: number;
  state: GameState;
  help: RunHelp;
  visit: Visit;
  hintStage: 0 | 1 | 2 | 3;
  paused: boolean;
  /** Level Complete was showing (its numbers, so the card comes back without paying again). */
  win: { stars: number; reward: number; prevBest: number } | null;
}

export const app = {
  levelId: 1,
  hintStage: 0 as 0 | 1 | 2 | 3,
  pendingHintDirs: null as Dir[] | null,
  land: true,
  resume: null as PlaySnapshot | null,
};
