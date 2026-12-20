import { beforeEach, describe, expect, it } from "vitest";
import { ads, adMiss, BREAK_MIN_SHOTS, REWARD_AD_WAIT_MS } from "../src/game/ads";
import { store } from "../src/game/save";
import { claimCoinAd, clock, coinAdState, coinAdText, COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS, dayNumber, mergeCoinAds } from "../src/logic/coin-ad";
import { HELP, LevelRun } from "../src/logic/game";
import { platform } from "../src/platform/platform";
import { switches } from "../src/platform/switches";
import type { DareHopSDK } from "../src/platform/sdk.d";

/** A stand-in DareHop: ads end as `status`, saves are kept with a revision. */
const host = {
  enabled: true,
  status: "viewed" as string,
  asked: [] as string[],
  hold: null as Promise<void> | null,
  stored: null as unknown,
  revision: 0,
  deltas: [] as number[],
};
const answer = async (kind: string, placement: string) => {
  host.asked.push(`${kind}:${placement}`);
  if (host.hold) await host.hold;
  const shown = host.status === "viewed" || host.status === "dismissed";
  return { shown, status: host.status, rewarded: host.status === "viewed" };
};
const sdk = {
  ads: {
    get enabled() { return host.enabled; },
    break: (p: string) => answer("break", p),
    rewarded: (p: string) => answer("rewarded", p),
  },
  storage: {
    get: async () => ({ value: structuredClone(host.stored), revision: host.revision }),
    set: async (_k: string, value: unknown, o: { expectedRevision: number; coinsDelta?: number }) => {
      if (o.expectedRevision !== host.revision) throw { code: "save_conflict" };
      host.stored = structuredClone(value);
      if (o.coinsDelta) host.deltas.push(o.coinsDelta);
      return { revision: ++host.revision, coins: host.deltas.reduce((a, b) => a + b, 0) };
    },
  },
  analytics: { event: async () => undefined },
};

/** A try that ran out of shots after `shots` shots. */
function lostRun(shots = 6): LevelRun {
  const run = new LevelRun({ id: 0, shots: 10, stars: [100, 200], colors: [0, 1, 2], grid: ["r . . . . . . . . . ."] }, 1);
  run.shotsTaken = shots;
  run.shotsLeft = 0;
  run.state = "lost";
  return run;
}
const NOON = new Date(2026, 11, 15, 12, 0, 0);
const later = (ms: number) => new Date(NOON.getTime() + ms);

beforeEach(async () => {
  Object.assign(host, { enabled: true, status: "viewed", asked: [], hold: null, stored: null, revision: 0, deltas: [] });
  platform.sdk = sdk as unknown as DareHopSDK;
  platform.info = { environment: "test", signedIn: true, platformCoins: true, canBuy: true };
  Object.assign(switches, { autoplay: false, edit: false });
  ads.lockInput = () => undefined;
  ads.lastRewardAt = -Infinity;
  ads.now = () => Date.now();
  await store.load();
  await platform.save(store.p);
});

describe("+5 shots for a watched ad", () => {
  it("is offered only when out of shots, after the free one, once per try", async () => {
    const run = lostRun();
    expect(ads.shotsOffered(run)).toBe(false); // the free +5 is still there
    run.revive();
    expect(ads.shotsOffered(run)).toBe(false); // playing
    run.state = "lost";
    expect(ads.shotsOffered(run)).toBe(true);
    run.shotsLeft = 0;
    expect((await ads.extraShots(run))?.rewarded).toBe(true);
    expect([run.state, run.shotsLeft]).toEqual(["play", HELP.reviveShots]);
    run.state = "lost";
    expect(ads.shotsOffered(run)).toBe(false);
    expect(await ads.extraShots(run)).toBeNull();
    expect(host.asked).toEqual(["rewarded:extra_shots"]);
  });

  it("never raises the Coin price", async () => {
    const run = lostRun();
    run.revive();
    run.state = "lost";
    await ads.extraShots(run);
    expect(run.revivePrice).toBe(HELP.revivePrice);
    expect(run.revivesUsed).toBe(1);
  });

  it.each(["dismissed", "no_fill", "error"])("%s gives nothing and uses nothing up", async (status) => {
    const run = lostRun();
    run.revivesUsed = 1;
    host.status = status;
    const r = await ads.extraShots(run);
    expect(r?.rewarded).toBe(false);
    expect([run.state, run.shotsLeft]).toEqual(["lost", 0]);
    expect(ads.shotsOffered(run)).toBe(true);
    expect(adMiss(r!, "shots")).toBe(status === "dismissed" ? "The ad was closed early, so no shots." : "No ad right now. Try again later.");
  });

  it("a double tap asks once, and input is locked until the answer", async () => {
    const run = lostRun();
    run.revivesUsed = 1;
    const locks: boolean[] = [];
    ads.lockInput = (on) => locks.push(on);
    let go = () => undefined as void;
    host.hold = new Promise((r) => { go = () => r(); });
    const first = ads.extraShots(run);
    expect(ads.busy).toBe(true);
    expect(await ads.extraShots(run)).toBeNull();
    expect(await ads.coins()).toBeNull();
    go();
    await first;
    expect(run.shotsLeft).toBe(HELP.reviveShots);
    expect(host.asked.length).toBe(1);
    expect(locks).toEqual([true, false]);
    expect(ads.busy).toBe(false);
  });

  it("is hidden with ads off, on an older host, with ?autoplay and in the editor", () => {
    const run = lostRun();
    run.revivesUsed = 1;
    host.enabled = false;
    expect(ads.shotsOffered(run)).toBe(false);
    host.enabled = true;
    switches.autoplay = true;
    expect(ads.shotsOffered(run)).toBe(false);
    switches.autoplay = false;
    switches.edit = true;
    expect(ads.shotsOffered(run)).toBe(false);
    switches.edit = false;
    platform.sdk = { ...sdk, ads: undefined } as unknown as DareHopSDK;
    expect(ads.shotsOffered(run)).toBe(false);
  });
});

describe("break ad between tries", () => {
  it("asks once after a finished try and always comes back", async () => {
    for (const status of ["viewed", "too_soon", "no_fill", "error"]) {
      host.asked = [];
      host.status = status;
      await ads.levelBreak(lostRun());
      expect(host.asked).toEqual(["break:level_end"]);
      expect(ads.busy).toBe(false);
    }
  });

  it("comes back when the SDK call throws", async () => {
    platform.sdk = { ...sdk, ads: { enabled: true, break: () => { throw new Error("x"); }, rewarded: () => Promise.reject(new Error("x")) } } as unknown as DareHopSDK;
    await ads.levelBreak(lostRun());
    expect((await platform.adRewarded("coins")).rewarded).toBe(false);
    expect(ads.busy).toBe(false);
  });

  it("none after a very short try or while the try still runs", async () => {
    await ads.levelBreak(lostRun(BREAK_MIN_SHOTS - 1));
    const playing = lostRun();
    playing.state = "play";
    await ads.levelBreak(playing);
    expect(host.asked).toEqual([]);
    expect(ads.breakDue(lostRun(BREAK_MIN_SHOTS))).toBe(true);
  });
});

describe("Coin ad", () => {
  it("adds the Coins through the save (coinsDelta) and starts the wait", async () => {
    const before = store.coins;
    const r = await ads.coins();
    await platform.save(store.p);
    expect(r?.coins).toBe(COIN_AD_COINS);
    expect(store.coins).toBe(before + COIN_AD_COINS);
    expect(host.deltas.at(-1)).toBe(COIN_AD_COINS);
    expect((host.stored as { coinAdCount: number }).coinAdCount).toBe(1);
    expect(await ads.coins()).toBeNull(); // waiting
    expect(host.asked).toEqual(["rewarded:coins"]);
  });

  it.each(["dismissed", "no_fill"])("%s gives no Coins and uses nothing up", async (status) => {
    host.status = status;
    const before = store.coins;
    expect((await ads.coins())?.coins).toBe(0);
    expect(store.coins).toBe(before);
    expect(coinAdState(store.p, new Date())).toEqual({ ready: true, left: COIN_AD_PER_DAY, waitMs: 0 });
  });

  it("waits 10 minutes, stops after 5 a day, and starts again tomorrow", () => {
    const s = { coinAdAt: 0, coinAdDay: 0, coinAdCount: 0 };
    for (let i = 0; i < COIN_AD_PER_DAY; i++) {
      expect(claimCoinAd(s, later(i * COIN_AD_WAIT_MS))).toBe(COIN_AD_COINS);
      expect(claimCoinAd(s, later((i + 1) * COIN_AD_WAIT_MS - 1))).toBe(0);
    }
    const end = later(COIN_AD_PER_DAY * COIN_AD_WAIT_MS);
    expect(coinAdState(s, end)).toEqual({ ready: false, left: 0, waitMs: 0 });
    expect(coinAdText(coinAdState(s, end)).label).toBe("Come back tomorrow");
    expect(coinAdState(s, new Date(2026, 11, 16, 0, 0, 1))).toEqual({ ready: true, left: COIN_AD_PER_DAY, waitMs: 0 });
  });

  it("a clock set back gives nothing", () => {
    const s = { coinAdAt: NOON.getTime(), coinAdDay: dayNumber(NOON), coinAdCount: COIN_AD_PER_DAY };
    expect(coinAdState(s, new Date(2026, 11, 14, 12)).ready).toBe(false);
    s.coinAdCount = 1;
    expect(coinAdState(s, later(-3_600_000))).toEqual({ ready: false, left: 4, waitMs: COIN_AD_WAIT_MS });
  });

  it("button texts", () => {
    expect(coinAdText({ ready: true, left: 5, waitMs: 0 })).toEqual({ label: "Watch ad: +25 coins", note: "5 left today" });
    expect(coinAdText({ ready: false, left: 4, waitMs: 598_100 })).toEqual({ label: "Next ad in 9:59", note: "4 left today" });
    expect(clock(1)).toBe("0:01");
  });

  it("an old save loads with the ad ready", async () => {
    host.stored = { v: 1, stars: { 1: 3 }, best: {}, skipped: [], fails: {}, coins: 0, starter: true, tips: [], sound: true };
    await store.load();
    expect(store.p.stars[1]).toBe(3);
    expect(coinAdState(store.p, NOON)).toEqual({ ready: true, left: COIN_AD_PER_DAY, waitMs: 0 });
  });

  it("two saves: the stricter limit stays", () => {
    const a = { coinAdAt: 100, coinAdDay: 10, coinAdCount: 2 };
    mergeCoinAds(a, { coinAdAt: 50, coinAdDay: 10, coinAdCount: 4 });
    expect(a).toEqual({ coinAdAt: 100, coinAdDay: 10, coinAdCount: 4 });
    mergeCoinAds(a, { coinAdAt: 900, coinAdDay: 11, coinAdCount: 1 });
    expect(a).toEqual({ coinAdAt: 900, coinAdDay: 11, coinAdCount: 1 });
    mergeCoinAds(a, {});
    expect(a).toEqual({ coinAdAt: 900, coinAdDay: 11, coinAdCount: 1 });
  });

  it("a save from another tab keeps its used ads when ours is written over it", async () => {
    const now = new Date();
    host.stored = { ...store.p, coinAdAt: now.getTime(), coinAdDay: dayNumber(now), coinAdCount: 5 };
    host.revision += 3;
    await platform.save(store.p);
    expect(store.p.coinAdCount).toBe(5);
    expect((host.stored as { coinAdCount: number }).coinAdCount).toBe(5);
    expect(await ads.coins()).toBeNull();
  });
});

describe("2-minute wait between reward ads (shared by +5 shots and the Coin ad)", () => {
  let t = NOON.getTime();
  beforeEach(() => { t = Date.now(); ads.now = () => t; });
  const lost = () => { const r = lostRun(); r.revivesUsed = 1; return r; };

  it("starts only after an ad watched to the end, and lasts 120 s", async () => {
    expect(REWARD_AD_WAIT_MS).toBeGreaterThanOrEqual(120_000);
    expect(ads.rewardWaitMs()).toBe(0);
    expect((await ads.extraShots(lost()))?.rewarded).toBe(true);
    expect(ads.rewardWaitMs()).toBe(REWARD_AD_WAIT_MS);
    expect(await ads.extraShots(lost())).toBeNull(); // waiting: no ad asked
    t += 1000;
    expect(clock(ads.rewardWaitMs())).toBe("1:59"); // the button shows "Next ad in 1:59"
    t += REWARD_AD_WAIT_MS - 1000;
    expect(ads.rewardWaitMs()).toBe(0);
    expect((await ads.extraShots(lost()))?.rewarded).toBe(true);
    expect(host.asked).toEqual(["rewarded:extra_shots", "rewarded:extra_shots"]);
  });

  it.each(["dismissed", "no_fill", "error"])("%s gives no reward and starts no wait", async (status) => {
    host.status = status;
    const run = lost();
    expect((await ads.extraShots(run))?.rewarded).toBe(false);
    expect(run.shotsLeft).toBe(0);
    expect(ads.rewardWaitMs()).toBe(0);
    expect(ads.coinAd().ready).toBe(true);
  });

  it("the Coin ad waits for it too, and +5 shots waits after a Coin ad", async () => {
    await ads.extraShots(lost());
    expect(ads.coinAd()).toMatchObject({ ready: false, waitMs: REWARD_AD_WAIT_MS });
    expect(coinAdText(ads.coinAd()).label).toBe("Next ad in 2:00");
    expect(await ads.coins()).toBeNull();
    t += REWARD_AD_WAIT_MS;
    expect((await ads.coins())?.coins).toBe(COIN_AD_COINS);
    expect(ads.rewardWaitMs()).toBe(REWARD_AD_WAIT_MS);
    expect(await ads.extraShots(lost())).toBeNull();
    // the Coin ad keeps its own, longer 10-minute wait
    t += REWARD_AD_WAIT_MS;
    expect(ads.rewardWaitMs()).toBe(0);
    expect(ads.coinAd().ready).toBe(false);
  });
});
