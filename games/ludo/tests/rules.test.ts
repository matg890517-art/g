// The 18 rule test cases from the requirements doc ("Rule test cases"), run against the rules
// engine. Positions are steps on the mover's own path, as in the doc.

import { describe, expect, it } from 'vitest';
import { FINISH, IN_BASE, PATHS, SEATS, STAR_STEP, cellKey, isSafeCell, type Seat } from '../src/rules/board';
import {
  commitRoll, createMatch, hasOtherBlock, inspectRoll, moveFor, nextSeat, occupancy, type MatchState, type PlayerCount,
} from '../src/rules/engine';
import { rollDie } from '../src/rules/dice';
import { restoreMatch } from '../src/rules/save';
import { LocalBackend, Store } from '../src/platform/store';
import { chooseMove } from '../src/rules/ai';

/** A Local match with every seat human, Red to play. */
function match(players: PlayerCount = 4, mode: 'vs' | 'local' = 'local'): MatchState {
  return createMatch({ mode, playerCount: players }, 0);
}

/** The step on `seat`'s path that stands on the same cell as `step` on Red's path. */
function sameCellAs(seat: Seat, redStep: number): number {
  const k = cellKey(PATHS[0][redStep]);
  const i = PATHS[seat].findIndex((c, n) => n <= 50 && cellKey(c) === k);
  if (i < 0) throw new Error('not on the loop');
  return i;
}

/** Plays `roll` for the current player: the only move, the given token's move, or no move. */
function play(s: MatchState, roll: number, token?: number) {
  const info = inspectRoll(s, roll);
  const move = token === undefined ? (info.auto ?? null) : (info.moves.find((m) => m.token === token) ?? null);
  if (token === undefined && !info.auto && info.distinct.length > 1) throw new Error('choice needed');
  return { info, res: commitRoll(s, roll, info.cancelled ? null : move) };
}

describe('Rule test cases (requirements doc)', () => {
  it('1: all in base, roll 5 -> no move, turn passes', () => {
    const s = match();
    const { info, res } = play(s, 5);
    expect(info.moves).toHaveLength(0);
    expect(res.noMove).toBe(true);
    expect(res.extraRoll).toBe(false);
    expect(s.current).toBe(1);
  });

  it('2: all in base, roll 6 -> one token to step 0 automatically; Red rolls again', () => {
    const s = match();
    const { info, res } = play(s, 6);
    expect(info.moves).toHaveLength(4);
    expect(info.distinct).toHaveLength(1);
    expect(info.auto).not.toBeNull();
    expect(s.tokens[0].filter((t) => t === 0)).toHaveLength(1);
    expect(s.tokens[0].filter((t) => t === IN_BASE)).toHaveLength(3);
    expect(res.extraRoll).toBe(true);
    expect(s.current).toBe(0);
  });

  it('3: one token at 10, three in base, roll 6 -> choice: leave base or move to 16', () => {
    const s = match();
    s.tokens[0] = [10, IN_BASE, IN_BASE, IN_BASE];
    const info = inspectRoll(s, 6);
    expect(info.auto).toBeNull();
    expect(info.distinct.map((m) => [m.from, m.to]).sort((a, b) => a[0] - b[0])).toEqual([[IN_BASE, 0], [10, 16]]);
  });

  it('4: token at 53, others in base, roll 4 -> not legal; no move, turn passes', () => {
    const s = match();
    s.tokens[0] = [53, IN_BASE, IN_BASE, IN_BASE];
    const { info, res } = play(s, 4);
    expect(info.moves).toHaveLength(0);
    expect(res.noMove).toBe(true);
    expect(s.tokens[0][0]).toBe(53);
    expect(s.current).toBe(1);
  });

  it('5: token at 53, roll 3 -> finishes; Red rolls again', () => {
    const s = match();
    s.tokens[0] = [53, IN_BASE, IN_BASE, IN_BASE];
    const { res } = play(s, 3);
    expect(s.tokens[0][0]).toBe(FINISH);
    expect(res.tokenFinished).toBe(true);
    expect(res.extraRoll).toBe(true);
    expect(s.current).toBe(0);
  });

  it('6: Red at 20, single Green on Red step 23 (not safe), roll 3 -> Green back to base; Red rolls again', () => {
    const s = match();
    expect(isSafeCell(PATHS[0][23])).toBe(false);
    s.tokens[0] = [20, IN_BASE, IN_BASE, IN_BASE];
    s.tokens[1] = [sameCellAs(1, 23), IN_BASE, IN_BASE, IN_BASE];
    const { res } = play(s, 3);
    expect(res.captured).toMatchObject({ seat: 1, token: 0 });
    expect(s.tokens[1][0]).toBe(IN_BASE);
    expect(s.tokens[0][0]).toBe(23);
    expect(res.extraRoll).toBe(true);
    expect(s.current).toBe(0);
  });

  it('7: Red at 4, single Green on Red step 8 (star), roll 4 -> both share; no capture; turn passes', () => {
    const s = match();
    expect(isSafeCell(PATHS[0][STAR_STEP])).toBe(true);
    const g = sameCellAs(1, 8);
    s.tokens[0] = [4, IN_BASE, IN_BASE, IN_BASE];
    s.tokens[1] = [g, IN_BASE, IN_BASE, IN_BASE];
    const { res } = play(s, 4);
    expect(res.captured).toBeNull();
    expect(s.tokens[0][0]).toBe(8);
    expect(s.tokens[1][0]).toBe(g);
    expect(res.extraRoll).toBe(false);
    expect(s.current).toBe(1);
  });

  // Doc note: Red's step 12 is the square just before Green's start, which Green's own path skips,
  // so a Green token can never stand there. Cases 8 and 9 use a Yellow block on that square: same rule.
  it('8: Red at 10, opponent block on Red step 12 -> can jump it (roll 5 ends on 15), not land on it (roll 2)', () => {
    const s = match();
    expect(() => sameCellAs(1, 12)).toThrow();
    const g = sameCellAs(2, 12);
    s.tokens[0] = [10, IN_BASE, IN_BASE, IN_BASE];
    s.tokens[2] = [g, g, IN_BASE, IN_BASE];
    expect(inspectRoll(s, 5).moves.map((m) => m.to)).toEqual([15]);
    expect(inspectRoll(s, 2).moves).toHaveLength(0);
    for (const r of [1, 3, 4]) expect(inspectRoll(s, r).moves.map((m) => m.to)).toEqual([10 + r]);
  });

  it('9: Red at 10, opponent block on Red step 12, roll 1 -> legal, ends on 11', () => {
    const s = match();
    const g = sameCellAs(2, 12);
    s.tokens[0] = [10, IN_BASE, IN_BASE, IN_BASE];
    s.tokens[2] = [g, g, IN_BASE, IN_BASE];
    play(s, 1);
    expect(s.tokens[0][0]).toBe(11);
  });

  it('10: Red at 10 and another Red at 12, roll 2 -> legal; forms a Red block on 12', () => {
    const s = match();
    s.tokens[0] = [10, 12, IN_BASE, IN_BASE];
    const info = inspectRoll(s, 2);
    const m = info.moves.find((x) => x.token === 0)!;
    expect(m.to).toBe(12);
    commitRoll(s, 2, m);
    expect(s.tokens[0].filter((t) => t === 12)).toHaveLength(2);
    // A Red block stops other colours landing, not passing: Green two squares before it (Red step 22).
    s.tokens[0] = [22, 22, IN_BASE, IN_BASE];
    s.current = 1;
    s.tokens[1] = [sameCellAs(1, 20), IN_BASE, IN_BASE, IN_BASE];
    expect(inspectRoll(s, 2).moves).toHaveLength(0);
    expect(inspectRoll(s, 1).moves).toHaveLength(1);
    expect(inspectRoll(s, 4).moves).toHaveLength(1);
  });

  it('11: Green block on Red start square, Red token in base, roll 6 -> Red may leave base', () => {
    const s = match();
    const g = sameCellAs(1, 0);
    s.tokens[1] = [g, g, IN_BASE, IN_BASE];
    const { info, res } = play(s, 6);
    expect(info.moves.length).toBeGreaterThan(0);
    expect(s.tokens[0]).toContain(0);
    expect(s.tokens[1]).toEqual([g, g, IN_BASE, IN_BASE]);
    expect(res.captured).toBeNull();
  });

  it('12: Red rolls 6, 6, 6 -> first two move, third is cancelled, turn passes', () => {
    const s = match();
    const r1 = play(s, 6);
    expect(r1.res.move).not.toBeNull();
    expect(s.current).toBe(0);
    const r2 = play(s, 6, 0);
    expect(r2.res.move).not.toBeNull();
    expect(s.current).toBe(0);
    expect(s.sixes).toBe(2);
    const before = JSON.stringify(s.tokens);
    const r3 = play(s, 6);
    expect(r3.info.cancelled).toBe(true);
    expect(r3.res.cancelled).toBe(true);
    expect(JSON.stringify(s.tokens)).toBe(before);
    expect(s.current).toBe(1);
    expect(s.sixes).toBe(0);
    // The count restarts every turn: Green's first 6 is not cancelled.
    expect(inspectRoll(s, 6).cancelled).toBe(false);
  });

  it('13: Red captures with a 6 -> exactly one extra roll', () => {
    const s = match();
    s.tokens[0] = [17, IN_BASE, IN_BASE, IN_BASE];
    s.tokens[1] = [sameCellAs(1, 23), IN_BASE, IN_BASE, IN_BASE];
    const { res } = play(s, 6, 0);
    expect(res.captured).not.toBeNull();
    expect(res.extraRoll).toBe(true);
    expect(s.current).toBe(0);
    // The extra roll is a plain move (no 6, capture or finish): the turn passes after it.
    const next = play(s, 1, 0);
    expect(next.res.extraRoll).toBe(false);
    expect(s.current).toBe(1);
  });

  it('14: 3-player match, Green has finished -> turn order Red -> Yellow -> Red', () => {
    const s = match(3);
    s.tokens[1] = [FINISH, FINISH, FINISH, FINISH];
    s.places = [1];
    expect(nextSeat(s, 0)).toBe(2);
    expect(nextSeat(s, 2)).toBe(0);
    play(s, 1); // Red: no move
    expect(s.current).toBe(2);
    play(s, 1); // Yellow: no move
    expect(s.current).toBe(0);
  });

  it('15: 2-player match, Red finishes first -> match ends; Red 1st, Yellow 2nd', () => {
    const s = match(2);
    expect(s.kinds).toEqual(['human', 'empty', 'human', 'empty']);
    s.tokens[0] = [FINISH, FINISH, FINISH, 53];
    s.tokens[2] = [10, IN_BASE, IN_BASE, IN_BASE];
    const { res } = play(s, 3);
    expect(res.playerFinished).toBe(true);
    expect(res.over).toBe(true);
    expect(res.extraRoll).toBe(false);
    expect(s.over).toBe(true);
    expect(s.places).toEqual([0, 2]);
  });

  it('16: vs Computer, 4 players, a computer finishes 1st -> match continues; ends when you finish', () => {
    const s = createMatch({ mode: 'vs', playerCount: 4 }, 1);
    expect(s.kinds).toEqual(['human', 'computer', 'computer', 'computer']);
    s.tokens[1] = [FINISH, FINISH, FINISH, 55];
    const g = play(s, 1);
    expect(g.res.playerFinished).toBe(true);
    expect(g.res.place).toBe(1);
    expect(s.over).toBe(false);
    expect(s.places).toEqual([1]);
    expect(s.current).toBe(2); // Green's turns are skipped from now on
    // Yellow and Blue have no move; then it is your turn.
    play(s, 2); play(s, 2);
    expect(s.current).toBe(0);
    // You finish: the match ends at once; the computers left are placed by tokens home, then steps.
    s.tokens[0] = [FINISH, FINISH, FINISH, 54];
    s.tokens[2] = [FINISH, 10, IN_BASE, IN_BASE];
    s.tokens[3] = [30, 20, IN_BASE, IN_BASE];
    const you = play(s, 2);
    expect(you.res.over).toBe(true);
    expect(s.places).toEqual([1, 0, 2, 3]);
  });

  it('16b: vs Computer, ends when only one player is left (you last)', () => {
    const s = createMatch({ mode: 'vs', playerCount: 3 }, 1);
    s.places = [1];
    s.tokens[1] = [FINISH, FINISH, FINISH, FINISH];
    s.current = 2;
    s.tokens[2] = [FINISH, FINISH, FINISH, 55];
    const r = play(s, 1);
    expect(r.res.over).toBe(true);
    expect(s.places).toEqual([1, 2, 0]);
  });

  it('17: 1,000,000 rolls -> each face 16.67% +/- 0.2%', () => {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    const N = 1_000_000;
    for (let i = 0; i < N; i++) counts[rollDie()]++;
    expect(counts[0]).toBe(0);
    for (let f = 1; f <= 6; f++) {
      const pct = (counts[f] / N) * 100;
      expect(Math.abs(pct - 100 / 6)).toBeLessThanOrEqual(0.2);
    }
  });

  it('18: reload during a match -> Continue restores every token, the current player and the sixes count', async () => {
    const mem = new Map<string, string>();
    const kv = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const s = match(4, 'vs');
    s.tokens[0] = [5, 12, IN_BASE, FINISH];
    s.tokens[2] = [30, IN_BASE, IN_BASE, IN_BASE];
    s.current = 0;
    play(s, 6, 0); // a 6: Red rolls again with sixes = 1
    expect(s.sixes).toBe(1);
    s.pendingRoll = 4;
    const store = new Store(new LocalBackend(kv));
    await store.save('match', s);
    await store.save('match', s); // later saves use the new revision
    // Reload: a fresh store reads the same browser storage.
    const again = new Store(new LocalBackend(kv));
    const restored = restoreMatch(await again.load('match'));
    expect(restored).not.toBeNull();
    expect(restored!.tokens).toEqual(s.tokens);
    expect(restored!.current).toBe(0);
    expect(restored!.sixes).toBe(1);
    expect(restored!.pendingRoll).toBe(4);
    expect(restored).toEqual(s);
    // A damaged save is ignored rather than starting a broken match.
    expect(restoreMatch({ ...s, tokens: [[99]] })).toBeNull();
    expect(restoreMatch({ ...s, over: true })).toBeNull();
  });
});

describe('Computer player (Normal)', () => {
  it('prefers a capture over a plain move', () => {
    const s = createMatch({ mode: 'vs', playerCount: 4 }, 1);
    s.tokens[1] = [10, 30, IN_BASE, IN_BASE];
    const redStep = PATHS[0].findIndex((c) => cellKey(c) === cellKey(PATHS[1][14]));
    expect(isSafeCell(PATHS[1][14])).toBe(false);
    s.tokens[0] = [redStep, IN_BASE, IN_BASE, IN_BASE];
    const info = inspectRoll(s, 4);
    const m = chooseMove(s, info.moves, () => 0);
    expect(m.capture).not.toBeNull();
  });

  it('finishing beats everything else', () => {
    const s = createMatch({ mode: 'vs', playerCount: 2 }, 2);
    s.tokens[2] = [52, 20, IN_BASE, IN_BASE];
    const m = chooseMove(s, inspectRoll(s, 4).moves, () => 0);
    expect(m.finishes).toBe(true);
  });

  it('a full computer-only match always ends with every seat placed', () => {
    for (let game = 0; game < 30; game++) {
      const s = createMatch({ mode: 'local', playerCount: (2 + (game % 3)) as PlayerCount, kinds: ['computer', 'computer', 'computer', 'computer'] }, 0);
      let guard = 0;
      while (!s.over && guard++ < 20000) {
        const roll = rollDie();
        const info = inspectRoll(s, roll);
        const move = info.cancelled || !info.moves.length ? null : chooseMove(s, info.moves, Math.random);
        commitRoll(s, roll, move);
      }
      expect(s.over).toBe(true);
      expect(new Set(s.places).size).toBe(s.playerCount);
    }
  });
});

describe('Blocks stop landing only (doc choice C5)', () => {
  it('a 3-token stack is a block too: landing forbidden, passing allowed', () => {
    const s = match();
    const y = sameCellAs(2, 15);
    s.tokens[0] = [12, IN_BASE, IN_BASE, IN_BASE];
    s.tokens[2] = [y, y, y, IN_BASE];
    expect(inspectRoll(s, 3).moves).toHaveLength(0);
    expect(inspectRoll(s, 5).moves.map((m) => m.to)).toEqual([17]);
  });

  it('a block on a star square: landing forbidden, passing allowed; two singles of different colours are not a block', () => {
    const s = match();
    const star = sameCellAs(2, 8);
    s.tokens[0] = [5, IN_BASE, IN_BASE, IN_BASE];
    s.tokens[2] = [star, star, IN_BASE, IN_BASE];
    expect(inspectRoll(s, 3).moves).toHaveLength(0);
    expect(inspectRoll(s, 4).moves.map((m) => m.to)).toEqual([9]);
    // Green and Yellow singles sharing the star: Red may land there too, and captures nothing.
    s.tokens[2] = [star, IN_BASE, IN_BASE, IN_BASE];
    s.tokens[1] = [sameCellAs(1, 8), IN_BASE, IN_BASE, IN_BASE];
    const m = inspectRoll(s, 3).moves;
    expect(m.map((x) => x.to)).toEqual([8]);
    expect(m[0].capture).toBeNull();
  });

  it('a block on Red step 50: Red at 47 can\'t land with 3, can pass into the home column with 4, can stop short with 2', () => {
    const s = match();
    const y = sameCellAs(2, 50);
    s.tokens[0] = [47, IN_BASE, IN_BASE, IN_BASE];
    s.tokens[2] = [y, y, IN_BASE, IN_BASE];
    expect(inspectRoll(s, 3).moves).toHaveLength(0);
    expect(inspectRoll(s, 4).moves.map((m) => m.to)).toEqual([51]);
    expect(inspectRoll(s, 2).moves.map((m) => m.to)).toEqual([49]);
  });

  it('landing on a pair is never a capture, and the computer never lands on one', () => {
    const s = match();
    const g = sameCellAs(1, 30);
    s.tokens[0] = [28, IN_BASE, IN_BASE, IN_BASE];
    s.tokens[1] = [g, g, IN_BASE, IN_BASE];
    expect(moveFor(s.tokens, 0, 0, 2)).toBeNull();
    // Random positions: no legal move (so no computer pick) ever lands on another colour's block.
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let n = 0; n < 3000; n++) {
      const t = match(4);
      for (const seat of SEATS) {
        const a = Math.floor(rnd() * 50);
        t.tokens[seat] = [a, rnd() < 0.5 ? a : Math.floor(rnd() * 50), IN_BASE, Math.floor(rnd() * 56)];
      }
      t.current = (Math.floor(rnd() * 4)) as Seat;
      const roll = 1 + Math.floor(rnd() * 6);
      const moves = inspectRoll(t, roll).moves;
      for (const mv of moves) {
        if (mv.to > 50 || mv.leavesBase) continue; // leaving base onto the start square is never stopped (test 11)
        expect(hasOtherBlock(occupancy(t.tokens), PATHS[mv.seat][mv.to], mv.seat)).toBe(false);
        if (mv.capture) expect(t.tokens[mv.capture.seat].filter((x) => x === mv.capture!.from).length).toBe(1);
      }
      if (moves.length) {
        const pick = chooseMove(t, moves, rnd);
        expect(moves).toContain(pick);
      }
    }
  });

  it('200 random all-computer matches finish with no exception or stuck match', () => {
    for (let game = 0; game < 200; game++) {
      const s = createMatch({ mode: 'local', playerCount: (2 + (game % 3)) as PlayerCount, kinds: ['computer', 'computer', 'computer', 'computer'] }, 0);
      let rolls = 0;
      while (!s.over) {
        if (++rolls > 20000) throw new Error(`match ${game} stuck`);
        const roll = rollDie();
        const info = inspectRoll(s, roll);
        const move = info.cancelled || !info.moves.length ? null : chooseMove(s, info.moves, Math.random);
        commitRoll(s, roll, move);
      }
      expect(new Set(s.places).size).toBe(s.playerCount);
    }
  });
});

describe('Saved match checks', () => {
  it('rejects a seat placed twice and two colours on one non-safe square', () => {
    const s = match(4);
    s.tokens[1] = [FINISH, FINISH, FINISH, FINISH];
    s.places = [1, 1];
    expect(restoreMatch(s)).toBeNull();
    s.places = [1];
    expect(restoreMatch(s)).not.toBeNull();
    s.tokens[0] = [20, IN_BASE, IN_BASE, IN_BASE];
    s.tokens[2] = [sameCellAs(2, 20), IN_BASE, IN_BASE, IN_BASE];
    expect(restoreMatch(s)).toBeNull();
    s.tokens[2] = [sameCellAs(2, 8), IN_BASE, IN_BASE, IN_BASE];
    s.tokens[0] = [8, IN_BASE, IN_BASE, IN_BASE];
    expect(restoreMatch(s)).not.toBeNull(); // a star square may be shared
  });
});
