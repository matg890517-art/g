// Autoplay (Settings, vs Computer only) only rolls the dice for you; you still tap the token.
import { describe, expect, it } from 'vitest';
import { IN_BASE, type Seat } from '../src/rules/board';
import { autoStep, isAutoPick, isAutoRoll } from '../src/rules/control';
import { rollDie } from '../src/rules/dice';
import { createMatch, inspectRoll } from '../src/rules/engine';

describe('Autoplay', () => {
  it('OFF: nothing is played for the human; the match waits on your turn', () => {
    for (let n = 0; n < 40; n++) {
      const s = createMatch({ mode: 'vs', playerCount: 4 }, (n % 4) as Seat);
      // Computers play until it is your turn.
      let guard = 0;
      while (s.current !== 0 && !s.over && guard++ < 1000) autoStep(s, false, rollDie(), Math.random);
      expect(s.current).toBe(0);
      const before = JSON.stringify(s);
      for (let k = 0; k < 20; k++) expect(autoStep(s, false, rollDie(), Math.random)).toBe('waiting');
      expect(JSON.stringify(s)).toBe(before);
    }
  });

  it('only applies to vs Computer: Local human seats are never rolled for', () => {
    const s = createMatch({ mode: 'local', playerCount: 4, kinds: ['human', 'computer', 'human', 'human'] }, 0);
    expect(isAutoRoll(s, 0, true)).toBe(false);
    expect(isAutoPick(s, 0)).toBe(false);
    expect(isAutoRoll(s, 1, true)).toBe(true);
    expect(isAutoPick(s, 1)).toBe(true);
    expect(autoStep(s, true, 6, Math.random)).toBe('waiting');
    const v = createMatch({ mode: 'vs', playerCount: 2 }, 0);
    expect(isAutoRoll(v, 0, false)).toBe(false);
    expect(isAutoRoll(v, 0, true)).toBe(true);
    expect(isAutoPick(v, 0)).toBe(false);
    expect(isAutoRoll(v, 2, false)).toBe(true);
    expect(isAutoPick(v, 2)).toBe(true);
  });

  it('ON: rolls for you, but you still choose when 2+ tokens can move; one possible move or no move is still played', () => {
    const never = () => { throw new Error('chooseMove must not run for your seat'); };

    // A roll with 2+ different moves: waiting, and the match is unchanged.
    const s = createMatch({ mode: 'vs', playerCount: 4 }, 0);
    s.tokens[0] = [10, 20, IN_BASE, IN_BASE];
    expect(inspectRoll(s, 3).distinct.length).toBeGreaterThanOrEqual(2);
    const before = JSON.stringify(s);
    expect(autoStep(s, true, 3, never)).toBe('waiting');
    expect(JSON.stringify(s)).toBe(before);

    // Exactly one possible token (info.auto): played, as on the screen.
    const one = createMatch({ mode: 'vs', playerCount: 4 }, 0);
    one.tokens[0] = [10, IN_BASE, IN_BASE, IN_BASE];
    expect(inspectRoll(one, 3).auto).not.toBeNull();
    const r1 = autoStep(one, true, 3, never);
    expect(r1).not.toBe('waiting');
    expect(one.tokens[0][0]).toBe(13);

    // No legal move: the roll is still committed (the turn passes).
    const none = createMatch({ mode: 'vs', playerCount: 4 }, 0);
    const r2 = autoStep(none, true, 5, never);
    expect(r2).not.toBe('waiting');
    expect(r2 !== 'waiting' && r2.noMove).toBe(true);
    expect(none.current).toBe(1);
  });
});
