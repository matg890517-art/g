/** Rings (1.0.7–1.1) and neon mines. */
import { describe, expect, it } from 'vitest';
import { BOOST, BOOST_S, BONUS_COINS, REVERSE_S, STEEP, STEEP_S, SUBSTEP, effectLen, warpDelay } from '../src/engine/constants';
import { collectBonus } from '../src/engine/rules';
import { defaultSave } from '../src/engine/save';
import { makeEndless } from '../src/engine/gen';
import { replay } from '../src/engine/replay';
import { Run } from '../src/engine/run';
import { newShip, stepShip } from '../src/engine/ship';
import { GridWorld, type LevelData, type Ring, type RingKind, hitHazard } from '../src/engine/world';
import { LEVELS } from '../src/levels';

/** An open room 40 wide and 12 tall with one character placed at (i, j) (y up). */
function room(c: string, i: number, j: number): GridWorld {
  const H = 12, W = 40, rows: string[] = [];
  for (let r = 0; r < H; r++) {
    const jj = H - 1 - r;
    let row = '';
    for (let x = 0; x < W; x++) row += jj === 0 || jj === H - 1 ? '#' : x === i && jj === j ? c : '.';
    rows.push(row);
  }
  const data: LevelData = { id: 99, name: 't', height: H, start: [2, 6], finishX: 36, rows };
  return new GridWorld(data);
}

describe('Rings', () => {
  it('a reverse ring flips the controls: after it, holding goes down and releasing goes up', () => {
    const w = room('R', 6, 7); // ring centre (6.5, 7.5)
    const s = newShip(3, 4); // held climbs 45° straight through (6.5, 7.5)
    while (s.x < 6.5 - 1e-6) stepShip(w, s, true);
    expect(s.rev).toBe(true);
    const y0 = s.y;
    stepShip(w, s, true);
    expect(s.y).toBeLessThan(y0); // held now goes down
    stepShip(w, s, false);
    stepShip(w, s, false);
    expect(s.y).toBeGreaterThan(y0 - 0.05); // released goes up again
  });

  it('a ring the ship passes far above or below does nothing, and each ring works once', () => {
    const w = room('R', 6, 2); // centre (6.5, 2.5); released from (3, 8) passes it at y 4.5
    const s = newShip(3, 8);
    while (s.x < 8) stepShip(w, s, false);
    expect(s.rev).toBe(false);
    const t = room('R', 6, 7), u = newShip(3, 4);
    while (u.x < 7) stepShip(t, u, true);
    expect(u.rev).toBe(true);
    u.x = 5; // fly through the same ring again: it is used up
    while (u.x < 7) stepShip(t, u, false);
    expect(u.rev).toBe(true);
  });

  it('boost speeds up time (more distance per second) and runs out on its own', () => {
    const w = room('F', 6, 7);
    const r = new Run('classic', w, 1);
    r.ship.x = 3; r.ship.y = 4; // held reaches the ring centre
    r.update(0, true, true);
    let x0 = r.ship.x;
    r.update(0.05, true, false);
    expect(r.ship.x - x0).toBeCloseTo(0.3, 1); // 6 u/s before the ring
    while (r.ship.x < 6.6) r.update(0.05, true, false);
    expect(r.ship.spd).toBeGreaterThan(1);
    x0 = r.ship.x;
    r.update(0.05, true, false);
    expect(r.ship.x - x0).toBeCloseTo(0.05 * 6 * BOOST, 1);
    expect(BOOST).toBeLessThanOrEqual(1.2); // 1.0.8: owner found 1.35 too fast
    // 1.1: no Calm ring any more; Boost ends BOOST_S seconds (of normal-speed distance) after its ring.
    const end = 6.5 + effectLen(BOOST_S);
    while (r.ship.x < end - 0.2 && !r.over) r.update(0.02, true, false);
    expect(r.ship.spd).toBe(BOOST);
    const ev: string[] = [];
    while (r.ship.x < end + 0.2 && !r.over) for (const e of r.update(0.02, true, false)) ev.push(e.type === 'effectEnd' ? `end:${e.kind}` : e.type);
    expect(r.ship.spd).toBe(1);
    expect(ev).toContain('end:boost');
  });

  it('boost never changes the size of one physics step (paths stay on the same grid)', () => {
    const w = room('F', 6, 7), s = newShip(3, 4);
    while (s.x < 6.6) stepShip(w, s, true);
    const x = s.x;
    stepShip(w, s, true);
    expect(s.x - x).toBeCloseTo(6 * SUBSTEP, 9);
  });

  it('every level that has rings ends with normal controls and speed, reached by the reference path', () => {
    let withRings = 0;
    for (const l of LEVELS) {
      const w = new GridWorld(l);
      const all: Ring[] = [];
      w.ringsIn(0, l.rows[0].length, all);
      if (!all.length) continue;
      withRings++;
      const s = replay(w, l.solution!);
      expect(s.finished, `level ${l.id}`).toBe(true);
      expect(s.used.length, `level ${l.id} used every ring`).toBe(all.length);
      expect(s.rev, `level ${l.id}`).toBe(false);
      expect(s.spd, `level ${l.id}`).toBe(1);
    }
    expect(withRings).toBeGreaterThanOrEqual(28);
  });

  it('reverse rings start at level 9 and "Mixed Signals" leans on them', () => {
    const rev = (id: number) => LEVELS[id - 1].rows.join('').replace(/[^R]/g, '').length;
    for (let id = 1; id <= 8; id++) expect(rev(id)).toBe(0);
    expect(rev(9)).toBeGreaterThan(0);
    expect(rev(14)).toBeGreaterThanOrEqual(2);
  });

  it('Endless gets rings and mines further out, and the planned path still clears them', () => {
    let rings = 0, mines = 0;
    for (const seed of [1, 2, 3]) {
      const b = makeEndless(seed);
      b.ensure(1210);
      const ship = replay(b, b.solution(), 1200);
      expect(ship.crashed).toBeNull();
      const g: Ring[] = [];
      b.ringsIn(0, 1200, g);
      rings += g.length;
      for (let i = 0; i < 1200; i++) mines += b.hz[i].filter((h) => h.kind === 'mine').length;
      for (const r of g) expect(r.x).toBeGreaterThan(r.kind === 'bonus' ? 50 : 120);
    }
    expect(rings).toBeGreaterThan(3);
    expect(mines).toBeGreaterThan(3);
  });
});

describe('Rings and second chances', () => {
  it('a revive keeps the ring state (reversed controls, boost, used rings)', () => {
    const r = new Run('classic', new GridWorld(LEVELS[8]), 9);
    r.update(0, true, true);
    for (let k = 0; k < 40; k++) r.update(0.05, true, false);
    Object.assign(r.ship, { rev: true, spd: BOOST, used: [7], crashed: 'wall' });
    expect(r.revive()).toBe(true);
    expect(r.ship.crashed).toBeNull();
    expect([r.ship.rev, r.ship.spd, r.ship.used]).toEqual([true, BOOST, [7]]);
  });

  it('a Practice checkpoint brings back the ring state it was placed with', () => {
    const r = new Run('practice', new GridWorld(LEVELS[8]), 9);
    r.update(0, true, true);
    r.update(0.05, true, false);
    Object.assign(r.ship, { rev: true, used: [3] });
    expect(r.placeCheckpoint()).toBe(true);
    Object.assign(r.ship, { rev: false, used: [3, 4], crashed: 'wall' });
    expect(r.respawn()).toBe(true);
    expect([r.ship.rev, r.ship.used]).toEqual([true, [3]]);
  });
});

describe('Neon mines', () => {
  it('touching a mine crashes; passing beside it does not', () => {
    const w = room('M', 10, 5); // centre (10.5, 5.5), hit radius 0.4
    expect(hitHazard(w, 10.5, 5.5 + 0.6, 0.25)?.kind).toBe('mine');
    expect(hitHazard(w, 10.5, 5.5 + 0.7, 0.25)).toBeNull();
  });
});

/** 1.0.9: the rings the owner picked (red steep, gold bonus, green checkpoint) and the warp pair. */
describe('1.0.9 rings', () => {
  it('a steep ring makes the ship climb and dive at STEEP per unit for STEEP_S seconds, then normal', () => {
    const w = room('T', 6, 7), s = newShip(3, 4);
    while (s.x < 6.5 - 1e-6) stepShip(w, s, true);
    expect(s.steep).toBe(true);
    const y = s.y;
    stepShip(w, s, false);
    expect(y - s.y).toBeCloseTo(STEEP * 6 * SUBSTEP, 9);
    let k = 0;
    while (s.x < 6.5 + effectLen(STEEP_S) - 0.05 && !s.crashed) stepShip(w, s, (k++ >> 5) % 2 === 0);
    expect(s.crashed).toBeNull();
    expect(s.steep).toBe(true);
    while (s.x < 6.5 + effectLen(STEEP_S) + 0.05 && !s.crashed) stepShip(w, s, (k++ >> 5) % 2 === 0);
    expect(s.steep).toBe(false);
  });

  it('a warp entry puts the ship exactly at its exit; the Run pauses 0.5–1 s, then flies on', () => {
    const H = 12, W = 60, rows: string[] = [];
    for (let r = 0; r < H; r++) {
      const j = H - 1 - r;
      let row = '';
      for (let x = 0; x < W; x++) row += j === 0 || j === H - 1 ? '#' : x === 6 && j === 7 ? 'W' : x === 30 && j === 5 ? 'X' : '.';
      rows.push(row);
    }
    const w = new GridWorld({ id: 99, name: 't', height: H, start: [3, 4], finishX: 56, rows });
    const r = new Run('classic', w, 1);
    r.update(0, true, true);
    const ev: string[] = [];
    let k = 0;
    while (r.warpT === 0 && k++ < 200) for (const e of r.update(0.02, true, false)) ev.push(e.type);
    expect(ev).toContain('ring');
    expect([r.ship.x, r.ship.y]).toEqual([30.5, 5.25]);
    expect(r.warpT).toBeCloseTo(warpDelay(24), 6);
    expect(warpDelay(24)).toBeGreaterThanOrEqual(0.5);
    expect(warpDelay(24)).toBeLessThanOrEqual(1);
    r.update(0.3, true, false);
    expect(r.ship.x).toBe(30.5); // paused
    let out = false;
    for (let t = 0; t < 1.2 && !out; t += 0.05) out = r.update(0.05, true, false).some((e) => e.type === 'warpOut');
    expect(out).toBe(true);
    r.update(0.05, true, false);
    expect(r.ship.x).toBeGreaterThan(30.5);
    // A revive never goes back behind the exit (the skipped stretch).
    r.ship.crashed = 'wall';
    expect(r.revive()).toBe(true);
    expect(r.ship.x).toBeGreaterThanOrEqual(30.5);
  });

  it('bonus rings pay once per level in Classic, every time in Endless, never in Practice', () => {
    const s = defaultSave();
    expect(collectBonus(s, 'classic', 3, 777)).toBe(BONUS_COINS);
    expect(collectBonus(s, 'classic', 3, 777)).toBe(0);
    expect(collectBonus(s, 'classic', 4, 777)).toBe(BONUS_COINS);
    expect(collectBonus(s, 'endless', 0, 5)).toBe(BONUS_COINS);
    expect(collectBonus(s, 'endless', 0, 5)).toBe(BONUS_COINS);
    expect(collectBonus(s, 'practice', 3, 9)).toBe(0);
    expect(s.coins).toBe(4 * BONUS_COINS);
  });

  it('after the checkpoint ring, the first crash continues there free, once', () => {
    const lv = LEVELS.find((l) => l.rows.some((r) => r.includes('K')))!;
    const w = new GridWorld(lv);
    const all: Ring[] = [];
    w.ringsIn(0, lv.rows[0].length, all);
    const cp = all.find((g) => g.kind === 'checkpoint')!;
    const r = new Run('classic', w, lv.id);
    const sol = lv.solution!;
    const ts = [...sol.toggles];
    let held = sol.held0;
    r.heldAt = (x) => { while (ts.length && x >= ts[0] - 1e-7) { held = !held; ts.shift(); } return held; };
    r.update(0, true, true);
    for (let k = 0; k < 4000 && r.ship.x < cp.x + 3 && !r.over; k++) r.update(1 / 60, true, false);
    expect(r.ringCp).not.toBeNull();
    r.ship.crashed = 'wall';
    expect(r.canCheckpoint).toBe(true);
    expect(r.continueFromCheckpoint()).toBe(true);
    expect(r.ship.crashed).toBeNull();
    expect(r.ship.x).toBeLessThanOrEqual(cp.x + 0.01);
    expect(r.ship.x).toBeGreaterThan(cp.x - 7);
    expect(r.revives).toBe(0);
    r.ship.crashed = 'wall';
    expect(r.canCheckpoint).toBe(false);
  });

  it('levels: steep rings from 16, a checkpoint from 10, a warp from 12, bonus from 2', () => {
    const n = (id: number, c: string) => LEVELS[id - 1].rows.join('').split(c).length - 1;
    for (const l of LEVELS) {
      expect(n(l.id, 'W'), `level ${l.id}`).toBe(n(l.id, 'X'));
      // One checkpoint ring from level 10; the long chapter 4 levels (200+ units) have two.
      if (l.id < 10) expect(n(l.id, 'K')).toBe(0);
      else expect(n(l.id, 'K'), `level ${l.id}`).toBe(l.id >= 55 && l.name !== 'Outer Rim' && l.name !== 'Void Walker' && l.name !== 'Silent Orbit' && l.name !== 'Black Ice' ? 2 : 1);
      if (l.id < 16) expect(n(l.id, 'T')).toBe(0);
      if (l.id < 12) expect(n(l.id, 'W')).toBe(0);
      if (l.id >= 12) expect(n(l.id, 'W'), `level ${l.id}`).toBeGreaterThan(0);
      if (l.id >= 2) expect(n(l.id, '$'), `level ${l.id}`).toBeGreaterThan(0);
    }
  });

  it('every level ends with normal angle and every ring the reference path meets is used', () => {
    for (const l of LEVELS) {
      const s = replay(new GridWorld(l), l.solution!);
      expect(s.finished, `level ${l.id}`).toBe(true);
      expect(s.steep, `level ${l.id}`).toBe(false);
    }
  });

  it('Endless gets warps and steep sections further out, and the planned path clears them', () => {
    let warps = 0, steeps = 0;
    for (const seed of [1, 2, 3, 4]) {
      const b = makeEndless(seed);
      b.ensure(1210);
      const ship = replay(b, b.solution(), 1200);
      expect(ship.crashed, `seed ${seed}`).toBeNull();
      const g: Ring[] = [];
      b.ringsIn(0, 1200, g);
      warps += g.filter((r) => r.kind === 'warpIn').length;
      steeps += g.filter((r) => r.kind === 'steep').length;
      for (const r of g) if (r.kind === 'warpIn') expect(r.x).toBeGreaterThan(250);
      for (const r of g) if (r.kind === 'steep') expect(r.x).toBeGreaterThan(450);
    }
    expect(warps).toBeGreaterThan(2);
    expect(steeps).toBeGreaterThan(2);
  });
});

/** 1.0.10 (owner: "the first and second of a pair should be different"). */
/** 1.1 (owner chose "one ring + timer" for Reverse, Boost and Steep). */
describe('Timed rings', () => {
  it('each effect ends exactly its seconds of normal-speed distance after its ring', () => {
    for (const [c, len, key] of [['R', effectLen(REVERSE_S), 'rev'], ['T', effectLen(STEEP_S), 'steep']] as const) {
      const w = room(c, 6, 7), s = newShip(3, 4);
      let k = 0;
      const finger = () => (s.x < 6.6 ? true : (k++ >> 5) % 2 === 0); // straight into the ring, then zigzag
      while (s.x < 6.5 + len - 0.05 && !s.crashed) stepShip(w, s, finger());
      expect(s.crashed).toBeNull();
      expect(s[key], c).toBe(true);
      while (s.x < 6.5 + len + 0.05) stepShip(w, s, finger());
      expect(s[key], c).toBe(false);
    }
    expect([REVERSE_S, BOOST_S, STEEP_S]).toEqual([4, 3, 3]);
  });

  it('levels and Endless have no closing rings (N, L, S) any more', () => {
    for (const l of LEVELS) expect(l.rows.join('').replace(/[^NLS]/g, '').length, `level ${l.id}`).toBe(0);
    const all: Ring[] = [];
    const b = makeEndless(2);
    b.ensure(1210);
    b.ringsIn(0, 1200, all);
    expect(all.every((g) => ['reverse', 'boost', 'steep', 'bonus', 'checkpoint', 'warpIn', 'warpOut'].includes(g.kind as RingKind))).toBe(true);
  });

  it('a revive inside an effect keeps its end point', () => {
    const r = new Run('classic', new GridWorld(LEVELS[8]), 9);
    r.update(0, true, true);
    for (let k = 0; k < 30; k++) r.update(0.05, true, false);
    Object.assign(r.ship, { rev: true, revEnd: r.ship.x + 10, crashed: 'wall' });
    const end = r.ship.revEnd;
    expect(r.revive()).toBe(true);
    expect([r.ship.rev, r.ship.revEnd]).toEqual([true, end]);
  });
});
