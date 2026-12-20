/** npm test, part 3: DareHop ads. The real scenes, rules and store; only Phaser's drawing and the SDK are fakes. */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ default: { Scene: class {} } }));

import { AD_REVIVES, BREAK_AD_MIN_SECONDS, reviveOffer } from "../src/core/economy";
import { claimCoinAd, COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS, coinAdState, coinAdTexts } from "../src/core/coinAd";
import { merge, newSave, normalize, type SaveData } from "../src/core/progress";
import { Battle } from "../src/core/battle";
import { LEVELS } from "../src/data/levels";
import { SW } from "../src/debug/switches";
import { store } from "../src/game/app";
import { adBusy, adWait, watchCoinAd } from "../src/game/ads";
import { clock, REWARD_AD_WAIT_MS } from "../src/core/adWait";
import { platform } from "../src/platform/platform";
import { GarageScene } from "../src/scenes/GarageScene";
import { HudScene } from "../src/scenes/HudScene";

const T = new Date(2026, 11, 15, 12, 0);
const after = (ms: number) => new Date(T.getTime() + ms);
const VIEWED = { rewarded: true, shown: true, status: "viewed" };
const DISMISSED = { rewarded: false, shown: true, status: "dismissed" };
const NO_FILL = { rewarded: false, shown: false, status: "no_fill" };

/** Puts a fake SDK with ads into the real platform wrapper. */
function host(answer: unknown, enabled = true) {
  const ads = {
    enabled,
    rewarded: vi.fn(async () => (answer instanceof Error ? Promise.reject(answer) : answer)),
    break: vi.fn(async () => (answer instanceof Error ? Promise.reject(answer) : answer)),
  };
  (platform as any).sdk = { ads, analytics: { event: vi.fn() } };
  return ads;
}

beforeEach(() => {
  store.data = newSave();
  (store as any).delta = 0;
  store.save = vi.fn(async () => undefined);
  SW.active = false;
  adWait.reset();
});

describe("repair offer", () => {
  it("an ad only after the free repair, once per level, and only where ads are on", () => {
    expect(reviveOffer(0, 0, true)).toEqual({ price: 0, ad: false });
    expect(reviveOffer(1, 0, true)).toEqual({ price: 50, ad: true });
    expect(reviveOffer(1, AD_REVIVES, true)).toEqual({ price: 50, ad: false });
    expect(reviveOffer(1, 0, false)).toEqual({ price: 50, ad: false });
  });
});

/** The real HudScene over a real battle, without drawing. */
function hud(state: "down" | "lost" = "down") {
  const battle = new Battle({ level: LEVELS[0], tank: "rookie", seed: 1 });
  battle.choose(0);
  const wreck = () => ((battle as any).state = "down");
  wreck();
  battle.revive(); // the free one
  wreck();
  if (state === "lost") battle.giveUp();
  battle.time = BREAK_AD_MIN_SECONDS;
  const bs = { battle, levelN: 1, restartLevel: vi.fn() };
  const h = Object.create(HudScene.prototype);
  Object.assign(h, { bs, input: { enabled: true }, adRepairs: 0, reviveNote: "", closePopup: vi.fn(), redrawPopup: vi.fn() });
  return { h, battle, bs, wreck };
}

describe("watch an ad: repair", () => {
  it("repairs once; the Coin price stays 50 and no second ad is offered", async () => {
    const ads = host(VIEWED);
    const { h, battle, wreck } = hud();
    await h.adRevive();
    expect(ads.rewarded).toHaveBeenCalledExactlyOnceWith("repair");
    expect(battle.state).toBe("play");
    expect(h.closePopup).toHaveBeenCalledOnce();
    wreck();
    expect(h.offer()).toEqual({ price: 50, ad: false });
    await h.adRevive();
    expect(ads.rewarded).toHaveBeenCalledOnce();
    store.addCoins(150);
    h.doRevive();
    expect(store.coins).toBe(100);
    wreck();
    expect(h.offer().price).toBe(100);
  });
  it("closed early, no ad or a failed call: still wrecked, nothing used up, and the popup says why", async () => {
    for (const [answer, words] of [[DISMISSED, /closed early/], [NO_FILL, /No ad right now/], [new Error("x"), /No ad right now/]] as const) {
      host(answer);
      const { h, battle } = hud();
      await h.adRevive();
      expect(battle.state).toBe("down");
      expect(h.offer()).toEqual({ price: 50, ad: true });
      expect(h.reviveNote).toMatch(words);
      expect(h.redrawPopup).toHaveBeenCalledOnce();
    }
  });
  it("double tap: one request, no taps while it runs; a level left meanwhile gets nothing", async () => {
    const ads = host(VIEWED);
    let answer!: (r: unknown) => void;
    ads.rewarded.mockImplementation(() => new Promise((res) => (answer = res)));
    const { h, battle, bs } = hud();
    const first = h.adRevive();
    void h.adRevive();
    expect(ads.rewarded).toHaveBeenCalledOnce();
    expect(h.input.enabled).toBe(false);
    expect(adBusy()).toBe(true);
    bs.battle = hud().battle;
    answer(VIEWED);
    await first;
    expect(h.input.enabled).toBe(true);
    expect(battle.state).toBe("down");
    expect(bs.battle.state).toBe("down");
  });
  it("none on older hosts, with ads off or in a test session", async () => {
    const { h } = hud();
    const off = host(VIEWED, false);
    expect(h.offer().ad).toBe(false);
    await h.adRevive();
    expect(off.rewarded).not.toHaveBeenCalled();
    (platform as any).sdk = {};
    expect(h.offer().ad).toBe(false);
    host(VIEWED);
    expect(h.offer().ad).toBe(true);
    SW.active = true;
    expect(h.offer().ad).toBe(false);
  });
});

describe("break ad between levels", () => {
  it("asked once, and the next level always starts", async () => {
    for (const answer of [...["viewed", "dismissed", "too_soon", "no_fill", "busy"].map((status) => ({ shown: status === "viewed", status })), new Error("x")]) {
      const ads = host(answer);
      const { h, bs } = hud("lost");
      const first = h.nextLevel(2);
      void h.nextLevel(2); // double tap
      await first;
      expect(ads.break).toHaveBeenCalledExactlyOnceWith("level_end");
      expect(bs.restartLevel).toHaveBeenCalledExactlyOnceWith(2);
    }
  });
  it("none after a very short fight, with ads off or in a test session", async () => {
    const ads = host({ shown: true, status: "viewed" });
    const short = hud("lost");
    short.battle.time = BREAK_AD_MIN_SECONDS - 1;
    await short.h.nextLevel(1);
    expect(short.bs.restartLevel).toHaveBeenCalledOnce();
    SW.active = true;
    const test = hud("lost");
    await test.h.nextLevel(1);
    expect(test.bs.restartLevel).toHaveBeenCalledOnce();
    expect(ads.break).not.toHaveBeenCalled();
    SW.active = false;
    const off = host({ shown: true, status: "viewed" }, false);
    const none = hud("lost");
    await none.h.nextLevel(1);
    expect(none.bs.restartLevel).toHaveBeenCalledOnce();
    expect(off.break).not.toHaveBeenCalled();
  });
});

describe("Coin ad limits", () => {
  it("25 Coins, 5 a day, 10 minutes", () => {
    expect([COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS]).toEqual([25, 5, 600_000]);
  });
  it("a new player and an older save can watch one; the limit holds after a reload", () => {
    const old = newSave() as Partial<SaveData>;
    for (const k of ["coinAdAt", "coinAdDay", "coinAdCount"] as const) delete old[k];
    for (const s of [newSave(), normalize(old)]) expect(coinAdState(s, T)).toEqual({ ready: true, left: 5, waitMs: 0 });
    const s = newSave();
    claimCoinAd(s, T);
    expect(coinAdState(normalize(JSON.parse(JSON.stringify(s))), T)).toEqual({ ready: false, left: 4, waitMs: COIN_AD_WAIT_MS });
  });
  it("waits 10 minutes, 5 a day, then again the next day (midnight does not skip the wait)", () => {
    const s = newSave();
    expect(claimCoinAd(s, T)).toBe(25);
    expect(claimCoinAd(s, after(COIN_AD_WAIT_MS - 1))).toBe(0);
    let got = 25;
    for (let i = 1; i < 20; i++) got += claimCoinAd(s, after(i * COIN_AD_WAIT_MS));
    expect(got).toBe(125);
    expect(coinAdState(s, after(6 * 3600_000))).toEqual({ ready: false, left: 0, waitMs: 0 });
    expect(coinAdState(s, new Date(2026, 11, 16, 0, 1))).toEqual({ ready: true, left: 5, waitMs: 0 });
    const late = newSave();
    claimCoinAd(late, new Date(2026, 11, 15, 23, 58));
    expect(coinAdState(late, new Date(2026, 11, 16, 0, 1))).toEqual({ ready: false, left: 5, waitMs: 7 * 60_000 });
  });
  it("a clock set back gives nothing", () => {
    const s = newSave();
    for (let i = 0; i < 5; i++) claimCoinAd(s, after(i * COIN_AD_WAIT_MS));
    expect(claimCoinAd(s, new Date(2026, 11, 14, 12, 0))).toBe(0);
    const one = newSave();
    claimCoinAd(one, T);
    expect(claimCoinAd(one, after(-3600_000))).toBe(0);
  });
  it("merging two saves keeps the stricter limit", () => {
    const a = newSave();
    const b = newSave();
    claimCoinAd(a, T);
    claimCoinAd(a, after(COIN_AD_WAIT_MS));
    claimCoinAd(b, after(-86400_000));
    for (const m of [merge(a, b), merge(b, a)]) expect(coinAdState(m, after(COIN_AD_WAIT_MS))).toMatchObject({ ready: false, left: 3 });
  });
  it("button texts", () => {
    expect(coinAdTexts({ ready: true, left: 5, waitMs: 0 })).toEqual({ label: "▶ Watch ad · +25 Coins", note: "5 left today" });
    expect(coinAdTexts({ ready: false, left: 4, waitMs: 598_001 })).toEqual({ label: "Next ad in 9:59", note: "4 left today" });
    expect(coinAdTexts({ ready: false, left: 0, waitMs: 0 })).toEqual({ label: "Come back tomorrow", note: "No more Coin ads today" });
  });
});

describe("watching a Coin ad", () => {
  it("pays and saves once; a double tap or a tap during the wait asks for no ad", async () => {
    const ads = host(VIEWED);
    const scene = { input: { enabled: true } };
    const first = watchCoinAd(scene);
    expect(await watchCoinAd(scene)).toBeNull();
    expect(await first).toEqual({ coins: 25, note: "+25 Coins! 4 left today" });
    expect(await watchCoinAd(scene)).toBeNull();
    expect(ads.rewarded).toHaveBeenCalledExactlyOnceWith("coins");
    expect(store.coins).toBe(25);
    expect(store.save).toHaveBeenCalledOnce();
  });
  it("closed early or no ad: no Coins and the try is not used up", async () => {
    for (const [answer, words] of [[DISMISSED, /closed early/], [NO_FILL, /No ad right now/]] as const) {
      host(answer);
      const r = await watchCoinAd({ input: { enabled: true } });
      expect(r?.coins).toBe(0);
      expect(r?.note).toMatch(words);
      expect(store.coins).toBe(0);
      expect(coinAdState(store.data, new Date())).toMatchObject({ ready: true, left: 5 });
    }
    expect(store.save).not.toHaveBeenCalled();
  });
});

describe("garage keys", () => {
  function garage(coinsShown: boolean) {
    const keys: Record<string, () => void> = {};
    const g: any = Object.create(GarageScene.prototype);
    Object.assign(g, {
      idx: 0, openCoins: false, coinsShown: false,
      build: vi.fn(() => (g.coinsShown = false)),
      scale: { on: vi.fn() }, events: { once: vi.fn() }, scene: { start: vi.fn() },
      input: { keyboard: { on: (name: string, f: () => void) => (keys[name] = f) } },
    });
    g.create();
    g.build.mockClear();
    g.coinsShown = coinsShown;
    return { g, keys };
  }

  it("left and right leave an open Get Coins popup alone; Esc closes it and stays in the garage", () => {
    const { g, keys } = garage(true);
    keys["keydown-LEFT"]();
    keys["keydown-RIGHT"]();
    expect(g.build).not.toHaveBeenCalled();
    expect(g.idx).toBe(0);
    keys["keydown-ESC"]();
    expect(g.coinsShown).toBe(false);
    expect(g.scene.start).not.toHaveBeenCalled();
  });

  it("without the popup they browse the tanks and go back to the map", () => {
    const { g, keys } = garage(false);
    keys["keydown-RIGHT"]();
    expect(g.idx).toBe(1);
    keys["keydown-ESC"]();
    expect(g.scene.start).toHaveBeenCalledWith("map");
  });
});

describe("2 minutes between reward ads (DareHop's ad limit)", () => {
  it("starts only after an ad watched to the end; m:ss rounded up", () => {
    expect([REWARD_AD_WAIT_MS, clock(120_000), clock(61_001), clock(1)]).toEqual([120_000, "2:00", "1:02", "0:01"]);
    adWait.done("dismissed");
    adWait.done("no_fill");
    expect([adWait.ready, adWait.label()]).toEqual([true, null]);
    adWait.done("viewed", Date.now());
    expect(adWait.label()).toBe("Next ad in 2:00");
  });
  it("after a repair ad no reward ad plays for 2 minutes, the Coin ad neither", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const ads = host(VIEWED);
      const { h } = hud();
      await h.adRevive();
      expect(ads.rewarded).toHaveBeenCalledOnce();
      expect(await watchCoinAd({ input: { enabled: true } })).toBeNull();
      const next = hud();
      await next.h.adRevive();
      expect(next.battle.state).toBe("down");
      expect(ads.rewarded).toHaveBeenCalledOnce();
      vi.setSystemTime(Date.now() + REWARD_AD_WAIT_MS - 1000);
      expect(adWait.label()).toBe("Next ad in 0:01");
      vi.setSystemTime(Date.now() + 1000);
      expect((await watchCoinAd({ input: { enabled: true } }))?.coins).toBe(25);
      expect(ads.rewarded).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
  it("closed early: no repair, a short note, and no wait", async () => {
    const ads = host(DISMISSED);
    const { h, battle } = hud();
    await h.adRevive();
    expect([battle.state, adWait.ready]).toEqual(["down", true]);
    expect(h.reviveNote).toMatch(/closed early/);
    await h.adRevive();
    expect(ads.rewarded).toHaveBeenCalledTimes(2);
  });
  it("the Wrecked popup shows no Coin price next to the ad repair", () => {
    // @ts-ignore no Node types in this game
    return import("node:fs").then(({ readFileSync }) => {
      const src: string = readFileSync(new URL("../src/scenes/HudScene.ts", import.meta.url), "utf8");
      const revive = src.slice(src.indexOf('case "revive"'), src.indexOf('case "win"'));
      const adPart = revive.slice(revive.indexOf("if (ad) {"), revive.indexOf("const can ="));
      expect(adPart).toContain("Watch ad · Repair");
      expect(adPart).toContain("adWait.label()");
      expect(adPart).not.toMatch(/Repair · \$\{price\}|doRevive|Get Coins/);
    });
  });
});
