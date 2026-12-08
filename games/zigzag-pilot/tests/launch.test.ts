/** 1.0.7: countdown launch (no press needed) and the first 3 seconds of every run are survivable. */
import { describe, expect, it } from 'vitest';
import { SUBSTEP } from '../src/engine/constants';
import { makeEndless } from '../src/engine/gen';
import { Run } from '../src/engine/run';
import { newShip, stepShip } from '../src/engine/ship';
import { GridWorld, type World } from '../src/engine/world';
import { LEVELS } from '../src/levels';

function survives(w: World, held: boolean, seconds = 3) {
  const s = newShip(w.startX, w.startY);
  for (let k = 0; k < seconds / SUBSTEP && !s.crashed && !s.finished; k++) stepShip(w, s, held);
  return !s.crashed;
}

describe('countdown launch', () => {
  it('with autoLaunch a press does not start the run; launch() does, once', () => {
    const r = new Run('classic', new GridWorld(LEVELS[0]), 1);
    r.autoLaunch = true;
    expect(r.update(0.1, true, true)).toEqual([]);
    expect(r.waiting).toBe(true);
    expect(r.launch()).toEqual([{ type: 'start' }]);
    expect(r.waiting).toBe(false);
    expect(r.launch()).toEqual([]);
    r.holdForPress();
    expect(r.launch()).toEqual([{ type: 'fly' }]);
  });

  it('after launch the ship flies with the input held at that moment', () => {
    const r = new Run('classic', new GridWorld(LEVELS[0]), 1);
    r.autoLaunch = true;
    r.launch();
    const y0 = r.ship.y;
    r.update(0.2, true, false);
    expect(r.ship.y).toBeGreaterThan(y0);
  });
});

describe('the first 3 seconds', () => {
  it.each(LEVELS.map((l) => [l.id] as [number]))('level %i: no input, or held all along, survives 3 s', (id) => {
    const w = new GridWorld(LEVELS[id - 1]);
    expect(survives(w, false)).toBe(true);
    expect(survives(w, true)).toBe(true);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('Endless seed %i: no input, or held all along, survives 3 s', (seed) => {
    expect(survives(makeEndless(seed), false)).toBe(true);
    expect(survives(makeEndless(seed), true)).toBe(true);
  });
});
