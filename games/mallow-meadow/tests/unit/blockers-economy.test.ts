/**
 * Blockers / objectives, economy, boosters, levels and save data (doc: Blockers and level objectives,
 * Economy and progression, Boosters, Level design scope, Settings saving and DareHop).
 */
import { describe, expect, it } from "vitest";
import { BLOCKER_TYPES, BOOSTERS, COIN_RULES, ECONOMY, PALETTE } from "../../src/config/rules";
import { Game } from "../../src/engine/game";
import { LEVELS } from "../../src/engine/levels";
import {
  buyBooster, buySecondChance, completeLevel, grantStarterBoosters, IN_LEVEL_SLOTS, merge, newProgress, normalize, PRE_GAME_SLOTS, secondChancePrice, useBoosterItem,
} from "../../src/state/progress";
import { playLevel } from "../bot";
import { board, P } from "./helpers";

describe("Blockers and objectives (doc: Blockers and level objectives)", () => {
  it("R-O1 the visual set has exactly eight blocker / objective types", () => {
    expect(BLOCKER_TYPES).toEqual(["Biscuit", "Licorice", "Marshmallow", "Chocolate", "Drop item", "Candy bottle", "Donut box", "Chick"]);
  });

  it("R-O2 a match next to a blocker damages it; a damaged blocker breaks on the next hit and counts for the goal", () => {
    const g = board({ "6,1": "M", "5,0": "3", "5,1": "3", "4,2": "3" }, { objectives: [{ kind: "blocker", blocker: "marshmallow", count: 1 }] });
    expect(g.cells[6][1].blocker).toEqual({ kind: "marshmallow", hp: 2 });
    g.swap(P(4, 2), P(5, 2));
    expect(g.cells[6][1].blocker?.hp).toBe(1); // damaged look
    expect(g.objectiveRemaining(0)).toBe(1);
    // Second hit from a booster breaks it.
    g.useBooster("clearCell", P(6, 1));
    expect(g.cells[6][1].blocker).toBeNull();
    expect(g.objectiveRemaining(0)).toBe(0);
  });

  it("R-O3 blockers fill their cell: nothing falls through them", () => {
    const g = board({ "6,0": "C" });
    const below = g.piece(P(7, 0))!.id;
    g.useBooster("clearCell", P(7, 0));
    // (7,0) is under chocolate: it is refilled sideways or stays empty, never through the chocolate.
    expect(g.cells[6][0].blocker?.kind).toBe("chocolate");
    expect(g.piece(P(7, 0))?.id).not.toBe(below);
  });

  it("R-O4 licorice cages restrict movement; matching the caged piece damages the cage, two hits remove it", () => {
    const g = board({ "5,1": "L" }, { objectives: [{ kind: "blocker", blocker: "licorice", count: 1 }] });
    const caged = g.piece(P(5, 1))!;
    expect(caged.cage).toBe(2);
    expect(g.isValidSwap(P(5, 1), P(5, 2))).toBe(false);
    expect(g.swap(P(5, 1), P(5, 2)).valid).toBe(false);
    g.useBooster("clearCell", P(5, 1));
    expect(g.piece(P(5, 1))!.cage).toBe(1);
    g.useBooster("clearCell", P(5, 1));
    expect(g.piece(P(5, 1))!.cage).toBeUndefined();
    expect(g.objectiveRemaining(0)).toBe(0);
  });

  it("R-O5 collectibles cannot be matched or blasted and are collected at the bottom of the board", () => {
    const g = board({ "8,4": "k" }, { objectives: [{ kind: "collect", item: "chick", count: 1 }] });
    g.useBooster("clearRow", P(8, 0));
    expect(g.objectiveRemaining(0)).toBe(1);
    // Clearing the cell under it lets it fall to row 9 and be collected.
    const res = g.useBooster("clearCell", P(9, 4));
    expect(res.steps.some((s) => s.t === "collect")).toBe(true);
    expect(g.objectiveRemaining(0)).toBe(0);
  });

  it("R-O6 every level's goals can be reached: enough blockers on the board, colours that can spawn", () => {
    for (const L of LEVELS) {
      const text = L.layout.join("");
      for (const o of L.objectives) {
        if (o.kind === "color") expect(o.color, `level ${L.id}`).toBeLessThan(L.colors);
        if (o.kind === "blocker") {
          const ch = { biscuit: "Bb", marshmallow: "M", chocolate: "C", donut: "D", licorice: "L" }[o.blocker];
          const n = [...text].filter((x) => ch.includes(x)).length;
          expect(n, `level ${L.id} ${o.blocker}`).toBeGreaterThanOrEqual(o.count);
        }
        if (o.kind === "collect") {
          const ch = { drop: "d", bottle: "o", chick: "k" }[o.item];
          const placed = [...text].filter((x) => x === ch).length;
          expect(placed + (L.spawn?.item === o.item ? L.spawn.total - placed : 0), `level ${L.id}`).toBeGreaterThanOrEqual(o.count);
        }
      }
    }
  });
});

describe("Level design scope (doc: Level design scope)", () => {
  it("R-L1 each level defines a board layout, start generation, goals, a move limit and a seed", () => {
    for (const L of LEVELS) {
      expect(L.layout).toHaveLength(10);
      expect(L.objectives.length).toBeGreaterThan(0);
      expect(L.moves).toBeGreaterThan(0);
      expect(Number.isInteger(L.seed)).toBe(true);
    }
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
  });

  it("R-L2 every level is winnable by the test bot (several start boards each)", () => {
    for (const L of LEVELS) {
      let wins = 0;
      for (let i = 0; i < 6; i++) if (playLevel(new Game({ ...L, seed: L.seed + i * 7919 }), i + 1) >= 0) wins++;
      expect(wins, `level ${L.id}`).toBeGreaterThanOrEqual(2);
    }
  });

  it("R-L3 early levels teach basics: levels 1-3 use at most two goals and no collectibles", () => {
    for (const L of LEVELS.slice(0, 3)) {
      expect(L.objectives.length).toBeLessThanOrEqual(2);
      expect(L.spawn).toBeUndefined();
    }
  });

  it("R-L4 the game ships the doc's target of 120 levels, numbered 1–120 with no two boards alike", () => {
    expect(LEVELS.length).toBe(120);
    expect(LEVELS.map((l) => l.id)).toEqual(Array.from({ length: 120 }, (_, i) => i + 1));
    expect(new Set(LEVELS.map((l) => l.layout.join("|"))).size).toBe(120);
  });

  it("R-L5 levels with collectibles always have a goal for them", () => {
    for (const L of LEVELS) expect(!!L.spawn, `level ${L.id}`).toBe(L.objectives.some((o) => o.kind === "collect"));
  });
});

describe("Economy (doc: Economy and progression)", () => {
  it("R-E1 no lives, premium currency, ads or real-money purchases", () => {
    expect(ECONOMY.lives).toBe(false);
    expect(ECONOMY.premiumCurrency).toBe(false);
    expect(ECONOMY.ads).toBe(false);
    expect(ECONOMY.realMoney).toBe(false);
    expect(Object.keys(newProgress())).not.toContain("lives");
    expect(Object.keys(newProgress())).not.toContain("gems");
  });

  it("R-E2 extra moves: +5 moves for 300 coins", () => {
    expect(ECONOMY.extraMoves).toEqual({ moves: 5, priceCoins: 300 });
    const p = newProgress(); p.coins = 1000; p.freeChanceDay = "2026-12-04";
    expect(secondChancePrice(p, "2026-12-04")).toBe(300);
    expect(buySecondChance(p, "2026-12-04")).toBe(5);
    expect(p.coins).toBe(700);
  });

  it("R-E3 the first second chance each day is free", () => {
    const p = newProgress(); p.coins = 0;
    expect(secondChancePrice(p, "2026-12-04")).toBe(0);
    expect(buySecondChance(p, "2026-12-04")).toBe(5);
    expect(p.coins).toBe(0);
    expect(secondChancePrice(p, "2026-12-04")).toBe(300);
    expect(buySecondChance(p, "2026-12-04")).toBe(0); // cannot afford
    expect(secondChancePrice(p, "2026-12-05")).toBe(0); // next day free again
  });

  it("R-E4 coins are earned on completion; stars and unlocks are kept", () => {
    const p = newProgress();
    const start = p.coins;
    const earned = completeLevel(p, 1, 2);
    expect(earned).toBe(COIN_RULES.perStar * 2 + COIN_RULES.firstClearBonus);
    expect(p.coins).toBe(start + earned);
    expect(p.stars[1]).toBe(2);
    expect(p.unlocked).toBe(2);
    completeLevel(p, 1, 1);
    expect(p.stars[1]).toBe(2); // best kept
  });

  it("R-E5 four in-level and three pre-game booster slots, no more", () => {
    expect(ECONOMY.inLevelBoosterSlots).toBe(4);
    expect(ECONOMY.preGameBoosterSlots).toBe(3);
    expect(BOOSTERS.inLevel).toHaveLength(4);
    expect(BOOSTERS.preGame).toHaveLength(3);
    expect(IN_LEVEL_SLOTS).toHaveLength(4);
    expect(PRE_GAME_SLOTS).toHaveLength(3);
  });

  it("R-E6 boosters are bought with coins and used from the inventory", () => {
    const p = newProgress(); p.coins = 250;
    expect(buyBooster(p, "in1")).toBe(true);
    expect(p.boosters.in1).toBe(1);
    expect(buyBooster(p, "in1")).toBe(false); // 50 left
    expect(useBoosterItem(p, "in1")).toBe(true);
    expect(useBoosterItem(p, "in1")).toBe(false);
  });

  it("R-E7 orange is not a UI palette colour", () => {
    expect(Object.keys(PALETTE)).not.toContain("orange");
    expect(Object.values(PALETTE)).toEqual([0xf47b91, 0x8edb9d, 0xffd66e, 0xa98ae5, 0x70c9f0, 0xfff0d4, 0xf6b18c, 0x74466f, 0x438a55]);
  });
});

describe("Boosters (named Dec 6, 2026 at the owner's request)", () => {
  it("R-E8 every booster has a name, a one-line effect, an icon and a price", () => {
    for (const b of [...BOOSTERS.inLevel, ...BOOSTERS.preGame]) {
      expect(b.name.length).toBeGreaterThan(2);
      expect(b.desc.length).toBeLessThanOrEqual(30);
      expect(b.icon).toMatch(/^(in|pre)\d-/);
      expect(b.price).toBeGreaterThan(0);
    }
  });
  it("R-E9 new players get one of each booster once", () => {
    const p = newProgress();
    expect(grantStarterBoosters(p)).toBe(true);
    for (const s of [...IN_LEVEL_SLOTS, ...PRE_GAME_SLOTS]) expect(p.boosters[s]).toBe(1);
    expect(grantStarterBoosters(p)).toBe(false);
    expect(p.boosters.in1).toBe(1);
  });
});

describe("Save data", () => {
  it("R-D1 broken or unknown saves start fresh; valid saves are kept", () => {
    expect(normalize(null)).toEqual(newProgress());
    expect(normalize({ v: 9 })).toEqual(newProgress());
    const p = newProgress(); p.coins = 42; p.stars = { 1: 3 }; p.unlocked = 2;
    expect(normalize(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
  it("R-D2 merging after a save conflict keeps best stars and the highest unlock", () => {
    const a = newProgress(); a.stars = { 1: 3, 2: 1 }; a.unlocked = 3;
    const b = newProgress(); b.stars = { 2: 2, 5: 1 }; b.unlocked = 6;
    const m = merge(a, b);
    expect(m.stars).toEqual({ 1: 3, 2: 2, 5: 1 });
    expect(m.unlocked).toBe(6);
  });
  it("R-D3 a full save is far below DareHop's 64 KB limit", () => {
    const p = newProgress();
    for (const L of LEVELS) p.stars[L.id] = 3;
    expect(JSON.stringify(p).length).toBeLessThan(64 * 1024);
  });
});
