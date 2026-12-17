// The Coin ad in the Coins popup: 50 Coins, 5 a day, 10 minutes apart.
import { describe, expect, it, vi } from "vitest";
import { App } from "../src/app";
import { claimCoinAd, clock, COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS, coinAdState, defaultSave, fixSave, mergeSaves, type GameSave } from "../src/core/economy";

const T = new Date(2026, 11, 15, 12, 0);
const after = (ms: number, from = T) => new Date(from.getTime() + ms);

describe("limits", () => {
  it("the owner's numbers: 50 Coins, 5 a day, 10 minutes", () => {
    expect([COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS]).toEqual([50, 5, 600_000]);
  });
  it("a new player and an older save can watch one", () => {
    const old = defaultSave() as Partial<GameSave> & GameSave;
    for (const k of ["coinAdAt", "coinAdDay", "coinAdCount"] as const) delete (old as Partial<GameSave>)[k];
    for (const s of [defaultSave(), fixSave(old)]) expect(coinAdState(s, T)).toEqual({ ready: true, left: 5, waitMs: 0 });
  });
  it("waits 10 minutes, to the millisecond", () => {
    const s = defaultSave();
    expect(claimCoinAd(s, T)).toBe(50);
    expect(coinAdState(s, T)).toEqual({ ready: false, left: 4, waitMs: COIN_AD_WAIT_MS });
    expect(claimCoinAd(s, after(COIN_AD_WAIT_MS - 1))).toBe(0);
    expect(claimCoinAd(s, after(COIN_AD_WAIT_MS))).toBe(50);
  });
  it("5 a day, then again the next day", () => {
    const s = defaultSave();
    let got = 0;
    for (let i = 0; i < 20; i++) got += claimCoinAd(s, after(i * COIN_AD_WAIT_MS));
    expect(got).toBe(250);
    expect(coinAdState(s, after(6 * 3600_000))).toEqual({ ready: false, left: 0, waitMs: 0 });
    expect(coinAdState(s, new Date(2026, 11, 16, 0, 1))).toEqual({ ready: true, left: 5, waitMs: 0 });
  });
  it("midnight starts a new count but does not skip the wait", () => {
    const s = defaultSave();
    claimCoinAd(s, new Date(2026, 11, 15, 23, 58));
    expect(coinAdState(s, new Date(2026, 11, 16, 0, 1))).toEqual({ ready: false, left: 5, waitMs: 7 * 60_000 });
  });
  it("a clock set back gives nothing", () => {
    const s = defaultSave();
    for (let i = 0; i < 5; i++) claimCoinAd(s, after(i * COIN_AD_WAIT_MS));
    expect(claimCoinAd(s, new Date(2026, 11, 14, 12, 0))).toBe(0);
    const one = defaultSave();
    claimCoinAd(one, T);
    expect(claimCoinAd(one, after(-3600_000))).toBe(0);
  });
  it("two tabs or devices: the stricter limit wins", () => {
    const a = defaultSave();
    const b = defaultSave();
    claimCoinAd(a, T);
    claimCoinAd(a, after(COIN_AD_WAIT_MS));
    claimCoinAd(b, after(-86400_000));
    for (const m of [mergeSaves(a, b), mergeSaves(b, a)]) expect(coinAdState(m, after(COIN_AD_WAIT_MS))).toMatchObject({ ready: false, left: 3 });
  });
  it("countdown text", () => {
    expect([600_000, 599_001, 61_000, 9_000, 1].map(clock)).toEqual(["10:00", "10:00", "1:01", "0:09", "0:01"]);
  });
});

describe("watching it", () => {
  const make = (answer: object) => {
    const app = Object.create(App.prototype);
    const data = defaultSave();
    Object.assign(app, {
      adBusy: false, popupLayer: { inert: false }, layer: { inert: false }, toast: vi.fn(), sfx: { coin: vi.fn() },
      platform: { event: vi.fn(), adRewarded: vi.fn(async () => answer) },
      save: { data, addCoins: (n: number) => (data.coins += n), save: vi.fn() },
    });
    return app;
  };
  it("pays and saves once; a second tap during the wait asks for no ad", async () => {
    const app = make({ rewarded: true, shown: true, status: "viewed" });
    await app.coinAd({}, vi.fn());
    await app.coinAd({}, vi.fn());
    expect(app.platform.adRewarded).toHaveBeenCalledExactlyOnceWith("coins");
    expect(app.save.data.coins).toBe(50);
    expect(app.save.save).toHaveBeenCalledOnce();
  });
  it("closed early or no ad: no Coins and the try is not used up", async () => {
    for (const r of [{ rewarded: false, shown: true, status: "dismissed" }, { rewarded: false, shown: false, status: "no_fill" }]) {
      const app = make(r);
      const note = { textContent: "" };
      await app.coinAd(note, vi.fn());
      expect(app.save.data.coins).toBe(0);
      expect(coinAdState(app.save.data, new Date())).toMatchObject({ ready: true, left: 5 });
      expect(note.textContent).toMatch(r.shown ? /closed early/ : /No ad right now/);
    }
  });
});
