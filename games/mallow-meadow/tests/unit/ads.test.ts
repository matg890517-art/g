import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AD_RULES } from "../../src/config/rules";
import { LEVELS } from "../../src/engine/levels";
import { platform } from "../../src/platform/darehop";
import { breakAd, claimCoinAd, clock, coinAdLabel, coinAdState, movesAdLabel, movesAdOffered, rewardAdWait, watchForCoins, watchForMoves } from "../../src/state/ads";
import { buySecondChance, merge, newProgress, normalize, secondChancePrice, type Progress } from "../../src/state/progress";
import { wallet } from "../../src/state/wallet";

const VIEWED = { rewarded: true, shown: true, status: "viewed" };
const CLOSED = { rewarded: false, shown: true, status: "dismissed" };
const NO_FILL = { rewarded: false, shown: false, status: "no_fill" };
const DAY = "2026-12-15";
const T = new Date(2026, 11, 15, 12, 0);
const after = (ms: number) => new Date(T.getTime() + ms);

/** Connects the real Platform to a fake DareHop with these ads. */
function host(ads: unknown, more: object = {}) { (platform as any).sdk = { analytics: { event: async () => ({}) }, ads, ...more }; }
const ads = (answer: unknown) => ({ enabled: true, rewarded: vi.fn(async () => answer), break: vi.fn(async () => answer) });
const lock = vi.fn();
beforeEach(() => lock.mockClear());
afterEach(() => { (platform as any).sdk = null; });

describe("platform ads", () => {
  it("R-AD1 passes the placement on and returns DareHop's answer", async () => {
    const a = ads(VIEWED); host(a);
    expect(platform.adsEnabled).toBe(true);
    expect(await platform.adRewarded("coins")).toEqual(VIEWED);
    expect(await platform.adBreak("level_end")).toEqual({ shown: true, status: "viewed" });
    expect([a.rewarded.mock.calls, a.break.mock.calls]).toEqual([[["coins"]], [["level_end"]]]);
  });
  it("R-AD2 off, older host, no SDK or a failing call: never throws, never rewards", async () => {
    for (const set of [() => host({ ...ads(VIEWED), enabled: false }), () => host(undefined), () => { (platform as any).sdk = null; }]) {
      set();
      expect(platform.adsEnabled).toBe(false);
      expect(await platform.adRewarded("coins")).toEqual({ rewarded: false, shown: false, status: "disabled" });
      expect((await platform.adBreak("level_end")).status).toBe("disabled");
    }
    const fail = async () => { throw new Error("x"); };
    host({ enabled: true, rewarded: fail, break: fail });
    expect(await platform.adRewarded("coins")).toEqual({ rewarded: false, shown: false, status: "error" });
    expect(await platform.adBreak("level_end")).toEqual({ shown: false, status: "error" });
  });
});

describe("watch ad for +5 moves", () => {
  const spent = () => { const p = newProgress(); p.freeChanceDay = DAY; return p; };
  it("R-AD3 offered after the free daily chance, once per attempt, only where ads are on", () => {
    expect(movesAdOffered(newProgress(), 0, true, DAY)).toBe(false); // today's free one first
    expect(movesAdOffered(spent(), 0, true, DAY)).toBe(true);
    expect(movesAdOffered(spent(), 1, true, DAY)).toBe(false);
    expect(movesAdOffered(spent(), 0, false, DAY)).toBe(false);
  });
  it("R-AD4 an ad leaves the free daily chance, the price and the coins alone", async () => {
    host(ads(VIEWED));
    const p = spent(), before = structuredClone(p);
    expect(await watchForMoves(p, 3, () => true, lock)).toEqual({ moves: 5, note: "" });
    expect({ ...p, rewardAdAt: 0 }).toEqual(before);
    expect(secondChancePrice(p, DAY)).toBe(300);
    expect(buySecondChance(p, DAY)).toBe(5);
    expect(secondChancePrice(p, DAY)).toBe(300);
  });
  it("R-AD5 closed early or no ad: no moves, and the player reads why", async () => {
    const p = spent();
    host(ads(CLOSED));
    expect(await watchForMoves(p, 3, () => true, lock)).toEqual({ moves: 0, note: expect.stringContaining("closed early") });
    host(ads(NO_FILL));
    expect(await watchForMoves(p, 3, () => true, lock)).toEqual({ moves: 0, note: expect.stringContaining("No ad right now") });
    expect(p.rewardAdAt).toBe(0); // and no wait
    expect(movesAdLabel(p)).toEqual({ ready: true, label: "Watch ad · +5" });
  });
  it("R-AD6 a double tap asks for one ad, taps are locked meanwhile, and another level never gets the moves", async () => {
    let answer!: (r: unknown) => void;
    const rewarded = vi.fn(() => new Promise((res) => { answer = res; }));
    host({ enabled: true, rewarded, break: vi.fn() });
    let waiting = true;
    const p = spent();
    const first = watchForMoves(p, 3, () => waiting, lock);
    expect(await watchForMoves(p, 3, () => waiting, lock)).toBeNull();
    expect(await watchForCoins(newProgress(), lock)).toBeNull();
    expect(await breakAd(3, 99, false, lock)).toBe(false);
    expect(rewarded).toHaveBeenCalledTimes(1);
    expect(lock.mock.calls).toEqual([[true]]);
    waiting = false;
    answer(VIEWED);
    expect(await first).toBeNull();
    expect(lock.mock.calls).toEqual([[true], [false]]);
  });
});

describe("2 minutes between reward ads", () => {
  it("R-AD18 starts only after an ad watched to the end, is shared by +5 moves and the Coin ad, and shows Next ad in", async () => {
    expect(AD_RULES.rewardWaitMs).toBe(120_000);
    const a = ads(VIEWED); host(a);
    const p = newProgress(); p.freeChanceDay = DAY;
    const t0 = Date.now();
    expect((await watchForMoves(p, 3, () => true, lock))?.moves).toBe(5);
    expect(p.rewardAdAt).toBeGreaterThanOrEqual(t0);
    const l = movesAdLabel(p);
    expect(l.ready).toBe(false);
    expect(l.label).toMatch(/^Next ad in (2:00|1:59)$/);
    // the next attempt has its +5 again, but the ad waits; so does the Coin ad
    expect(await watchForMoves(p, 3, () => true, lock)).toBeNull();
    expect(await watchForCoins(p, lock)).toBeNull();
    expect(coinAdState(p).ready).toBe(false);
    expect(coinAdLabel(coinAdState(p)).label).toMatch(/^Next ad in (2:00|1:59)$/);
    expect(a.rewarded).toHaveBeenCalledTimes(1);
    expect(rewardAdWait(p, p.rewardAdAt + AD_RULES.rewardWaitMs)).toBe(0);
    expect(rewardAdWait(p, p.rewardAdAt - 3600_000)).toBe(AD_RULES.rewardWaitMs); // a clock set back never waits longer
  });
  it("R-AD19 a Coin ad starts it too; old saves have none; two saves keep the later one", () => {
    const p = newProgress();
    claimCoinAd(p, T);
    expect(p.rewardAdAt).toBe(T.getTime());
    expect(rewardAdWait(p, T.getTime() + 1000)).toBe(119_000);
    const old = JSON.parse(JSON.stringify(newProgress())); delete old.rewardAdAt;
    expect(normalize(old).rewardAdAt).toBe(0);
    expect(merge(newProgress(), p).rewardAdAt).toBe(T.getTime());
    expect(merge(p, newProgress()).rewardAdAt).toBe(T.getTime());
  });
  it("R-AD20 Out of Moves never offers the ad and a Coin price for the same +5 moves", () => {
    const src = readFileSync("src/scenes/PopupScene.ts", "utf8");
    const withAd = src.slice(src.indexOf("private outOfMovesWithAd("), src.indexOf("private async adMoves("));
    expect(withAd).not.toMatch(/fmt\(price\)|ui-coin|buy/);
    expect(withAd).toContain("movesAdLabel(store.p)");
  });
});

describe("break ad between levels", () => {
  it("R-AD7 asked once, and the game goes on whatever the answer", async () => {
    for (const status of ["viewed", "dismissed", "too_soon", "no_fill", "disabled", "busy", "error"]) {
      const a = ads({ shown: status === "viewed", status }); host(a);
      expect(await breakAd(1, AD_RULES.breakMinMoves, false, lock)).toBe(true);
      expect(a.break.mock.calls).toEqual([["level_end"]]);
    }
    host(undefined);
    expect(await breakAd(1, 20, false, lock)).toBe(true);
  });
  it("R-AD8 none after a very short try or in tester mode; a level played to the end always counts", async () => {
    const a = ads(VIEWED); host(a);
    expect(await breakAd(1, AD_RULES.breakMinMoves - 1, false, lock)).toBe(true);
    expect(await breakAd(1, 20, true, lock)).toBe(true);
    expect(a.break).not.toHaveBeenCalled();
    expect(Math.min(...LEVELS.map((l) => l.moves))).toBeGreaterThan(AD_RULES.breakMinMoves);
  });
});

describe("Coin ad", () => {
  it("R-AD9 50 coins, 5 a day, 10 minutes apart; new and older saves can watch one", () => {
    expect([AD_RULES.coins, AD_RULES.coinsPerDay, AD_RULES.coinsWaitMs]).toEqual([50, 5, 600_000]);
    const old = JSON.parse(JSON.stringify(newProgress()));
    delete old.coinAdAt; delete old.coinAdDay; delete old.coinAdCount;
    old.coins = 42;
    expect(normalize(old).coins).toBe(42);
    for (const p of [newProgress(), normalize(old)]) expect(coinAdState(p, T)).toEqual({ ready: true, left: 5, waitMs: 0 });
  });
  it("R-AD10 the wait and the daily count hold; the next day starts again, but not the wait", () => {
    const p = newProgress();
    expect(claimCoinAd(p, T)).toBe(50);
    expect(coinAdState(p, T)).toEqual({ ready: false, left: 4, waitMs: 600_000 });
    expect(claimCoinAd(p, after(599_999))).toBe(0);
    for (let i = 1; i < 12; i++) claimCoinAd(p, after(i * 600_000));
    expect(p.coins).toBe(600 + 250);
    expect(coinAdState(p, after(6 * 3600_000))).toEqual({ ready: false, left: 0, waitMs: 0 });
    expect(coinAdState(p, new Date(2026, 11, 16, 0, 1)).left).toBe(5);
    const late = newProgress();
    claimCoinAd(late, new Date(2026, 11, 31, 23, 58));
    expect(coinAdState(late, new Date(2027, 0, 1, 0, 1))).toEqual({ ready: false, left: 5, waitMs: 7 * 60_000 });
  });
  it("R-AD11 a clock set back gives nothing", () => {
    const p = newProgress();
    claimCoinAd(p, T);
    expect(claimCoinAd(p, after(-3600_000))).toBe(0);
    for (let i = 1; i < 5; i++) claimCoinAd(p, after(i * 600_000));
    expect(claimCoinAd(p, after(-86400_000))).toBe(0);
  });
  it("R-AD12 two tabs or devices: the stricter limit wins, also after a round trip through the save", () => {
    const a = newProgress(), b = newProgress();
    claimCoinAd(a, T); claimCoinAd(a, after(600_000)); claimCoinAd(b, after(-86400_000));
    for (const m of [merge(a, b), merge(b, a)]) expect(coinAdState(normalize(JSON.parse(JSON.stringify(m))), after(600_000))).toMatchObject({ ready: false, left: 3 });
  });
  it("R-AD13 button texts", () => {
    expect([600_000, 599_001, 61_000, 9_000, 1].map(clock)).toEqual(["10:00", "10:00", "1:01", "0:09", "0:01"]);
    expect(coinAdLabel({ ready: true, left: 5, waitMs: 0 })).toEqual({ label: "Watch ad · +50", note: "5 left today" });
    expect(coinAdLabel({ ready: false, left: 4, waitMs: 599_000 }).label).toBe("Next ad in 9:59");
    expect(coinAdLabel({ ready: false, left: 0, waitMs: 0 }).label).toBe("Come back tomorrow");
  });
  it("R-AD14 pays once for a watched ad, then waits; closed early or no ad uses nothing up", async () => {
    for (const r of [CLOSED, NO_FILL]) {
      host(ads(r));
      const p = newProgress();
      expect(await watchForCoins(p, lock)).toEqual({ coins: 0, note: expect.stringMatching(r.shown ? /closed early/ : /No ad right now/) });
      expect(p).toEqual(newProgress());
    }
    const a = ads(VIEWED); host(a);
    const p = newProgress();
    expect(await watchForCoins(p, lock)).toEqual({ coins: 50, note: "50 coins added!" });
    expect(await watchForCoins(p, lock)).toBeNull();
    expect(a.rewarded).toHaveBeenCalledTimes(1);
    expect(p.coins).toBe(650);
  });
  it("R-AD15 on DareHop the 50 coins go with the save as coinsDelta", async () => {
    const set = vi.fn(async (_k: string, _v: Progress, o: { coinsDelta?: number }) => ({ revision: 1, coins: 600 + (o.coinsDelta ?? 0) }));
    host(ads(VIEWED), { storage: { set } });
    const p = newProgress(); p.dhCoins = true;
    await wallet.init({ economy: { getCoins: async () => ({ coins: 600 }) } } as any, { capabilities: ["economy.balance.read"], player: { status: "signed_in" } } as any, p);
    await watchForCoins(p, lock);
    await (platform as any).write(p);
    expect(set.mock.calls[0][2]).toMatchObject({ coinsDelta: 50 });
    expect(p.coins).toBe(650);
    await wallet.init(null, null, p);
  });
});

it("R-AD16 result popups ask for a break ad; Restart from Pause does not", () => {
  const src = readFileSync("src/scenes/PopupScene.ts", "utf8");
  expect(src.match(/"Retry", \(\) => void this\.afterBreak\(/g)).toHaveLength(2);
  expect(src).toContain('"Restart", () => this.restart()');
});

it("R-AD17 no file is named ad- or ads-: ad blockers hide such files", () => {
  const names = ["src", "public"].flatMap((d) => readdirSync(d, { recursive: true }).map((f) => String(f).split(/[\\/]/).pop()!));
  expect(names.filter((n) => /^ads?-/.test(n))).toEqual([]);
});
