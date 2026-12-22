/*
 * Login from the game (SDK 1.3) and DareHop's pause and mute, through a fake DareHop that also fires the events:
 * the game is saved first and nothing is saved while or after the player logs in, the coins of a guest save become
 * DareHop Coins exactly once, and opening the game writes nothing for a player without a save.
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "mallow-meadow:progress";
const err = (code: string) => Object.assign(new Error(code), { code });
const later = (ms = 20) => new Promise((r) => setTimeout(r, ms));

/** An audio context whose `state` changes a moment after suspend() and resume(), one after the other, as in browsers. */
class SlowContext {
  state = "running";
  currentTime = 0;
  destination = {};
  started = 0;
  private queue: Promise<void> = Promise.resolve();
  private param() { return { value: 1, setTargetAtTime() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} }; }
  createGain() { return { gain: this.param(), connect() {} }; }
  createOscillator() { return { type: "", frequency: this.param(), connect() {}, start: () => { this.started++; }, stop() {} }; }
  private to(state: string) { return (this.queue = this.queue.then(() => new Promise<void>((r) => setTimeout(() => { this.state = state; r(); }, 2)))); }
  /** Every suspend() and resume() so far is done. Timers can be slow (about 16 ms each on Windows), so no fixed wait. */
  settled() { return this.queue; }
  suspend() { return this.to("suspended"); }
  resume() { return this.to("running"); }
}

function fakeDareHop(o: { status?: "guest" | "signed_in"; value?: unknown; coins?: number; login?: () => Promise<unknown>; muted?: boolean } = {}) {
  const st = {
    value: o.value === undefined ? null : JSON.parse(JSON.stringify(o.value)) as any, revision: o.value ? 1 : 0, coins: o.coins ?? 100,
    /** Runs inside the next storage.set, before it is checked. */
    before: null as null | (() => void),
    /** How the next storage.set calls end: "lost" = stored without an answer, "offline" = never arrived. */
    next: [] as ("ok" | "lost" | "offline")[],
    refreshFails: false,
  };
  const calls: string[] = [];
  const on: Record<string, ((d: any) => void)[]> = {};
  const sdk = {
    mode: "host", ads: { enabled: false },
    on(n: string, f: (d: any) => void) { (on[n] ??= []).push(f); },
    async init() { return { environment: "portal", capabilities: ["economy.balance.read"], player: { status: o.status ?? "signed_in" }, settings: { muted: !!o.muted } }; },
    player: o.login ? { login: () => { calls.push("login"); return o.login!(); } } : {},
    storage: {
      async get(k: string) { return { key: k, value: k === KEY ? st.value : null, revision: k === KEY ? st.revision : 0 }; },
      async set(_k: string, value: unknown, w: { expectedRevision: number; coinsDelta?: number }) {
        st.before?.(); st.before = null;
        const how = st.next.shift() ?? "ok";
        if (how === "offline") throw err("network_error");
        if (w.expectedRevision !== st.revision) throw err("save_conflict");
        st.value = JSON.parse(JSON.stringify(value)); st.revision++;
        if (o.status !== "guest") st.coins = Math.max(0, st.coins + (w.coinsDelta ?? 0));
        calls.push("set");
        if (how === "lost") throw err("timeout");
        return { revision: st.revision, ...(w.coinsDelta !== undefined ? { coins: st.coins } : {}) };
      },
    },
    economy: { async getCoins() { if (st.refreshFails) throw err("network_error"); return { coins: st.coins }; } },
    // start / end and sessionStart / sessionEnd are gone from DareHop: they are here only to catch a call.
    game: { gameplayStart: () => { calls.push("play"); }, gameplayStop: () => { calls.push("stop"); }, start: () => { calls.push("game.start"); }, end: () => { calls.push("game.end"); } },
    sessionStart: () => { calls.push("sessionStart"); }, sessionEnd: () => { calls.push("sessionEnd"); },
  };
  const emit = (n: string, d: unknown = {}) => { for (const f of on[n] ?? []) f(d); };
  return { sdk, st, calls, emit };
}

let ctx: SlowContext;
/** Starts the game's own start-up code on a fresh page with this DareHop. */
async function open(f: ReturnType<typeof fakeDareHop>, opts: { beforeInit?: () => void } = {}) {
  vi.resetModules();
  vi.stubGlobal("window", { DareHop: f.sdk, setTimeout, AudioContext: class extends SlowContext { constructor() { super(); ctx = this; } } });
  const { platform } = await import("../../src/platform/darehop");
  const { followHost, store } = await import("../../src/state/store");
  const { wallet } = await import("../../src/state/wallet");
  const { sound } = await import("../../src/audio/sound");
  const game = { paused: false, pause() { this.paused = true; }, resume() { this.paused = false; } };
  const ready = platform.init();
  opts.beforeInit?.();
  await ready;
  followHost(game);
  await store.open();
  return { platform, store, wallet, sound, game };
}
/** A guest's save: 240 coins, boosters given. */
const guestSave = { v: 1, unlocked: 5, stars: { 1: 3 }, coins: 240, gift: true, sid: "guest" };

beforeEach(() => { vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} }); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("login", () => {
  it("is offered to guests only, and only when DareHop can do it", async () => {
    const login = async () => ({});
    expect((await open(fakeDareHop({ status: "guest", login }))).platform.canLogin).toBe(true);
    expect((await open(fakeDareHop({ status: "guest" }))).platform.canLogin).toBe(false);
    expect((await open(fakeDareHop({ login }))).platform.canLogin).toBe(false);
  });

  it("saves first, and after a login this page saves nothing more and offers no reload", async () => {
    const f = fakeDareHop({ status: "guest", value: guestSave, login: async () => ({}) });
    const { platform, store } = await open(f);
    let offers = 0;
    platform.on("player", () => { offers++; });
    store.p.coins = 300; store.commit();
    expect(await platform.login()).toBe("done");
    expect(f.calls).toEqual(["set", "login"]);
    expect(f.st.value.coins).toBe(300);
    store.p.coins = 1; store.commit();
    await platform.flush();
    f.emit("player", { status: "signed_in", reloadRecommended: true });
    await later(300);
    expect(f.calls).toEqual(["set", "login"]);
    expect(offers).toBe(0);
  });

  it("closed or failed: what waited is saved, and saving works again", async () => {
    let code = "cancelled", act = () => {};
    const f = fakeDareHop({ status: "guest", value: guestSave, login: async () => { act(); await later(300); throw err(code); } });
    const { platform, store } = await open(f);
    act = () => { store.p.coins = 250; store.commit(); };
    expect(await platform.login()).toBe("cancelled");
    await platform.flush();
    expect(f.calls).toEqual(["login", "set"]);
    expect(f.st.value.coins).toBe(250);
    code = "server_error";
    expect(await platform.login()).toBe("error");
    expect(platform.loginOpen).toBe(false);
  });

  it("does not log in when the game can't be saved, and keeps the save for later", async () => {
    const f = fakeDareHop({ status: "guest", value: guestSave, login: async () => ({}) });
    const { platform, store } = await open(f);
    f.st.next = ["offline"];
    store.p.coins = 260; store.commit();
    expect(await platform.login()).toBe("not_saved");
    expect(f.calls).toEqual([]);
    expect(await platform.login()).toBe("done"); // the next try saves it
    expect(f.st.value.coins).toBe(260);
  });
});

describe("coins of a guest save", () => {
  it("go to the DareHop balance with the save that marks them as moved", async () => {
    const f = fakeDareHop({ value: guestSave });
    const { platform, store } = await open(f);
    expect(store.p.coins).toBe(340);
    await platform.flush();
    expect([f.st.coins, f.st.value.dhCoins, f.calls.length]).toEqual([340, true, 1]);
  });

  it("another tab moved them first: not added again, and this tab's own coins still count", async () => {
    const f = fakeDareHop({ value: guestSave });
    const { platform, store } = await open(f);
    store.p.coins += 50;
    f.st.before = () => { f.st.value = { ...guestSave, dhCoins: true, coins: 340, sid: "other" }; f.st.revision++; f.st.coins = 340; };
    await platform.flush();
    expect([f.st.coins, store.p.coins]).toEqual([390, 390]);
  });

  it("another tab saved without moving them: the coins in that save are added once", async () => {
    const f = fakeDareHop({ value: guestSave });
    const { platform, store } = await open(f);
    f.st.before = () => { f.st.value = { ...guestSave, coins: 270, sid: "other" }; f.st.revision++; };
    await platform.flush();
    expect([f.st.coins, store.p.coins]).toEqual([370, 370]);
  });

  it("lost answers, twice in a row and with no balance to read: still added once", async () => {
    const f = fakeDareHop({ value: guestSave });
    const { platform, store } = await open(f);
    f.st.next = ["lost"];
    await platform.flush();
    expect(f.st.coins).toBe(340);
    f.st.next = ["offline"];
    store.p.coins += 10; store.commit(); await platform.flush();
    f.st.refreshFails = true;
    await platform.flush();
    expect([f.st.coins, store.p.coins]).toEqual([350, 350]);
  });

  it("spent to the last coin before a lost answer: not taken twice", async () => {
    const f = fakeDareHop({ value: guestSave });
    const { platform, store } = await open(f);
    store.p.coins -= 240; // the change sent is now 0
    f.st.next = ["lost"];
    await platform.flush();
    store.commit(); await platform.flush();
    expect([f.st.coins, store.p.coins]).toEqual([100, 100]);
  });

  it("a save that was moved before holds a copy of the balance, which is never added", async () => {
    const f = fakeDareHop({ value: { ...guestSave, dhCoins: true, coins: 999 } });
    const { store, platform } = await open(f);
    await platform.flush();
    expect([store.p.coins, f.st.coins, f.calls.length]).toEqual([100, 100, 0]);
  });
});

it("opening and closing the game writes nothing for a new player; the first real save has their starting coins", async () => {
  for (const status of ["guest", "signed_in"] as const) {
    const f = fakeDareHop({ status, coins: 0 });
    const { platform, store } = await open(f);
    await later(300); await platform.flush();
    expect(f.calls).toEqual([]);
    expect([store.p.coins, store.p.gift]).toEqual([600, true]);
    store.commit(); await platform.flush();
    expect(f.st.value).toMatchObject({ coins: 600, gift: true });
    if (status === "signed_in") expect(f.st.coins).toBe(600);
  }
});

describe("DareHop's pause and mute", () => {
  it("stops the game loop and the sound; doubled or stray events do no harm", async () => {
    const f = fakeDareHop();
    const { game, sound } = await open(f);
    sound.unlock();
    f.emit("resume");
    expect(game.paused).toBe(false);
    f.emit("pause", { reason: "ad" }); f.emit("pause", { reason: "hidden" });
    expect(game.paused).toBe(true);
    sound.unlock(); // a tap during the pause
    sound.play("tap");
    await later();
    expect([ctx.state, ctx.started]).toEqual(["suspended", 0]);
    f.emit("resume");
    for (const e of ["pause", "resume", "pause", "resume"]) f.emit(e);
    await ctx.settled();
    expect([ctx.state, game.paused]).toEqual(["running", false]);
    sound.play("tap");
    expect(ctx.started).toBe(1);
  });

  it("a pause and a mute that come before the game finished loading hold", async () => {
    const f = fakeDareHop();
    const { game, sound } = await open(f, { beforeInit: () => { f.emit("pause", { reason: "hidden" }); f.emit("settings", { muted: true }); } });
    expect(game.paused).toBe(true);
    sound.unlock();
    await later();
    expect(ctx.state).toBe("suspended");
    expect((sound as any).master.gain.value).toBe(0);
  });

  it("mute is silent at once, holds through pause and resume, and unmute respects the game's switches", async () => {
    const f = fakeDareHop({ muted: true });
    const { sound, store } = await open(f);
    sound.unlock();
    const level = () => (sound as any).master.gain.value;
    expect(level()).toBe(0); // the starting state, before the first sound
    for (const muted of [false, true]) f.emit("settings", { muted });
    f.emit("pause"); f.emit("resume");
    expect(level()).toBe(0);
    sound.play("tap");
    expect(ctx.started).toBe(0);
    store.p.sound = false;
    f.emit("settings", { muted: false });
    expect([level(), sound.audible("sfx"), sound.audible("music")]).toEqual([1, false, true]);
  });

  it("play time: start on play, stop at pause, start again on resume, stop at level end; sent only on a change", async () => {
    const f = fakeDareHop();
    const { platform } = await open(f);
    platform.gameplay(true); platform.gameplay(true); // first tap, then more taps
    expect(platform.inPlay).toBe(true);
    platform.gameplay(false); platform.gameplay(false); // the game's own pause popup
    platform.gameplay(true); // Resume
    f.emit("pause", { reason: "hidden" }); // DareHop's pause stops it by itself
    platform.gameplay(true); // a tap that slips in during DareHop's pause does not start it
    f.emit("resume"); // DareHop's resume alone does not start it: the game does when play goes on
    expect(platform.inPlay).toBe(false);
    platform.gameplay(true); // Resume in the game
    platform.gameplay(false); // level won or out of moves
    await later();
    expect(f.calls).toEqual(["play", "stop", "play", "stop", "play", "stop"]);
  });

  it("no rounds or scores: game.start, game.end, sessionStart and sessionEnd are never called", async () => {
    const f = fakeDareHop();
    const { platform } = await open(f);
    platform.gameplay(true); platform.gameplay(false);
    await later(300);
    expect(f.calls.filter((c) => c.startsWith("game.") || c.startsWith("session"))).toEqual([]);
    const src = ["src/platform/darehop.ts", "src/scenes/GameScene.ts", "src/scenes/PopupScene.ts"].map((p) => readFileSync(p, "utf8")).join("\n");
    expect(src).not.toMatch(/game\.(start|end)\(|session(Start|End)|startRound|endRound/);
  });
});

describe("Log in only from the Coins window (owner's rule, 2026-12-20)", () => {
  it("a guest sees \"Log in to use Coins\" and Log in in place of the packages; it is the game's only Log in", () => {
    const src = readFileSync("src/scenes/PopupScene.ts", "utf8");
    const coins = src.slice(src.indexOf("private coins()"), src.indexOf("private settings()"));
    const guest = coins.slice(coins.indexOf("if (platform.canLogin) {"), coins.indexOf("if (!packs.length)"));
    expect(guest).toContain('"Log in to use Coins"');
    expect(guest).toContain('"Log in"');
    expect(guest).toContain("platform.login()");
    expect(guest).toMatch(/return;\s*\}\s*$/); // the packages never show for a guest
    const all = ["src/scenes/PopupScene.ts", "src/scenes/HomeScene.ts", "src/scenes/MapScene.ts", "src/scenes/GameScene.ts", "src/state/wallet.ts", "index.html"]
      .map((p) => readFileSync(p, "utf8")).join("\n").replace(guest, "");
    expect(all).not.toMatch(/"Log in|Log in to|platform\.login\(/);
  });
  it("signed in: no Log in, the packages", async () => {
    const { platform } = await open(fakeDareHop({ login: async () => ({}) }));
    expect(platform.canLogin).toBe(false);
  });
});
