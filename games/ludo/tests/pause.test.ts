// DareHop's pause, resume and mute: from the SDK's events (a fake DareHop) to the sound, the scenes and the taps.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const popup = vi.hoisted(() => ({ open: false }));
vi.mock('phaser', () => ({ default: { Scene: class {}, GameObjects: { Container: class {} } } }));
vi.mock('../src/scenes/Overlay', () => ({ overlay: () => ({ isOpen: () => popup.open }) }));

const settle = () => new Promise((r) => setTimeout(r, 150));

class Param {
  value = 1;
  cancelScheduledValues() {}
  setValueAtTime(v: number) { this.value = v; }
  setTargetAtTime(v: number) { this.value = v; }
  exponentialRampToValueAtTime() {}
}
const node = () => {
  const n: any = { gain: new Param(), frequency: new Param(), Q: new Param(), start: vi.fn(), stop: vi.fn() };
  n.connect = (to: unknown) => to;
  return n;
};
/** An audio context whose `state` changes a moment after suspend() and resume(), in order, as in browsers. */
class SlowContext {
  state = 'running'; currentTime = 0; sampleRate = 100; destination = {};
  sources: any[] = [];
  private queue: Promise<void> = Promise.resolve();
  createGain = node; createOscillator = node; createBiquadFilter = node;
  createBuffer() { return { getChannelData: () => new Float32Array(1000) }; }
  createBufferSource() { const n = node(); this.sources.push(n); return n; }
  decodeAudioData(_d: unknown, ok: (b: object) => void) { ok({}); }
  private to(state: string) { return (this.queue = this.queue.then(() => new Promise((r) => setTimeout(() => { this.state = state; r(); }, 5)))); }
  suspend() { return this.to('suspended'); }
  resume() { return this.to('running'); }
}

let ctx: SlowContext;
let on: Record<string, (d: any) => void>;
const gameplay: string[] = [];
async function start(o: { muted?: boolean; during?: () => void } = {}) {
  const { audio } = await import('../src/audio');
  const { app } = await import('../src/app');
  const { platform } = await import('../src/platform/darehop');
  const main = await import('../src/main-hooks');
  (window as any).DareHop = {
    mode: 'host', on: (n: string, f: (d: any) => void) => { on[n] = f; return () => {}; },
    init: async () => { o.during?.(); return { environment: 'portal', capabilities: [], settings: { muted: !!o.muted } }; },
    // DareHop's old round calls are here only to catch them: they must never be used.
    game: {
      gameplayStart: () => gameplay.push('start'), gameplayStop: () => gameplay.push('stop'),
      start: () => gameplay.push('game.start'), end: () => gameplay.push('game.end'),
      sessionStart: () => gameplay.push('sessionStart'), sessionEnd: () => gameplay.push('sessionEnd'),
    },
  };
  await audio.init();
  await platform.init(main.hooks);
  return { audio, app, main, platform };
}
beforeEach(() => {
  vi.resetModules();
  on = {}; gameplay.length = 0; popup.open = false;
  vi.stubGlobal('window', { addEventListener() {}, AudioContext: class extends SlowContext { constructor() { super(); ctx = this; } } });
  vi.stubGlobal('OfflineAudioContext', class extends SlowContext { async startRendering() { return {}; } });
  vi.stubGlobal('fetch', async () => ({ arrayBuffer: async () => new ArrayBuffer(0) }));
});
afterEach(() => vi.unstubAllGlobals());

describe('sound', () => {
  it('muted from the start; unmuting respects the game\'s own switches', async () => {
    const { audio } = await start({ muted: true });
    expect(audio.status).toMatchObject({ sfx: 0, music: 0 });
    audio.play('dice'); expect(ctx.sources).toHaveLength(0);
    audio.setMusic(false);
    on.settings({ muted: false });
    expect(audio.status).toMatchObject({ sfx: 0.9, music: 0 });
    audio.play('dice'); expect(ctx.sources).toHaveLength(1);
  });
  it('the last of quick mutes, pauses and resumes wins', async () => {
    const { audio } = await start(); await settle();
    audio.music('game');
    for (const muted of [true, false, true]) on.settings({ muted });
    expect(audio.status).toMatchObject({ sfx: 0, music: 0 });
    on.settings({ muted: false });
    on.pause({}); on.resume({});
    await settle(); expect(audio.status).toMatchObject({ context: 'running', sfx: 0.9, track: 'game' });
    on.pause({}); on.resume({}); on.pause({});
    expect(audio.status).toMatchObject({ sfx: 0, music: 0 });
    await settle(); expect(audio.status.context).toBe('suspended');
  });
  it('nothing starts in a pause; mute in a pause holds after resume; music asked for in a pause starts after it', async () => {
    const { audio } = await start(); await settle();
    on.pause({}); on.pause({});
    audio.play('dice'); expect(ctx.sources).toHaveLength(0);
    await settle(); audio.music('game'); expect(audio.status.track).toBeNull();
    on.settings({ muted: true }); on.resume({}); await settle();
    expect(audio.status).toMatchObject({ context: 'running', sfx: 0, music: 0, track: 'game' });
    on.settings({ muted: false }); expect(audio.status.music).toBeGreaterThan(0);
  });
  it('a pause that comes while init() answers holds', async () => {
    const { audio, app } = await start({ during: () => on.pause({}) }); await settle();
    expect(app.platformPaused).toBe(true);
    expect(audio.status).toMatchObject({ context: 'suspended', sfx: 0, music: 0 });
  });
});

describe('play', () => {
  it('play time: start with the match, stop at a pause, start on Resume, stop at the end; no rounds or scores', async () => {
    const { app, main, platform } = await start();
    const openPause = vi.fn(() => { popup.open = true; app.gameplay(false); });
    main.setGame({ scene: { isActive: (k: string) => k === 'Game', isPaused: () => false, getScene: () => ({ openPause }) } } as any);
    app.gameplay(true); // Game scene: the match starts (or is continued)
    app.gameplay(true); // no repeated start
    on.pause({}); // DareHop pause: the Pause popup opens
    on.resume({}); expect(gameplay).toEqual(['start', 'stop']); // the popup stays open
    popup.open = false; app.gameplay(true); // Resume
    app.gameplay(false); // the game's own Pause popup
    app.gameplay(true); // Resume
    app.gameplay(false); // the match ends (Game.finish), then the Result screen
    expect(gameplay).toEqual(['start', 'stop', 'start', 'stop', 'start', 'stop']);
    expect('roundStart' in platform || 'roundEnd' in platform).toBe(false);
  });
  it('a match opens its Pause popup and stays paused after resume; "Who starts?" goes on by itself', async () => {
    const { app, main } = await start();
    const active = new Set(['Game']), paused = new Set<string>(), openPause = vi.fn(() => { popup.open = true; });
    main.setGame({ scene: {
      isActive: (k: string) => active.has(k), isPaused: (k: string) => paused.has(k), getScene: () => ({ openPause }),
      pause: (k: string) => { active.delete(k); paused.add(k); }, resume: (k: string) => { paused.delete(k); active.add(k); },
    } } as any);
    app.gameplay(true);
    on.pause({}); expect(openPause).toHaveBeenCalledOnce();
    app.gameplay(true); on.resume({});
    expect(popup.open).toBe(true); expect(gameplay).toEqual(['start', 'stop']);
    popup.open = false; app.gameplay(true); expect(gameplay).toEqual(['start', 'stop', 'start']);
    active.clear(); active.add('Decide');
    on.pause({}); on.pause({}); expect(paused.has('Decide')).toBe(true);
    on.resume({}); on.resume({}); expect(active.has('Decide')).toBe(true);
  });
  it('buttons, the dice and tokens take no taps while DareHop has the game paused', async () => {
    await start();
    const { pressable } = await import('../src/ui/widgets');
    const h: Record<string, () => void> = {}, click = vi.fn();
    const target: any = { setSize() {}, setInteractive() {}, getData: () => undefined, on: (n: string, f: () => void) => { h[n] = f; } };
    pressable({ tweens: { add() {} } } as any, target, 10, 10, click);
    on.pause({}); h.pointerdown(); h.pointerup();
    on.resume({}); h.pointerup(); expect(click).not.toHaveBeenCalled();
    h.pointerdown(); on.pause({}); h.pointerup(); expect(click).not.toHaveBeenCalled();
    on.resume({}); h.pointerdown(); h.pointerup(); expect(click).toHaveBeenCalledOnce();

    const { Game } = await import('../src/scenes/Game');
    const roll = vi.fn(), pick = vi.fn(), tv = {};
    const g: any = Object.assign(Object.create(Game.prototype), { s: { mode: 'local', current: 0, kinds: ['human'] }, rollWaiter: roll, pickWaiter: pick, picks: new Map([[tv, {}]]) });
    on.pause({}); g.tapRoll(); g.tapToken(tv);
    expect(roll).not.toHaveBeenCalled(); expect(pick).not.toHaveBeenCalled();
    on.resume({}); g.tapRoll(); g.tapToken(tv);
    expect(roll).toHaveBeenCalledOnce(); expect(pick).toHaveBeenCalledOnce();
  });
});
