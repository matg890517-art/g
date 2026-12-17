/*
 * Mute and pause (audio.ts): the sound follows DareHop's last word, also when the browser's audio state lags behind.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

/** An audio context whose `state` changes a moment after suspend() and resume(), one after the other, as in browsers. */
class SlowContext {
  state = "running";
  sampleRate = 8000;
  destination = {};
  gain = { gain: { value: 1 }, connect() {} };
  private queue: Promise<void> = Promise.resolve();
  createGain() { return this.gain; }
  createBuffer() { return { getChannelData: () => new Float32Array(2000) }; }
  private to(state: string) { return (this.queue = this.queue.then(() => new Promise((r) => setTimeout(() => { this.state = state; r(); }, 5)))); }
  suspend() { return this.to("suspended"); }
  resume() { return this.to("running"); }
}

let ctx: SlowContext;
beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("window", { AudioContext: class extends SlowContext { constructor() { super(); ctx = this; } } });
});
afterEach(() => vi.unstubAllGlobals());
const settle = () => new Promise((r) => setTimeout(r, 60));

it("follows the last of quick mutes, unmutes, pauses and resumes", async () => {
  const { sound } = await import("../src/audio");
  sound.unlock();
  await settle();
  for (const m of [true, false, true]) sound.setHostMuted(m);
  expect(ctx.gain.gain.value).toBe(0);
  await settle();
  expect(ctx.state).toBe("suspended");
  sound.setHostMuted(false);
  sound.setPaused(true);
  sound.setPaused(false);
  await settle();
  expect(ctx.state).toBe("running");
  expect(ctx.gain.gain.value).toBeGreaterThan(0);
});

it("stays silent after a resume while muted by DareHop or by the player", async () => {
  const { sound } = await import("../src/audio");
  sound.setHostMuted(true); // before the first sound
  sound.unlock();
  await settle();
  expect(ctx.state).toBe("suspended");
  sound.setPaused(true);
  sound.setPaused(false);
  await settle();
  expect(ctx.state).toBe("suspended");
  sound.setUserMuted(true);
  sound.setHostMuted(false);
  await settle();
  expect(ctx.state).toBe("suspended");
  sound.setUserMuted(false);
  await settle();
  expect(ctx.state).toBe("running");
});
