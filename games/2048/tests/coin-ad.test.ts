/*
 * The coin ad in the Coins popup (coinAd.ts): 30 coins, 5 a day, 10 minutes apart; limits in the save.
 */
import { describe, expect, it, vi } from "vitest";
import {
  COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS, claimCoinAd, clock, coinAdState, coinAdText, mergeCoinAds, watchCoinAd,
} from "../src/coinAd";
import { platform } from "../src/platform";
import { emptySave, normalizeSave } from "../src/store";

const T = new Date(2026, 11, 15, 12, 0);
const after = (ms: number) => new Date(T.getTime() + ms);
const DAY = 86_400_000;

describe("limits", () => {
  it("30 coins, 5 a day, 10 minutes", () => {
    expect([COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS]).toEqual([30, 5, 600_000]);
  });
  it("new players and saves from 1.9 can watch one; the limit survives a save; damaged values are fixed", () => {
    const old = emptySave() as unknown as Record<string, unknown>;
    for (const k of ["coinAdAt", "coinAdDay", "coinAdCount"]) delete old[k];
    for (const s of [emptySave(), normalizeSave(old), normalizeSave({ coinAdAt: "x", coinAdDay: null, coinAdCount: -3 })]) {
      expect(coinAdState(s, T)).toEqual({ ready: true, left: 5, waitMs: 0 });
    }
    const s = emptySave();
    claimCoinAd(s, T);
    expect(coinAdState(normalizeSave(JSON.parse(JSON.stringify(s))), after(1000))).toEqual({ ready: false, left: 4, waitMs: 599_000 });
  });
  it("waits 10 minutes, to the millisecond", () => {
    const s = emptySave();
    expect(claimCoinAd(s, T)).toBe(30);
    expect(claimCoinAd(s, after(COIN_AD_WAIT_MS - 1))).toBe(0);
    expect(claimCoinAd(s, after(COIN_AD_WAIT_MS))).toBe(30);
  });
  it("5 a day, then again the next day; midnight doesn't skip the wait", () => {
    const s = emptySave();
    let got = 0;
    for (let i = 0; i < 20; i++) got += claimCoinAd(s, after(i * COIN_AD_WAIT_MS));
    expect(got).toBe(150);
    expect(coinAdState(s, after(6 * 3_600_000))).toEqual({ ready: false, left: 0, waitMs: 0 });
    expect(coinAdState(s, new Date(2026, 11, 16, 0, 1)).ready).toBe(true);
    const late = emptySave();
    claimCoinAd(late, new Date(2026, 11, 15, 23, 58));
    expect(coinAdState(late, new Date(2026, 11, 16, 0, 1))).toEqual({ ready: false, left: 5, waitMs: 7 * 60_000 });
  });
  it("a clock set back gives nothing", () => {
    const s = emptySave();
    for (let i = 0; i < 5; i++) claimCoinAd(s, after(i * COIN_AD_WAIT_MS));
    expect(claimCoinAd(s, after(-DAY))).toBe(0);
    const one = emptySave();
    claimCoinAd(one, T);
    expect(claimCoinAd(one, after(-3_600_000))).toBe(0);
  });
  it("two saves keep the stricter limit, either way round", () => {
    const make = () => {
      const a = emptySave(), b = emptySave();
      claimCoinAd(a, T);
      claimCoinAd(a, after(COIN_AD_WAIT_MS));
      for (let i = 0; i < 4; i++) claimCoinAd(b, after(-DAY + i * COIN_AD_WAIT_MS));
      return [a, b];
    };
    const [a, b] = make();
    mergeCoinAds(a, b);
    const [c, d] = make();
    mergeCoinAds(d, c);
    for (const m of [a, d]) expect(coinAdState(m, after(COIN_AD_WAIT_MS))).toEqual({ ready: false, left: 3, waitMs: COIN_AD_WAIT_MS });
  });
  it("texts", () => {
    expect([600_000, 599_001, 61_000, 9_000, 1].map(clock)).toEqual(["10:00", "10:00", "1:01", "0:09", "0:01"]);
    expect(coinAdText({ ready: true, left: 5, waitMs: 0 })).toEqual({ label: "Watch an ad: +30 coins", note: "5 left today" });
    expect(coinAdText({ ready: false, left: 4, waitMs: 599_000 }).label).toBe("Next coin ad in 9:59");
    expect(coinAdText({ ready: false, left: 0, waitMs: 0 }).label).toBe("Come back tomorrow");
  });
});

describe("watching it", () => {
  const viewed = { rewarded: true, shown: true, status: "viewed" };
  it("pays once: a double tap asks for one ad, and the next try waits", async () => {
    const s = emptySave();
    const gate = { busy: false };
    const ask = vi.fn(async () => viewed);
    const [a, b] = await Promise.all([watchCoinAd(s, gate, ask, () => T), watchCoinAd(s, gate, ask, () => T)]);
    expect([a?.coins, b]).toEqual([30, null]);
    expect(await watchCoinAd(s, gate, ask, () => T)).toBeNull();
    expect(ask).toHaveBeenCalledOnce();
    expect(gate.busy).toBe(false);
  });
  it("nothing is asked while another ad runs", async () => {
    const ask = vi.fn(async () => viewed);
    expect(await watchCoinAd(emptySave(), { busy: true }, ask, () => T)).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });
  it("closed early or no ad: no coins and the try isn't used up", async () => {
    for (const r of [{ rewarded: false, shown: true, status: "dismissed" }, { rewarded: false, shown: false, status: "no_fill" }]) {
      const s = emptySave();
      expect((await watchCoinAd(s, { busy: false }, async () => r, () => T))?.coins).toBe(0);
      expect(coinAdState(s, T)).toEqual({ ready: true, left: 5, waitMs: 0 });
    }
  });
});

describe("DareHop saves", () => {
  it("a conflict keeps the other device's stricter limit, and the coins go out once as coinsDelta", async () => {
    const other = emptySave();
    claimCoinAd(other, T);
    claimCoinAd(other, after(COIN_AD_WAIT_MS));
    const mine = emptySave();
    const sets: { value: Record<string, unknown>; opts: Record<string, number> }[] = [];
    const p = platform as unknown as Record<string, unknown>;
    p.dh = { storage: {
      get: async () => ({ value: other, revision: 7 }),
      set: async (_k: string, value: Record<string, unknown>, opts: Record<string, number>) => {
        if (opts.expectedRevision !== 7) throw Object.assign(new Error("x"), { code: "save_conflict", details: { currentRevision: 7 } });
        sets.push({ value, opts });
        return { revision: 8, coins: 30 };
      },
    } };
    platform.coinsOn = true;
    platform.onConflict = (stored) => mergeCoinAds(mine, normalizeSave(stored));
    platform.changeCoins(COIN_AD_COINS);
    platform.save("k", mine);
    await vi.waitFor(() => expect(sets).toHaveLength(1));
    expect(sets[0].opts).toEqual({ expectedRevision: 7, coinsDelta: 30 });
    expect(sets[0].value).toMatchObject({ coinAdCount: 2, coinAdAt: other.coinAdAt, coinAdDay: other.coinAdDay });
    await vi.waitFor(() => expect(platform.coins).toBe(30));
    p.dh = null;
    platform.coinsOn = false;
  });
});
