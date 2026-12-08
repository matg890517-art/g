// Career, the two challenges, awards, the 10 worlds and save upgrades (v1 scope).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Autoplay } from '../src/core/autoplay';
import * as C from '../src/core/constants';
import {
  AWARDS, BATS, CAREER_ROUNDS, careerOpponent, careerWinCoins, COINS, LEVEL_COUNT, rankGain, rankLoss, RANK_START, SENSITIVITY,
  SENSITIVITY_DEFAULT, THEME_IDS, WORLDS,
} from '../src/core/content';
import { Match, MatchEvent } from '../src/core/match';
import { checkAwards, completeLevel, finishBugRun, finishCareerMatch, finishTargetRun, loadSave, newSave } from '../src/core/save';

const root = join(__dirname, '..');

/** Puts the ball in your hand near your end, mid-rally, so a test can play one return. */
function inHand(m: Match) {
  m.phase = 'rally';
  m.ball.p = { x: 0, y: C.TABLE_Y + 0.2, z: 1.6 };
  m.ball.v = { x: 0, y: 0, z: 0 };
}

function runUntil(m: Match, pick: (e: MatchEvent) => boolean, maxSteps = 600): MatchEvent | undefined {
  for (let i = 0; i < maxSteps; i++) {
    m.step(null);
    const e = m.events.find(pick);
    m.events.length = 0;
    if (e) return e;
  }
  return undefined;
}

describe('Arcade: 10 worlds, 50 levels', () => {
  it('10 worlds of 5 levels, each with its own scene and badge', () => {
    expect(WORLDS.length).toBe(10);
    expect(LEVEL_COUNT).toBe(50);
    expect(new Set(WORLDS.map((w) => w.theme)).size).toBe(10);
    expect(WORLDS.map((w) => w.theme)).toEqual(THEME_IDS);
  });
  it('finishing level 50 unlocks the last world prize and no level 51', () => {
    const s = newSave();
    for (let l = 1; l <= 49; l++) completeLevel(s, l, false);
    const r = completeLevel(s, 50, false);
    expect(r.newBat).toBe('champion');
    expect(r.nextLevel).toBeNull();
    expect(s.unlocked).toBe(50);
  });
  it('every bat has its picture', () => {
    for (const b of BATS) expect(existsSync(join(root, 'public/art/bats', `${b.id}.png`)), b.id).toBe(true);
  });
  it('bat prices go up and add up to 8,065 Coins', () => {
    const prices = BATS.flatMap((b) => (b.unlock.kind === 'coins' ? [b.unlock.price] : []));
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(prices.reduce((a, b) => a + b, 0)).toBe(8065);
  });
});

describe('Career (test case 11)', () => {
  it('starts at rank 500, season 1, round 1', () => {
    expect(newSave().career).toMatchObject({ rank: RANK_START, season: 0, round: 1, seasonRank: RANK_START, results: [] });
  });
  it('a win pays 50 + 10 a season + the round and climbs the ranking', () => {
    const s = newSave();
    const r = finishCareerMatch(s, true);
    expect(r.coins).toBe(careerWinCoins(0, 1));
    expect(careerWinCoins(0, 1)).toBe(51);
    expect(careerWinCoins(2, 6)).toBe(76);
    expect([r.rankBefore, r.rankAfter]).toEqual([500, 500 - rankGain(1)]);
    expect(s.career.round).toBe(2);
    expect(s.career.wins).toBe(1);
  });
  it('a loss pays 25 and drops the rank (never below #500)', () => {
    const s = newSave();
    finishCareerMatch(s, true); // #495
    const r = finishCareerMatch(s, false);
    expect(r.coins).toBe(COINS.careerLoss);
    expect(COINS.careerLoss).toBe(25);
    expect(r.rankAfter).toBe(Math.min(RANK_START, 495 + rankLoss(2)));
    expect(s.career.results).toEqual(['W', 'L']);
  });
  it('rank moves more for late wins and early losses', () => {
    expect([1, 6].map(rankGain)).toEqual([5, 25]);
    expect([1, 6].map(rankLoss)).toEqual([25, 5]);
  });
  it('after round 6 a new season starts from the new rank', () => {
    const s = newSave();
    let last = finishCareerMatch(s, true);
    for (let i = 2; i <= CAREER_ROUNDS; i++) last = finishCareerMatch(s, true);
    expect(last.seasonDone).toBe(true);
    expect(last.results).toEqual(['W', 'W', 'W', 'W', 'W', 'W']);
    expect(s.career).toMatchObject({ season: 1, round: 1, results: [] });
    expect(s.career.rank).toBe(500 - [1, 2, 3, 4, 5, 6].reduce((a, r) => a + rankGain(r), 0));
    expect(s.career.seasonRank).toBe(s.career.rank);
  });
  it('opponents are fixed by season and round, and get better through a season', () => {
    expect(careerOpponent(0, 3, 500)).toEqual(careerOpponent(0, 3, 500));
    const first = careerOpponent(0, 1, 500);
    const last = careerOpponent(0, 6, 500);
    expect(last.rank).toBeLessThan(first.rank);
    expect(last.cpu.skill).toBeGreaterThan(first.cpu.skill);
    for (let season = 0; season < 20; season++) {
      for (let round = 1; round <= CAREER_ROUNDS; round++) {
        const o = careerOpponent(season, round, 120);
        expect(o.rank).toBeGreaterThanOrEqual(1);
        expect(o.cpu.skill).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('Target challenge (test case 9)', () => {
  it('a return inside the ring scores and a new ring appears', () => {
    const m = new Match({ kind: 'target' }, { skill: 0, power: 0, spin: 0 }, 21);
    inHand(m);
    const ring = m.ringAt();
    m.hit('you', ring.x, ring.z, 5.5, 0, 0.5);
    const e = runUntil(m, (x) => x.t === 'target' || x.t === 'targetMiss');
    expect(e?.t).toBe('target');
    expect(m.targetScore).toBe(1);
    expect(m.phase).not.toBe('over');
  });
  it('a return outside the ring ends the run', () => {
    const m = new Match({ kind: 'target' }, { skill: 0, power: 0, spin: 0 }, 22);
    inHand(m);
    const ring = m.ringAt();
    m.hit('you', ring.x > 0 ? ring.x - 0.55 : ring.x + 0.55, ring.z, 5.5, 0, 0.5);
    const e = runUntil(m, (x) => x.t === 'target' || x.t === 'targetMiss');
    expect(e?.t).toBe('targetMiss');
    for (let i = 0; i < 10 && m.phase !== 'over'; i++) m.step(null);
    expect(m.phase).toBe('over');
    expect(m.targetScore).toBe(0);
  });
  it('the ring shrinks as the score grows, down to a smallest size', () => {
    const m = new Match({ kind: 'target' }, { skill: 0, power: 0, spin: 0 }, 23);
    const next = (score: number) => { m.targetScore = score; (m as unknown as { newRing(): void }).newRing(); return m.ringAt().r; };
    expect(m.ringAt().r).toBeCloseTo(C.RING_R0, 6);
    expect(next(10)).toBeCloseTo(C.RING_R0 - 10 * C.RING_R_STEP, 6);
    expect(next(40)).toBeCloseTo(C.RING_R_MIN, 6);
    // It always stays on the far half, inside the table.
    for (let s = 0; s < 60; s++) {
      next(s);
      for (const t of [0, 1, 2, 5]) {
        const r = m.ringAt(m.time + t);
        expect(Math.abs(r.x) + r.r).toBeLessThan(C.HALF_W);
        expect(r.z).toBeLessThan(0);
        expect(r.z - r.r).toBeGreaterThan(-C.HALF_L);
      }
    }
  });
  it('rewards: half the score in Coins, best kept', () => {
    const s = newSave();
    expect(finishTargetRun(s, 13)).toEqual({ coins: 6, best: 13, newBest: true });
    expect(finishTargetRun(s, 4)).toEqual({ coins: 2, best: 13, newBest: false });
  });
});

describe('Bug Squash (test case 10)', () => {
  it('a ball landing on a bug squashes it', () => {
    const m = new Match({ kind: 'bugs', seconds: C.BUG_TIME }, { skill: 0, power: 0, spin: 0 }, 31);
    inHand(m);
    const bug = m.bugs[0];
    bug.x = 0.2; bug.z = -0.7;
    m.hit('you', 0.2, -0.7, 5.5, 0, 0.5);
    const e = runUntil(m, (x) => x.t === 'squash');
    expect(e).toBeTruthy();
    expect(m.squashed).toBe(1);
    expect(m.bugs[0].alive).toBe(false);
  });
  it('clearing a wave adds 5 seconds and brings more bugs', () => {
    const m = new Match({ kind: 'bugs', seconds: C.BUG_TIME }, { skill: 0, power: 0, spin: 0 }, 32);
    const first = m.bugs.length;
    expect(first).toBe(C.BUGS_FIRST);
    m.bugs.forEach((b, i) => { if (i > 0) b.alive = false; });
    inHand(m);
    m.bugs[0].x = -0.3; m.bugs[0].z = -0.9;
    m.hit('you', -0.3, -0.9, 6, 0, 0.6);
    const before = m.timeLeft;
    const e = runUntil(m, (x) => x.t === 'wave');
    expect(e).toMatchObject({ t: 'wave', wave: 2, bonus: C.BUG_WAVE_BONUS });
    expect(m.timeLeft).toBeGreaterThan(before);
    expect(m.bugs.filter((b) => b.alive).length).toBe(first + 1);
  });
  it('the run ends when the clock reaches 0', () => {
    const m = new Match({ kind: 'bugs', seconds: 2 }, { skill: 0, power: 0, spin: 0 }, 33);
    for (let i = 0; i < 120 * 3 && m.phase !== 'over'; i++) m.step(null);
    expect(m.phase).toBe('over');
    expect(m.timeLeft).toBe(0);
  });
  it('rewards: half the bugs in Coins (rounded up), total kept for awards', () => {
    const s = newSave();
    expect(finishBugRun(s, 25)).toEqual({ coins: 13, best: 25, newBest: true });
    expect(s.bugsTotal).toBe(25);
  });
});

describe('every challenge and career match can be finished (autoplay)', () => {
  const play = (m: Match, ap: Autoplay) => {
    for (let i = 0; i < 120 * 900 && m.phase !== 'over'; i++) { m.step(ap.input(m)); m.events.length = 0; }
    return m;
  };
  it('career rounds 1–6 of seasons 1 and 5', () => {
    for (const season of [0, 4]) {
      for (let round = 1; round <= CAREER_ROUNDS; round++) {
        const o = careerOpponent(season, round, season ? 200 : 500);
        const m = play(new Match({ kind: 'classic', points: 7, bestOf: 1 }, o.cpu, 100 + round), new Autoplay(round));
        expect(m.phase).toBe('over');
      }
    }
  });
  it('target runs score and end (person-like autoplay misses sometimes)', () => {
    for (const seed of [1, 2, 3]) {
      const m = play(new Match({ kind: 'target' }, { skill: 0, power: 0, spin: 0 }, seed), new Autoplay(seed + 1, true));
      expect(m.phase).toBe('over');
      expect(m.targetScore).toBeGreaterThan(5);
    }
  });
  it('bug runs squash bugs, clear waves and end on time', () => {
    for (const seed of [1, 2, 3]) {
      const m = play(new Match({ kind: 'bugs', seconds: C.BUG_TIME }, { skill: 0, power: 0, spin: 0 }, seed), new Autoplay(seed + 1));
      expect(m.phase).toBe('over');
      expect(m.squashed).toBeGreaterThan(15);
      expect(m.wave).toBeGreaterThan(3);
    }
  });
});

describe('awards', () => {
  it('16 awards, each paid once', () => {
    expect(AWARDS.length).toBe(16);
    const s = newSave();
    expect(checkAwards(s)).toEqual([]);
    for (let l = 1; l <= 5; l++) completeLevel(s, l, false);
    expect(checkAwards(s).map((a) => a.id)).toEqual(['world-1']);
    expect(checkAwards(s)).toEqual([]);
  });
  it('career, bats, bugs and target awards', () => {
    const s = newSave();
    finishCareerMatch(s, true);
    finishBugRun(s, 30);
    finishTargetRun(s, 12);
    s.bats = BATS.slice(0, 10).map((b) => b.id);
    expect(checkAwards(s).map((a) => a.id).sort()).toEqual(['bats-10', 'bugs-25', 'career-1', 'target-10']);
  });
});

describe('settings and saves', () => {
  it('sensitivity: 5 steps, normal by default', () => {
    expect(SENSITIVITY.length).toBe(5);
    expect(SENSITIVITY[SENSITIVITY_DEFAULT]).toBe(1);
    expect(newSave().sensitivity).toBe(SENSITIVITY_DEFAULT);
  });
  it('a save from 0.10 keeps its progress and gets the new parts', () => {
    const old = { unlocked: 9, cleared: [1, 2, 3, 4, 5, 6, 7, 8], perfect: [2], bats: ['starter', 'clover', 'sunny'], bat: 'sunny', coins: 340, classic: { difficulty: 'hard', bestOf: 3, points: 11, wins: 4, losses: 2 }, muted: true, seenHelp: true };
    const s = loadSave(old);
    expect(s).toMatchObject({ unlocked: 9, bat: 'sunny', coins: 340, muted: true, sensitivity: SENSITIVITY_DEFAULT, bugsTotal: 0, awards: [] });
    expect(s.career).toEqual(newSave().career);
    expect(s.best).toEqual({ target: 0, bugs: 0 });
  });
  it('a broken career block is repaired', () => {
    const s = loadSave({ career: { rank: -4, season: 'x', round: 99, results: ['W', 'L', 'Q', 'W'], points: 9 }, sensitivity: 12, awards: ['world-1', 'nope', 'world-1'] });
    expect(s.career).toMatchObject({ rank: 1, season: 0, round: 4, results: ['W', 'L', 'W'], points: 11 });
    expect(s.sensitivity).toBe(4);
    expect(s.awards).toEqual(['world-1']);
  });
});
