/*
 * shell.test.ts — tests of the shell itself (keep them in every game: they guard saves and Coins).
 */
import { describe, expect, it } from "vitest";
import { LocalSdk, memoryStore, ShellError, type SdkLike } from "../src/darehop/local-sdk";
import { Platform } from "../src/darehop/platform";
import { SaveStore } from "../src/darehop/save";
import { LevelHelp, doublingPrice, canSkip } from "../src/darehop/help";
import { readSwitches } from "../src/darehop/switches";
import { Rng } from "../src/darehop/rng";

/** A fake signed-in DareHop with the Coins grants: saves carry coinsDelta into a balance. */
class FakeHost extends LocalSdk {
  coins = 100;
  calls: string[] = [];
  dropNextAnswer = false;
  private inner = new LocalSdk("t", memoryStore());
  constructor() {
    super("t", memoryStore());
    (this as any).storage = {
      get: (k: string) => this.inner.storage.get(k),
      remove: (k: string, o?: { expectedRevision?: number }) => this.inner.storage.remove(k, o),
      set: async (key: string, value: unknown, o: { expectedRevision?: number; coinsDelta?: number } = {}) => {
        const r = await this.inner.storage.set(key, value, o);
        this.calls.push(`set rev=${o.expectedRevision} delta=${o.coinsDelta ?? 0}`);
        if (o.coinsDelta) this.coins = Math.max(0, this.coins + o.coinsDelta);
        if (this.dropNextAnswer) { this.dropNextAnswer = false; throw new ShellError("network_error", "lost", null, false); }
        return { ...r, coins: this.coins };
      },
    };
    (this as any).economy = {
      getCoins: async () => ({ coins: this.coins }),
      getPackages: async () => ({ packages: [{ id: "small", title: "Handful", credits: 99, coins: 300 }] }),
      buyPackage: async (id: string) => { this.coins += 300; return { packageId: id, coins: 300, coinsTotal: this.coins, creditsSpent: 99 }; },
    };
  }
  async init() {
    const i = await super.init();
    return { ...i, environment: "portal" as const, player: { id: "p1", status: "signed_in" as const, storage: "cloud" as const },
      capabilities: [...i.capabilities, "economy.balance.read" as const, "economy.exchange" as const] };
  }
}

const opts = { version: 1, defaults: () => ({ level: 1 }), debounceMs: 0 };

describe("platform", () => {
  it("falls back to local and keeps one round open", async () => {
    const p = await Platform.create({ gameId: "t", sdk: new LocalSdk("t", memoryStore()), watchVisibility: false });
    expect(p.environment).toBe("local");
    await p.roundStart(); await p.roundStart();      // second start closes the first
    expect(p.roundOpen).toBe(true);
    await p.roundEnd(10);
    expect(p.roundOpen).toBe(false);
    expect(await p.roundEnd(5)).toBeNull();           // ending with none open is harmless
  });
  it("pause and mute come from DareHop, the tab and the game", async () => {
    const sdk = new LocalSdk("t", memoryStore());
    const p = await Platform.create({ gameId: "t", sdk, watchVisibility: false });
    const seen: boolean[] = [];
    p.onState((s) => seen.push(s.paused));
    sdk.emit("pause", { reason: "dialog" });
    expect(p.state.paused).toBe(true);
    expect(p.state.silent).toBe(true);
    sdk.emit("resume", {});
    expect(p.state.paused).toBe(false);
    sdk.emit("settings", { muted: true });
    expect(p.state.silent).toBe(true);
    sdk.emit("settings", { muted: false });
    p.setSoundOn(false);
    expect(p.state.silent).toBe(true);
    expect(seen).toEqual([false, true, false, false, false, false]);
  });
  it("sends gameplayStart/Stop only on real changes and never while paused", async () => {
    const sdk = new LocalSdk("t", memoryStore());
    const log: string[] = [];
    sdk.game.gameplayStart = () => log.push("start");
    sdk.game.gameplayStop = () => log.push("stop");
    const p = await Platform.create({ gameId: "t", sdk, watchVisibility: false });
    p.setPlaying(true); p.setPlaying(true);
    sdk.emit("pause", {}); sdk.emit("resume", {});
    p.setPlaying(false);
    expect(log).toEqual(["start", "stop", "start", "stop"]);
  });
});

describe("save and Coins", () => {
  it("guest: Coins live in the save and survive a reload", async () => {
    const sdk = new LocalSdk("t", memoryStore());
    const p = await Platform.create({ gameId: "t", sdk, watchVisibility: false });
    const s = new SaveStore(p, { ...opts, startCoins: 5 });
    await s.load();
    s.earn(20); expect(s.spend(30)).toBe(false); expect(s.spend(10)).toBe(true);
    s.update((d) => (d.level = 4));
    await s.flush();
    const s2 = new SaveStore(p, opts); await s2.load();
    expect(s2.coins).toBe(15); expect(s2.data.level).toBe(4);
  });
  it("signed in: sends coinsDelta once with expectedRevision", async () => {
    const host = new FakeHost();
    const p = await Platform.create({ gameId: "t", sdk: host, watchVisibility: false });
    expect(p.coinsEnabled).toBe(true);
    const s = new SaveStore(p, opts); await s.load();
    expect(s.coins).toBe(100);
    s.earn(25); s.spend(100);
    expect(s.coins).toBe(25);
    await s.flush();
    expect(host.coins).toBe(25);
    expect(host.calls).toEqual(["set rev=0 delta=-75"]);
    await s.flush();                                  // nothing new: no second write
    expect(host.calls.length).toBe(1);
  });
  it("a lost answer is not counted twice", async () => {
    const host = new FakeHost();
    const p = await Platform.create({ gameId: "t", sdk: host, watchVisibility: false });
    const s = new SaveStore(p, opts); await s.load();
    s.earn(10);
    host.dropNextAnswer = true;
    await s.flush();                                  // arrived, answer lost → retry later
    expect(host.coins).toBe(110);
    s.earn(1);
    await s.flush();                                  // conflict → reads, finds the lost write's id → sends only the 1
    expect(host.coins).toBe(111);
    expect(host.calls).toEqual(["set rev=0 delta=10", "set rev=1 delta=1"]);
    expect(s.coins).toBe(111);
  });
  it("merges a save written elsewhere", async () => {
    const sdk = new LocalSdk("t", memoryStore());
    const p = await Platform.create({ gameId: "t", sdk, watchVisibility: false });
    const a = new SaveStore(p, { ...opts, merge: (r, l) => ({ level: Math.max(r.level, l.level) }) });
    const b = new SaveStore(p, opts);
    await a.load(); await b.load();
    b.update((d) => (d.level = 9)); await b.flush();
    a.update((d) => (d.level = 3)); await a.flush();
    const c = new SaveStore(p, opts); await c.load();
    expect(c.data.level).toBe(9);
  });
  it("buying a package shows DareHop's new total", async () => {
    const host = new FakeHost();
    const p = await Platform.create({ gameId: "t", sdk: host, watchVisibility: false });
    const s = new SaveStore(p, opts); await s.load();
    expect((await s.packages())[0].id).toBe("small");
    expect(await s.buy("small")).toBe(true);
    expect(s.coins).toBe(400);
  });
});

describe("help rule", () => {
  it("one free hint, then doubling", () => {
    expect([0, 1, 2, 3, 4].map((u) => doublingPrice(u, 1, 30))).toEqual([0, 30, 60, 120, 240]);
    let coins = 100;
    const h = new LevelHelp();
    const pay = (n: number) => (coins >= n ? ((coins -= n), true) : false);
    expect(h.useHint(pay)).toBe(true); expect(coins).toBe(100);
    expect(h.useHint(pay)).toBe(true); expect(coins).toBe(70);
    expect(h.useHint(pay)).toBe(true); expect(coins).toBe(10);
    expect(h.useHint(pay)).toBe(false); expect(h.hintPrice).toBe(120);
  });
  it("skip after 5 fails", () => {
    expect(canSkip({ 3: 4 }, 3)).toBe(false);
    expect(canSkip({ 3: 5 }, 3)).toBe(true);
  });
});

describe("switches", () => {
  it("read locally, ignored on DareHop for players", () => {
    const s = readSwitches("?unlock&level=12&autoplay&speed=20&seed=7&bg=flat", "local");
    expect(s).toMatchObject({ unlock: true, level: 12, autoplay: true, speed: 8, seed: 7, flatBg: true, any: true });
    expect(readSwitches("?unlock&level=12", "portal")).toMatchObject({ unlock: false, level: null, any: false });
  });
  it("seeded random repeats", () => {
    const a = new Rng(7), b = new Rng(7);
    expect([a.next(), a.int(1, 6)]).toEqual([b.next(), b.int(1, 6)]);
  });
});

// Type check: the real SDK object fits SdkLike (kept here so a mismatch fails `npm run build`).
export const _fits = (x: Window["DareHop"]) => x as unknown as SdkLike;
