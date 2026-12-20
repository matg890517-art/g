/*
 * coin-ad.test.ts — "Watch an ad: +30 Coins" in the Coins popups: limits, old and merged saves, and Game's own flow.
 */
import { describe, expect, it, vi } from "vitest";
import { COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS, claimCoinAd, clock, coinAdState, coinAdText } from "../src/core/coin-ad";
import { REWARD_AD_WAIT_MS, RewardAdWait } from "../src/core/ad-wait";
import { LEVELS } from "../src/core/levels";
import { startState } from "../src/core/rules";
import { mergeProgress, newProgress, type Progress } from "../src/core/progress";
import { LevelHelp } from "../src/darehop/help";
import { LocalSdk, memoryStore } from "../src/darehop/local-sdk";
import { Platform } from "../src/darehop/platform";
import { SaveStore } from "../src/darehop/save";
import { Game, HELP } from "../src/game";

const T = new Date(2026, 11, 15, 12, 0);
const after = (ms: number) => new Date(T.getTime() + ms);
const DAY = 86_400_000;
const saveOpts = { version: 1, defaults: newProgress, merge: mergeProgress, debounceMs: 0 };

describe("limits", () => {
  it("30 Coins, 5 a day, 10 minutes", () => expect([COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS]).toEqual([30, 5, 600_000]));
  it("a save from 1.2 loads unchanged and can watch one", async () => {
    const p = await Platform.create({ gameId: "t", sdk: new LocalSdk("t", memoryStore()), watchVisibility: false });
    await p.sdk.storage.set("progress", { v: 1, sid: "a", coins: 45, data: { unlocked: 7, stars: { 1: 3 }, best: { 1: 5 }, fails: {}, sound: false } }, { expectedRevision: 0 });
    const s = new SaveStore<Progress>(p, saveOpts);
    expect(await s.load()).toMatchObject({ unlocked: 7, stars: { 1: 3 }, sound: false });
    expect(s.coins).toBe(45);
    expect(coinAdState(s.data, T)).toEqual({ ready: true, left: 5, waitMs: 0 });
  });
  it("waits 10 minutes, to the millisecond", () => {
    const s = newProgress();
    expect(claimCoinAd(s, T)).toBe(30);
    expect(claimCoinAd(s, after(COIN_AD_WAIT_MS - 1))).toBe(0);
    expect(claimCoinAd(s, after(COIN_AD_WAIT_MS))).toBe(30);
  });
  it("5 a day, again the next day; midnight doesn't skip the wait; a clock set back gives nothing", () => {
    const s = newProgress();
    let got = 0;
    for (let i = 0; i < 20; i++) got += claimCoinAd(s, after(i * COIN_AD_WAIT_MS));
    expect(got).toBe(150);
    expect(coinAdState(s, after(6 * 3_600_000))).toEqual({ ready: false, left: 0, waitMs: 0 });
    expect(claimCoinAd(s, after(-DAY))).toBe(0);
    expect(coinAdState(s, after(DAY)).left).toBe(5);
    const late = newProgress();
    claimCoinAd(late, new Date(2026, 11, 15, 23, 58));
    expect(coinAdState(late, new Date(2026, 11, 16, 0, 1))).toEqual({ ready: false, left: 5, waitMs: 7 * 60_000 });
    expect(claimCoinAd(late, T)).toBe(0);
  });
  it("two merged saves keep the stricter limit, and everything else as before", () => {
    const a = { ...newProgress(), unlocked: 4, stars: { 1: 3 }, best: { 1: 9 } }, b = { ...newProgress(), stars: { 1: 2, 2: 1 }, best: { 1: 7 }, sound: false };
    claimCoinAd(a, T); claimCoinAd(a, after(COIN_AD_WAIT_MS));
    for (let i = 0; i < 4; i++) claimCoinAd(b, after(-DAY + i * COIN_AD_WAIT_MS));
    for (const m of [mergeProgress(a, b), mergeProgress(b, a)]) {
      expect(coinAdState(m, after(COIN_AD_WAIT_MS))).toEqual({ ready: false, left: 3, waitMs: COIN_AD_WAIT_MS });
      expect(m).toMatchObject({ unlocked: 4, stars: { 1: 3, 2: 1 }, best: { 1: 7 } });
    }
  });
  it("texts", () => {
    expect([600_000, 599_001, 61_000, 9_000, 1].map(clock)).toEqual(["10:00", "10:00", "1:01", "0:09", "0:01"]);
    expect(coinAdText({ ready: true, left: 5, waitMs: 0 })).toEqual({ label: "Watch an ad: +30 Coins", note: "5 left today" });
    expect(coinAdText({ ready: false, left: 4, waitMs: 599_000 }).label).toBe("Next Coin ad in 9:59");
    expect(coinAdText({ ready: false, left: 0, waitMs: 0 }).label).toBe("Come back tomorrow");
  });
});

/** The real Game methods on a game without screen or 3D, over the real platform and save. */
async function make(answer: { rewarded: boolean; shown: boolean; status: string }, enabled = true) {
  const sdk = new LocalSdk("t", memoryStore());
  const rewarded = vi.fn(async () => answer);
  (sdk as any).ads = { enabled, break: vi.fn(), rewarded };
  const platform = await Platform.create({ gameId: "t", sdk, watchVisibility: false });
  const save = new SaveStore<Progress>(platform, saveOpts);
  await save.load();
  const ui = { setLoginAsk: vi.fn(), setCoinAd: vi.fn(), setCoinsBusy: vi.fn(), setAdHint: vi.fn(), toast: vi.fn(), coins: vi.fn(), popup: vi.fn(), isOpen: () => false };
  const game = Object.create(Game.prototype) as Game;
  Object.assign(game, { shell: { platform, save, switches: { autoplay: false } }, ui, sfx: { play: vi.fn() }, adBusy: false, test: null, screen: "game", won: false, help: new LevelHelp(HELP) });
  return { game, ui, save, rewarded, sdk };
}
const VIEWED = { rewarded: true, shown: true, status: "viewed" };

describe("watching it", () => {
  it("pays once and saves; a double tap asks for one ad, and the next one waits", async () => {
    const { game, save, rewarded, ui, sdk } = await make(VIEWED);
    await Promise.all([game.coinAd(), game.coinAd()]);
    await game.coinAd();
    expect(rewarded).toHaveBeenCalledExactlyOnceWith("coins");
    expect(save.coins).toBe(30);
    expect(ui.setCoinsBusy.mock.calls).toEqual([[true], [false]]);
    expect(ui.setCoinAd.mock.lastCall![0]).toMatchObject({ ready: false, note: "4 left today" });
    await save.flush();
    expect((await sdk.storage.get<any>("progress")).value).toMatchObject({ coins: 30, data: { coinAdCount: 1 } });
  });
  it("closed early or no ad: no Coins, nothing used up, a short note", async () => {
    for (const [r, note] of [[{ rewarded: false, shown: true, status: "dismissed" }, /closed early/], [{ rewarded: false, shown: false, status: "no_fill" }, /No ad right now/]] as const) {
      const { game, save, ui } = await make(r);
      await game.coinAd();
      expect(save.coins).toBe(0);
      expect(coinAdState(save.data, new Date())).toMatchObject({ ready: true, left: 5 });
      expect(ui.setCoinAd.mock.lastCall![0]).toMatchObject({ ready: true, note: expect.stringMatching(note) });
    }
  });
  it("one request at a time: the hint ad and the Coin ad block each other", async () => {
    const { game, rewarded } = await make({ rewarded: false, shown: false, status: "no_fill" });
    await Promise.all([game.adHint(), game.coinAd()]);
    expect(rewarded.mock.calls).toEqual([["hint"]]);
  });
  it("the popup offers it only where DareHop shows ads, never in the editor or with ?autoplay; the hint price stays", async () => {
    const on = await make(VIEWED);
    on.game.help.hintsUsed = 1;
    await on.game.openCoins();
    expect(on.ui.setCoinAd).toHaveBeenLastCalledWith({ ready: true, label: "Watch an ad: +30 Coins", note: "5 left today" });
    await on.game.coinAd();
    expect(on.game.help.hintPrice).toBe(30);
    const off = await make(VIEWED, false);
    await off.game.openCoins(true);
    expect(off.ui.setCoinAd).toHaveBeenLastCalledWith(null);
    const auto = await make(VIEWED);
    (auto.game as any).shell.switches.autoplay = true;
    await auto.game.openCoins(true);
    expect(auto.ui.setCoinAd).toHaveBeenLastCalledWith(null);
    const test = await make(VIEWED);
    test.game.test = { onExit: () => {} };
    await test.game.openCoins(true);
    await test.game.coinAd();
    expect(test.ui.setCoinAd).toHaveBeenLastCalledWith(null);
    expect(test.rewarded).not.toHaveBeenCalled();
  });
});

describe("2 minutes between reward ads (DareHop's ad limit)", () => {
  it("starts only after an ad watched to the end", () => {
    const w = new RewardAdWait();
    expect([REWARD_AD_WAIT_MS, w.waitMs(0)]).toEqual([120_000, 0]);
    w.done("dismissed", 1000); w.done("no_fill", 1000); w.done("error", 1000);
    expect(w.waitMs(1000)).toBe(0);
    w.done("viewed", 1000);
    expect([w.waitMs(1000), w.waitMs(61_000), w.waitMs(121_000)]).toEqual([120_000, 60_000, 0]);
  });
  it("after a free-hint ad the button shows 'Next ad in 2:00' and no ad plays; the Coin ad waits too", async () => {
    const { game, ui, rewarded } = await make(VIEWED);
    Object.assign(game, { level: LEVELS[0], state: startState(LEVELS[0]), showHintMove: vi.fn() });
    await game.adHint();
    expect(rewarded).toHaveBeenCalledOnce();
    expect((game as any).showHintMove).toHaveBeenCalledOnce();
    await game.openCoins();
    expect(ui.setAdHint).toHaveBeenLastCalledWith({ wait: "Next ad in 2:00" });
    expect(ui.setCoinAd.mock.lastCall![0]).toMatchObject({ ready: false, label: "Next ad in 2:00" });
    await game.adHint(); await game.coinAd();
    expect(rewarded).toHaveBeenCalledOnce();
    vi.useFakeTimers({ now: Date.now() + 120_000, toFake: ["Date"] });
    try {
      await game.openCoins();
      expect(ui.setAdHint).toHaveBeenLastCalledWith("ready");
      await game.adHint();
      expect(rewarded).toHaveBeenCalledTimes(2);
    } finally { vi.useRealTimers(); }
  });
  it("closed early: no hint, a short note, and no wait", async () => {
    const { game, ui, rewarded } = await make({ rewarded: false, shown: true, status: "dismissed" });
    await game.adHint();
    expect(ui.setAdHint).toHaveBeenLastCalledWith({ note: expect.stringMatching(/closed early/) });
    expect(game.adWait.ready).toBe(true);
    await game.adHint();
    expect(rewarded).toHaveBeenCalledTimes(2);
  });
});
