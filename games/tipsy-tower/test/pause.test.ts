/*
 * pause.test.ts — DareHop's pause, resume and mute, from the events to the sound (sfx.ts), the frame loop
 * (three-bridge.ts) and the player's moves (game.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalSdk, memoryStore } from "../src/darehop/local-sdk";
import { Platform } from "../src/darehop/platform";
import { Sfx } from "../src/darehop/sfx";
import { FrameLoop } from "../src/darehop/three-bridge";
import { Game } from "../src/game";

const settle = () => new Promise((r) => setTimeout(r, 150));

/** An audio context whose `state` changes a moment after suspend() and resume(), in order, as in browsers. */
class SlowContext {
  state = "running"; currentTime = 0; destination = {}; tones = 0;
  gain = { value: 1 };
  private queue: Promise<void> = Promise.resolve();
  createGain() { const g = { gain: this.gains++ ? { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} } : this.gain, connect: () => g }; return g; }
  private gains = 0;
  createOscillator() { return { frequency: { setValueAtTime() {} }, connect: (g: unknown) => g, start: () => { this.tones++; }, stop() {} }; }
  private to(state: string) { return (this.queue = this.queue.then(() => new Promise((r) => setTimeout(() => { this.state = state; r(); }, 5)))); }
  suspend() { return this.to("suspended"); }
  resume() { return this.to("running"); }
}

let ctx: SlowContext, frames: ((t: number) => void)[], onWindow: Record<string, (() => void)[]>;
beforeEach(() => {
  frames = []; onWindow = {};
  vi.stubGlobal("window", {
    AudioContext: class extends SlowContext { constructor() { super(); ctx = this; } },
    addEventListener: (n: string, f: () => void) => (onWindow[n] ??= []).push(f),
  });
  vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => frames.push(f));
});
afterEach(() => vi.unstubAllGlobals());
const tap = () => onWindow.pointerdown.forEach((f) => f());

async function make(muted = false) {
  const sdk = new LocalSdk("t", memoryStore());
  if (muted) sdk.emit("settings", { muted });
  const platform = await Platform.create({ gameId: "t", sdk, watchVisibility: false });
  return { sdk, platform, sfx: new Sfx(platform) };
}

describe("sound", () => {
  it("starts silent when DareHop is muted; unmuting brings it back, but not past the game's own switch", async () => {
    const { sdk, platform, sfx } = await make(true);
    tap(); await settle();
    expect(ctx.gain.value).toBe(0);
    sfx.play({ f: 440 }); expect(ctx.tones).toBe(0);
    platform.setSoundOn(false); sdk.emit("settings", { muted: false });
    expect(ctx.gain.value).toBe(0);
    platform.setSoundOn(true);
    expect(sfx.audio).toEqual({ context: "running", volume: 1 });
    sfx.play({ f: 440 }); expect(ctx.tones).toBe(1);
  });
  it("the last of quick mutes, pauses and resumes wins", async () => {
    const { sdk, sfx } = await make();
    tap(); await settle();
    for (const muted of [true, false, true]) sdk.emit("settings", { muted });
    expect(ctx.gain.value).toBe(0);
    sdk.emit("settings", { muted: false });
    for (const e of ["pause", "resume", "pause"]) sdk.emit(e);
    expect(ctx.gain.value).toBe(0);
    await settle(); expect(ctx.state).toBe("suspended");
    sdk.emit("resume"); sdk.emit("pause"); sdk.emit("resume");
    await settle(); expect(sfx.audio).toEqual({ context: "running", volume: 1 });
  });
  it("a tap during a pause starts no sound; mute during a pause holds after resume", async () => {
    const { sdk, sfx } = await make();
    sdk.emit("pause", { reason: "ad" }); sdk.emit("pause", { reason: "hidden" });
    tap(); await settle(); tap(); await settle();
    expect(sfx.audio).toEqual({ context: "suspended", volume: 0 });
    sdk.emit("settings", { muted: true }); sdk.emit("resume"); await settle();
    expect(sfx.audio.volume).toBe(0);
    sdk.emit("settings", { muted: false });
    expect(sfx.audio).toEqual({ context: "running", volume: 1 });
  });
  it("a phone refused the resume after an ad: the next tap starts the sound again", async () => {
    const { sfx } = await make();
    tap(); await settle();
    ctx.state = "interrupted";
    tap(); await settle();
    expect(sfx.audio.context).toBe("running");
  });
});

describe("play", () => {
  it("a pause that comes before init() has answered holds", async () => {
    const sdk = new LocalSdk("t", memoryStore()), init = sdk.init.bind(sdk);
    sdk.init = async () => { sdk.emit("pause", { reason: "hidden" }); return init(); };
    const p = await Platform.create({ gameId: "t", sdk, watchVisibility: false });
    expect(p.state).toMatchObject({ paused: true, silent: true });
    sdk.emit("resume"); expect(p.state.paused).toBe(false);
  });
  it("the frame loop stops in a pause and goes on without a jump; the game's own menu stays after resume", async () => {
    const { sdk, platform } = await make();
    const steps: number[] = [];
    const loop = new FrameLoop(platform, 1, (dt) => { if (!loop.gameplayFrozen) steps.push(dt); });
    const now = vi.spyOn(performance, "now");
    const run = (t: number) => { now.mockReturnValue(t); frames.splice(0).forEach((f) => f(t)); };
    now.mockReturnValue(0); loop.start(); run(16); run(32);
    expect(steps.length).toBe(2);
    sdk.emit("pause"); run(48); run(64);
    expect(frames.length).toBe(0);
    now.mockReturnValue(60_000); sdk.emit("resume"); run(60_016);
    expect(steps.length).toBe(3); expect(steps[2]).toBeLessThan(0.02);
    sdk.emit("resume"); expect(frames.length).toBe(1);        // a resume without a pause starts no second loop
    platform.setMenuPause(true); sdk.emit("pause"); sdk.emit("resume");
    expect(platform.state).toMatchObject({ paused: true, reasons: ["menu"] });
    expect(platform.hostPaused).toBe(false);
    run(60_032); expect(steps.length).toBe(3);
    now.mockRestore();
  });
  it("no move during a pause", async () => {
    const { sdk, platform } = await make();
    const game = Object.create(Game.prototype) as Game, doMove = vi.fn();
    Object.assign(game, { shell: { platform }, ui: { popupOpen: false }, screen: "game", won: false, busy: false, doMove });
    sdk.emit("pause"); game.input({ d: "R" }); expect(doMove).not.toHaveBeenCalled();
    sdk.emit("resume"); game.input({ d: "R" }); expect(doMove).toHaveBeenCalledOnce();
  });
  it("play time: gameplayStart at the first move, gameplayStop at pause, menu and level end; no rounds", async () => {
    const { sdk, platform } = await make();
    const log: string[] = [];
    const g = sdk.game as Record<string, unknown>;
    g.gameplayStart = () => log.push("start");
    g.gameplayStop = () => log.push("stop");
    for (const k of ["start", "end"]) g[k] = () => { throw new Error(`game.${k} called`); };
    for (const k of ["sessionStart", "sessionEnd"]) (sdk as unknown as Record<string, unknown>)[k] = () => { throw new Error(`${k} called`); };
    const game = Object.create(Game.prototype) as Game, doMove = vi.fn();
    const ui = { popupOpen: false, popup: (p: string | null) => { ui.popupOpen = !!p; }, win() {}, toast() {} };
    Object.assign(game, { shell: { platform, save: { update() {}, earn() {}, flush: async () => {}, data: { stars: {}, best: {}, fails: {} } }, switches: {} },
      ui, screen: "game", won: false, busy: false, doMove, test: null, level: { id: 1, best: 5 }, state: { moves: 5 }, sfx: { play() {} }, refreshHud() {} });
    expect(log).toEqual([]);                                   // the level is shown: no play time yet
    game.input({ d: "R" }); game.input({ d: "L" });
    expect(log).toEqual(["start"]);                            // the first move starts it, once
    sdk.emit("pause"); expect(log).toEqual(["start", "stop"]); // DareHop's pause
    sdk.emit("resume"); expect(log).toEqual(["start", "stop", "start"]);
    game.pause(true); expect(log[log.length - 1]).toBe("stop");         // the game's own pause menu
    sdk.emit("pause"); sdk.emit("resume");                     // DareHop's resume keeps the menu's stop
    expect(log).toEqual(["start", "stop", "start", "stop"]);
    game.pause(false); expect(log[log.length - 1]).toBe("start");
    game.onWin(); expect(log[log.length - 1]).toBe("stop");             // level end
    expect(log).toEqual(["start", "stop", "start", "stop", "start", "stop"]);
  });
});
