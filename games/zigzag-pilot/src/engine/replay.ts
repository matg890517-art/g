/** Replays an input plan (held at the start, flips at given x) through the real ship physics. */
import { newShip, stepShip, type Ship } from './ship';
import type { World } from './world';

export function replay(w: World, sol: { held0: boolean; toggles: number[] }, maxX = w.finishX + 0.5): Ship {
  const s = newShip(w.startX, w.startY);
  let k = 0, held = sol.held0;
  let guard = 0;
  while (!s.crashed && !s.finished && s.x < maxX && guard++ < 2_000_000) {
    while (k < sol.toggles.length && s.x >= sol.toggles[k] - 1e-7) { held = !held; k++; }
    stepShip(w, s, held);
  }
  return s;
}
