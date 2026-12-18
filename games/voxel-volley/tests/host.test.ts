// DareHop's pause, resume and mute: the battle, the sound and what DareHop is told.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/app";
import { Battle } from "../src/core/battle";
import { defaultSave } from "../src/core/economy";
import { MISSIONS } from "../src/core/missions";
import { Platform } from "../src/platform/darehop";
import { Sfx } from "../src/platform/sfx";

/** An audio context whose `state` changes a moment after suspend() and resume(), one after the other, as in browsers. */
class SlowContext {
  state = "running";
  sampleRate = 100;
  currentTime = 0;
  destination = {};
  master = { gain: { value: 1 }, connect() {} };
  started = 0;
  private queue: Promise<void> = Promise.resolve();
  createGain() {
    return this.master;
  }
  createBuffer() {
    return { getChannelData: () => new Float32Array(100) };
  }
  createOscillator() {
    this.started++;
    throw new Error("a sound started");
  }
  private to(state: string) {
    return (this.queue = this.queue.then(() => new Promise<void>((r) => setTimeout(() => ((this.state = state), r()), 2))));
  }
  suspend() {
    return this.to("suspended");
  }
  resume() {
    return this.to("running");
  }
}

let ctx: SlowContext;
let hidden: boolean;
let visibility: () => void;
const listeners: Record<string, (d: unknown) => void> = {};
const emit = (name: string, d: unknown = {}) => listeners[name]?.(d);
const told: string[] = [];
const settle = () => new Promise((r) => setTimeout(r, 40));

function dareHop(o: { muted?: boolean; init?: () => void } = {}) {
  return {
    mode: "host",
    init: async () => (o.init?.(), { environment: "portal", settings: { muted: !!o.muted }, player: { status: "guest" }, capabilities: [] }),
    on: (name: string, f: (d: unknown) => void) => (listeners[name] = f),
    game: {
      gameplayStart: () => told.push("start"),
      gameplayStop: () => told.push("stop"),
      // Removed from DareHop: the game must never call them.
      start: () => told.push("game.start"),
      end: () => told.push("game.end"),
    },
    sessionStart: () => told.push("sessionStart"),
    sessionEnd: () => told.push("sessionEnd"),
  };
}

beforeEach(() => {
  hidden = false;
  told.length = 0;
  for (const k of Object.keys(listeners)) delete listeners[k];
});
afterEach(() => vi.unstubAllGlobals());

/** The real App in a battle, with the screen, the view and the 3D engine left out. */
async function inBattle(o: Parameters<typeof dareHop>[0] = {}) {
  vi.stubGlobal("window", { DareHop: dareHop(o), AudioContext: class extends SlowContext { constructor() { super(); ctx = this; } } });
  vi.stubGlobal("document", { get hidden() { return hidden; }, addEventListener: (_: string, f: () => void) => (visibility = f) });
  const platform = new Platform("voxel-volley");
  await platform.init();
  const engine = { running: true, pause() { this.running = false; }, resume() { this.running = true; } };
  const battle = new Battle(MISSIONS[0], { seed: 1, upgrades: { armor: 0, damage: 0, fuel: 0 }, unlockedShells: ["shell"] });
  const app = Object.create(App.prototype);
  const sfx = new Sfx();
  const data = defaultSave();
  Object.assign(app, {
    platform, engine, battle, sfx, screen: "battle", userPaused: false, hostPaused: false, adBusy: false, hold: null, drag: null, keys: new Set<string>(),
    save: { data }, sw: { speed: 1, autoplay: false }, hud: {}, popupLayer: {}, layer: {}, view: { update() {}, handle() {} }, onEvent() {},
  });
  // As in the constructor and main.ts.
  sfx.setMuted(app.isMuted());
  platform.onPause(() => app.onHostPause());
  platform.onResume(() => app.onHostResume());
  platform.onMute(() => sfx.setMuted(app.isMuted()));
  if (platform.paused) app.onHostPause();
  sfx.unlock();
  app.tick(0.016);
  await settle();
  return { app, battle, engine, sfx, data, platform };
}
const volume = () => ctx.master.gain.value;
/** Whether a frame moves the battle. */
function moves(app: { tick(dt: number): void }, battle: Battle) {
  const spy = vi.spyOn(battle, "update");
  app.tick(0.016);
  const n = spy.mock.calls.length;
  spy.mockRestore();
  return n === 1;
}

describe("pause and resume", () => {
  it("stop and restart the battle, the loop, the sound and gameplay, for every reason", async () => {
    const { app, battle, engine } = await inBattle();
    expect([moves(app, battle), volume() > 0, ctx.state]).toEqual([true, true, "running"]);
    for (const reason of ["hidden", "dialog", "ad"]) {
      told.length = 0;
      emit("pause", { reason });
      emit("pause", { reason });
      await settle();
      expect([engine.running, moves(app, battle), volume(), ctx.state, told]).toEqual([false, false, 0, "suspended", ["stop"]]);
      emit("resume");
      emit("resume");
      await settle();
      expect([engine.running, moves(app, battle), volume() > 0, ctx.state, told]).toEqual([true, true, true, "running", ["stop", "start"]]);
    }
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

  it("a held key or drive button lets go, and no shot is fired while paused", async () => {
    const { app, battle } = await inBattle();
    battle.driveDir = 1;
    app.keys.add("KeyW");
    const fire = vi.spyOn(battle, "fire");
    emit("pause");
    app.fire();
    app.useHint();
    expect([battle.driveDir, app.keys.size, fire.mock.calls.length]).toEqual([0, 0, 0]);
  });

  it("the Pause menu and a popup over the battle still hold it after resume", async () => {
    const { app, battle } = await inBattle();
    for (const open of [{ userPaused: true }, { hold: { isConnected: true } }]) {
      Object.assign(app, open);
      app.tick(0.016);
      told.length = 0;
      emit("pause");
      emit("resume");
      expect([moves(app, battle), told]).toEqual([false, []]);
      Object.assign(app, { userPaused: false, hold: null });
      expect([moves(app, battle), told]).toEqual([true, ["start"]]);
    }
  });

  it("a pause while the game loads holds, with no sound and no gameplay", async () => {
    const { app, battle, engine } = await inBattle({ init: () => emit("pause") });
    expect([engine.running, moves(app, battle), volume(), ctx.state, told]).toEqual([false, false, 0, "suspended", []]);
    emit("resume");
    await settle();
    expect([engine.running, moves(app, battle), ctx.state, told]).toEqual([true, true, "running", ["start"]]);
  });

  it("a hidden tab and DareHop's pause: both must end", async () => {
    const { engine } = await inBattle();
    hidden = true;
    visibility();
    emit("pause");
    emit("resume");
    expect(engine.running).toBe(false);
    emit("pause");
    hidden = false;
    visibility();
    expect(engine.running).toBe(false);
    emit("resume");
    expect(engine.running).toBe(true);
  });
});

describe("mute", () => {
  it("silences at once and starts no sounds; unmuting respects the game's own switch", async () => {
    const { app, sfx, data } = await inBattle();
    for (const muted of [true, false, true]) emit("settings", { muted });
    expect(volume()).toBe(0);
    sfx.click();
    expect(ctx.started).toBe(0);
    data.sound = false;
    emit("settings", { muted: false });
    expect(volume()).toBe(0);
    data.sound = true;
    sfx.setMuted(app.isMuted());
    expect(volume()).toBeGreaterThan(0);
  });

  it("muted from the start: silent before the first sound", async () => {
    const { sfx } = await inBattle({ muted: true });
    sfx.click();
    expect([volume(), ctx.started]).toEqual([0, 0]);
  });

  it("muted during a pause: still silent after resume, unmuted during one: sound only after it", async () => {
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

describe("play time (gameplayStart/Stop; no rounds or scores)", () => {
  it("starts in battle, stops for the Pause menu, DareHop's pause and the result; never game.start/end", async () => {
    const { app, battle } = await inBattle();
    expect(told).toEqual(["start"]);                          // the battle runs
    app.tick(0.016);
    expect(told).toEqual(["start"]);                          // sent once
    app.userPaused = true; app.tick(0.016);                   // the game's own Pause menu
    app.userPaused = false; app.tick(0.016);
    emit("pause"); emit("resume");                            // DareHop's pause
    expect(told).toEqual(["start", "stop", "start", "stop", "start"]);
    battle.result = { won: false, stars: 0, hpPct: 0 };       // game over
    app.tick(0.016);
    expect(told).toEqual(["start", "stop", "start", "stop", "start", "stop"]);
    expect(told.filter((t) => !/^(start|stop)$/.test(t))).toEqual([]);
  });
  it("the Platform has no rounds any more", () => {
    const p = new Platform("voxel-volley") as unknown as Record<string, unknown>;
    expect([p.roundStart, p.roundEnd]).toEqual([undefined, undefined]);
  });
});
