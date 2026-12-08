/** Every Classic level is well formed and clearable in the real physics; Endless stays passable. */
import { describe, expect, it } from 'vitest';
import { LEVEL_COUNT } from '../src/engine/constants';
import { makeEndless } from '../src/engine/gen';
import { migrate, defaultSave } from '../src/engine/save';
import { currentLevel } from '../src/engine/rules';
import { replay } from '../src/engine/replay';
import { GridWorld, type LevelData } from '../src/engine/world';
import { LEVELS } from '../src/levels';

describe('Classic levels', () => {
  it('there are 72 (the doc 18, 18 more in 1.0.6, 36 more in 1.0.11), numbered 1–72', () => {
    expect(LEVEL_COUNT).toBe(72);
    expect(LEVELS.length).toBe(LEVEL_COUNT);
    LEVELS.forEach((l, k) => expect(l.id).toBe(k + 1));
  });

  it.each(LEVELS.map((l) => [l.id, l] as [number, LevelData]))('level %i: tilemap is valid and its reference path clears it', (_id, l) => {
    const w = l.rows[0].length;
    expect(l.rows.length).toBe(l.height);
    for (const r of l.rows) { expect(r.length).toBe(w); expect(r).toMatch(/^[.#/\\AB^v<OGMRFST$KWXNL]+$/); }
    expect(l.finishX).toBeLessThan(w);
    const world = new GridWorld(l);
    const ship = replay(world, l.solution!);
    expect(ship.crashed).toBeNull();
    expect(ship.finished).toBe(true);
  });

  it('1.0.6: the ship starts in the middle of the start pocket (the start portal\'s centre)', () => {
    for (const l of LEVELS) {
      const w = new GridWorld(l);
      const i = Math.floor(l.start[0]);
      let j0 = Math.floor(l.start[1]), j1 = j0;
      while (j0 > 0 && w.tile(i, j0 - 1) === 0) j0--;
      while (j1 + 1 < l.height && w.tile(i, j1 + 1) === 0) j1++;
      expect(Math.abs(l.start[1] - (j0 + j1 + 1) / 2), `level ${l.id}`).toBeLessThan(0.6);
      // Room above and below for the portal centred on the ship.
      expect(Math.min(l.start[1] - j0, j1 + 1 - l.start[1]), `level ${l.id}`).toBeGreaterThan(0.8);
      expect(l.solution!.held0).toBe(false);
    }
  });

  it('only Level 4 on has spikes; wheels from 7, gears from 9', () => {
    const has = (l: LevelData, c: string) => l.rows.some((r) => [...c].some((ch) => r.includes(ch)));
    LEVELS.forEach((l) => {
      if (l.id <= 3) expect(has(l, '^v<OG')).toBe(false);
      if (l.id < 7) expect(has(l, 'O')).toBe(false);
      if (l.id < 9) expect(has(l, 'G')).toBe(false);
    });
    expect(has(LEVELS[6], 'O')).toBe(true);
    expect(has(LEVELS[8], 'G')).toBe(true);
  });
});

describe('Endless', () => {
  it.each([1, 2, 3])('seed %i: the planned path runs 2,500 m without a crash', (seed) => {
    const b = makeEndless(seed);
    b.ensure(2510);
    const ship = replay(b, b.solution(), 2500);
    expect(ship.crashed).toBeNull();
    expect(ship.x).toBeGreaterThanOrEqual(2500);
  });
});

describe('Save', () => {
  it('versioned JSON; broken data falls back to defaults; a cleared level is 100 %', () => {
    expect(migrate(null)).toEqual(defaultSave());
    const m = migrate({ coins: -5, owned: ['comet', 'nope'], equipped: 'nope', levels: [{ cleared: true, best: 3, earned: 40 }] });
    expect(m.v).toBe(1);
    expect(m.coins).toBe(0);
    expect(m.owned).toEqual(['vanguard', 'comet']);
    expect(m.equipped).toBe('vanguard');
    expect(m.levels[0]).toEqual({ cleared: true, best: 100, earned: 40 });
  });

  it('1.0.11: a save from the 36-level game keeps its progress and opens level 37 next', () => {
    const old = defaultSave();
    old.levels = old.levels.slice(0, 36).map(() => ({ cleared: true, best: 100, earned: 100 }));
    const s = migrate(JSON.parse(JSON.stringify(old)));
    expect(s.levels.length).toBe(72);
    expect(s.levels.slice(0, 36).every((l) => l.cleared)).toBe(true);
    expect(s.levels.slice(36).every((l) => !l.cleared && l.best === 0)).toBe(true);
    expect(currentLevel(s)).toBe(37);
  });
});
