/*
 * The owner's rules of 2026-12-19/20 (1.13.0): Log in only from the Coin counter, reward ads only by ad and at most one
 * every 2 minutes (counted only after an ad watched to the end).
 */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { newGame, type Game } from "../src/engine";
import {
  REWARD_AD_WAIT_MS, chanceWay, nextAdText, noteRewardAd, packsView, rewardChance, rewardUndo, rewardWaitMs, undoWay,
  UNDO_REWARDS_PER_GAME,
} from "../src/rewards";
import { COIN_AD_WAIT_MS, coinAdState, coinAdText, mergeCoinAds, watchCoinAd } from "../src/coinAd";
import { emptySave, normalizeSave } from "../src/store";

const main = readFileSync("src/main.ts", "utf8");
const T = new Date(2026, 11, 20, 12, 0).getTime();

function overGame(): Game {
  const g = newGame(4, 7);
  g.cells = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 8].map((v, i) => ({ id: i + 1, v }));
  g.nextId = 17;
  g.over = true;
  g.moves = 40;
  return g;
}

describe("Log in", () => {
  it("a guest who opens the Coins window sees Log in to use Coins in place of the packs; signed in sees the packs", () => {
    expect(packsView({ canLogin: true, coinsOn: false, packsOn: false })).toBe("login");
    expect(packsView({ canLogin: false, coinsOn: true, packsOn: true })).toBe("packs");
    expect(packsView({ canLogin: false, coinsOn: true, packsOn: false })).toBe("none");
    expect(packsView({ canLogin: false, coinsOn: false, packsOn: false })).toBe("none"); // no SDK: as before
    expect(main).toContain('const LOGIN_TEXT = "Log in to use Coins";');
  });

  it("there is one Log in button, in the packs spot, and it saves before DareHop's login", () => {
    expect(main.match(/id="login"/g)).toHaveLength(1);
    expect(main).toMatch(/view === "login"\s*\n?\s*\? `<p class="packs-empty">\$\{LOGIN_TEXT\}<\/p><button class="btn pri wide login" id="login">Log in<\/button>/);
    expect(main).toMatch(/persist\(\);\s*const msg = await platform\.login\(SAVE_KEY\);/);
    expect(main).not.toMatch(/Log in to keep|LOGIN_NOTE|Log in to save/);
    expect(readFileSync("index.html", "utf8")).not.toMatch(/log ?in/i);
  });
});

describe("one wait for all reward ads", () => {
  it("2 minutes, only after an ad watched to the end", () => {
    expect(REWARD_AD_WAIT_MS).toBe(120_000);
    const s = emptySave();
    expect(rewardWaitMs(s, T)).toBe(0);
    for (const status of ["dismissed", "no_fill", "error", "too_soon", "disabled"]) noteRewardAd(s, { status, rewarded: false }, T);
    expect(rewardWaitMs(s, T)).toBe(0);
    noteRewardAd(s, { status: "viewed", rewarded: true }, T);
    expect(rewardWaitMs(s, T + 1000)).toBe(119_000);
    expect(rewardWaitMs(s, T + REWARD_AD_WAIT_MS)).toBe(0);
    expect(rewardWaitMs(s, T - 3_600_000)).toBe(REWARD_AD_WAIT_MS); // clock set back: never longer, never gone
  });

  it("shows Next ad in m:ss", () => {
    expect(nextAdText(119_001)).toBe("Next ad in 2:00");
    expect(nextAdText(61_000)).toBe("Next ad in 1:01");
    expect(nextAdText(1)).toBe("Next ad in 0:01");
  });

  it("the wait is in the save; two saves keep the later one", () => {
    const s = emptySave();
    noteRewardAd(s, { status: "viewed" }, T);
    expect(normalizeSave(JSON.parse(JSON.stringify(s))).rewardAdAt).toBe(T);
    expect(normalizeSave({ rewardAdAt: "x" }).rewardAdAt).toBe(0);
    const other = emptySave();
    mergeCoinAds(other, s);
    expect(other.rewardAdAt).toBe(T);
  });

  it("the coin ad waits for it too, and a watched coin ad starts it; closed early starts nothing", async () => {
    const s = emptySave();
    noteRewardAd(s, { status: "viewed" }, T);
    const st = coinAdState(s, new Date(T + 30_000));
    expect(st.ready).toBe(false);
    expect(coinAdText(st).label).toBe("Next ad in 1:30");
    const fresh = emptySave();
    const gate = { busy: false };
    const closed = await watchCoinAd(fresh, gate, async () => ({ rewarded: false, shown: true, status: "dismissed" }), () => new Date(T));
    expect(closed?.coins).toBe(0);
    expect(rewardWaitMs(fresh, T)).toBe(0);
    const watched = await watchCoinAd(fresh, gate, async () => ({ rewarded: true, shown: true, status: "viewed" }), () => new Date(T));
    expect(watched?.coins).toBe(15);
    expect(rewardWaitMs(fresh, T + 1000)).toBe(119_000);
    // its own 10 minutes stay the longer wait
    expect(coinAdState(fresh, new Date(T + REWARD_AD_WAIT_MS)).waitMs).toBe(COIN_AD_WAIT_MS - REWARD_AD_WAIT_MS);
  });

  it("main.ts: every reward ad checks the wait first and notes the answer", () => {
    for (const fn of ["watchForChance", "watchForUndo"]) {
      const body = main.slice(main.indexOf(`async function ${fn}`), main.indexOf(`async function ${fn}`) + 700);
      expect(body).toContain("if (rewardWaitMs(save, Date.now()) > 0) return;");
      expect(body).toContain("noteRewardAd(save, r, Date.now());");
    }
    expect(main).toContain("btn.querySelector(\".t\")!.textContent = ms ? nextAdText(ms) : label;");
  });
});

describe("ad rewards only by ad", () => {
  it("second chance: the ad while it is on offer, Coins only after it (or with no ads); never both", () => {
    const g = overGame();
    expect(chanceWay(true, g, "classic")).toBe("ad");
    expect(chanceWay(false, g, "classic")).toBe("coins");
    rewardChance(g);
    g.over = true;
    expect(chanceWay(true, g, "classic")).toBe("coins");
    // the end card has the ad button or the priced one, never the two
    expect(main).toMatch(/\(chanceAd\s*\n\s*\? `<button class="btn pri wide watch-chance"[^\n]*\n\s*: `<button class="btn pri wide\$\{short\}" data-a="chance">/);
  });

  it("extra undo: from the ad window while the ad undos last, then for Coins", () => {
    const g = newGame(4, 3);
    g.undos = 0;
    g.history = [{ cells: [], score: 0, moves: 0, maxTile: 0, nextId: 1, rng: 0 } as never];
    const way = () => undoWay(true, g, "classic");
    expect(way()).toBe("ad");
    rewardUndo(g);
    expect(g.undos).toBe(1);
    g.undos = 0;
    g.undoRewards = UNDO_REWARDS_PER_GAME;
    expect(way()).toBe("coins");
    expect(undoWay(false, g, "classic")).toBe("coins");
    expect(undoWay(true, g, "rush")).toBe("coins");
    // the Coins window no longer offers the undo ad
    const coins = main.slice(main.indexOf("function showCoins"), main.indexOf("const LOGIN_TEXT"));
    expect(coins).not.toContain("watch-undo");
    expect(main).toContain('if (undoWay(platform.adsEnabled, game, mode) === "ad") { showUndoAd(); return; }');
  });

  it("no Coin multiplier for an ad", () => {
    expect(main).not.toMatch(/\bx2\b|×2 coins|double (your |the )?coins/i);
  });
});

vi.useRealTimers();
