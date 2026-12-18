/** DareHop's pause and mute: the real platform, sound and level scene; drawing, WebAudio and the SDK are fakes. */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ default: { Scene: class {}, GameObjects: { Container: class {}, Image: class {} } } }));
const buttons: Record<string, () => void> = {};
vi.mock("../src/game/ui", () => ({
  Button: class { constructor(_s: unknown, _x: number, _y: number, _w: number, _h: number, label: string, f: () => void) { buttons[label] = f; } },
  text: () => ({}), fitText: () => undefined, panel: () => ({}),
}));
vi.mock("../src/game/popup", () => ({
  popupUnit: () => 10,
  openPopup: () => ({ root: { destroy() {} }, body: { add() {} }, pw: 1, ph: 1, close() {} }),
  openCoinsPopup: (_s: unknown, _c: unknown, o: { onClose: () => void }) => { const p = { root: { destroy() {} }, close: () => o.onClose() }; buttons.closeCoins = p.close; return p; },
}));

/** An audio context whose `state` changes a moment after suspend() and resume(), one after the other, as in browsers. */
class SlowContext {
  static last: SlowContext;
  state = "running"; currentTime = 0; destination = {}; notes = 0;
  private queue: Promise<void> = Promise.resolve();
  constructor() { SlowContext.last = this; }
  private node(): any {
    const p = { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
    return { gain: p, frequency: p, connect: (n: unknown) => n, start: () => { this.notes++; }, stop() {} };
  }
  createGain() { return this.node(); }
  createOscillator() { return this.node(); }
  private to(state: string) { return (this.queue = this.queue.then(() => new Promise<void>((r) => setTimeout(() => { this.state = state; r(); }, 3)))); }
  suspend() { return this.to("suspended"); }
  resume() { return this.to("running"); }
}
const settle = () => new Promise((r) => setTimeout(r, 40));

let on: Record<string, (d?: unknown) => void>;
let sent: string[];
let sfx: (typeof import("../src/game/audio"))["sfx"];
let ads: (typeof import("../src/game/ads"))["ads"];
let scene: any;
/** Calls to the removed round API (sdk.js keeps stubs): must stay empty. */
let removed: string[];

async function start(o: { muted?: boolean; early?: () => void; fresh?: boolean } = {}) {
  vi.resetModules();
  on = {};
  sent = [];
  removed = [];
  const sdk = {
    mode: "host", on: (n: string, f: (d?: unknown) => void) => { on[n] = f; },
    init: async () => { o.early?.(); return { environment: "portal", capabilities: [], player: { status: "guest" }, settings: { muted: !!o.muted } }; },
    game: {
      loading() {}, gameplayStart: () => sent.push("start"), gameplayStop: () => sent.push("stop"),
      start: () => removed.push("game.start"), end: () => removed.push("game.end"),
    },
    sessionStart: () => removed.push("sessionStart"), sessionEnd: () => removed.push("sessionEnd"),
  };
  vi.stubGlobal("window", { DareHop: sdk, AudioContext: SlowContext });
  const { platform } = await import("../src/platform/platform");
  const { wireHost } = await import("../src/game/host");
  const { PlayScene } = await import("../src/game/play");
  ({ sfx } = await import("../src/game/audio"));
  ({ ads } = await import("../src/game/ads"));
  await platform.init();
  scene = Object.create(PlayScene.prototype);
  Object.assign(scene, {
    run: { state: "play" }, roundOpen: true, started: !o.fresh, ended: false, popup: null, popupKind: null, dots: [], ghost: { setVisible() {} },
    tweens: { pauseAll: vi.fn(), resumeAll: vi.fn() }, time: { paused: false },
  });
  wireHost(() => [scene]);
  scene.signalPlay();
  return platform;
}
beforeEach(() => { for (const k of Object.keys(buttons)) delete buttons[k]; });

describe("pause", () => {
  it("stops the level and the sound; Resume in the game goes on after DareHop's resume", async () => {
    await start();
    sfx.unlock();
    on.pause({ reason: "dialog" });
    on.pause({ reason: "hidden" });
    expect([scene.popupKind, scene.time.paused, scene.canAim()]).toEqual(["pause", true, false]);
    buttons.Resume(); // DareHop still covers the game
    expect(scene.time.paused).toBe(true);
    sfx.play("pop");
    await settle();
    expect([SlowContext.last.notes, SlowContext.last.state]).toEqual([0, "suspended"]);
    on.resume();
    on.resume();
    await settle();
    expect([scene.popupKind, SlowContext.last.state]).toEqual(["pause", "running"]);
    buttons.Resume();
    expect([scene.popup, scene.time.paused]).toEqual([null, false]);
    expect(sent).toEqual(["start", "stop", "start"]);
  });

  it("a popup that is open stays, and around an ad or the login no pause popup opens", async () => {
    await start();
    scene.openCoins();
    expect(sent).toEqual(["start", "stop"]);
    on.pause({ reason: "dialog" });
    expect(scene.time.paused).toBe(true);
    on.resume();
    expect([scene.popupKind, scene.time.paused]).toEqual(["coins", false]);
    buttons.closeCoins();
    expect(sent).toEqual(["start", "stop", "start"]);
    ads.busy = true;
    on.pause({ reason: "ad" });
    expect([scene.popup, scene.time.paused]).toEqual([null, true]);
    on.resume();
    expect(scene.time.paused).toBe(false);
  });

  it("a pause while the game loads holds", async () => {
    const platform = await start({ early: () => on.pause({ reason: "dialog" }) });
    expect([platform.paused, sfx.state().paused]).toEqual([true, true]);
    expect(sent).toEqual([]);
  });
});

describe("play time", () => {
  it("starts on the first input, stops at pause and level end, never uses rounds or scores", async () => {
    await start({ fresh: true });
    expect(sent).toEqual([]); // the level is open, but nobody has played yet
    scene.firstInput();
    scene.firstInput();
    scene.signalPlay();
    expect(sent).toEqual(["start"]);
    scene.openPause();
    buttons.Resume();
    expect(sent).toEqual(["start", "stop", "start"]);
    on.pause({ reason: "hidden" }); // DareHop's pause stops it too
    on.resume();
    buttons.Resume();
    expect(sent).toEqual(["start", "stop", "start", "stop", "start"]);
    scene.endRound(); // win, Try again, Skip, Levels
    scene.endRound();
    scene.signalPlay(); // nothing after the try is over
    expect(sent).toEqual(["start", "stop", "start", "stop", "start", "stop"]);
    expect(removed).toEqual([]);
  });
});

describe("mute", () => {
  it("from the start, and with the game's own switch", async () => {
    await start({ muted: true });
    sfx.unlock();
    sfx.play("pop");
    expect([SlowContext.last.notes, sfx.state().gain]).toEqual([0, 0]);
    sfx.enabled = false;
    on.settings({ muted: false });
    sfx.play("pop");
    expect([SlowContext.last.notes, sfx.state().gain]).toEqual([0, 0]);
    sfx.enabled = true;
    sfx.apply();
    sfx.play("pop");
    expect([SlowContext.last.notes, sfx.state().gain]).toEqual([1, 0.5]);
  });

  it("the last of quick changes wins, and a mute during a pause holds after the resume", async () => {
    await start();
    sfx.unlock();
    await settle();
    for (const muted of [true, false, true]) on.settings({ muted });
    expect(sfx.state().gain).toBe(0);
    await settle();
    expect(SlowContext.last.state).toBe("suspended");
    for (const muted of [false, true, false]) on.settings({ muted });
    await settle();
    expect([SlowContext.last.state, sfx.state().gain]).toEqual(["running", 0.5]);
    on.pause();
    on.settings({ muted: true });
    on.resume();
    await settle();
    expect([SlowContext.last.state, sfx.state().gain]).toEqual(["suspended", 0]);
  });
});
