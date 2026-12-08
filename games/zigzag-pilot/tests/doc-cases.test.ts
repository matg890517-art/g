/**
 * The 32 "Rule test cases" from Zigzag Pilot — Game Requirements v1, one test each, run against
 * the rules engine (physics, unlock, shop, rewards, practice, save, input, audio).
 */
import { describe, expect, it } from 'vitest';
import { HIT_R, PRACTICE_ATTEMPTS, SPEED, STEP, SUBSTEP } from '../src/engine/constants';
import { audioGains } from '../src/engine/audiomix';
import { RunController } from '../src/engine/controller';
import { PlayInput } from '../src/engine/input';
import { settleRun } from '../src/engine/outcome';
import { buyShip, cardState, classicClear, classicCrash, clearReward, endlessEnd, equipShip, fmt, shopState } from '../src/engine/rules';
import { Run } from '../src/engine/run';
import { defaultSave } from '../src/engine/save';
import { newShip, progressPct, stepShip } from '../src/engine/ship';
import { SHIPS } from '../src/engine/ships';
import { MemoryBackend, Store } from '../src/engine/store';
import { GridWorld, type LevelData } from '../src/engine/world';

/** Builds a test world. rows are given bottom row first for readability; width is padded. */
function world(rowsBottomUp: string[], opts: { height?: number; start?: [number, number]; finishX?: number } = {}) {
  const height = opts.height ?? 16;
  const width = Math.max(60, ...rowsBottomUp.map((r) => r.length));
  const rows: string[] = [];
  for (let j = height - 1; j >= 0; j--) rows.push((rowsBottomUp[j] ?? '').padEnd(width, '.'));
  const data: LevelData = { id: 5, name: 't', height, start: opts.start ?? [2, 8], finishX: opts.finishX ?? 1e9, rows };
  return new GridWorld(data);
}
const steps = (n: number, fn: () => void) => { for (let k = 0; k < n; k++) fn(); };
const FLOOR = '#'.repeat(60);

describe('Core physics', () => {
  it('1 — open air, not holding: right at speed and down at speed, no gravity', () => {
    const w = world([]);
    const s = newShip(5, 8);
    steps(48, () => stepShip(w, s, false));
    expect(s.x).toBeCloseTo(5 + 48 * STEP, 9);
    expect(s.y).toBeCloseTo(8 - 48 * STEP, 9);
    expect(s.vy).toBe(-1);
    expect(STEP).toBeCloseTo(SPEED * SUBSTEP, 12);
    expect(SPEED).toBe(6);
  });

  it('2 — then hold: vertical speed becomes +speed on that step, horizontal unchanged', () => {
    const w = world([]);
    const s = newShip(5, 8);
    stepShip(w, s, false);
    const { x, y } = s;
    stepShip(w, s, true);
    expect(s.vy).toBe(1);
    expect(s.y - y).toBeCloseTo(STEP, 12);
    expect(s.x - x).toBeCloseTo(STEP, 12);
  });

  it('3 — holding, then release: vertical speed becomes −speed on that step', () => {
    const w = world([]);
    const s = newShip(5, 8);
    stepShip(w, s, true);
    const y = s.y;
    stepShip(w, s, false);
    expect(s.vy).toBe(-1);
    expect(s.y - y).toBeCloseTo(-STEP, 12);
  });

  it('4 — on a cyan floor, released: slides right along the floor, no crash', () => {
    const w = world([FLOOR, FLOOR]); // floor top at y = 2
    const s = newShip(3, 2 + HIT_R);
    steps(200, () => stepShip(w, s, false));
    expect(s.crashed).toBeNull();
    expect(Math.abs(s.y - (2 + HIT_R))).toBeLessThan(1e-3);
    expect(s.x).toBeCloseTo(3 + 200 * STEP, 9);
    expect(s.vy).toBe(0);
  });

  it('4b — falling onto a floor lands and slides', () => {
    const w = world([FLOOR, FLOOR]);
    const s = newShip(3, 5);
    steps(400, () => stepShip(w, s, false));
    expect(s.crashed).toBeNull();
    expect(Math.abs(s.y - (2 + HIT_R))).toBeLessThan(1e-3);
  });

  it('5 — on a cyan ceiling, holding: slides right along the ceiling, no crash', () => {
    const rows: string[] = [];
    for (let j = 0; j < 16; j++) rows.push(j >= 10 ? FLOOR : '');
    const w = world(rows);
    const s = newShip(3, 10 - HIT_R);
    steps(200, () => stepShip(w, s, true));
    expect(s.crashed).toBeNull();
    expect(Math.abs(s.y - (10 - HIT_R))).toBeLessThan(1e-3);
    expect(s.vy).toBe(0);
  });

  it('6 — touching a pink spike crashes; Classic shows Crash with progress at the crash x', () => {
    const floor = FLOOR, spikes = '..........^^^';
    const w = world([floor, floor, spikes], { start: [3, 2 + HIT_R], finishX: 43 });
    const run = new Run('classic', w, 5);
    const save = defaultSave();
    run.update(0, true, true); // first press
    let ev = run.update(0, false, false);
    for (let k = 0; k < 2000 && !ev.length; k++) ev = run.update(SUBSTEP, false, false);
    expect(ev[0]).toMatchObject({ type: 'crash', cause: 'hazard' });
    expect(run.ship.crashHazard?.kind).toBe('spike');
    const out = settleRun(save, run, ev[0] as { type: 'crash'; practiceOver: boolean });
    expect(out.kind).toBe('classicCrash');
    expect(run.progress()).toBe(progressPct(run.ship.x, 3, 43));
    if (out.kind === 'classicCrash') expect(out.r.pct).toBe(run.progress());
  });

  it('7 — touching a thorn wheel or a gear crashes', () => {
    for (const c of ['O', 'G']) {
      const row = ''.padEnd(10, '.') + c;
      const rows: string[] = [];
      for (let j = 0; j < 16; j++) rows.push(j === 8 ? row : '');
      const w = world(rows);
      const s = newShip(3, 8.5);
      steps(1000, () => stepShip(w, s, s.y < 8.5)); // weave around y = 8.5 straight at it
      expect(s.crashed).toBe('hazard');
      expect(s.crashHazard?.kind).toBe(c === 'O' ? 'wheel' : 'gear');
    }
  });

  it('8 — flying into a vertical wall crashes', () => {
    const rows: string[] = [];
    for (let j = 0; j < 16; j++) rows.push(j >= 3 && j <= 12 ? '..........#' : '');
    const w = world(rows);
    const s = newShip(3, 6);
    steps(1000, () => stepShip(w, s, true));
    expect(s.crashed).toBe('wall');
    expect(s.x).toBeLessThan(10);
  });

  it('9 — a 45° ramp met while moving 45° the same way is ridden, not a crash', () => {
    // Floor at y = 2, then a ramp rising from x = 10 to x = 14, then flat at y = 6.
    const b = ['#'.repeat(30), '#'.repeat(30), '.'.repeat(10) + '/' + '#'.repeat(19), '.'.repeat(11) + '/' + '#'.repeat(18), '.'.repeat(12) + '/' + '#'.repeat(17), '.'.repeat(13) + '/' + '#'.repeat(16)];
    const w = world(b);
    // (a) Holding along the ramp surface (parallel, touching).
    const a = newShip(10, 2 + HIT_R);
    steps(4 / STEP, () => stepShip(w, a, true));
    expect(a.crashed).toBeNull();
    expect(a.y).toBeCloseTo(6 + HIT_R, 6);
    // (b) Sliding along the floor into the ramp: rides up the slope.
    const c = newShip(5, 2 + HIT_R);
    steps(12 / STEP, () => stepShip(w, c, false));
    expect(c.crashed).toBeNull();
    expect(c.y).toBeCloseTo(6 + HIT_R, 3);
  });

  it('10 — meeting that ramp head-on crashes', () => {
    const b = ['#'.repeat(30), '#'.repeat(30), '.'.repeat(10) + '/' + '#'.repeat(19), '.'.repeat(11) + '/' + '#'.repeat(18), '.'.repeat(12) + '/' + '#'.repeat(17), '.'.repeat(13) + '/' + '#'.repeat(16)];
    const w = world(b);
    // Released, diving down at 45° straight into the rising ramp.
    const s = newShip(8, 9);
    steps(1000, () => stepShip(w, s, false));
    expect(s.crashed).toBe('ramp');
    // Holding, climbing at 45° straight into a falling ceiling ramp.
    const rows: string[] = [];
    for (let j = 0; j < 16; j++) rows.push(j === 10 ? '..........B' : j > 10 ? '..........#' : '');
    const w2 = world(rows);
    const s2 = newShip(3, 2);
    steps(1000, () => stepShip(w2, s2, true));
    expect(s2.crashed).not.toBeNull();
  });

  it('11 — start 0, finish 100, ship at 47 → HUD 47 %', () => {
    expect(progressPct(47, 0, 100)).toBe(47);
    expect(progressPct(99.9, 0, 100)).toBe(99);
    expect(progressPct(-3, 0, 100)).toBe(0);
    expect(progressPct(130, 0, 100)).toBe(100);
  });

  it('12 — reaching the finish gate clears the level at 100 % and unlocks the next', () => {
    const w = world([FLOOR, FLOOR], { start: [3, 2 + HIT_R], finishX: 20 });
    const run = new Run('classic', w, 1);
    const save = defaultSave();
    run.update(0, false, true);
    let ev = run.update(0, false, false);
    for (let k = 0; k < 5000 && !ev.length; k++) ev = run.update(SUBSTEP, false, false);
    expect(ev[0]).toEqual({ type: 'finish' });
    expect(run.progress()).toBe(100);
    const out = settleRun(save, run, ev[0] as { type: 'finish' });
    expect(out).toMatchObject({ kind: 'classicClear', r: { firstClear: true, unlocked: 2 } });
    expect(save.levels[0]).toMatchObject({ cleared: true, best: 100 });
    expect(cardState(save, 2)).toBe('current');
  });
});

describe('Select Level and rewards', () => {
  it('13 — Level 1 not cleared: Level 1 current, 2–18 locked', () => {
    const s = defaultSave();
    expect(cardState(s, 1)).toBe('current');
    expect(s.levels[0].best).toBe(0);
    for (let n = 2; n <= 18; n++) expect(cardState(s, n)).toBe('locked');
  });

  it('14 — Level 5 cleared, 6 not: 1–5 cleared at 100 %, 6 current, 7–18 locked', () => {
    const s = defaultSave();
    for (let n = 1; n <= 5; n++) classicClear(s, n);
    for (let n = 1; n <= 5; n++) { expect(cardState(s, n)).toBe('cleared'); expect(s.levels[n - 1].best).toBe(100); }
    expect(cardState(s, 6)).toBe('current');
    for (let n = 7; n <= 18; n++) expect(cardState(s, n)).toBe('locked');
  });

  /** Level 5 open, with best 40 % already paid (floor(40 × 120 / 100) = 48 coins). */
  const level5At = (best: number) => {
    const s = defaultSave();
    for (let n = 1; n <= 4; n++) classicClear(s, n);
    s.coins = 500;
    if (best) classicCrash(s, 5, best);
    return s;
  };

  it('15 — best 40 %, crash at 47 %: best becomes 47, pays only the new slice', () => {
    const s = level5At(40);
    const before = s.coins;
    const r = classicCrash(s, 5, 47);
    expect(r).toMatchObject({ pct: 47, best: 47, newBest: true });
    expect(r.coins).toBe(Math.floor((47 * 120) / 100) - Math.floor((40 * 120) / 100)); // 56 − 48 = 8
    expect(s.coins).toBe(before + r.coins);
  });

  it('16 — best 72 %, crash at 47 %: best stays 72, pays 0', () => {
    const s = level5At(72);
    const before = s.coins;
    const r = classicCrash(s, 5, 47);
    expect(r).toMatchObject({ pct: 47, best: 72, newBest: false, coins: 0 });
    expect(s.coins).toBe(before);
  });

  it('17 — level 5 never cleared, best 0, clear: pays 120, cleared, level 6 unlocks', () => {
    const s = level5At(0);
    const before = s.coins;
    expect(clearReward(5)).toBe(120);
    const r = classicClear(s, 5);
    expect(r).toMatchObject({ coins: 120, firstClear: true, unlocked: 6 });
    expect(s.coins).toBe(before + 120);
    expect(cardState(s, 6)).toBe('current');
  });

  it('18 — best 40 % already paid, clear: pays only the rest of clearReward, never 120 again', () => {
    // Doc formula: earned so far = floor(40 × 120 / 100) = 48, so the rest is 72.
    // (The doc's example says "80", which would be 120 − 40; see choices list.)
    const s = level5At(40);
    const before = s.coins;
    const r = classicClear(s, 5);
    expect(r.coins).toBe(120 - 48);
    expect(r.coins).not.toBe(120);
    expect(s.coins).toBe(before + 72);
    expect(s.levels[4].earned).toBe(120);
    expect(classicClear(s, 5).coins).toBe(0);
  });
});

describe('Practice', () => {
  const spikeWorld = () => world([FLOOR, FLOOR, '...............^^^^^'], { start: [3, 2 + HIT_R], finishX: 50 });
  const crash = (run: Run) => {
    run.update(0, false, true);
    let ev = run.update(0, false, false);
    for (let k = 0; k < 5000 && !ev.length; k++) ev = run.update(SUBSTEP, false, false);
    return ev[0];
  };

  it('19 — 3 attempts, no checkpoint, crash: respawn at start, 2 left, Classic best and coins unchanged', () => {
    const save = defaultSave();
    const snap = JSON.stringify(save);
    const run = new Run('practice', spikeWorld(), 1);
    expect(run.attempts).toBe(PRACTICE_ATTEMPTS);
    const ev = crash(run);
    expect(ev).toMatchObject({ type: 'crash', practiceOver: false });
    expect(settleRun(save, run, ev as { type: 'crash'; practiceOver: boolean })).toEqual({ kind: 'practiceCrash', over: false });
    expect(run.respawn()).toBe(true);
    expect(run.attempts).toBe(2);
    expect(run.ship.x).toBe(3);
    expect(run.waiting).toBe(true);
    expect(JSON.stringify(save)).toBe(snap);
  });

  it('20 — checkpoint placed, crash: respawn at the checkpoint, attempts − 1, unlock unchanged', () => {
    const save = defaultSave();
    const run = new Run('practice', spikeWorld(), 1);
    run.update(0, false, true);
    for (let k = 0; k < 240; k++) run.update(SUBSTEP, false, false); // slide 6 units
    expect(run.placeCheckpoint()).toBe(true);
    const cp = { ...run.checkpoint! };
    let ev = run.update(0, false, false);
    for (let k = 0; k < 5000 && !ev.length; k++) ev = run.update(SUBSTEP, false, false);
    expect(ev[0]).toMatchObject({ type: 'crash' });
    settleRun(save, run, ev[0] as { type: 'crash'; practiceOver: boolean });
    run.respawn();
    expect(run.ship.x).toBe(cp.x);
    expect(run.ship.y).toBe(cp.y);
    expect(run.attempts).toBe(2);
    expect(cardState(save, 2)).toBe('locked');
    // Return to checkpoint costs no attempt.
    expect(run.returnToCheckpoint()).toBe(true);
    expect(run.attempts).toBe(2);
  });

  it('21 — 1 attempt left, crash: Practice ends, not Practice Complete, Classic not cleared', () => {
    const save = defaultSave();
    const run = new Run('practice', spikeWorld(), 1);
    run.attempts = 1;
    const ev = crash(run);
    expect(ev).toMatchObject({ type: 'crash', practiceOver: true });
    expect(settleRun(save, run, ev as { type: 'crash'; practiceOver: boolean })).toEqual({ kind: 'practiceCrash', over: true });
    expect(run.respawn()).toBe(false);
    expect(save.levels[0].cleared).toBe(false);
  });

  it('22 — Practice reaches the finish: Practice Complete, Classic not cleared, next locked, coins unchanged', () => {
    const save = defaultSave();
    const run = new Run('practice', world([FLOOR, FLOOR], { start: [3, 2 + HIT_R], finishX: 20 }), 1);
    run.update(0, false, true);
    let ev = run.update(0, false, false);
    for (let k = 0; k < 5000 && !ev.length; k++) ev = run.update(SUBSTEP, false, false);
    expect(ev[0]).toEqual({ type: 'finish' });
    expect(settleRun(save, run, ev[0] as { type: 'finish' })).toEqual({ kind: 'practiceClear' });
    expect(save.levels[0].cleared).toBe(false);
    expect(cardState(save, 2)).toBe('locked');
    expect(save.coins).toBe(0);
  });
});

describe('Shop', () => {
  it('23 — new player: Vanguard equipped, the other five show their price, Eclipse 3,200 locked, 0 coins', () => {
    const s = defaultSave();
    expect(s.coins).toBe(0);
    expect(shopState(s, 'vanguard')).toBe('equipped');
    expect(SHIPS.filter((x) => x.id !== 'vanguard').map((x) => [x.name, fmt(x.price)])).toEqual([
      ['Comet', '1,200'], ['Orbiter', '1,400'], ['Flux', '1,600'], ['Prism', '1,800'], ['Eclipse', '3,200']]);
    expect(shopState(s, 'eclipse')).toBe('locked');
  });

  it('24 — 2,840 coins, tap Eclipse: cannot buy, still locked, coins stay 2,840', () => {
    const s = defaultSave();
    s.coins = 2840;
    expect(buyShip(s, 'eclipse')).toBe(false);
    expect(shopState(s, 'eclipse')).toBe('locked');
    expect(s.coins).toBe(2840);
    expect(fmt(s.coins)).toBe('2,840');
  });

  it('25 — 1,200 coins: buy Comet, then Equip → 0 coins, Comet owned and equipped, Vanguard still owned', () => {
    const s = defaultSave();
    s.coins = 1200;
    expect(buyShip(s, 'comet')).toBe(true);
    expect(s.equipped).toBe('vanguard'); // C11: buying does not equip
    expect(shopState(s, 'comet')).toBe('owned');
    expect(equipShip(s, 'comet')).toBe(true);
    expect(s.coins).toBe(0);
    expect(s.equipped).toBe('comet');
    expect(s.owned).toContain('vanguard');
  });
});

describe('Endless', () => {
  it('26 — best 2,860, run ends at 1,240: shows 1,240 and best 2,860, pays 0', () => {
    const s = defaultSave();
    s.endlessBest = 2860;
    expect(endlessEnd(s, 1240)).toEqual({ distance: 1240, best: 2860, newBest: false, coins: 0 });
    expect(s.endlessBest).toBe(2860);
  });

  it('27 — best 1,000, run ends at 1,240: best becomes 1,240, pays 24', () => {
    const s = defaultSave();
    s.endlessBest = 1000;
    expect(endlessEnd(s, 1240)).toEqual({ distance: 1240, best: 1240, newBest: true, coins: 24 });
    expect(s.coins).toBe(24);
  });
});

describe('Controls, platform, save, audio', () => {
  it('28 — pressing the Pause button opens Pause and is not a hold', () => {
    const w = world([FLOOR, FLOOR], { start: [3, 2 + HIT_R], finishX: 50 });
    const input = new PlayInput();
    const ctl = new RunController(new Run('classic', w, 1), input);
    input.pointerDown(1, true); // lands on the Pause button
    expect(input.held).toBe(false);
    expect(ctl.openPause()).toBe(true);
    ctl.frame(0.5);
    expect(ctl.run.started).toBe(false);
    expect(ctl.run.ship.x).toBe(3);
    // A real play press does start the run and counts as holding.
    ctl.resume();
    input.pointerDown(2, false);
    expect(ctl.frame(0.1)).toEqual([{ type: 'start' }]);
    expect(ctl.run.ship.vy).toBe(1);
  });

  it('29 — portal pause during a run freezes it and opens Pause; it does not keep flying', () => {
    const w = world([FLOOR, FLOOR], { start: [3, 2 + HIT_R], finishX: 500 });
    const input = new PlayInput();
    const ctl = new RunController(new Run('classic', w, 1), input);
    input.keyDown('Space');
    ctl.frame(0.2);
    expect(ctl.flying).toBe(true);
    const x = ctl.run.ship.x;
    expect(ctl.platformPause()).toBe(true);
    expect(ctl.paused).toBe(true);
    for (let k = 0; k < 60; k++) ctl.frame(1 / 60);
    expect(ctl.run.ship.x).toBe(x);
    expect(audioGains(true, true, false, true)).toEqual({ sfx: 0, music: 0 });
    ctl.platformResume();
    ctl.frame(0.5);
    expect(ctl.run.ship.x).toBe(x); // the Pause popup stays open until Resume
    ctl.resume();
    ctl.frame(0.5);
    expect(ctl.run.ship.x).toBe(x); // C9: waits for the next press
  });

  it('30 — reload after clearing Level 1 and buying Comet restores everything', async () => {
    const backend = new MemoryBackend();
    const a = new Store(backend);
    await a.load();
    classicClear(a.data, 1);
    a.data.coins += 1200;
    buyShip(a.data, 'comet');
    equipShip(a.data, 'comet');
    await a.save();
    const b = new Store(backend);
    const d = await b.load();
    expect(d.levels[0].cleared).toBe(true);
    expect(cardState(d, 2)).toBe('current');
    expect(d.coins).toBe(40);
    expect(d.equipped).toBe('comet');
    expect(d.owned).toEqual(['vanguard', 'comet']);
  });

  it('31 — Sound off, Music on, portal not muted: SFX silent, music plays', () => {
    expect(audioGains(false, true, false)).toEqual({ sfx: 0, music: 1 });
  });

  it('32 — portal muted, Sound and Music on: all audio silent', () => {
    expect(audioGains(true, true, true)).toEqual({ sfx: 0, music: 0 });
  });
});
