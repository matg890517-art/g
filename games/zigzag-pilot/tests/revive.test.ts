/** 1.0.6 revive: price rule, paying, and that the comeback point is safe on every level. */
import { describe, expect, it } from 'vitest';
import { HIT_R } from '../src/engine/constants';
import { makeEndless } from '../src/engine/gen';
import { payRevive, reviveCost } from '../src/engine/rules';
import { Run, revivePoint } from '../src/engine/run';
import { defaultSave } from '../src/engine/save';
import { newShip, stepShip } from '../src/engine/ship';
import { GridWorld, hitHazard } from '../src/engine/world';
import { LEVELS } from '../src/levels';

describe('revive', () => {
  it('costs 50, then doubles each time in the same run', () => {
    expect([0, 1, 2, 3].map(reviveCost)).toEqual([50, 100, 200, 400]);
  });

  it('pays from the coins, and refuses without enough', () => {
    const s = defaultSave();
    s.coins = 120;
    expect(payRevive(s, 0)).toBe(true);
    expect(s.coins).toBe(70);
    expect(payRevive(s, 1)).toBe(false); // 100 needed
    expect(s.coins).toBe(70);
  });

  it('only after a crash, never in Practice', () => {
    const w = new GridWorld(LEVELS[0]);
    const r = new Run('classic', w, 1);
    expect(r.revive()).toBe(false);
    const p = new Run('practice', w, 1);
    p.ship.crashed = 'wall';
    expect(p.revive()).toBe(false);
  });

  it('comes back at a safe point behind the crash on every level, waiting for a press', () => {
    for (const lv of LEVELS) {
      const w = new GridWorld(lv);
      const sol = lv.solution!;
      // Points along the reference path at 20 %, 50 % and 80 % of the level.
      for (const f of [0.2, 0.5, 0.8]) {
        const tx = w.startX + (w.finishX - w.startX) * f;
        const s = newShip(w.startX, w.startY);
        let held = sol.held0, k = 0;
        while (s.x < tx && !s.crashed) {
          while (k < sol.toggles.length && s.x >= sol.toggles[k] - 1e-7) { held = !held; k++; }
          stepShip(w, s, held);
        }
        const crashX = s.x; // 1.0.9: a warp can carry the ship past tx
        const run = new Run('classic', w, lv.id);
        run.ship = s;
        run.ship.crashed = 'hazard';
        expect(run.revive(), `level ${lv.id} at ${f}`).toBe(true);
        const p = run.ship;
        expect(p.crashed, `level ${lv.id}`).toBeFalsy();
        expect(run.waiting).toBe(true);
        expect(p.x).toBeLessThan(crashX);
        expect(hitHazard(w, p.x, p.y, HIT_R + 0.5), `level ${lv.id} hazard`).toBeNull();
        // Not inside a wall: a short flight either way does not crash at once.
        for (const up of [true, false]) {
          const q = newShip(p.x, p.y);
          for (let i = 0; i < 40 && !q.crashed; i++) stepShip(w, q, up);
          expect(q.crashed, `level ${lv.id} at ${f}, ${up ? 'up' : 'down'}`).toBeFalsy();
        }
      }
    }
  });

  it('works in Endless and counts revives', () => {
    const w = makeEndless(12345);
    const run = new Run('endless', w);
    run.ship = newShip(80, revivePoint(w, 80, 8).y);
    run.ship.crashed = 'wall';
    expect(run.revive()).toBe(true);
    expect(run.revives).toBe(1);
    expect(run.ship.crashed).toBeFalsy();
  });
});
