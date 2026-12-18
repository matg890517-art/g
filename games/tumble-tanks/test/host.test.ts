/** npm test, part 5: DareHop's pause, resume and mute on the real battle scene, sound and platform; only drawing is left out. */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ default: { Scene: class {}, Input: { Keyboard: { KeyCodes: {} } } } }));
vi.mock("../src/art/art", () => ({ ensureTheme() {}, makeAnims() {} }));
vi.mock("../src/render/world", () => ({ buildBackdrop: () => ({}), buildGround() {} }));
vi.mock("../src/render/painter", () => ({ BattleView: class { destroy() {} }, Fx: class {} }));

/** An audio context whose `state` changes a moment after suspend() and resume(), one after the other, as in browsers. */
class SlowContext {
  state = "running";
  sampleRate = 100;
  currentTime = 1;
  destination = {};
  master = { gain: { value: 1 }, connect() {} };
  started = 0;
  private queue: Promise<void> = Promise.resolve();
  createGain() { return this.master; }
  createBuffer() { return { getChannelData: () => new Float32Array(60) }; }
  createOscillator() { this.started++; throw new Error("a sound started"); }
  private to(state: string) { return (this.queue = this.queue.then(() => new Promise<void>((r) => setTimeout(() => ((this.state = state), r()), 2)))); }
  suspend() { return this.to("suspended"); }
  resume() { return this.to("running"); }
}

let ctx: SlowContext;
let hidden: boolean;
let visibility: () => void;
let listeners: Record<string, (d: unknown) => void>;
let told: string[];
const emit = (name: string, d: unknown = {}) => listeners[name]?.(d);
const settle = () => new Promise((r) => setTimeout(r, 40));

beforeEach(() => {
  hidden = false;
  told = [];
  listeners = {};
});

async function inBattle(o: { muted?: boolean; init?: () => void; noPick?: boolean } = {}) {
  vi.resetModules();
  const saves: unknown[] = [];
  vi.stubGlobal("document", { get hidden() { return hidden; }, addEventListener: (_: string, f: () => void) => (visibility = f) });
  vi.stubGlobal("window", {
    AudioContext: class extends SlowContext { constructor() { super(); ctx = this; } },
    DareHop: {
      mode: "host",
      init: async () => (o.init?.(), { environment: "portal", settings: { muted: !!o.muted }, player: { status: "guest" }, capabilities: [] }),
      on: (name: string, f: (d: unknown) => void) => (listeners[name] = f),
      analytics: { event() {} },
      storage: { get: async () => ({ value: null, revision: 0 }), set: async (_k: string, v: unknown) => (saves.push(v), { revision: saves.length }) },
      game: {
        gameplayStart: () => told.push("play"),
        gameplayStop: () => told.push("stop"),
        // Removed from DareHop: the game must never call them.
        start: () => told.push("game.start"),
        end: () => told.push("game.end"),
      },
      sessionStart: () => told.push("sessionStart"),
      sessionEnd: () => told.push("sessionEnd"),
    },
  });
  const { platform } = await import("../src/platform/platform");
  const { app, applyMute, freezeScenes, store, toggleMute, wirePlatform } = await import("../src/game/app");
  const { sfx } = await import("../src/audio/sfx");
  const { BattleScene } = await import("../src/scenes/BattleScene");
  // As in main.ts.
  await platform.init();
  await store.load();
  applyMute();
  wirePlatform();
  sfx.unlock();
  const kb = { enabled: true, resetKeys: vi.fn(), on() {}, addCapture() {}, addKeys: () => new Proxy({}, { get: () => ({ isDown: false }) }) };
  const ends: (() => void)[] = [];
  const hud = { platformPause: vi.fn(), platformResume: vi.fn() };
  const s: any = Object.create(BattleScene.prototype);
  Object.assign(s, {
    pauseHook: (p: boolean) => s.onPlatformPause(p), layoutCamera() {}, handleEvents() {}, render() {}, add: {}, textures: { getTextureKeys: () => [] },
    input: { keyboard: kb }, time: { paused: false }, tweens: { paused: false }, scale: { on() {}, off() {} }, events: { once: (_: string, f: () => void) => ends.push(f) },
    scene: { launch() {}, bringToTop() {}, get: () => hud },
  });
  app.pauseListeners.push((p) => freezeScenes([s], p));
  s.init({ level: 1 });
  s.create();
  if (!o.noPick) {
    s.battle.choose(0); // the opening card
    s.update(0, 16);
  }
  await settle();
  return { s, hud, kb, saves, store, sfx, app, toggleMute, leave: () => ends.forEach((f) => f()) };
}
const volume = () => ctx.master.gain.value;
/** Whether a frame moves the battle. */
const moves = (s: any) => {
  const t = s.battle.time;
  s.update(0, 100);
  return s.battle.time > t;
};

describe("pause and resume", () => {
  it("stop and restart the battle, timers, keys, sound and gameplay, for every reason", async () => {
    const { s, hud, kb } = await inBattle();
    expect([moves(s), volume() > 0, ctx.state]).toEqual([true, true, "running"]);
    for (const reason of ["hidden", "dialog", "ad"]) {
      told.length = 0;
      hud.platformPause.mockClear();
      emit("pause", { reason });
      emit("pause", { reason });
      expect(told).toEqual(["stop"]);
      await settle();
      expect([moves(s), volume(), ctx.state, s.time.paused, s.tweens.paused, kb.enabled]).toEqual([false, 0, "suspended", true, true, false]);
      expect(hud.platformPause).toHaveBeenCalledOnce();
      emit("resume");
      emit("resume");
      await settle();
      expect([moves(s), volume() > 0, ctx.state, s.time.paused, s.tweens.paused, kb.enabled, told]).toEqual([true, true, "running", false, false, true, ["stop", "play"]]);
    }
    expect(kb.resetKeys).toHaveBeenCalled();
  });

  it("no time jump: one long frame after resume moves the battle 0.1 s at most", async () => {
    const { s } = await inBattle();
    emit("pause");
    emit("resume");
    const t = s.battle.time;
    s.update(0, 60_000);
    expect(s.battle.time - t).toBeLessThan(0.15);
  });

  it("quick pause, resume, pause: the last one wins", async () => {
    await inBattle();
    emit("pause");
    emit("resume");
    emit("pause");
    expect(volume()).toBe(0);
    await settle();
    expect(ctx.state).toBe("suspended");
    emit("resume");
    emit("pause");
    emit("resume");
    await settle();
    expect([ctx.state, volume() > 0]).toEqual(["running", true]);
  });

  it("the player's own pause holds after resume", async () => {
    const { s } = await inBattle();
    s.userPaused = true;
    moves(s);
    told.length = 0;
    emit("pause");
    emit("resume");
    expect([moves(s), told]).toEqual([false, []]);
  });

  it("a pause while the game loads holds, with no sound and no gameplay", async () => {
    const { s } = await inBattle({ init: () => emit("pause") });
    expect([moves(s), volume(), ctx.state, told.includes("play")]).toEqual([false, 0, "suspended", false]);
    emit("resume");
    await settle();
    expect([moves(s), ctx.state, told.includes("play")]).toEqual([true, "running", true]);
  });

  it("a hidden tab and DareHop's pause: both must end", async () => {
    const { s } = await inBattle();
    hidden = true;
    visibility();
    emit("pause");
    emit("resume");
    expect(moves(s)).toBe(false);
    emit("pause");
    hidden = false;
    visibility();
    expect(moves(s)).toBe(false);
    emit("resume");
    expect(moves(s)).toBe(true);
  });
});

describe("mute", () => {
  it("silences at once and starts no sounds; unmuting respects the game's own switch", async () => {
    const { sfx, toggleMute } = await inBattle();
    for (const muted of [true, false, true]) emit("settings", { muted });
    expect(volume()).toBe(0);
    sfx.play("click");
    expect(ctx.started).toBe(0);
    toggleMute();
    emit("settings", { muted: false });
    expect(volume()).toBe(0);
    toggleMute();
    expect(volume()).toBeGreaterThan(0);
  });

  it("muted from the start: silent before the first sound", async () => {
    const { sfx } = await inBattle({ muted: true });
    sfx.play("click");
    expect([volume(), ctx.started]).toEqual([0, 0]);
  });

  it("muted during a pause: still silent after resume; unmuted during one: sound only after it", async () => {
    await inBattle();
    emit("pause");
    emit("settings", { muted: true });
    emit("resume");
    expect(volume()).toBe(0);
    emit("pause");
    emit("settings", { muted: false });
    expect(volume()).toBe(0);
    emit("resume");
    expect(volume()).toBeGreaterThan(0);
  });
});

it("opening level 1 and leaving without playing writes no save", async () => {
  const { s, saves, leave } = await inBattle();
  expect(s.levelN).toBe(1);
  leave();
  await settle();
  expect(saves).toEqual([]);
  expect(told[told.length - 1]).toBe("stop");
});

describe("play time (gameplayStart/Stop; no rounds or scores)", () => {
  it("starts after the opening card, stops for the pause, the cards and game over; never game.start/end", async () => {
    const { s, leave } = await inBattle({ noPick: true });
    s.update(0, 16);
    expect(told).toEqual([]);                                  // the opening card is up: no play time yet
    s.battle.choose(0);
    s.update(0, 16);
    s.update(0, 16);
    expect(told).toEqual(["play"]);                            // sent once
    s.userPaused = true; s.update(0, 16);                      // the game's own pause
    s.userPaused = false; s.update(0, 16);
    emit("pause"); s.update(0, 16);                            // DareHop's pause
    emit("resume"); s.update(0, 16);
    expect(told).toEqual(["play", "stop", "play", "stop", "play"]);
    s.battle.state = "lost"; s.update(0, 16);                  // game over
    expect(told[told.length - 1]).toBe("stop");
    leave();
    await settle();
    expect(told.filter((t) => !/^(play|stop)$/.test(t))).toEqual([]);
  });

  it("a won level stops play time too", async () => {
    const { s } = await inBattle();
    expect(told).toEqual(["play"]);
    s.battle.state = "won"; s.update(0, 16);
    expect(told).toEqual(["play", "stop"]);
  });
});
