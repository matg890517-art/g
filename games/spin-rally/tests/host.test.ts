// DareHop's pause and mute: the real platform, sound and game loop; drawing, WebAudio and the SDK are fakes.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { classicCpu } from '../src/core/cpu';
import { Match } from '../src/core/match';
import { newSave } from '../src/core/save';
import { Game } from '../src/game';
import { Platform } from '../src/platform/platform';
import { Sound } from '../src/render/sound';

/** An audio context whose `state` changes a moment after suspend() and resume(), one after the other, as in browsers. */
class SlowContext {
  static last: SlowContext;
  state = 'running'; currentTime = 0; sampleRate = 100; destination = {}; notes = 0;
  private queue: Promise<void> = Promise.resolve();
  constructor() { SlowContext.last = this; }
  private node(): any {
    const p = { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
    return { gain: p, frequency: p, Q: p, connect: (n: unknown) => n, start: () => { this.notes++; }, stop() {} };
  }
  createGain() { return this.node(); }
  createOscillator() { return this.node(); }
  createBufferSource() { return this.node(); }
  createBiquadFilter() { return this.node(); }
  createBuffer(_c: number, n: number) { return { getChannelData: () => new Float32Array(n) }; }
  private to(state: string) { return (this.queue = this.queue.then(() => new Promise<void>((r) => setTimeout(() => { this.state = state; r(); }, 3)))); }
  suspend() { return this.to('suspended'); }
  resume() { return this.to('running'); }
}
const settle = () => new Promise((r) => setTimeout(r, 40));

async function start(o: { muted?: boolean; early?: () => void } = {}) {
  const on: Record<string, (d?: unknown) => void> = {};
  const sent: string[] = [];
  const removed: string[] = []; // the removed round API (sdk.js keeps stubs): must never be called
  vi.stubGlobal('document', { hidden: false });
  vi.stubGlobal('window', {
    AudioContext: SlowContext,
    DareHop: {
      mode: 'host', on: (n: string, f: (d?: unknown) => void) => { on[n] = f; },
      init: async () => { if (o.early) on.pause(); return { environment: 'portal', capabilities: [], player: { status: 'guest' }, settings: { muted: !!o.muted } }; },
      game: {
        gameplayStart: () => sent.push('start'), gameplayStop: () => sent.push('stop'),
        start: () => removed.push('game.start'), end: () => removed.push('game.end'),
      },
      sessionStart: () => removed.push('sessionStart'), sessionEnd: () => removed.push('sessionEnd'),
    },
  });
  const platform = new Platform();
  await platform.init();
  const sound = new Sound();
  sound.setMuted(platform.muted);
  const g = Object.create(Game.prototype);
  let frame: ((t: number) => void) | null = null;
  Object.assign(g, {
    platform, sound, save: newSave(), mode: { kind: 'classic' }, match: new Match({ kind: 'classic', points: 7, bestOf: 1 }, classicCpu('easy'), 1),
    speed: 1, acc: 0, last: 0, overTimer: -1, screen: '', hostPaused: false, loopOn: false, stepping: false, autoplay: false, pointer: null,
    stage: { renderer: { setAnimationLoop: (f: typeof frame) => { frame = f; } }, sync() {}, render() {} },
    hintEl: { style: {} }, hudEl: { style: {} }, renderHud() {}, toast() {},
    popup() { this.screen = 'popup'; }, closePopup() { this.screen = ''; },
  });
  g.bindPlatform();
  g.setLoop(true);
  if (platform.paused) g.hostPause();
  return { on, sent, removed, g, platform, sound, running: () => !!frame, frame: (t: number) => frame?.(t) };
}
afterEach(() => vi.unstubAllGlobals());

describe('pause', () => {
  it('stops the game and the sound; after the resume the player goes on, without a time jump', async () => {
    const s = await start();
    s.sound.unlock();
    s.g.play();
    s.on.pause({ reason: 'dialog' });
    s.on.pause({ reason: 'hidden' });
    expect([s.running(), s.g.stepping, s.g.screen]).toEqual([false, false, 'popup']);
    s.sound.coin();
    await settle();
    expect([SlowContext.last.notes, SlowContext.last.state, s.sound.state().gain]).toEqual([0, 'suspended', 0]);
    s.g.play(); // DareHop still holds the game
    expect([s.running(), s.g.stepping]).toEqual([false, false]);
    const time = s.g.match.time;
    s.on.resume();
    s.on.resume();
    s.frame(performance.now());
    expect([s.running(), s.g.stepping, s.g.match.time]).toEqual([true, false, time]);
    s.g.play();
    s.frame(performance.now() + 16);
    expect(s.g.match.time - time).toBeLessThan(0.1);
    await settle();
    expect(SlowContext.last.state).toBe('running');
    expect(s.sent).toEqual(['start', 'stop', 'start']);
  });

  it('a pause while the game loads holds, and a resume without a pause does nothing', async () => {
    const s = await start({ early: () => undefined });
    expect([s.running(), s.sound.state().paused]).toEqual([false, true]);
    s.g.play();
    expect(s.sent).toEqual([]);
    const free = await start();
    free.g.play();
    free.on.resume();
    expect([free.running(), free.g.stepping]).toEqual([true, true]);
  });

  it('a hidden tab and DareHop can both hold the game', async () => {
    const s = await start();
    s.g.play();
    s.on.pause();
    (document as { hidden: boolean }).hidden = true;
    s.g.hostPause();
    s.on.resume();
    expect(s.running()).toBe(false);
    (document as { hidden: boolean }).hidden = false;
    s.g.hostResume();
    expect(s.running()).toBe(true);
  });

  it('play time: start on play, stop at pause and match end, again after Resume; never rounds or scores', async () => {
    const s = await start();
    s.g.stage.burstConfetti = () => undefined;
    s.g.play();
    s.g.play();
    expect(s.sent).toEqual(['start']);
    s.g.pause(); // the game's own pause
    s.g.play(); // Resume
    s.on.pause({ reason: 'ad' }); // DareHop's pause
    s.on.resume();
    s.g.play();
    expect(s.sent).toEqual(['start', 'stop', 'start', 'stop', 'start']);
    s.g.onEvent({ t: 'over', won: true }); // match over
    expect(s.sent).toEqual(['start', 'stop', 'start', 'stop', 'start', 'stop']);
    expect(s.removed).toEqual([]);
  });

  it('the reload question stops the match under it', async () => {
    const s = await start();
    s.g.play();
    s.on.player({ reloadRecommended: true });
    expect([s.g.stepping, s.g.screen, s.sent]).toEqual([false, 'popup', ['start', 'stop']]);
  });
});

describe('mute', () => {
  it('from the start, and with the game’s own switch', async () => {
    const s = await start({ muted: true });
    s.sound.unlock();
    s.sound.hit(1);
    expect([SlowContext.last.notes, s.sound.state().gain]).toEqual([0, 0]);
    s.g.save.muted = true;
    s.on.settings({ muted: false });
    expect(s.sound.state().gain).toBe(0);
    s.g.save.muted = false;
    s.on.settings({ muted: false });
    s.sound.button();
    expect([SlowContext.last.notes, s.sound.state().gain]).toEqual([1, 0.8]);
  });

  it('the last of quick changes wins, and a mute during a pause holds after the resume', async () => {
    const s = await start();
    s.sound.unlock();
    await settle();
    for (const muted of [true, false, true]) s.on.settings({ muted });
    expect(s.sound.state().gain).toBe(0);
    await settle();
    expect(SlowContext.last.state).toBe('suspended');
    for (const muted of [false, true, false]) s.on.settings({ muted });
    await settle();
    expect([SlowContext.last.state, s.sound.state().gain]).toEqual(['running', 0.8]);
    s.on.pause();
    s.on.settings({ muted: true });
    s.on.resume();
    await settle();
    expect([SlowContext.last.state, s.sound.state().gain]).toEqual(['suspended', 0]);
  });
});
