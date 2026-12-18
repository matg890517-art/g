/** 1.4 DareHop's pause, resume and mute on the real platform, sound and flight (Play scene); only drawing is left out. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: { Scene: class {}, BlendModes: {} } }));

/** An audio context whose `state` changes a moment after suspend() and resume(), one after the other, as in browsers. */
class SlowContext {
  state = 'running';
  sampleRate = 100;
  currentTime = 1;
  destination = {};
  gains: { gain: { value: number }; connect(): void }[] = [];
  private queue: Promise<void> = Promise.resolve();
  createGain() { const g = { gain: { value: 1 }, connect() {} }; this.gains.push(g); return g; }
  createBuffer() { return { getChannelData: () => new Float32Array(100) }; }
  createOscillator() { started++; throw new Error('a sound started'); }
  private to(state: string) { return (this.queue = this.queue.then(() => new Promise<void>((r) => setTimeout(() => { this.state = state; r(); }, 2)))); }
  suspend() { return this.to('suspended'); }
  resume() { return this.to('running'); }
}

let ctx: SlowContext, started: number, hidden: boolean, visibility: () => void;
let listeners: Record<string, (d: unknown) => void>, told: string[];
const emit = (name: string, d: unknown = {}) => listeners[name]?.(d);
const settle = () => new Promise((r) => setTimeout(r, 120));

beforeEach(() => { started = 0; hidden = false; told = []; listeners = {}; });
afterEach(() => vi.unstubAllGlobals());

/** One scene's state, as Phaser's Systems keeps it. */
const fakeSys = () => {
  const s = { state: 'running', isActive: () => s.state === 'running', isPaused: () => s.state === 'paused', pause: () => void (s.state = 'paused'), resume: () => void (s.state = 'running') };
  return s;
};

async function flying(o: { muted?: boolean; init?: () => void } = {}) {
  vi.resetModules();
  vi.stubGlobal('location', { search: '', hostname: 'localhost' });
  vi.stubGlobal('document', { get hidden() { return hidden; }, addEventListener: (_: string, f: () => void) => (visibility = f) });
  vi.stubGlobal('window', {
    setInterval: () => 1,
    AudioContext: class extends SlowContext { constructor() { super(); ctx = this; } },
    DareHop: {
      mode: 'host',
      init: async () => { o.init?.(); return { environment: 'portal', settings: { muted: !!o.muted }, player: { status: 'guest' }, capabilities: [] }; },
      on: (name: string, f: (d: unknown) => void) => (listeners[name] = f),
      analytics: { event: async () => undefined },
      storage: { get: async () => ({ value: null, revision: 0 }), set: async () => ({ revision: 1 }) },
      game: {
        gameplayStart: () => told.push('play'), gameplayStop: () => told.push('stop'),
        // Removed from DareHop: the game must never call them.
        start: () => told.push('game.start'), end: () => told.push('game.end'),
      },
      sessionStart: () => told.push('sessionStart'), sessionEnd: () => told.push('sessionEnd'),
    },
  });
  const { platform } = await import('../src/platform');
  const { app } = await import('../src/app');
  const { audio } = await import('../src/audio');
  const { Store } = await import('../src/engine/store');
  const { Run } = await import('../src/engine/run');
  const { RunController } = await import('../src/engine/controller');
  const { PlayInput } = await import('../src/engine/input');
  const { GridWorld } = await import('../src/engine/world');
  const { LEVELS } = await import('../src/levels');
  const { freezeScenes, wireHost } = await import('../src/host');
  const { PlayScene } = await import('../src/scenes/Play');
  const sys = { menu: fakeSys(), play: fakeSys() };
  sys.menu.state = 'shut down';
  const game = { scene: { getScene: (k: 'menu' | 'play') => ({ sys: sys[k] }) } } as never;
  let scene: any = null;
  // As in main.ts.
  app.store = new Store(await platform.init());
  await app.store.load();
  app.applyAudio();
  wireHost(() => scene, () => freezeScenes(game));
  audio.unlock();
  const s: any = Object.create(PlayScene.prototype);
  const run = new Run('classic', new GridWorld(LEVELS[0]), 1), input2 = new PlayInput();
  run.autoLaunch = true;
  Object.assign(s, { run, input2, ctl: new RunController(run, input2), mode: 'classic', level: 1, popupStack: [], sys: sys.play, clock: 0, readyAt: 600, countT: -1, countN: 0, speed: 1, auto: false, shown: [] });
  for (const f of ['showCount', 'updateHint', 'placeShipSprite', 'updateTrail', 'updateCamera', 'updateHud', 'tickStatus']) s[f] = () => {};
  s.showPopup = (kind: string) => { s.shown.push(kind); s.popupStack.push({ kind }); };
  s.closeTop = () => { s.popupStack.pop(); };
  scene = s;
  if (audio.paused) s.ctl.platformPause(); // as create() does
  /** Frames as the game's loop gives them: a paused scene gets none. */
  const frames = (n: number, ms = 16) => { for (let i = 0; i < n; i++) { freezeScenes(game); if (sys.play.isActive()) s.update(0, ms); } };
  const key = (code: string, down = true) => s.onKey({ code, repeat: false, preventDefault() {} }, down);
  /** Whether a few frames move the ship. */
  const moves = () => { const x = run.ship.x; frames(3); return run.ship.x > x; };
  return { s, sys, run, app, audio, platform, frames, key, moves };
}
const volume = () => ctx.gains[0].gain.value;
/** Through the 3-2-1 count into the flight. */
const LAUNCH = 170;

describe('pause and resume', () => {
  it('stop the flight, the scenes, the sound and gameplay for every reason; the Pause window stays until Resume', async () => {
    const t = await flying();
    t.frames(LAUNCH);
    await settle();
    expect([t.moves(), volume() > 0, ctx.state, told]).toEqual([true, true, 'running', ['play']]);
    for (const reason of ['hidden', 'dialog', 'ad']) {
      told.length = 0;
      t.s.shown.length = 0;
      emit('pause', { reason });
      emit('pause', { reason });
      expect(told).toEqual(['stop']);
      await settle();
      expect([t.moves(), volume(), ctx.state, t.sys.play.state, t.s.shown]).toEqual([false, 0, 'suspended', 'paused', ['pause']]);
      t.key('Escape'); // keys do nothing meanwhile
      expect(t.s.popupStack).toHaveLength(1);
      emit('resume');
      emit('resume');
      await settle();
      expect([t.moves(), volume() > 0, ctx.state, t.sys.play.state, t.s.popupStack.length, told]).toEqual([false, true, 'running', 'running', 1, ['stop']]);
      t.s.doResume();
      t.frames(LAUNCH);
      expect([t.moves(), told]).toEqual([true, ['stop', 'play']]);
    }
  });

  it('the 3-2-1 count stands still and goes on where it was', async () => {
    const t = await flying();
    t.frames(60);
    const count = t.s.countT;
    expect(count).toBeGreaterThan(0);
    emit('pause');
    t.frames(500);
    emit('resume');
    expect([t.s.countT, t.run.waiting, t.s.shown]).toEqual([count, true, []]);
    t.frames(1, 60_000); // one long frame counts as 0.1 s at most
    expect(t.s.countT).toBeLessThan(count + 0.11);
    t.frames(LAUNCH);
    expect(t.moves()).toBe(true);
  });

  it("the player's own pause stays after DareHop's", async () => {
    const t = await flying();
    t.frames(LAUNCH);
    t.app.save.sound = false; // the key's own click
    t.app.applyAudio();
    t.key('Escape');
    emit('pause');
    emit('resume');
    expect([t.moves(), t.s.popupStack.length]).toEqual([false, 1]);
  });

  it('quick pause, resume, pause: the last one wins', async () => {
    await flying();
    emit('pause'); emit('resume'); emit('pause');
    expect(volume()).toBe(0);
    await settle();
    expect(ctx.state).toBe('suspended');
    emit('resume'); emit('pause'); emit('resume');
    await settle();
    expect([ctx.state, volume() > 0]).toEqual(['running', true]);
  });

  it('a pause while the game loads holds, with no sound', async () => {
    const t = await flying({ init: () => emit('pause') });
    t.frames(LAUNCH);
    await settle();
    expect([t.run.waiting, volume(), ctx.state, told]).toEqual([true, 0, 'suspended', []]);
    emit('resume');
    t.frames(LAUNCH);
    await settle();
    expect([t.moves(), ctx.state]).toEqual([true, 'running']);
  });

  it("a hidden tab and DareHop's pause: both must end", async () => {
    const t = await flying();
    hidden = true;
    visibility();
    emit('pause');
    emit('resume');
    expect(t.sys.play.state).toBe('paused');
    emit('pause');
    hidden = false;
    visibility();
    expect(t.sys.play.state).toBe('paused');
    emit('resume');
    expect(t.sys.play.state).toBe('running');
  });

  it("an ad's answer before its resume still finds the scene", async () => {
    const t = await flying();
    emit('pause', { reason: 'ad' });
    expect(t.s.here).toBe(true);
    t.sys.play.state = 'shut down';
    expect(t.s.here).toBe(false);
  });
});

describe('play time (gameplayStart/Stop; no rounds or scores)', () => {
  it('starts with the flight, stops for the Pause window, DareHop pause and a crash; never game.start/end', async () => {
    const t = await flying();
    t.frames(60);
    expect(told).toEqual([]);                                  // the 3-2-1 count: no play time yet
    t.frames(LAUNCH);
    expect(told).toEqual(['play']);                            // sent once
    t.app.save.sound = false; t.app.applyAudio();              // no click sound in this test
    t.key('Escape'); t.frames(1);                              // the game's own Pause window
    expect(told).toEqual(['play', 'stop']);
    t.s.doResume(); t.frames(LAUNCH);
    expect(told).toEqual(['play', 'stop', 'play']);
    emit('pause'); emit('resume');                             // DareHop's pause: the Pause window stays
    expect(told).toEqual(['play', 'stop', 'play', 'stop']);
    t.s.doResume(); t.frames(LAUNCH);
    expect(told).toEqual(['play', 'stop', 'play', 'stop', 'play']);
    (t.run.ship as any).crashed = 'wall'; t.frames(1);         // game over
    expect(told).toEqual(['play', 'stop', 'play', 'stop', 'play', 'stop']);
    expect('roundStart' in t.platform).toBe(false);
  });
});

describe('mute', () => {
  it("silences at once, sounds and music; unmuting respects the game's own switches", async () => {
    const { audio, app } = await flying();
    audio.setTrack('menu');
    expect(audio.status.musicRuns).toBe(true);
    for (const muted of [true, false, true]) emit('settings', { muted });
    expect([volume(), audio.status.musicRuns]).toEqual([0, false]);
    audio.play('click');
    expect(started).toBe(0);
    app.save.sound = app.save.music = false;
    emit('settings', { muted: false });
    expect([ctx.gains[1].gain.value, ctx.gains[2].gain.value, audio.status.musicRuns]).toEqual([0, 0, false]);
    audio.play('click');
    expect(started).toBe(0);
  });

  it('muted from the start: silent before the first sound', async () => {
    const { audio } = await flying({ muted: true });
    audio.setTrack('menu');
    audio.play('click');
    expect([volume(), started, audio.status.musicRuns]).toEqual([0, 0, false]);
  });

  it('muted during a pause: still silent after resume; unmuted during one: sound only after it', async () => {
    await flying();
    emit('pause');
    emit('settings', { muted: true });
    emit('resume');
    expect(volume()).toBe(0);
    emit('pause');
    emit('settings', { muted: false });
    expect(volume()).toBe(0);
    emit('resume');
    expect(volume()).toBeGreaterThan(0);
  });
});
