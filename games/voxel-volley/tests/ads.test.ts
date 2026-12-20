// DareHop ads (SDK 1.2): what the Tank down popup offers, the platform wrapper, and the app's two ad moments.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/app";
import { REWARD_AD_WAIT_MS, RewardAdWait } from "../src/core/adWait";
import { Battle } from "../src/core/battle";
import { AD_REPAIRS, BREAK_AD_MIN_SHOTS, defaultSave, repairOffer, type RepairUse } from "../src/core/economy";
import { MISSIONS } from "../src/core/missions";
import { Platform } from "../src/platform/darehop";

const use = (o: Partial<RepairUse> = {}): RepairUse => ({ freeUsed: true, bought: 0, ads: 0, ...o });

describe("repair offer", () => {
  it("the free repair comes first, with no ad next to it", () => {
    expect(repairOffer(use({ freeUsed: false }), true)).toEqual({ price: 0, ad: false });
  });
  it("after it, one ad per battle next to the Coin repair", () => {
    expect(repairOffer(use(), true)).toEqual({ price: 50, ad: true });
    expect(repairOffer(use({ ads: AD_REPAIRS }), true).ad).toBe(false);
  });
  it("an ad never changes the Coin price: 50, 100, 200", () => {
    for (const ads of [0, 1]) expect([0, 1, 2].map((bought) => repairOffer(use({ bought, ads }), true).price)).toEqual([50, 100, 200]);
  });
  it("no ad where DareHop shows none", () => {
    expect(repairOffer(use(), false)).toEqual({ price: 50, ad: false });
  });
});

/** A Platform connected to a fake DareHop with the given `ads`. */
async function platformWith(ads: unknown) {
  const sdk = {
    mode: "host",
    init: async () => ({ environment: "portal", settings: { muted: false }, player: { status: "guest" }, capabilities: [] }),
    on: () => () => {},
    ads,
  };
  vi.stubGlobal("window", { DareHop: sdk });
  vi.stubGlobal("document", { addEventListener() {}, hidden: false });
  const p = new Platform("voxel-volley");
  await p.init();
  return p;
}
afterEach(() => vi.unstubAllGlobals());

describe("platform ads", () => {
  it("passes the placement on and returns the answer", async () => {
    const rewarded = vi.fn(async () => ({ rewarded: true, shown: true, status: "viewed" }));
    const brk = vi.fn(async () => ({ shown: false, status: "too_soon" }));
    const p = await platformWith({ enabled: true, rewarded, break: brk });
    expect(p.adsEnabled).toBe(true);
    expect(await p.adRewarded("repair")).toEqual({ rewarded: true, shown: true, status: "viewed" });
    expect(await p.adBreak("battle_end")).toEqual({ shown: false, status: "too_soon" });
    expect(rewarded).toHaveBeenCalledWith("repair");
    expect(brk).toHaveBeenCalledWith("battle_end");
  });
  it("answers disabled when ads are off, on older hosts and without the SDK", async () => {
    for (const p of [await platformWith({ enabled: false, rewarded: vi.fn(), break: vi.fn() }), await platformWith(undefined), new Platform("voxel-volley")]) {
      expect(p.adsEnabled).toBe(false);
      expect((await p.adRewarded("repair")).rewarded).toBe(false);
      expect((await p.adBreak("battle_end")).status).toBe("disabled");
    }
  });
  it("never throws and never rewards a failed call", async () => {
    const fail = async () => Promise.reject(new Error("x"));
    const p = await platformWith({ enabled: true, rewarded: fail, break: fail });
    expect(await p.adRewarded("repair")).toEqual({ rewarded: false, shown: false, status: "error" });
    expect(await p.adBreak("battle_end")).toEqual({ shown: false, status: "error" });
  });
});

/** The App's ad methods on a bare App: no screen, no WebGL. */
function bareApp(platform: object, battle: unknown) {
  const app = Object.create(App.prototype);
  Object.assign(app, {
    platform: { event: vi.fn(), ...platform },
    battle,
    sw: { autoplay: false },
    repairs: use(),
    popupLayer: { inert: false },
    layer: { inert: false },
    adBusy: false,
    startMission: vi.fn(),
  });
  return app;
}
const downed = () => {
  const b = new Battle(MISSIONS[0], { seed: 1, upgrades: { armor: 0, damage: 0, fuel: 0 }, unlockedShells: ["shell"] });
  b.player.hp = 0;
  b.player.alive = false;
  (b as unknown as { phase: string }).phase = "revive";
  return b;
};

describe("watch ad · repair", () => {
  it("repairs once, for an ad watched to the end", async () => {
    const b = downed();
    const app = bareApp({ adRewarded: async () => ({ rewarded: true, shown: true, status: "viewed" }) }, b);
    const text = { textContent: "" };
    await app.adRepair(b, text, () => b.revive());
    expect(b.player.hp).toBe(Math.round(b.player.maxHp * 0.4));
    expect(app.repairs).toEqual(use({ ads: 1 }));
    expect(app.popupLayer.inert).toBe(false);
  });
  it("closed early or no ad: no repair, the offer stays, the player reads why", async () => {
    for (const [r, words] of [[{ rewarded: false, shown: true, status: "dismissed" }, "closed early"], [{ rewarded: false, shown: false, status: "no_fill" }, "No ad right now"]] as const) {
      const b = downed();
      const app = bareApp({ adRewarded: async () => r }, b);
      const text = { textContent: "" };
      const repair = vi.fn();
      await app.adRepair(b, text, repair);
      expect(repair).not.toHaveBeenCalled();
      expect(app.repairs.ads).toBe(0);
      expect(text.textContent).toContain(words);
    }
  });
  it("two quick taps ask for one ad, and a reward never reaches another battle", async () => {
    const b = downed();
    let answer!: (r: unknown) => void;
    const adRewarded = vi.fn(() => new Promise((res) => (answer = res)));
    const app = bareApp({ adRewarded }, b);
    const repair = vi.fn();
    const first = app.adRepair(b, {}, repair);
    await app.adRepair(b, {}, repair);
    expect(adRewarded).toHaveBeenCalledTimes(1);
    expect(app.popupLayer.inert).toBe(true);
    app.battle = downed();
    answer({ rewarded: true, shown: true, status: "viewed" });
    await first;
    expect(repair).not.toHaveBeenCalled();
  });
});

describe("break ad between battles", () => {
  const ended = (shots: number) => ({ stats: { playerShots: shots }, mission: { n: 1 } });
  it("asks before the next battle and always goes on", async () => {
    for (const status of ["viewed", "dismissed", "too_soon", "no_fill", "disabled", "error"]) {
      const adBreak = vi.fn(async () => ({ shown: status === "viewed", status }));
      const app = bareApp({ adBreak }, ended(BREAK_AD_MIN_SHOTS));
      await app.nextBattle(2);
      expect(adBreak).toHaveBeenCalledWith("battle_end");
      expect(app.startMission).toHaveBeenCalledWith(2);
    }
  });
  it("not after a very short battle, and not with ?autoplay", async () => {
    const adBreak = vi.fn();
    const short = bareApp({ adBreak }, ended(BREAK_AD_MIN_SHOTS - 1));
    await short.nextBattle(1);
    const auto = bareApp({ adBreak }, ended(9));
    auto.sw.autoplay = true;
    await auto.nextBattle(1);
    expect(adBreak).not.toHaveBeenCalled();
    expect(short.startMission).toHaveBeenCalledOnce();
    expect(auto.startMission).toHaveBeenCalledOnce();
  });
});

it("no class or id starts with ad-: ad blockers hide such elements", () => {
  const src = ["src/app.ts", "src/ui/styles.css"].map((f) => readFileSync(f, "utf8")).join("\n");
  expect(src).not.toMatch(/["'\s.#]ads?-[a-z]/);
});

describe("2 minutes between reward ads (DareHop's ad limit)", () => {
  const VIEWED = { rewarded: true, shown: true, status: "viewed" };
  it("starts only after an ad watched to the end", () => {
    const w = new RewardAdWait();
    w.done("dismissed", 1000);
    w.done("no_fill", 1000);
    expect([REWARD_AD_WAIT_MS, w.waitMs(1000), w.label(1000)]).toEqual([120_000, 0, null]);
    w.done("viewed", 1000);
    expect([w.label(1000), w.label(60_500), w.waitMs(121_000)]).toEqual(["Next ad in 2:00", "Next ad in 1:01", 0]);
  });
  it("after a repair ad no reward ad plays for 2 minutes (repair or Coin ad)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const adRewarded = vi.fn(async () => VIEWED);
      const b = downed();
      const app = bareApp({ adRewarded }, b);
      app.save = { data: defaultSave() };
      await app.adRepair(b, { textContent: "" }, () => b.revive());
      const next = downed();
      app.battle = next;
      app.repairs = use();
      const repair = vi.fn();
      await app.adRepair(next, { textContent: "" }, repair);
      await app.coinAd({ textContent: "" }, () => {});
      expect([adRewarded.mock.calls.length, repair.mock.calls.length]).toEqual([1, 0]);
      expect(app.adWait.label()).toBe("Next ad in 2:00");
      vi.setSystemTime(Date.now() + REWARD_AD_WAIT_MS);
      await app.adRepair(next, { textContent: "" }, repair);
      expect([adRewarded.mock.calls.length, repair.mock.calls.length]).toEqual([2, 1]);
    } finally {
      vi.useRealTimers();
    }
  });
  it("closed early: no repair, a short note, and no wait", async () => {
    const adRewarded = vi.fn(async () => ({ rewarded: false, shown: true, status: "dismissed" }));
    const b = downed();
    const app = bareApp({ adRewarded }, b);
    const text = { textContent: "" };
    await app.adRepair(b, text, vi.fn());
    expect([text.textContent, app.adWait.ready]).toEqual(["The ad was closed early, so no repair.", true]);
    await app.adRepair(b, text, vi.fn());
    expect(adRewarded).toHaveBeenCalledTimes(2);
  });
  it("the Tank down popup shows no Coin price next to the ad repair, and a countdown while it waits", () => {
    const src = readFileSync("src/app.ts", "utf8");
    const revive = src.slice(src.indexOf("private showRevive()"), src.indexOf("private async adRepair("));
    const adPart = revive.slice(revive.indexOf("if (ad) {"), revive.search(/btns\.append\(\r?\n/));
    expect(adPart).toContain("Watch ad · repair");
    expect(adPart).toContain("this.adWait.label()");
    expect(adPart).toContain("return;");
    expect(adPart).not.toMatch(/Repair · |\$\{price\}|save\.spend/);
  });
});
