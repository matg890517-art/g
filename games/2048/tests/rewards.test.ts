/*
 * DareHop ads (SDK 1.2) in 2048: what a watched ad may give (rewards.ts) and the SDK calls (platform.ts).
 * DareHop plays and paces the ads; the game only asks, and the calls never throw.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fromSaved, move, newGame, toSaved, LEFT, type Game } from "../src/engine";
import { chancePrice } from "../src/coins";
import {
  BREAK_AFTER_MOVES, UNDO_REWARDS_PER_GAME, breakDue, canWatchForChance, canWatchForUndo, rewardChance, rewardUndo,
} from "../src/rewards";
import { platform } from "../src/platform";

/** A finished 4×4 game: a full board with no merges left. */
function overGame(): Game {
  const g = newGame(4, 7);
  const vals = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 8];
  g.cells = vals.map((v, i) => ({ id: i + 1, v }));
  g.nextId = 17;
  g.over = true;
  g.moves = 40;
  return g;
}

describe("rewards", () => {
  it("break ad only after a real game", () => {
    const g = newGame(4, 1);
    expect(breakDue(null)).toBe(false);
    g.moves = BREAK_AFTER_MOVES - 1;
    expect(breakDue(g)).toBe(false);
    g.moves = BREAK_AFTER_MOVES;
    expect(breakDue(g)).toBe(true);
  });

  it("free second chance: Classic, game over, once per game; clears like the paid one, paid price unchanged", () => {
    const g = overGame();
    expect(canWatchForChance(g, "rush")).toBe(false);
    expect(canWatchForChance(g, "classic")).toBe(true);
    const price = chancePrice(g.chances);
    const cleared = rewardChance(g);
    expect(cleared).toHaveLength(3);
    expect(g.over).toBe(false);
    expect(chancePrice(g.chances)).toBe(price);
    g.over = true;
    expect(canWatchForChance(g, "classic")).toBe(false);
    expect(rewardChance(newGame(4, 2))).toEqual([]);
  });

  it("free undo: only when the free undos are used up, at most 3 per game", () => {
    const g = newGame(4, 3);
    move(g, LEFT); move(g, LEFT);
    expect(g.history.length).toBeGreaterThan(0);
    expect(canWatchForUndo(g, "classic")).toBe(false); // free undos left
    g.undos = 0;
    expect(canWatchForUndo(g, "rush")).toBe(false);
    for (let i = 0; i < UNDO_REWARDS_PER_GAME; i++) {
      expect(canWatchForUndo(g, "classic")).toBe(true);
      rewardUndo(g);
      expect(g.undos).toBe(1);
      g.undos = 0;
    }
    expect(canWatchForUndo(g, "classic")).toBe(false);
  });

  it("the counters survive a save; old saves start at 0", () => {
    const g = overGame();
    rewardChance(g);
    g.undoRewards = 2;
    const back = fromSaved(JSON.parse(JSON.stringify(toSaved(g))))!;
    expect([back.chanceRewards, back.undoRewards]).toEqual([1, 2]);
    const old = toSaved(newGame(4, 5)) as unknown as Record<string, unknown>;
    delete old.chanceRewards; delete old.undoRewards;
    const b2 = fromSaved(old)!;
    expect([b2.chanceRewards, b2.undoRewards]).toEqual([0, 0]);
  });
});

describe("platform ads", () => {
  const set = (dh: unknown) => { (platform as unknown as { dh: unknown }).dh = dh; };

  it("without DareHop or with an SDK without ads: disabled, never throws", async () => {
    set(null);
    expect(platform.adsEnabled).toBe(false);
    expect(await platform.adBreak("game_end")).toEqual({ shown: false, status: "disabled" });
    set({ game: {} });
    expect(await platform.adRewarded("undo")).toEqual({ rewarded: false, shown: false, status: "disabled" });
  });

  it("follows DareHop's answers and sends the placement", async () => {
    const asked: string[] = [];
    set({ ads: { enabled: true,
      break: async (p: string) => { asked.push(`break:${p}`); return { shown: false, status: "too_soon" }; },
      rewarded: async (p: string) => { asked.push(`rewarded:${p}`); return { rewarded: true, shown: true, status: "viewed" }; } } });
    expect(platform.adsEnabled).toBe(true);
    expect(await platform.adBreak("game_end")).toEqual({ shown: false, status: "too_soon" });
    expect(await platform.adRewarded("second_chance")).toEqual({ rewarded: true, shown: true, status: "viewed" });
    expect(asked).toEqual(["break:game_end", "rewarded:second_chance"]);
  });

  it("enabled: false or a throwing host: no ad, no crash", async () => {
    set({ ads: { enabled: false, break: async () => ({}), rewarded: async () => ({}) } });
    expect(platform.adsEnabled).toBe(false);
    set({ ads: { enabled: true, break: async () => { throw new Error("x"); }, rewarded: () => { throw new Error("y"); } } });
    expect(await platform.adBreak("game_end")).toEqual({ shown: false, status: "error" });
    expect(await platform.adRewarded("undo")).toEqual({ rewarded: false, shown: false, status: "error" });
    set(null);
  });

  it("no class or id starting with ad-: ad blockers hide those", () => {
    for (const f of ["src/main.ts", "src/style.css", "index.html"]) {
      const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
      expect(src.match(/(?:class|id)="[^"]*\bad[-_][^"]*"|[.#]ad[-_][\w-]+\s*[{,:]|data-a="ad[-_]/g), f).toBeNull();
    }
  });
});
