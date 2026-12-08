/* v1.4 spec test cases (Rush, achievements, saves; Daily removed in 1.6.0). Spec: claude/2048-v1.4-spec.md */
import { describe, expect, it } from "vitest";
import { LEFT, RIGHT, UP, DOWN, fromSaved, move, newGame, secondChance, toSaved, undo, type Game } from "../src/engine";
import { MODES, RUSH_MAX_MS, RUSH_START_MS, addRushTime, formatClock, rushBonusMs } from "../src/modes";
import { ACHIEVEMENTS, newlyUnlocked, type AchCtx } from "../src/achievements";
import { emptySave, normalizeSave } from "../src/store";

const cells = (g: Game) => g.cells.map((t) => (t ? t.v : 0));

describe("Rush", () => {
  it("4: 120 s start, +5 s per merge into 128+, capped at 300 s", () => {
    expect(RUSH_START_MS).toBe(120000);
    expect(rushBonusMs([64, 128])).toBe(5000);
    expect(rushBonusMs([128, 256, 32])).toBe(10000);
    expect(rushBonusMs([2, 4])).toBe(0);
    expect(addRushTime(298000, 5000)).toBe(RUSH_MAX_MS);
    expect(formatClock(65000)).toBe("1:05");
    expect(formatClock(400)).toBe("0:01");
    expect(formatClock(0)).toBe("0:00");
  });

  it("5: rush time survives a save", () => {
    const g = newGame(4, 9);
    g.timeLeft = 73500;
    expect(fromSaved(JSON.parse(JSON.stringify(toSaved(g))))!.timeLeft).toBe(73500);
    const c = newGame(4, 9);
    expect(fromSaved(toSaved(c))!.timeLeft).toBeNull();
  });
});

describe("achievements", () => {
  const ctx = (g: Game | null, over: Partial<AchCtx> = {}): AchCtx => ({
    game: g, mode: "classic", size: 4, totals: { games: 0, coinsEarned: 0 }, ...over,
  });
  const withTile = (v: number, n = 4) => { const g = newGame(n, 1); g.maxTile = v; return g; };

  it("there are 17 with unique ids and positive coins; none is about Daily", () => {
    expect(ACHIEVEMENTS.length).toBe(17);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(17);
    expect(ACHIEVEMENTS.some((a) => /daily|streak/i.test(a.id + a.text))).toBe(false);
    ACHIEVEMENTS.forEach((a) => expect(a.coins).toBeGreaterThan(0));
  });

  it("6: unlock once; tile, board and mode conditions", () => {
    const ids = (c: AchCtx, have: Record<string, number> = {}) => newlyUnlocked(have, c).map((a) => a.id);
    expect(ids(ctx(withTile(512)))).toEqual(expect.arrayContaining(["t128", "t512", "noundo-1024"].slice(0, 2)));
    expect(ids(ctx(withTile(512)), { t128: 1, t512: 1 })).not.toContain("t512");
    expect(ids(ctx(withTile(512, 3), { size: 3 }))).toContain("s3-512");
    expect(ids(ctx(withTile(512, 4)))).not.toContain("s3-512");
    expect(ids(ctx(withTile(2048)))).toEqual(expect.arrayContaining(["t2048", "s4-2048", "pure-2048", "noundo-1024"]));
    expect(ids(ctx(withTile(4096, 6), { size: 6 }))).toContain("big-4096");
    const r = withTile(512); r.score = 2500;
    expect(ids(ctx(r, { mode: "rush" }))).toEqual(expect.arrayContaining(["rush-2000", "rush-512"]));
    expect(ids(ctx(r))).not.toContain("rush-2000");
    expect(ids(ctx(null, { totals: { games: 25, coinsEarned: 1000 } }))).toEqual(expect.arrayContaining(["games-25", "coins-1000"]));
  });

  it("6: an undo spoils the no-undo ones; second wind counts moves after a second chance", () => {
    const g = newGame(4, 5);
    for (const d of [LEFT, UP, RIGHT]) move(g, d);
    undo(g);
    g.maxTile = 2048;
    const got = newlyUnlocked({}, ctx(g)).map((a) => a.id);
    expect(got).not.toContain("noundo-1024");
    expect(got).not.toContain("pure-2048");
    const h = newGame(4, 5);
    h.over = true;
    h.cells = h.cells.map((_, i) => ({ id: 100 + i, v: i % 2 ? 2 : 4 }));
    h.moves = 10;
    secondChance(h);
    expect(h.chanceAt).toBe(10);
    h.moves = 59;
    expect(newlyUnlocked({}, ctx(h)).map((a) => a.id)).not.toContain("second-wind");
    h.moves = 60;
    expect(newlyUnlocked({}, ctx(h)).map((a) => a.id)).toContain("second-wind");
  });
});

describe("saves", () => {
  it("7: modes are kept apart and a v1.2 save loads without losing data", () => {
    const old = { v: 1, muted: true, seenHowTo: true, coins: 340, lastSize: 5, stats: { 4: { best: 9000, bestTile: 1024, games: 7 } }, games: { 4: toSaved(newGame(4, 3)) } };
    const s = normalizeSave(JSON.parse(JSON.stringify(old)));
    expect(s.coins).toBe(340);
    expect(s.stats[4].best).toBe(9000);
    expect(s.games[4]).not.toBeNull();
    expect(s.tab).toBe("classic");
    expect(s.rush[4].game).toBeNull();
    expect(s.totals.games).toBe(0);
    // round trip with all parts
    const t = emptySave();
    t.rush[3].game = toSaved(newGame(3, 1));
    t.rush[3].best = 777;
    t.ach["t128"] = 123;
    const back = normalizeSave(JSON.parse(JSON.stringify(t)));
    expect(back.rush[3].best).toBe(777);
    expect(back.rush[3].game?.n).toBe(3);
    expect(back.rush[4].game).toBeNull();
    expect(back.ach.t128).toBe(123);
    // a 1.4–1.5 save with Daily data: the Daily part is dropped, the rest stays
    const v15 = normalizeSave({ coins: 90, tab: "daily", daily: { key: "2026-12-05", streak: 4 }, ach: { "daily-1": 5, t128: 6 } });
    expect(v15.coins).toBe(90);
    expect(v15.tab).toBe("classic");
    expect("daily" in v15).toBe(false);
    expect(v15.ach.t128).toBe(6);
    expect(MODES).toEqual(["classic", "rush"]);
  });
});

import { boardMaxTile, tileLabel } from "../src/engine";
import { milestoneBase, milestoneCoins } from "../src/coins";

describe("very big tiles", () => {
  it("largest possible tile per board", () => {
    expect([3, 4, 5, 6].map(boardMaxTile)).toEqual([1024, 131072, 67108864, 137438953472]);
  });
  it("tile labels stay short", () => {
    expect([131072, 262144, 1048576, 16777216, 67108864, 1073741824, 137438953472].map(tileLabel))
      .toEqual(["131072", "262144", "1M", "16M", "67M", "1B", "137B"]);
  });
  it("milestone coins stop doubling at 1,000", () => {
    expect([2048, 4096, 8192, 16384, 32768, 65536, 2 ** 30].map(milestoneBase)).toEqual([100, 200, 400, 800, 1000, 1000, 1000]);
    expect(milestoneCoins(131072, 2 ** 37, 6)).toBe(Math.round(1000 * 0.4) * 20);
  });
  it("saves keep tiles up to the 6×6 maximum", () => {
    const g = newGame(6, 1);
    g.cells[0] = { id: 999, v: 2 ** 37 };
    expect(fromSaved(toSaved(g))!.cells[0]!.v).toBe(2 ** 37);
  });
});

describe("look", () => {
  it("light by default; dark is kept; junk falls back to light", () => {
    expect(emptySave().theme).toBe("light");
    expect(normalizeSave({ theme: "dark" }).theme).toBe("dark");
    expect(normalizeSave({ theme: "neon" }).theme).toBe("light");
    expect(normalizeSave(JSON.parse(JSON.stringify({ ...emptySave(), theme: "dark" }))).theme).toBe("dark");
  });
});
