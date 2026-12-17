// Login (1.7) and DareHop's pause and mute. The real platform, sound and scenes; only Phaser's drawing and the SDK are fakes.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ default: { Scene: class {} } }));

type Stored = { value: any; revision: number; coins: number };
type Mods = { platform: (typeof import("../src/game/platform"))["platform"]; freshSave: (typeof import("../src/game/platform"))["freshSave"] };
let m: Mods;

const error = (code: string) => Object.assign(new Error(code), { code });
const settle = () => new Promise((r) => setTimeout(r, 20));

/** A fake DareHop: one save with revisions, and a Coin balance (guests have none). */
function fake(o: { guest?: boolean; store?: Partial<Stored>; login?: (() => Promise<unknown>) | null; muted?: boolean } = {}) {
  const on: Record<string, (d?: unknown) => void> = {};
  const calls: string[] = [];
  const store: Stored = { value: null, revision: 0, coins: 100, ...o.store };
  const hooks = { before: null as null | (() => void), loseAnswer: false, fail: false, getFails: false };
  const sdk = {
    mode: "host", on: (n: string, f: (d?: unknown) => void) => { on[n] = f; },
    init: async () => ({
      environment: "portal", capabilities: ["economy.balance.read"],
      player: { status: o.guest ? "guest" : "signed_in" }, settings: { muted: !!o.muted },
    }),
    player: o.login ? { login: () => { calls.push("login"); return o.login!(); } } : {},
    game: { gameplayStart: vi.fn(), gameplayStop: vi.fn() },
    analytics: { event: vi.fn() },
    economy: { getCoins: async () => ({ coins: store.coins }) },
    storage: {
      get: async () => { if (hooks.getFails) { hooks.getFails = false; throw error("network_error"); } return JSON.parse(JSON.stringify({ value: store.value, revision: store.revision })); },
      set: async (_k: string, value: unknown, w: { expectedRevision: number; coinsDelta?: number }) => {
        hooks.before?.();
        hooks.before = null;
        if (hooks.fail) throw error("server_error");
        if (w.expectedRevision !== store.revision) throw error("save_conflict");
        store.value = JSON.parse(JSON.stringify(value));
        store.revision++;
        if (!o.guest) store.coins += w.coinsDelta ?? 0;
        calls.push("set");
        if (hooks.loseAnswer) { hooks.loseAnswer = false; throw error("network_error"); }
        return { revision: store.revision, ...(o.guest ? {} : { coins: store.coins }) };
      },
    },
  };
  vi.stubGlobal("window", { DareHop: sdk });
  return { sdk, store, hooks, calls, on };
}

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  m = await import("../src/game/platform");
});

const guestSave = (coins: number) => ({ ...m.freshSave(), coins, best: 2, cleared: [1, 2], saveId: "guest" });
const moved = (id = "tab2") => ({ ...guestSave(0), saveId: id });

describe("login", () => {
  it("only for guests, and only where DareHop can do it", async () => {
    for (const [guest, login, can] of [[true, async () => ({}), true], [true, null, false], [false, async () => ({}), false]] as const) {
      fake({ guest, login });
      await m.platform.init();
      expect(m.platform.canLogin).toBe(can);
    }
  });

  it("saves first; after a login this page writes nothing more and asks for no reload", async () => {
    const f = fake({ guest: true, login: async () => ({}) });
    await m.platform.init();
    const asked = vi.fn();
    m.platform.onPlayer.push(asked);
    m.platform.addCoins(40);
    void m.platform.persist();
    expect(await m.platform.login()).toBeNull();
    f.on.player({ reloadRecommended: true });
    m.platform.addCoins(5);
    void m.platform.persist();
    await settle();
    expect(f.calls).toEqual(["set", "login"]);
    expect(f.store.value.coins).toBe(40);
    expect(m.platform.loginOpen).toBe(true);
    expect(asked).not.toHaveBeenCalled();
  });

  it("closed or failed: what waited is written, and saving goes on", async () => {
    let code = "cancelled";
    const f = fake({ guest: true, login: async () => { m.platform.addCoins(7); void m.platform.persist(); await settle(); expect(f.calls).toEqual(["login"]); throw error(code); } });
    await m.platform.init();
    expect(await m.platform.login()).toBe("");
    await settle();
    expect(f.calls).toEqual(["login", "set"]);
    expect(f.store.value.coins).toBe(7);
    expect(m.platform.loginOpen).toBe(false);
    code = "server_error";
    f.calls.length = 0;
    expect(await m.platform.login()).toMatch(/try again/);
  });

  it("no login when the game can't be saved; the next try saves it", async () => {
    const f = fake({ guest: true, login: async () => ({}) });
    await m.platform.init();
    f.hooks.fail = true;
    m.platform.addCoins(40);
    void m.platform.persist();
    expect(await m.platform.login()).toMatch(/couldn't be saved/);
    expect(f.calls).toEqual([]);
    f.hooks.fail = false;
    expect(await m.platform.login()).toBeNull();
    expect(f.calls).toEqual(["set", "login"]);
  });

  it("from a stage: the run's Coins are saved first, and given back to the run when the window is closed", async () => {
    let seen = -1;
    const f = fake({ guest: true, store: { value: guestSave(30), revision: 1 }, login: async () => { seen = f.store.value.coins; throw error("cancelled"); } });
    await m.platform.init();
    const { PlayScene } = await import("../src/game/scenes/PlayScene");
    const { logIn } = await import("../src/game/loginRow");
    const { adBusy } = await import("../src/game/ads");
    const play = Object.assign(Object.create(PlayScene.prototype), { sim: { runCoins: 12 }, ended: null });
    const scene = { input: { enabled: true } };
    const run = logIn(scene, () => play.bankRun());
    expect([adBusy(), scene.input.enabled]).toEqual([true, false]);
    expect(await logIn(scene)).toBeNull(); // a second tap
    await run;
    await settle();
    expect(seen).toBe(42);
    expect([play.sim.runCoins, f.store.value.coins, scene.input.enabled]).toEqual([12, 30, true]);
    expect(f.calls.filter((c) => c === "login")).toHaveLength(1);
  });
});

describe("an unplayed game", () => {
  it.each([true, false])("writes no save (guest: %s)", async (guest) => {
    const f = fake({ guest });
    await m.platform.init();
    f.on.pause({ reason: "hidden" });
    await settle();
    expect(f.calls).toEqual([]);
  });
});

describe("Coins earned as a guest become DareHop Coins once", () => {
  const start = async (store: Partial<Stored>) => {
    const f = fake({ store });
    return { f, go: async () => { await m.platform.init(); await settle(); } };
  };

  it("in the write that empties them, and not again at the next start", async () => {
    const { f, go } = await start({ value: guestSave(40), revision: 1 });
    await go();
    expect([f.store.coins, f.store.value.coins, m.platform.coins(), f.calls.length]).toEqual([140, 0, 140, 1]);
    vi.resetModules();
    m = await import("../src/game/platform");
    await m.platform.init();
    await settle();
    expect([f.store.coins, m.platform.coins(), f.calls.length]).toEqual([140, 140, 1]);
  });

  it("another tab moved them first", async () => {
    const { f, go } = await start({ value: guestSave(40), revision: 1 });
    f.hooks.before = () => { f.store.value = moved(); f.store.revision = 2; f.store.coins = 140; };
    await go();
    expect([f.store.coins, m.platform.coins(), f.store.value.coins]).toEqual([140, 140, 0]);
  });

  it("another writer had not moved them: they still count once, as many as its save holds", async () => {
    const { f, go } = await start({ value: guestSave(40), revision: 1 });
    f.hooks.before = () => { f.store.value = { ...guestSave(45), cleared: [1, 2, 3], saveId: "old" }; f.store.revision = 2; };
    await go();
    expect([f.store.coins, m.platform.coins(), f.store.value.coins]).toEqual([145, 145, 0]);
    expect(f.store.value.cleared).toEqual([1, 2, 3]);
  });

  it("the answer was lost: the next save does not add them, or other changes, again", async () => {
    const { f, go } = await start({ value: guestSave(40), revision: 1 });
    f.hooks.loseAnswer = true;
    await go();
    expect(f.store.coins).toBe(140);
    m.platform.addCoins(5);
    await m.platform.persist();
    expect([f.store.coins, m.platform.coins()]).toEqual([145, 145]);
    expect(f.calls).toHaveLength(2);
  });

  it("the write never arrived: the next save adds them", async () => {
    const { f, go } = await start({ value: guestSave(40), revision: 1 });
    f.hooks.fail = true;
    await go();
    expect(m.platform.coins()).toBe(140);
    f.hooks.fail = false;
    await m.platform.persist();
    expect([f.store.coins, m.platform.coins()]).toEqual([140, 140]);
  });

  it("the save could not be read at the start: found and moved at the first conflict", async () => {
    const { f, go } = await start({ value: guestSave(40), revision: 1 });
    f.hooks.getFails = true;
    await go();
    await m.platform.persist();
    expect([f.store.coins, f.store.value.coins, f.store.value.best]).toEqual([140, 0, 2]);
  });
});

describe("DareHop's pause and mute", () => {
  /** A WebAudio fake that keeps what the game did with it. */
  function audio() {
    const started: string[] = [];
    const param = () => ({ value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
    const node = (): any => ({ gain: param(), frequency: param(), connect: (n: any) => n, start: () => started.push("s"), stop() {}, getChannelData: () => [] });
    class Ctx {
      state = "running"; currentTime = 0; sampleRate = 100; destination = {};
      createGain = node; createOscillator = node; createBuffer = node; createBufferSource = node; createBiquadFilter = node;
      async suspend() { this.state = "suspended"; }
      async resume() { this.state = "running"; }
    }
    vi.stubGlobal("window", { ...(globalThis as any).window, AudioContext: Ctx });
    return started;
  }
  /** The HUD over a running stage, joined to DareHop's events as in the game. */
  async function stage() {
    const { HudScene } = await import("../src/game/scenes/HudScene");
    const { PlayScene } = await import("../src/game/scenes/PlayScene");
    const { sfx } = await import("../src/game/audio");
    const play = Object.assign(Object.create(PlayScene.prototype), { sim: { status: "play" }, paused: false, hostPaused: false, ended: null });
    const hud = Object.assign(Object.create(HudScene.prototype), { play, popupKind: "none", popup: null });
    m.platform.onPause.push(() => hud.hostPause(true));
    m.platform.onResume.push(() => hud.hostPause(false));
    m.platform.onMute.push(() => hud.applyMute());
    hud.applyMute();
    return { play, hud, sfx };
  }

  it("the fight, its clock and all sound stop, and go on without a jump", async () => {
    const f = fake();
    await m.platform.init();
    const started = audio();
    const { play, sfx } = await stage();
    sfx.unlock();
    m.platform.gameplayStart();
    Object.assign(play, { acc: 0, hitStop: 0, stopGap: 1, slowT: 0, tickSim: vi.fn(), handleStatus: vi.fn(), updateCamera: vi.fn(), render: vi.fn() });
    f.on.pause({ reason: "ad" });
    f.on.pause({ reason: "hidden" });
    play.update(0, 16);
    sfx.coin();
    expect(play.tickSim).not.toHaveBeenCalled();
    expect(started).toEqual([]);
    expect(sfx.state()).toMatchObject({ paused: true, context: "suspended" });
    sfx.unlock(); // a tap meanwhile does not wake the sound
    expect(sfx.state().context).toBe("suspended");
    f.on.resume();
    f.on.resume();
    play.update(0, 60_000);
    expect(play.tickSim.mock.calls.length).toBeLessThanOrEqual(8);
    expect(sfx.state()).toMatchObject({ paused: false, context: "running" });
    expect(f.sdk.game.gameplayStart).toHaveBeenCalledTimes(2);
    expect(f.sdk.game.gameplayStop).toHaveBeenCalledTimes(1);
  });

  it("the player's own pause stays after a resume, and no gameplayStart is sent while DareHop has paused", async () => {
    const f = fake();
    await m.platform.init();
    const { play } = await stage();
    m.platform.gameplayStart();
    play.setPaused(true);
    f.on.pause({ reason: "dialog" });
    f.on.resume();
    expect(play.paused).toBe(true);
    expect(f.sdk.game.gameplayStart).toHaveBeenCalledTimes(1);
    f.on.pause({ reason: "dialog" });
    play.setPaused(false);
    expect(f.sdk.game.gameplayStart).toHaveBeenCalledTimes(1);
    f.on.resume();
    expect(f.sdk.game.gameplayStart).toHaveBeenCalledTimes(2);
  });

  it("muted from the start, muted while a sound plays, and muted during a pause; the game's own switch counts too", async () => {
    const f = fake({ muted: true });
    await m.platform.init();
    const started = audio();
    const { sfx, hud } = await stage();
    sfx.unlock();
    sfx.win();
    expect([started.length, sfx.state().gain]).toEqual([0, 0]);
    f.on.settings({ muted: false });
    sfx.win();
    expect([started.length, sfx.state().gain]).toEqual([5, 0.5]);
    f.on.settings({ muted: true }); // the notes still to come are silent
    expect(sfx.state().gain).toBe(0);
    f.on.settings({ muted: false });
    f.on.pause();
    f.on.settings({ muted: true });
    f.on.resume();
    sfx.win();
    expect([started.length, sfx.state().gain]).toEqual([5, 0]);
    m.platform.save.muted = true;
    f.on.settings({ muted: false });
    expect(sfx.state().gain).toBe(0);
    void hud;
  });

  it("a pause before the game has started still holds", async () => {
    const f = fake();
    const init = f.sdk.init;
    f.sdk.init = async () => { f.on.pause({ reason: "dialog" }); return init(); };
    await m.platform.init();
    expect(m.platform.paused).toBe(true);
    m.platform.gameplayStart();
    expect(f.sdk.game.gameplayStart).not.toHaveBeenCalled();
  });
});
