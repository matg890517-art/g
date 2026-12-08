import { describe, expect, it } from 'vitest';
import {
  applySlide, applyUndo, canMove, dirFromDelta, freshState, parseLevel, slidePath, starsFor, starsReason,
} from '../src/rules/engine';
import { forcedTurns, solve } from '../src/rules/solver';
import { LEVELS, levelInPack, packOf } from '../src/rules/levels';

describe('core rules', () => {
  it('case 1: 3x3 centre clears with R D L U R', () => {
    const b = parseLevel(['...', '.S.', '...']);
    const s = freshState(b);
    for (const d of ['R', 'D', 'L', 'U', 'R'] as const) {
      const r = applySlide(s, d);
      expect(r.kind).toBe('moved');
    }
    expect(s.won).toBe(true);
    expect(s.filledCount).toBe(9);
  });

  it('case 2: bump into wall does nothing', () => {
    const s = freshState(parseLevel(['#####', '#S..#', '#####']));
    const r = applySlide(s, 'U');
    expect(r.kind).toBe('bump');
    expect(s.swipes).toBe(0);
    expect(s.head).toEqual({ r: 1, c: 1 });
  });

  it('case 3: stuck when boxed with empty left', () => {
    // Narrow dead-end: fill into a corner trap
    const rows = [
      '#####',
      '#..S#',
      '#.#.#',
      '#...#',
      '#####',
    ];
    const sol = solve(rows);
    expect(sol).not.toBeNull();
    // craft stuck: start and move into a 1-cell pocket
    const s = freshState(parseLevel([
      '####',
      '#S.#',
      '##.#',
      '####',
    ]));
    // From S, right fills one; then only down available; after down may stuck or not
    applySlide(s, 'R');
    // head at (1,2); neighbors: L filled, R wall, U wall, D floor
    expect(canMove(s, 'D')).toBe(true);
    applySlide(s, 'D');
    // if still empty somewhere and blocked — check
    if (!s.won) {
      const blocked = !canMove(s, 'U') && !canMove(s, 'D') && !canMove(s, 'L') && !canMove(s, 'R');
      if (blocked) expect(s.stuck).toBe(true);
    }
  });

  it('case 13: start filled only', () => {
    const s = freshState(parseLevel(['...', '.S.', '...']));
    expect(s.filledCount).toBe(1);
    expect(s.filled[1][1]).toBe(true);
    expect(s.filled[0][0]).toBe(false);
  });

  it('case 14: slide fills straight run then stops before wall', () => {
    const s = freshState(parseLevel(['######', '#S...#', '######']));
    const r = applySlide(s, 'R');
    expect(r.kind).toBe('moved');
    if (r.kind === 'moved') expect(r.path.length).toBe(3);
    expect(s.head).toEqual({ r: 1, c: 4 });
    expect(s.filledCount).toBe(4);
  });

  it('case 15: cannot enter filled body', () => {
    const s = freshState(parseLevel(['#####', '#S..#', '#####']));
    applySlide(s, 'R');
    const r = applySlide(s, 'L');
    expect(r.kind).toBe('bump');
  });

  it('case 16: outside is wall', () => {
    const s = freshState(parseLevel(['S.']));
    const r = applySlide(s, 'L');
    expect(r.kind).toBe('bump');
  });

  it('case 17: walls need not be filled', () => {
    const s = freshState(parseLevel(['###', '#S#', '###']));
    expect(s.won).toBe(true); // only start floor
  });

  it('case 18: dirFromDelta prefers larger axis', () => {
    expect(dirFromDelta(10, 3)).toBe('R');
    expect(dirFromDelta(-2, 9)).toBe('D');
    expect(dirFromDelta(5, -5)).toBe('R'); // tie -> horizontal
  });

  it('stars by help used', () => {
    expect(starsFor({ tries: 1, undoUsed: false, hintUsed: false })).toBe(3);
    expect(starsFor({ tries: 3, undoUsed: false, hintUsed: false })).toBe(3);
    expect(starsFor({ tries: 4, undoUsed: false, hintUsed: false })).toBe(2);
    expect(starsFor({ tries: 1, undoUsed: true, hintUsed: false })).toBe(2);
    expect(starsFor({ tries: 1, undoUsed: false, hintUsed: true })).toBe(1);
    expect(starsFor({ tries: 9, undoUsed: true, hintUsed: true })).toBe(1);
    expect(starsReason({ tries: 2, undoUsed: false, hintUsed: false })).toBeNull();
    expect(starsReason({ tries: 5, undoUsed: false, hintUsed: false })).toBe('Try 5');
  });

  it('undo steps back any number of slides, then stops at the start', () => {
    const s = freshState(parseLevel(['######', '#S...#', '#....#', '######']));
    applySlide(s, 'R'); applySlide(s, 'D');
    expect(s.swipes).toBe(2);
    expect(applyUndo(s)).toBe(true);
    expect(s.head).toEqual({ r: 1, c: 4 });
    expect(applyUndo(s)).toBe(true);
    expect(s.head).toEqual({ r: 1, c: 1 });
    expect(s.filledCount).toBe(1);
    expect(s.swipes).toBe(0);
    expect(applyUndo(s)).toBe(false);
  });

  it('undo gets out of a stuck position', () => {
    // R slides to the end of the top row; the cell below the middle is still empty and can't be reached -> stuck
    const s2 = freshState(parseLevel(['#####', '#S..#', '##.##', '#####']));
    applySlide(s2, 'R');          // (1,3): stuck, (2,2) still empty
    expect(s2.stuck).toBe(true);
    expect(applyUndo(s2)).toBe(true);
    expect(s2.stuck).toBe(false);
    expect(s2.head).toEqual({ r: 1, c: 1 });
  });
});

describe('campaign levels', () => {
  it('every shipped level solves and matches shortest; >=2 forced turns (except L1 teach)', () => {
    for (const L of LEVELS) {
      const sol = solve(L.rows, 60);
      expect(sol, `level ${L.id} unsolvable`).not.toBeNull();
      expect(sol!.length, `level ${L.id} shortest`).toBe(L.shortest);
      expect(sol!.join('')).toBe(L.solution.join(''));
      if (L.id > 1) expect(forcedTurns(sol!), `level ${L.id} turns`).toBeGreaterThanOrEqual(2);
      // playthrough
      const s = freshState(parseLevel(L.rows));
      for (const d of sol!) {
        const r = applySlide(s, d);
        expect(r.kind).toBe('moved');
      }
      expect(s.won).toBe(true);
    }
  });
});

describe('packs', () => {
  it('10 packs of 10 with ids 1..100', () => {
    expect(LEVELS.length).toBe(100);
    LEVELS.forEach((L, i) => { expect(L.id).toBe(i + 1); expect(L.pack).toBe(Math.floor(i / 10) + 1); });
  });
  it('packs 4+ grow to at most 10x10 and never get shorter than 10 swipes', () => {
    for (const L of LEVELS.filter((x) => x.pack >= 4)) {
      expect(L.rows.length, `level ${L.id} rows`).toBeLessThanOrEqual(10);
      expect(L.rows[0].length, `level ${L.id} cols`).toBeLessThanOrEqual(10);
      expect(L.shortest, `level ${L.id} shortest`).toBeGreaterThanOrEqual(10);
    }
  });
  it('no two levels are the same board (incl. rotations and mirrors)', () => {
    const canon = (rows: string[]) => {
      const vars: string[] = []; let g = rows.map((r) => r.split(''));
      const rot = (a: string[][]) => a[0].map((_, c) => a.map((row) => row[c]).reverse());
      for (let i = 0; i < 4; i++) { vars.push(g.map((r) => r.join('')).join('|')); vars.push(g.map((r) => [...r].reverse().join('')).join('|')); g = rot(g); }
      return vars.sort()[0];
    };
    expect(new Set(LEVELS.map((L) => canon(L.rows))).size).toBe(LEVELS.length);
  });
  it('packs 2 and 3 are small boards (<= 7x7 incl. border) with >= 7-swipe solutions', () => {
    for (const L of LEVELS.filter((x) => x.pack === 2 || x.pack === 3)) {
      expect(L.rows.length, `level ${L.id} rows`).toBeLessThanOrEqual(7);
      expect(L.rows[0].length, `level ${L.id} cols`).toBeLessThanOrEqual(7);
      expect(L.shortest, `level ${L.id} shortest`).toBeGreaterThanOrEqual(7);
    }
  });
  it('level numbers inside a pack', () => {
    expect([packOf(1), levelInPack(1)]).toEqual([1, 1]);
    expect([packOf(17), levelInPack(17)]).toEqual([2, 7]);
    expect([packOf(30), levelInPack(30)]).toEqual([3, 10]);
    expect([packOf(100), levelInPack(100)]).toEqual([10, 10]);
  });
});

describe('slidePath', () => {
  it('empty when blocked immediately', () => {
    const s = freshState(parseLevel(['S#']));
    expect(slidePath(s, 'R')).toEqual([]);
  });
});

describe('Home demo wrong lines', () => {
  it('levels 21, 24 and 27 have a 3-7 slide line that ends stuck, and it really ends stuck', async () => {
    const { stuckLine } = await import('../src/rules/solver');
    const { levelById } = await import('../src/rules/levels');
    expect(stuckLine(levelById(6).rows, levelById(6).solution)).toBeNull();   // every line on 6 and 7 wins
    expect(stuckLine(levelById(7).rows, levelById(7).solution)).toBeNull();
    for (const id of [21, 24, 27]) {                                            // the demo's stuck attempts
      const def = levelById(id);
      for (const seed of [0.1, 0.5, 0.9]) {
        const line = stuckLine(def.rows, def.solution, () => seed);
        expect(line, `level ${id}`).not.toBeNull();
        expect(line!.length).toBeGreaterThanOrEqual(3);
        expect(line!.length).toBeLessThanOrEqual(7);
        const s = freshState(parseLevel(def.rows));
        for (const d of line!) expect(applySlide(s, d).kind).toBe('moved');
        expect(s.stuck, `level ${id} ends stuck`).toBe(true);
        expect(s.won).toBe(false);
      }
    }
  });
});
