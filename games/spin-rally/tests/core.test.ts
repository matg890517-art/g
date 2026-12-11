import { describe, expect, it } from 'vitest';
import { aimShot, newBall, stepBall, BallEvent } from '../src/core/ball';
import * as C from '../src/core/constants';
import { arcadeCpu, classicCpu, DIFFICULTIES } from '../src/core/cpu';
import { BATS, LEVEL_COUNT, levelReward, secondChancePrice, starTarget } from '../src/core/content';
import { Match, MatchEvent, yourShot } from '../src/core/match';
import { Rng, seedFrom } from '../src/core/rng';
import { completeLevel, loadSave, newSave } from '../src/core/save';
import { Autoplay } from '../src/core/autoplay';

const arcade = (level: number) => new Match({ kind: 'arcade', targetStars: starTarget(level) }, arcadeCpu(level, new Rng(level)), 1);
const easyCpu = { skill: 0, power: 0, spin: 0 };

/** Plays the point pause out, so the next serve is set up. */
function settle(m: Match) {
  for (let i = 0; i < 400 && m.phase === 'point'; i++) m.step(null);
}

function runUntilPoint(m: Match, maxSteps = 2000): MatchEvent | undefined {
  for (let i = 0; i < maxSteps; i++) {
    m.step(null);
    const e = m.events.find((x) => x.t === 'point');
    if (e) return e;
  }
  return undefined;
}

describe('arcade stars (test cases 1–3)', () => {
  it('TC1: level 1 needs 2 stars; win 2 points completes it', () => {
    const m = arcade(1);
    m.point('you', 'missed'); settle(m);
    expect(m.phase).not.toBe('over');
    m.point('you', 'missed');
    expect(m.phase).toBe('over');
    expect(m.won).toBe(true);
  });
  it('TC1: win 1, lose 1, win 2 completes after 4 points', () => {
    const m = arcade(1);
    for (const w of ['you', 'cpu', 'you'] as const) { m.point(w, 'missed'); settle(m); }
    expect(m.phase).not.toBe('over');
    m.point('you', 'missed');
    expect(m.phase).toBe('over');
    expect(m.pointsPlayed).toBe(4);
  });
  it('TC2: losing a point at 0 stars keeps 0', () => {
    const m = arcade(1);
    m.point('cpu', 'missed');
    expect(m.stars).toBe(0);
  });
  it('TC3: star targets by level', () => {
    expect([5, 6, 11, 16, 25, 50].map(starTarget)).toEqual([2, 3, 4, 5, 5, 5]);
  });
});

describe('hitting and the ball (test cases 4–5)', () => {
  it('TC4: a full-speed swing lands in the deepest band, a slow one near the net', () => {
    const hard = yourShot(-C.SWING_FULL_SPEED * 1.2, 0, 0);
    const soft = yourShot(-0.3, 0, 0);
    expect(hard.power).toBe(1);
    expect(hard.tz).toBeLessThan(-1.0);
    expect(soft.tz).toBeGreaterThan(-0.45);
    expect(hard.speed).toBeGreaterThan(soft.speed);
  });
  it('an aimed shot really lands on its target and clears the net', () => {
    for (const [tx, tz, sp] of [[0, -1.2, 8.4], [0.6, -0.4, 4.2], [-0.7, -1.1, 6]]) {
      const b = newBall();
      b.p = { x: 0.2, y: C.TABLE_Y + 0.15, z: 1.8 };
      b.v = aimShot(b.p, tx, tz, sp);
      const ev: BallEvent[] = [];
      let land: BallEvent | undefined;
      for (let i = 0; i < 1000 && !land; i++) { ev.length = 0; stepBall(b, C.STEP, ev); land = ev.find((e) => e.kind === 'bounce'); expect(ev.some((e) => e.kind === 'net')).toBe(false); }
      expect(land && land.kind === 'bounce' && Math.abs(land.x - tx) < 0.05 && Math.abs(land.z - tz) < 0.05).toBe(true);
    }
  });
  it('TC5: your ball past the far end with no bounce is a point to the CPU', () => {
    const m = new Match({ kind: 'classic', points: 11, bestOf: 1 }, easyCpu, 3);
    m.phase = 'rally';
    m.ball.p = { x: 0, y: C.TABLE_Y + 0.2, z: 1.6 };
    m.hit('you', 0, -(C.HALF_L + 0.3), 7, 0, 1);
    const e = runUntilPoint(m);
    expect(e).toMatchObject({ winner: 'cpu', reason: 'out' });
  });
  it('TC5: your short ball the CPU cannot return is a point to you', () => {
    const m = new Match({ kind: 'classic', points: 11, bestOf: 1 }, easyCpu, 4);
    m.cpuEnabled = false;
    m.phase = 'rally';
    m.ball.p = { x: 0, y: C.TABLE_Y + 0.2, z: 1.6 };
    m.hit('you', 0, -0.3, 3.5, 0, 0);
    const e = runUntilPoint(m) as { winner: string; reason: string };
    expect(e.winner).toBe('you');
    expect(['double', 'missed']).toContain(e.reason);
  });
  it('a ball that falls on your own side after the net is a point to the other player', () => {
    const m = new Match({ kind: 'classic', points: 11, bestOf: 1 }, easyCpu, 5);
    m.phase = 'rally';
    m.ball.p = { x: 0, y: C.TABLE_Y + 0.08, z: 0.3 };
    m.ball.v = { x: 0, y: 0.5, z: -4 }; // flat into the net
    (m as unknown as { hitter: string }).hitter = 'you';
    const e = runUntilPoint(m);
    expect(e).toMatchObject({ winner: 'cpu', reason: 'net' });
  });
});

describe('serve order and rubber band (test cases 6–7)', () => {
  it('TC6: serve alternates every 2 points, every point from 10–10, win by 2', () => {
    const m = new Match({ kind: 'classic', points: 11, bestOf: 1 }, easyCpu, 6);
    const servers: string[] = [m.server];
    for (let i = 0; i < 20; i++) { m.point(i % 2 === 0 ? 'you' : 'cpu', 'missed'); settle(m); servers.push(m.server); }
    expect(servers.slice(0, 8)).toEqual(['you', 'you', 'cpu', 'cpu', 'you', 'you', 'cpu', 'cpu']);
    expect([m.you, m.cpu]).toEqual([10, 10]);
    const deuce: string[] = [];
    m.point('you', 'missed'); settle(m); deuce.push(m.server); // 11–10
    m.point('cpu', 'missed'); settle(m); deuce.push(m.server); // 11–11
    m.point('you', 'missed'); settle(m); deuce.push(m.server); // 12–11
    expect(deuce[0]).not.toBe(deuce[1]);
    expect(deuce[1]).not.toBe(deuce[2]);
    expect(m.phase).not.toBe('over');
    m.point('you', 'missed');
    expect(m.won).toBe(true); // 13–11
  });
  it('TC7: 5 points in a row raise the CPU by 0.125, 10 cap at +0.25', () => {
    const m = new Match({ kind: 'classic', points: 21, bestOf: 1 }, { skill: 0.3, power: 0.3, spin: 0.3 }, 7);
    for (let i = 0; i < 5; i++) { m.point('you', 'missed'); settle(m); }
    expect(m.profile.skill).toBeCloseTo(0.425, 5);
    for (let i = 0; i < 5; i++) { m.point('you', 'missed'); settle(m); }
    expect(m.adj).toBeCloseTo(0.25, 5);
    m.point('you', 'missed');
    expect(m.adj).toBeCloseTo(0.25, 5);
  });
});

describe('progress, bats and coins (test case 8)', () => {
  it('TC8: finishing level 5 unlocks the world-1 bat', () => {
    const s = newSave();
    for (let l = 1; l <= 4; l++) expect(completeLevel(s, l, false).newBat).toBeNull();
    const r = completeLevel(s, 5, false);
    expect(r.newBat).toBe('clover');
    expect(s.bats).toContain('clover');
    expect(s.unlocked).toBe(6);
  });
  it('rewards: 20 a level, 50 a world final, +50% perfect, 5 on a replay', () => {
    const s = newSave();
    expect(completeLevel(s, 1, false).coins).toBe(20);
    expect(completeLevel(s, 2, true).coins).toBe(30);
    expect(completeLevel(s, 5, false).coins).toBe(levelReward(5, false));
    expect(levelReward(5, false)).toBe(50);
    expect(completeLevel(s, 1, false).coins).toBe(5);
  });
  it('second chance: free once, then 30, 60, 120', () => {
    expect([0, 1, 2, 3].map(secondChancePrice)).toEqual([0, 30, 60, 120]);
  });
  it('tracks actual Quick Match stats and rolls back the final point with second chance', () => {
    const m = new Match({ kind: 'classic', points: 7, bestOf: 1 }, easyCpu, 1);
    m.server = 'you';
    m.hits = 1;
    m.point('you', 'missed');
    settle(m);
    for (let i = 0; i < 6; i++) {
      m.hits = 2;
      m.point('cpu', 'out');
      settle(m);
    }
    m.hits = 8;
    m.point('cpu', 'out');
    expect(m.stats).toEqual({ longestRally: 8, aces: 1, mistakes: 7 });
    expect(m.secondChance()).toBe(true);
    expect(m.stats).toEqual({ longestRally: 2, aces: 1, mistakes: 6 });
  });

  it('second chance takes back the match-losing point and you serve', () => {
    const m = new Match({ kind: 'classic', points: 11, bestOf: 1 }, easyCpu, 8);
    for (let i = 0; i < 11; i++) { m.point('cpu', 'missed'); if (m.phase !== 'over') settle(m); }
    expect(m.won).toBe(false);
    expect(m.secondChance()).toBe(true);
    expect([m.you, m.cpu, m.phase, m.server]).toEqual([0, 10, 'serve', 'you']);
  });
  it('30 bats: 1 free, 10 world prizes, 19 for Coins', () => {
    expect(BATS.length).toBe(30);
    expect(new Set(BATS.map((b) => b.id)).size).toBe(30);
    expect(BATS.filter((b) => b.unlock.kind === 'free').length).toBe(1);
    expect(BATS.filter((b) => b.unlock.kind === 'world').map((b) => (b.unlock as { world: number }).world)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(BATS.filter((b) => b.unlock.kind === 'coins').length).toBe(19);
  });
  it('a broken save loads as a fresh one', () => {
    expect(loadSave('junk')).toEqual(newSave());
    expect(loadSave({ unlocked: 99, bat: 'nope', coins: -5 }).unlocked).toBe(LEVEL_COUNT);
  });
});

describe('every level and match can be finished (autoplay)', () => {
  const play = (m: Match, seed: number) => {
    const ap = new Autoplay(seed);
    for (let i = 0; i < 120 * 600 && m.phase !== 'over'; i++) { m.step(ap.input(m)); m.events.length = 0; }
    return m;
  };
  for (let level = 1; level <= LEVEL_COUNT; level++) {
    it(`arcade level ${level}`, () => {
      for (const seed of [1, 2, 3]) {
        const m = play(new Match({ kind: 'arcade', targetStars: starTarget(level) }, arcadeCpu(level, new Rng(seedFrom(level, seed))), seedFrom(level, seed, 9)), seed);
        expect(m.won).toBe(true);
      }
    });
  }
  for (const d of DIFFICULTIES) {
    it(`classic ${d}, best of 3`, () => {
      const m = play(new Match({ kind: 'classic', points: 11, bestOf: 3 }, classicCpu(d), 11), 5);
      expect(m.phase).toBe('over');
    });
  }
});

import { hashToQuery, readSwitches } from '../src/test-tools/switches';
describe('test switches', () => {
  it('query and hash forms', () => {
    expect(readSwitches('?unlock&level=12&autoplay&speed=4')).toMatchObject({ unlock: true, level: 12, autoplay: true, speed: 4 });
    expect(readSwitches('?' + hashToQuery('#classic-hard-games-3-autoplay-seed-9'))).toMatchObject({ mode: 'classic', diff: 'hard', games: 3, autoplay: true, seed: 9 });
    expect(readSwitches('?level=99&speed=20').level).toBe(50);
    expect(readSwitches('?mode=quick').mode).toBe('classic');
    expect(readSwitches('?' + hashToQuery('#career-autoplay')).mode).toBe('career');
    expect(readSwitches('?' + hashToQuery('#bugs-speed-4'))).toMatchObject({ mode: 'bugs', speed: 4 });
    expect(readSwitches('?mode=nope').mode).toBeNull();
    expect(readSwitches('?speed=20').speed).toBe(8);
  });
});

describe('paddle contact', () => {
  function incoming() {
    const m = arcade(1);
    Object.assign(m, { phase: 'rally', armedFor: 'you', hitter: 'cpu' });
    Object.assign(m.ball, { p: { x: 0, y: C.TABLE_Y + 0.22, z: 1.55 }, v: { x: 0, y: 0, z: 4 } });
    return m;
  }

  it.each([
    ['beside it despite a fast swipe', 0.24, 1.58, C.TABLE_Y + 0.22],
    ['well in front of its face', 0, 1.91, C.TABLE_Y + 0.22],
    ['well above its face', 0, 1.58, C.TABLE_Y + 0.74],
  ])('does not return a ball %s', (_name, x, z, y) => {
    const m = incoming();
    m.ball.p.y = y;
    Object.assign(m.yourBat, { x, z, y: C.TABLE_Y + 0.22 });
    m.step({ x, z, vx: 5, vz: -5 });
    expect(m.ball.v.z).toBeGreaterThan(0);
    expect(m.shots).toBe(0);
  });

  it.each([[0.21, 0], [0.035, 1]])('requires depth contact for a CPU return at gap %s', (gap, hits) => {
    const m = arcade(1);
    Object.assign(m, { phase: 'rally', armedFor: 'cpu', hitter: 'you',
      cpuPlan: { x: 0, z: C.CPU_HIT_Z, react: 0, planned: true, missed: false } });
    Object.assign(m.cpuBat, { x: 0, y: C.TABLE_Y + 0.22, z: C.CPU_HIT_Z });
    Object.assign(m.ball, {
      p: { x: 0, y: C.TABLE_Y + 0.25, z: C.CPU_HIT_Z - gap },
      v: { x: 0, y: 0, z: -4 },
    });
    m.step(null);
    expect(m.shots).toBe(hits);
    expect(m.ball.v.z > 0).toBe(hits === 1);
  });

  it('returns a ball when the blade actually sweeps through it', () => {
    const m = incoming();
    Object.assign(m.yourBat, { x: -0.27, z: 1.6, y: C.TABLE_Y + 0.22 });
    m.step({ x: 0.27, z: 1.58, vx: 5, vz: -2 });
    expect(m.ball.v.z).toBeLessThan(0);
    expect(m.shots).toBe(1);
  });
});

describe('CPU tracking', () => {
  it('predicts and moves toward a wide serve after its legal first bounce', () => {
    const m = new Match({ kind: 'classic', points: 7, bestOf: 1 }, classicCpu('normal'), 42);
    // Serve off-centre with a normal swipe rather than skipping the server-side bounce.
    for (let i = 0; i < 50; i++) m.step({ x: 0, z: C.SERVE_Z, vx: 0, vz: 0 });
    m.step({ x: 0, z: C.SERVE_Z, vx: 2.5, vz: -4 });
    expect(m.phase).toBe('rally');
    const intercept = m.cpuIntercept();
    expect(intercept?.z).toBeLessThan(0);
    expect(Math.abs(intercept!.x)).toBeGreaterThan(0.12);
    for (let i = 0; i < 110 && m.phase === 'rally'; i++) m.step(null);
    expect(Math.abs(m.cpuBat.x)).toBeGreaterThan(0.08);
  });
});
