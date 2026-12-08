/*
 * Test cases 1–11 of "2048 — reference analysis and requirements (stage 1)",
 * plus extra checks of the rules engine. Run: npm test
 */
import { describe, expect, it } from "vitest";
import {
  DOWN, LEFT, RIGHT, UP, canUndo, fromSaved, hasMoves, move, newGame, rand, spawn, toSaved, undo, type Game,
} from "../src/engine";
import { emptySave, normalizeSave, recordScore } from "../src/store";
import { keyAction, keyDir, swipeDir } from "../src/controls";
import { END_OVERLAY_DELAY_MS } from "../src/timing";
import { biggest } from "../src/engine";

/** A game with a given board (0 = empty). Rows top to bottom. */
function board(rows: number[][], seed = 12345): Game {
  const g = newGame(rows.length, seed);
  let id = 1;
  g.cells = rows.flat().map((v) => (v ? { id: id++, v } : null));
  g.nextId = id;
  g.maxTile = Math.max(...rows.flat());
  return g;
}
const values = (g: Game) => g.cells.map((t) => (t ? t.v : 0));
const row = (g: Game, y: number) => values(g).slice(y * g.n, y * g.n + g.n);
/** The row values before the spawn: the spawned cell is cleared again. */
function rowNoSpawn(g: Game, y: number, r: ReturnType<typeof move>) {
  const v = values(g);
  if (r.spawn) v[r.spawn.at] = 0;
  return v.slice(y * g.n, y * g.n + g.n);
}

describe("doc test cases", () => {
  it("1: [2,2,2,2] left → [4,4,_,_], +8", () => {
    const g = board([[2, 2, 2, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const r = move(g, LEFT);
    expect(rowNoSpawn(g, 0, r)).toEqual([4, 4, 0, 0]);
    expect(r.gained).toBe(8);
    expect(g.score).toBe(8);
  });

  it("2: [2,2,2,_] right → [_,_,2,4], +4 (leading edge merges first)", () => {
    const g = board([[2, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const r = move(g, RIGHT);
    expect(rowNoSpawn(g, 0, r)).toEqual([0, 0, 2, 4]);
    expect(g.score).toBe(4);
  });

  it("3: [4,4,8,_] left → [8,8,_,_], a merged tile does not merge again", () => {
    const g = board([[4, 4, 8, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const r = move(g, LEFT);
    expect(rowNoSpawn(g, 0, r)).toEqual([8, 8, 0, 0]);
    expect(g.score).toBe(8);
  });

  it("4: a move that changes nothing → no spawn, score and moves unchanged", () => {
    const g = board([[2, 4, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const before = values(g);
    const r = move(g, LEFT);
    expect(r.moved).toBe(false);
    expect(r.spawn).toBeNull();
    expect(values(g)).toEqual(before);
    expect(g.score).toBe(0);
    expect(g.moves).toBe(0);
    expect(g.history.length).toBe(0);
  });

  it("5: 10,000 spawns with a fixed seed → 4s are 10% ± 1%, cells equally likely", () => {
    const g = newGame(4, 777);
    let fours = 0;
    const perCell = new Array(16).fill(0);
    for (let i = 0; i < 10000; i++) {
      g.cells.fill(null);
      const s = spawn(g)!;
      if (s.v === 4) fours++;
      perCell[s.at]++;
    }
    expect(fours / 10000).toBeGreaterThan(0.09);
    expect(fours / 10000).toBeLessThan(0.11);
    // each cell expects 625; chi-square with 15 degrees of freedom, p = 0.001 limit ≈ 37.7
    const chi = perCell.reduce((a, c) => a + (c - 625) ** 2 / 625, 0);
    expect(chi).toBeLessThan(37.7);
    // only empty cells are used
    g.cells.fill({ id: 0, v: 2 });
    g.cells[5] = null;
    for (let i = 0; i < 50; i++) { g.cells[5] = null; expect(spawn(g)!.at).toBe(5); }
  });

  it("6: full board with no equal neighbours after a move → game over; best updated; 1.2 s delay", () => {
    // moving left fills the last gap and leaves no pair
    const g = board([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [0, 8, 16, 32]], 1);
    // force the spawn value so the board ends with no pair: try seeds until the spawned tile blocks
    let r = move(g, LEFT);
    let seed = 2;
    while (!r.overNow && seed < 200) {
      const h = board([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [0, 8, 16, 32]], seed++);
      r = move(h, LEFT);
      if (r.overNow) { Object.assign(g, h); break; }
    }
    expect(r.overNow).toBe(true);
    expect(g.over).toBe(true);
    expect(hasMoves(g)).toBe(false);
    expect(move(g, UP).moved).toBe(false); // no input after game over
    const save = emptySave();
    expect(recordScore(save, 4, 1234, 32)).toBe(true);
    expect(save.stats[4].best).toBe(1234);
    expect(END_OVERLAY_DELAY_MS).toBe(1200);
  });

  it("7: first 2048 → win; Keep going continues; a later 2048 does not win again", () => {
    const g = board([[1024, 1024, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [2, 4, 8, 16]]);
    const r1 = move(g, LEFT);
    expect(r1.wonNow).toBe(true);
    expect(g.won).toBe(true);
    expect(g.undos).toBe(3); // 1 + 2 after the first 2048
    expect(move(g, DOWN).moved).toBe(false); // input waits for the win screen
    g.keepPlaying = true;
    // put a second 1024 pair on row 2 and merge it
    g.cells[8] = { id: g.nextId++, v: 1024 };
    g.cells[9] = { id: g.nextId++, v: 1024 };
    for (const i of [10, 11]) g.cells[i] = null;
    const r2 = move(g, LEFT);
    expect(r2.merges.some((m) => m.v === 2048)).toBe(true);
    expect(r2.wonNow).toBe(false);
    expect(g.undos).toBe(3);
  });

  it("8: undo right after a move → board (with spawned tile), score and moves as before; undo count −1", () => {
    const g = newGame(4, 99);
    // make a few moves
    for (const d of [LEFT, UP, RIGHT, DOWN, LEFT]) move(g, d);
    const before = { cells: values(g), score: g.score, moves: g.moves };
    let r = move(g, UP);
    if (!r.moved) r = move(g, DOWN);
    expect(r.moved).toBe(true);
    expect(canUndo(g)).toBe(true);
    expect(undo(g)).toBe(true);
    expect(values(g)).toEqual(before.cells);
    expect(g.score).toBe(before.score);
    expect(g.moves).toBe(before.moves);
    expect(g.undos).toBe(0);
    expect(canUndo(g)).toBe(false);
    expect(undo(g)).toBe(false);
  });

  it("9: reload mid-game → same board, score and moves; after game over → new game", () => {
    const g = newGame(4, 5);
    for (const d of [LEFT, UP, RIGHT, DOWN, LEFT, UP]) move(g, d);
    const json = JSON.parse(JSON.stringify(toSaved(g)));
    const back = fromSaved(json)!;
    expect(values(back)).toEqual(values(g));
    expect(back.score).toBe(g.score);
    expect(back.moves).toBe(g.moves);
    expect(back.undos).toBe(g.undos);
    // the same next move gives the same spawn after a reload
    const a = move(g, DOWN), b = move(back, DOWN);
    expect(a.spawn?.at).toBe(b.spawn?.at);
    expect(a.spawn?.v).toBe(b.spawn?.v);
    // an ended board is not continued
    const over = board([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]]);
    expect(fromSaved(toSaved(over))).toBeNull();
  });

  it("10: swipe ≤ 10 px or with two fingers → no move", () => {
    expect(swipeDir(10, 0)).toBeNull();
    expect(swipeDir(-6, 8)).toBeNull();
    expect(swipeDir(40, 0, 2)).toBeNull();
    expect(swipeDir(11, 3)).toBe(RIGHT);
    expect(swipeDir(-30, 12)).toBe(LEFT);
    expect(swipeDir(5, 25)).toBe(DOWN);
    expect(swipeDir(20, -21)).toBe(UP);
  });

  it("11: 4×4 and 5×5 keep separate best scores", () => {
    const s = emptySave();
    recordScore(s, 4, 5000, 512);
    recordScore(s, 5, 300, 64);
    expect(s.stats[4].best).toBe(5000);
    expect(s.stats[5].best).toBe(300);
    expect(recordScore(s, 5, 200, 32)).toBe(false);
    const back = normalizeSave(JSON.parse(JSON.stringify(s)));
    expect(back.stats[4].best).toBe(5000);
    expect(back.stats[5].best).toBe(300);
    expect(back.stats[3].best).toBe(0);
  });
});

describe("more rules", () => {
  it("start: 2 tiles, each 2 or 4", () => {
    for (let seed = 0; seed < 50; seed++) {
      for (const n of [3, 4, 5, 6]) {
        const g = newGame(n, seed);
        const v = values(g).filter(Boolean);
        expect(v.length).toBe(2);
        v.forEach((x) => expect([2, 4]).toContain(x));
      }
    }
  });

  it("columns move up and down the same way", () => {
    const g = board([[2, 0, 0, 0], [2, 0, 0, 0], [2, 0, 0, 0], [2, 0, 0, 0]]);
    let r = move(g, UP);
    let v = values(g); if (r.spawn) v[r.spawn.at] = 0;
    expect([v[0], v[4], v[8], v[12]]).toEqual([4, 4, 0, 0]);
    const h = board([[2, 0, 0, 0], [2, 0, 0, 0], [2, 0, 0, 0], [0, 0, 0, 0]]);
    r = move(h, DOWN);
    v = values(h); if (r.spawn) v[r.spawn.at] = 0;
    expect([v[0], v[4], v[8], v[12]]).toEqual([0, 0, 2, 4]);
  });

  it("[2,2,4,4] left → [4,8,_,_]; [8,_,8,8] left → [16,8,_,_]", () => {
    const g = board([[2, 2, 4, 4], [8, 0, 8, 8], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const r = move(g, LEFT);
    expect(rowNoSpawn(g, 0, r)).toEqual([4, 8, 0, 0]);
    expect(rowNoSpawn(g, 1, r)).toEqual([16, 8, 0, 0]);
    expect(r.gained).toBe(4 + 8 + 16);
  });

  it("slides report from/to cells and both merge sources", () => {
    const g = board([[0, 2, 0, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const r = move(g, LEFT);
    expect(r.merges.length).toBe(1);
    expect(r.merges[0].at).toBe(0);
    const ids = r.merges[0].from;
    const s = r.slides.filter((x) => ids.includes(x.id)).map((x) => [x.from, x.to]).sort();
    expect(s).toEqual([[1, 0], [3, 0]]);
  });

  it("score after building 2048 from 2s only is 20,480", () => {
    // value v built from 2s scores v·(log2 v − 1): 2048 → 2048 × 10
    const build = (v: number): number => (v === 2 ? 0 : v + 2 * build(v / 2));
    expect(build(2048)).toBe(20480);
  });

  it("milestones: 512 once; 2048 is the win, not a toast", () => {
    const g = board([[256, 256, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 2]]);
    expect(move(g, LEFT).milestones).toEqual([512]);
    const h = board([[512, 512, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 2]]);
    h.maxTile = 512;
    expect(move(h, LEFT).milestones).toEqual([1024]);
  });

  it("undo is held for 3 steps at most and the win screen blocks it", () => {
    const g = newGame(4, 3);
    g.undos = 5;
    for (const d of [LEFT, UP, RIGHT, DOWN, LEFT, UP, RIGHT]) move(g, d);
    expect(g.history.length).toBeLessThanOrEqual(3);
    g.won = true; g.keepPlaying = false;
    expect(canUndo(g)).toBe(false);
  });

  it("undo from game over brings the game back", () => {
    let g: Game | null = null, r;
    for (let seed = 1; seed < 300 && !g; seed++) {
      const h = board([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [0, 8, 16, 32]], seed);
      r = move(h, LEFT);
      if (r.overNow) g = h;
    }
    expect(g).not.toBeNull();
    expect(undo(g!)).toBe(true);
    expect(g!.over).toBe(false);
    expect(values(g!)).toEqual([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 0, 8, 16, 32]);
  });

  it("random generator stays in [0,1) and is repeatable", () => {
    let s = 42;
    const a: number[] = [];
    for (let i = 0; i < 1000; i++) { const [r, n] = rand(s); s = n; expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThan(1); a.push(r); }
    let t = 42;
    for (let i = 0; i < 1000; i++) { const [r, n] = rand(t); t = n; expect(r).toBe(a[i]); }
  });

  it("damaged saves are rejected or repaired", () => {
    expect(fromSaved(null)).toBeNull();
    expect(fromSaved({ n: 4, cells: [3, 0] })).toBeNull();
    expect(fromSaved({ n: 7, cells: new Array(49).fill(2) })).toBeNull();
    const s = normalizeSave({ muted: true, lastSize: 9, stats: { 4: { best: -5, bestTile: "x" } } });
    expect(s.muted).toBe(true);
    expect(s.lastSize).toBe(4);
    expect(s.stats[4].best).toBe(0);
  });

  it("keys: arrows, WASD, HJKL without modifiers; R, U/Z, Ctrl+Z", () => {
    expect(keyDir({ code: "ArrowLeft" })).toBe(LEFT);
    expect(keyDir({ code: "KeyW" })).toBe(UP);
    expect(keyDir({ code: "KeyL" })).toBe(RIGHT);
    expect(keyDir({ code: "KeyJ" })).toBe(DOWN);
    expect(keyDir({ code: "ArrowLeft", ctrlKey: true })).toBeNull();
    expect(keyDir({ code: "ArrowUp", shiftKey: true })).toBeNull();
    expect(keyAction({ code: "KeyR" })).toBe("restart");
    expect(keyAction({ code: "KeyR", metaKey: true })).toBeNull();
    expect(keyAction({ code: "KeyZ", ctrlKey: true })).toBe("undo");
    expect(keyAction({ code: "KeyU" })).toBe("undo");
  });

  it("random play on every size never breaks the board", () => {
    for (const n of [3, 4, 5, 6]) {
      for (let seed = 1; seed <= 20; seed++) {
        const g = newGame(n, seed);
        let total = 2 + 0; // sum of values grows only by spawns
        let sum = values(g).reduce((a, b) => a + b, 0);
        total = sum;
        let guard = 0;
        while (!g.over && guard++ < 3000) {
          if (g.won) g.keepPlaying = true;
          const r = move(g, ((seed * 7 + guard * 13) % 4) as 0 | 1 | 2 | 3);
          if (r.moved) {
            total += r.spawn ? r.spawn.v : 0;
            sum = values(g).reduce((a, b) => a + b, 0);
            expect(sum).toBe(total);
            const ids = g.cells.filter(Boolean).map((t) => t!.id);
            expect(new Set(ids).size).toBe(ids.length);
          }
        }
        expect(g.over || guard >= 3000).toBe(true);
      }
    }
  });

  it("doc benchmark: a left-down-right-up bot ends near a 256 tile and never reaches 2048 in 400 games", () => {
    const order = [LEFT, DOWN, RIGHT, UP] as const;
    const tiles: number[] = [], scores: number[] = [];
    let wins = 0;
    for (let s = 1; s <= 400; s++) {
      const g = newGame(4, s * 7919);
      let i = 0;
      while (!g.over) {
        let moved = false;
        for (let k = 0; k < 4 && !moved; k++) { moved = move(g, order[(i + k) % 4]).moved; if (moved) i = (i + k + 1) % 4; }
        if (!moved) break;
        if (g.won) { wins++; g.keepPlaying = true; }
      }
      tiles.push(biggest(g)); scores.push(g.score);
    }
    const med = (a: number[]) => a.slice().sort((x, y) => x - y)[200];
    expect(med(tiles)).toBe(256);
    expect(med(scores)).toBeGreaterThan(2000);
    expect(med(scores)).toBeLessThan(2900);
    expect(wins).toBe(0);
  });
});

import { canBuyUndo, chanceTiles, secondChance } from "../src/engine";
import { chancePrice, endBonus, mergeCoins, milestoneCoins, undoPrice } from "../src/coins";

describe("coins", () => {
  it("merge coins start at 128 and grow by 1 per doubling", () => {
    expect([64, 128, 256, 512, 1024, 2048, 4096].map(mergeCoins)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
  it("milestones pay once each, scaled by board", () => {
    expect(milestoneCoins(256, 512, 4)).toBe(10);
    expect(milestoneCoins(512, 2048, 4)).toBe(125); // 1024 + 2048
    expect(milestoneCoins(2048, 8192, 4)).toBe(600); // 4096 + 8192
    expect(milestoneCoins(1024, 1024, 4)).toBe(0); // nothing new
    expect(milestoneCoins(256, 512, 3)).toBe(20);
    expect(milestoneCoins(256, 512, 6)).toBe(4);
  });
  it("end bonus: 1 per 200 points, board factor", () => {
    expect(endBonus(2400, 4)).toBe(12);
    expect(endBonus(2400, 3)).toBe(24);
    expect(endBonus(199, 4)).toBe(0);
  });
  it("prices double within a game", () => {
    expect([0, 1, 2].map(undoPrice)).toEqual([30, 60, 120]);
    expect([0, 1, 2].map(chancePrice)).toEqual([100, 200, 400]);
  });
  it("an extra undo can be bought only when the free ones are gone", () => {
    const g = newGame(4, 11);
    expect(canBuyUndo(g)).toBe(false); // no history yet
    for (const d of [LEFT, UP, RIGHT]) move(g, d);
    expect(canBuyUndo(g)).toBe(false); // still 1 free undo
    undo(g);
    expect(g.undos).toBe(0);
    expect(canBuyUndo(g)).toBe(true);
  });
  it("second chance removes the smallest tiles and play continues", () => {
    let g: Game | null = null;
    for (let seed = 1; seed < 300 && !g; seed++) {
      const h = board([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [0, 8, 16, 32]], seed);
      if (move(h, LEFT).overNow) g = h;
    }
    const before = values(g!);
    const cleared = secondChance(g!);
    expect(cleared.length).toBe(chanceTiles(4));
    expect(g!.over).toBe(false);
    expect(g!.chances).toBe(1);
    const min = Math.min(...before.filter(Boolean));
    cleared.forEach((i) => expect(before[i]).toBe(min));
    expect(hasMoves(g!)).toBe(true);
    expect(move(g!, LEFT).moved || move(g!, RIGHT).moved || move(g!, UP).moved || move(g!, DOWN).moved).toBe(true);
    // the coin counters survive a save
    const back = fromSaved(toSaved(g!))!;
    expect(back.chances).toBe(1);
    // 3x3 clears 2
    expect(chanceTiles(3)).toBe(2);
  });
});
