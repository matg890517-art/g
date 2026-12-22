// DareHop ads (1.6). The real scenes, rules and platform; only Phaser's drawing and the SDK are fakes.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ default: { Scene: class {} } }));

import { claimCoinAd, COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS, coinAdState, coinAdTexts } from "../src/core/coinAd";
import { HERO } from "../src/core/data";
import { Sim } from "../src/core/sim";
import { adBusy, AD_REVIVES, BREAK_AD_MIN_SECONDS, watchCoinAd } from "../src/game/ads";
import { freshSave, mergeSaves, platform, sanitize } from "../src/game/platform";
import { HudScene } from "../src/game/scenes/HudScene";
import { PlayScene } from "../src/game/scenes/PlayScene";
import { SW } from "../src/game/switches";

const T = new Date(2026, 11, 15, 12, 0);
const after = (ms: number) => new Date(T.getTime() + ms);
const VIEWED = { rewarded: true, shown: true, status: "viewed" };
const DISMISSED = { rewarded: false, shown: true, status: "dismissed" };
const NO_FILL = { rewarded: false, shown: false, status: "no_fill" };

/** Starts the real platform on a fake DareHop with ads, one stored save and (signed in) DareHop Coins. */
async function host(answer: unknown, o: { enabled?: boolean; ads?: boolean } = {}) {
  const on: Record<string, (d?: unknown) => void> = {};
  const store = { value: null as any, revision: 0, coins: 100 };
  const reply = async () => (answer instanceof Error ? Promise.reject(answer) : answer);
  const ads = { enabled: o.enabled ?? true, rewarded: vi.fn(reply), break: vi.fn(reply) };
  const sdk = {
    mode: "host", on: (name: string, f: () => void) => { on[name] = f; },
    init: async () => ({ environment: "portal", capabilities: ["economy.balance.read"], player: { status: "signed_in" }, settings: { muted: false } }),
    game: { gameplayStart: vi.fn(), gameplayStop: vi.fn() },
    analytics: { event: vi.fn() },
    economy: { getCoins: async () => ({ coins: store.coins }) },
    storage: {
      get: async () => ({ value: store.value, revision: store.revision }),
      set: vi.fn(async (_k: string, value: unknown, opts: { expectedRevision: number; coinsDelta?: number }) => {
        if (opts.expectedRevision !== store.revision) throw Object.assign(new Error("x"), { code: "save_conflict" });
        store.value = JSON.parse(JSON.stringify(value));
        store.coins += opts.coinsDelta ?? 0;
        return { revision: ++store.revision, coins: store.coins };
      }),
    },
    ...(o.ads === false ? {} : { ads }),
  };
  vi.stubGlobal("window", { DareHop: sdk });
  await platform.init();
  return { ads, sdk, store, on };
}

beforeEach(() => {
  platform.gameplayStop();
  platform.paused = false;
  platform.save = freshSave();
  Object.assign(SW, { autoplay: false, god: false, speed: 1 });
});

/** The real HudScene and PlayScene over a real stage, without drawing. The free get-up is used and the hero is down again. */
function stage() {
  const sim = new Sim(0, { seed: 1 });
  const down = () => { sim.status = "dead"; sim.hero.hp = 0; };
  const play = Object.create(PlayScene.prototype) as PlayScene;
  Object.assign(play, { sim, stageIndex: 0, paused: false, hostPaused: false, paidRevives: 0, adRevives: 0, ended: null, restartAt: vi.fn() });
  down();
  expect(play.reviveAdOffered()).toBe(false); // the free one comes first
  play.revive();
  down();
  const hud = Object.create(HudScene.prototype);
  Object.assign(hud, { play, input: { enabled: true }, popupKind: "revive", reviveNote: "", openPopup: vi.fn(), closePopup: vi.fn() });
  return { sim, play, hud, down };
}

describe("watch an ad: get up", () => {
  it("gets up once; the Coin price stays the same and no second ad is offered", async () => {
    const { ads } = await host(VIEWED);
    const { sim, play, hud, down } = stage();
    expect(play.reviveAdOffered()).toBe(true);
    await hud.adRevive();
    expect(ads.rewarded).toHaveBeenCalledExactlyOnceWith("get_up");
    expect(sim.status).toBe("play");
    expect(hud.closePopup).toHaveBeenCalledOnce();
    expect(play.adRevives).toBe(AD_REVIVES);
    down();
    expect(play.reviveCost()).toBe(HERO.reviveCostCoins);
    expect(play.reviveAdOffered()).toBe(false);
    await hud.adRevive();
    expect(ads.rewarded).toHaveBeenCalledOnce();
    expect(play.revive()).toBe(true); // paid with Coins
    down();
    expect(play.reviveCost()).toBe(HERO.reviveCostCoins * 2);
  });
  it("closed early, no ad or a failed call: still down, nothing used up, and the popup says why", async () => {
    for (const [answer, words] of [[DISMISSED, /closed early/], [NO_FILL, /No ad right now/], [new Error("x"), /No ad right now/]] as const) {
      await host(answer);
      const { sim, play, hud } = stage();
      await hud.adRevive();
      expect(sim.status).toBe("dead");
      expect(play.reviveAdOffered()).toBe(true);
      expect(hud.reviveNote).toMatch(words);
      expect(hud.openPopup).toHaveBeenCalledExactlyOnceWith("revive");
    }
  });
  it("double tap: one request; taps and keys wait; a run left meanwhile gets nothing", async () => {
    const { ads } = await host(VIEWED);
    let answer!: (r: unknown) => void;
    ads.rewarded.mockImplementation(() => new Promise((res) => { answer = res; }));
    const { sim, play, hud } = stage();
    hud.tryRevive = vi.fn();
    const first = hud.adRevive();
    void hud.adRevive();
    expect(ads.rewarded).toHaveBeenCalledOnce();
    expect(hud.input.enabled).toBe(false);
    expect(adBusy()).toBe(true);
    hud.keys();
    expect(hud.tryRevive).not.toHaveBeenCalled();
    play.sim = new Sim(0, { seed: 2 });
    answer(VIEWED);
    await first;
    expect(sim.status).toBe("dead");
    expect(play.adRevives).toBe(0);
    expect(hud.input.enabled).toBe(true);
  });
  it("none on older hosts, with ads off or in test modes", async () => {
    const { play } = stage();
    await host(VIEWED, { enabled: false });
    expect(play.reviveAdOffered()).toBe(false);
    await host(VIEWED, { ads: false });
    expect(play.reviveAdOffered()).toBe(false);
    expect(await platform.adRewarded("get_up")).toEqual({ rewarded: false, shown: false, status: "disabled" });
    await host(VIEWED);
    expect(play.reviveAdOffered()).toBe(true);
    for (const sw of [{ autoplay: true }, { god: true }, { speed: 4 }]) {
      Object.assign(SW, { autoplay: false, god: false, speed: 1 }, sw);
      expect(play.reviveAdOffered()).toBe(false);
    }
  });
});

describe("break ad between stages", () => {
  it("asked once, and the next run always starts", async () => {
    for (const answer of [...["viewed", "dismissed", "too_soon", "no_fill", "busy"].map((status) => ({ shown: status === "viewed", status })), new Error("x")]) {
      const { ads } = await host(answer);
      const { sim, play, hud } = stage();
      sim.time = BREAK_AD_MIN_SECONDS;
      const first = hud.goOn(1);
      void hud.goOn(1); // double tap
      await first;
      expect(ads.break).toHaveBeenCalledExactlyOnceWith("stage_end");
      expect(play.restartAt).toHaveBeenCalledExactlyOnceWith(1);
    }
  });
  it("none after a very short run or with ?autoplay", async () => {
    const { ads } = await host({ shown: true, status: "viewed" });
    const short = stage();
    short.sim.time = BREAK_AD_MIN_SECONDS - 1;
    await short.hud.goOn(0);
    expect(short.play.restartAt).toHaveBeenCalledOnce();
    SW.autoplay = true;
    const auto = stage();
    auto.sim.time = 60;
    await auto.hud.goOn(0);
    expect(auto.play.restartAt).toHaveBeenCalledOnce();
    expect(ads.break).not.toHaveBeenCalled();
  });
});

describe("DareHop's pause and resume around an ad", () => {
  it("while the hero is down: the fight stays stopped and no gameplayStart is sent", async () => {
    const { sdk, on } = await host(VIEWED);
    const { play, hud } = stage();
    platform.onPause = [() => hud.hostPause(true)];
    platform.onResume = [() => hud.hostPause(false)];
    on.pause();
    expect([platform.paused, play.hostPaused]).toEqual([true, true]);
    on.resume();
    expect([platform.paused, play.hostPaused]).toEqual([false, false]);
    expect(play.sim.status).toBe("dead");
    expect(sdk.game.gameplayStart).not.toHaveBeenCalled();
    platform.onPause = [];
    platform.onResume = [];
  });
  it("gameplayStart is sent once when the resume comes after the get-up", async () => {
    const { sdk } = await host(VIEWED);
    const { play, hud } = stage();
    hud.hostPause(true);
    play.reviveByAd();
    hud.hostPause(false);
    platform.gameplayStart(); // PlayScene sees the new status on its next frame
    expect(sdk.game.gameplayStart).toHaveBeenCalledOnce();
  });
});

describe("Coin ad limits", () => {
  it("40 Coins, 5 a day, 10 minutes", () => {
    expect([COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS]).toEqual([40, 5, 600_000]);
  });
  it("a new player and older saves can watch one; the limit holds after a reload", () => {
    const { coinAdAt: _a, coinAdDay: _d, coinAdCount: _c, ...old } = freshSave();
    for (const s of [freshSave(), sanitize(old), sanitize({ ...old, v: 2 }), sanitize(null)]) expect(coinAdState(s, T)).toEqual({ ready: true, left: 5, waitMs: 0 });
    const s = freshSave();
    claimCoinAd(s, T);
    expect(coinAdState(sanitize(JSON.parse(JSON.stringify(s))), T)).toEqual({ ready: false, left: 4, waitMs: COIN_AD_WAIT_MS });
  });
  it("waits 10 minutes, 5 a day, then again the next day (midnight does not skip the wait)", () => {
    const s = freshSave();
    expect(claimCoinAd(s, T)).toBe(40);
    expect(claimCoinAd(s, after(COIN_AD_WAIT_MS - 1))).toBe(0);
    let got = 40;
    for (let i = 1; i < 20; i++) got += claimCoinAd(s, after(i * COIN_AD_WAIT_MS));
    expect(got).toBe(200);
    expect(coinAdState(s, after(6 * 3600_000))).toEqual({ ready: false, left: 0, waitMs: 0 });
    expect(coinAdState(s, new Date(2026, 11, 16, 0, 1))).toEqual({ ready: true, left: 5, waitMs: 0 });
    const late = freshSave();
    claimCoinAd(late, new Date(2026, 11, 15, 23, 58));
    expect(coinAdState(late, new Date(2026, 11, 16, 0, 1))).toEqual({ ready: false, left: 5, waitMs: 7 * 60_000 });
  });
  it("a clock set back gives nothing", () => {
    const s = freshSave();
    for (let i = 0; i < 5; i++) claimCoinAd(s, after(i * COIN_AD_WAIT_MS));
    expect(claimCoinAd(s, new Date(2026, 11, 14, 12, 0))).toBe(0);
    const one = freshSave();
    claimCoinAd(one, T);
    expect(claimCoinAd(one, after(-3600_000))).toBe(0);
  });
  it("merging two saves keeps the stricter limit", () => {
    const a = freshSave();
    const b = freshSave();
    claimCoinAd(a, T);
    claimCoinAd(a, after(COIN_AD_WAIT_MS));
    claimCoinAd(b, after(-86400_000));
    for (const m of [mergeSaves(a, b), mergeSaves(b, a)]) expect(coinAdState(m, after(COIN_AD_WAIT_MS))).toMatchObject({ ready: false, left: 3 });
  });
  it("button texts", () => {
    expect(coinAdTexts({ ready: true, left: 5, waitMs: 0 })).toEqual({ label: "Watch ad · +40 Coins", note: "5 left today" });
    expect(coinAdTexts({ ready: false, left: 4, waitMs: 598_001 })).toEqual({ label: "Next ad in 9:59", note: "4 left today" });
    expect(coinAdTexts({ ready: false, left: 0, waitMs: 0 })).toEqual({ label: "Come back tomorrow", note: "No more Coin ads today" });
  });
});

describe("watching a Coin ad", () => {
  it("pays once and sends the Coins with the save; a double tap or a tap during the wait asks for no ad", async () => {
    const { ads, store, sdk } = await host(VIEWED);
    const scene = { input: { enabled: true } };
    const first = watchCoinAd(scene);
    expect(await watchCoinAd(scene)).toBeNull();
    expect(await first).toEqual({ coins: 40, note: "+40 Coins! 4 left today" });
    expect(await watchCoinAd(scene)).toBeNull();
    await platform.persist();
    expect(ads.rewarded).toHaveBeenCalledExactlyOnceWith("coins");
    expect(sdk.storage.set.mock.calls[0][2].coinsDelta).toBe(40);
    expect(store.coins).toBe(140);
    expect(platform.coins()).toBe(140);
    expect(store.value.coinAdCount).toBe(1);
  });
  it("closed early or no ad: no Coins and the try is not used up", async () => {
    for (const [answer, words] of [[DISMISSED, /closed early/], [NO_FILL, /No ad right now/]] as const) {
      const { sdk } = await host(answer);
      const r = await watchCoinAd({ input: { enabled: true } });
      expect(r?.coins).toBe(0);
      expect(r?.note).toMatch(words);
      expect(platform.coins()).toBe(100);
      expect(coinAdState(platform.save, new Date())).toMatchObject({ ready: true, left: 5 });
      expect(sdk.storage.set).not.toHaveBeenCalled();
    }
  });
});

describe("the reload question after signing in", () => {
  function asked(popupKind: string, status: string, ended: unknown = null) {
    const play = { sim: { status }, paused: popupKind === "pause", setPaused(p: boolean) { this.paused = p; } };
    const hud: any = Object.create(HudScene.prototype);
    Object.assign(hud, { play, popupKind, popup: null, ended, reloadOffered: false, reloadOverPause: false });
    hud.openPopup = vi.fn((kind: string) => {
      hud.popupKind = kind;
      if (kind === "pause" || kind === "reload") play.setPaused(true);
    });
    hud.offerReload();
    expect(hud.popupKind).toBe("reload");
    expect(play.paused).toBe(true);
    hud.closePopup(); // "Later"
    return { hud, play };
  }

  it.each([
    ["revive", "dead", null, "revive", false],
    ["shop", "dead", null, "revive", false],
    ["cards", "cards", null, "cards", false],
    ["result", "won", {}, "result", false],
    ["pause", "play", null, "pause", true],
    ["none", "play", null, "none", false],
  ])("Later over %s (%s) goes back to what the run waits for", (kind, status, ended, back, paused) => {
    const { hud, play } = asked(kind, status, ended);
    expect(hud.popupKind).toBe(back);
    expect(play.paused).toBe(paused);
    hud.offerReload(); // only once
    expect(hud.popupKind).toBe(back);
  });
});

// 1.9.0: the owner's rules of 2026-12-19/20.
import { readFileSync } from "node:fs";
import { nextAdText, noteRewardAd, REWARD_AD_WAIT_MS, rewardWaitMs, mergeCoinAds } from "../src/core/coinAd";

describe("one wait for all reward ads (2 minutes, only after one watched to the end)", () => {
  it("the rules", () => {
    expect(REWARD_AD_WAIT_MS).toBe(120_000);
    const s = freshSave(), t = T.getTime();
    for (const r of [DISMISSED, NO_FILL, { status: "too_soon" }, { status: "error" }]) noteRewardAd(s, r, t);
    expect(rewardWaitMs(s, t)).toBe(0);
    noteRewardAd(s, VIEWED, t);
    expect(rewardWaitMs(s, t + 1000)).toBe(119_000);
    expect(rewardWaitMs(s, t + REWARD_AD_WAIT_MS)).toBe(0);
    expect(rewardWaitMs(s, t - 3_600_000)).toBe(REWARD_AD_WAIT_MS);
    expect([nextAdText(119_001), nextAdText(1)]).toEqual(["Next ad in 2:00", "Next ad in 0:01"]);
    expect(sanitize(JSON.parse(JSON.stringify(s))).rewardAdAt).toBe(t);
    expect(sanitize({ rewardAdAt: "x" }).rewardAdAt).toBe(0);
    expect(mergeCoinAds(freshSave(), s).rewardAdAt).toBe(t);
  });

  it("a watched get-up ad starts it: no ad of any kind for 2 minutes, then again", async () => {
    vi.useFakeTimers({ now: T, toFake: ["Date"] });
    try {
      const { ads } = await host(VIEWED);
      const { sim, play, hud, down } = stage();
      await hud.adRevive();
      expect(sim.status).toBe("play");
      expect(rewardWaitMs(platform.save, Date.now())).toBe(REWARD_AD_WAIT_MS);
      const st = coinAdState(platform.save, new Date());
      expect([st.ready, coinAdTexts(st).label]).toEqual([false, "Next ad in 2:00"]);
      expect(await watchCoinAd({ input: { enabled: true } })).toBeNull();
      // next stage, down again: the ad is on offer but waits
      play.adRevives = 0;
      down();
      expect(play.reviveAdOffered()).toBe(true);
      await hud.adRevive();
      expect(ads.rewarded).toHaveBeenCalledOnce();
      expect(sim.status).toBe("dead");
      vi.setSystemTime(after(REWARD_AD_WAIT_MS));
      await hud.adRevive();
      expect(ads.rewarded).toHaveBeenCalledTimes(2);
      expect(sim.status).toBe("play");
    } finally { vi.useRealTimers(); }
  });

  it("closed early or no ad: no get-up and no wait", async () => {
    for (const answer of [DISMISSED, NO_FILL]) {
      await host(answer);
      const { sim, hud } = stage();
      await hud.adRevive();
      expect(sim.status).toBe("dead");
      expect(rewardWaitMs(platform.save, Date.now())).toBe(0);
    }
  });

  it("a watched Coin ad starts it too; the Coin ad's own 10 minutes stay", async () => {
    vi.useFakeTimers({ now: T, toFake: ["Date"] });
    try {
      await host(VIEWED);
      expect((await watchCoinAd({ input: { enabled: true } }))?.coins).toBe(COIN_AD_COINS);
      expect(rewardWaitMs(platform.save, Date.now())).toBe(REWARD_AD_WAIT_MS);
      expect(coinAdState(platform.save, after(REWARD_AD_WAIT_MS)).waitMs).toBe(COIN_AD_WAIT_MS - REWARD_AD_WAIT_MS);
      const { play } = stage();
      expect(play.reviveAdOffered()).toBe(true); // offered, but its button reads "Next ad in"
      const hud = readFileSync("src/game/scenes/HudScene.ts", "utf8");
      expect(hud).toContain("b.label.setText(ms ? nextAdText(ms) : AD_GET_UP); b.setEnabled(ms === 0);");
    } finally { vi.useRealTimers(); }
  });
});

describe("the get-up ad is never next to a Coin price", () => {
  it("while the ad get-up is on offer, Coins can't buy it; after it, they can", async () => {
    await host(VIEWED);
    platform.save.coins = 10_000;
    const { play, hud } = stage();
    expect(play.reviveAdOffered()).toBe(true);
    expect(play.revive()).toBe(false);
    await hud.adRevive();
    play.sim.status = "dead";
    expect(play.reviveAdOffered()).toBe(false);
    expect(play.revive()).toBe(true);
  });

  it("the popup has the ad button or the Coin one, never both", () => {
    const src = readFileSync("src/game/scenes/HudScene.ts", "utf8");
    const body = src.slice(src.indexOf("private buildRevive"), src.indexOf("private tryRevive"));
    expect(body).toContain("const b = ad ? null : button(");
    expect(body).toMatch(/if \(b && cost > coins\)/);
  });
});

describe("Log in only in the Coins popup, for guests, in place of the packs", () => {
  const hud = readFileSync("src/game/scenes/HudScene.ts", "utf8");
  it("one Log in in the game, and it says Log in to use Coins", () => {
    const all = ["scenes/HudScene.ts", "scenes/MenuScene.ts", "scenes/PlayScene.ts", "ui.ts"].map((f) => readFileSync(`src/game/${f}`, "utf8")).join("\n");
    expect(all.match(/addLogin\(/g)).toHaveLength(1);
    expect(readFileSync("src/game/loginRow.ts", "utf8")).toContain('export const LOGIN_TEXT = "Log in to use Coins";');
    expect(all).not.toMatch(/Log in to (save|keep|buy)/);
  });
  it("guest: the message and Log in; signed in: the packs", () => {
    const shop = hud.slice(hud.indexOf("export function buildShop"), hud.indexOf("export function fillShop"));
    expect(shop).toMatch(/const guest = platform\.canLogin \? loginLayout\(ad\) : null;/);
    expect(shop).toMatch(/if \(guest\) \{\s*info\.setText\(LOGIN_TEXT\);\s*addLogin\(/);
    expect(shop).toMatch(/\} else fillShop\(/);
  });
});
