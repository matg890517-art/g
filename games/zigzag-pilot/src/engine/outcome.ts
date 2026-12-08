/** What a finished run does to the save (Classic pays, Practice never does, Endless pays new bests). */
import { type ClearResult, type CrashResult, type EndlessResult, classicClear, classicCrash, endlessEnd } from './rules';
import type { Run } from './run';
import type { SaveData } from './save';

export type Outcome =
  | { kind: 'classicCrash'; r: CrashResult }
  | { kind: 'classicClear'; r: ClearResult }
  | { kind: 'endless'; r: EndlessResult }
  | { kind: 'practiceCrash'; over: boolean }
  | { kind: 'practiceClear' };

export function settleRun(save: SaveData, run: Run, ev: { type: 'crash'; practiceOver: boolean } | { type: 'finish' }): Outcome {
  if (run.mode === 'practice') return ev.type === 'finish' ? { kind: 'practiceClear' } : { kind: 'practiceCrash', over: ev.practiceOver };
  if (run.mode === 'endless') return { kind: 'endless', r: endlessEnd(save, run.distance()) };
  if (ev.type === 'finish') return { kind: 'classicClear', r: classicClear(save, run.level) };
  return { kind: 'classicCrash', r: classicCrash(save, run.level, run.progress()) };
}
