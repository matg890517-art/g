// Login from the game (SDK 1.3), the Coins of a guest save, and DareHop's pause and mute, through a fake DareHop that
// also fires the events.
import { afterEach, describe, expect, it, vi } from 'vitest';

const err = (code: string, retryable = false) => Object.assign(new Error(code), { code, retryable });
const later = (ms = 20) => new Promise((r) => setTimeout(r, ms));

/** Audio nodes that accept everything; `gain.value` and friends are plain numbers. */
const node = (): any => {
  const own: Record<string, unknown> = {};
  return new Proxy(own, {
    get: (t, k) => (k in t ? t[k as string] : k === 'gain' || k === 'frequency' || k === 'Q' || k === 'detune' || k === 'threshold' || k === 'ratio' || k === 'knee' || k === 'playbackRate'
      ? (t[k as string] = { value: 1, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} })
      : k === 'getChannelData' ? () => new Float32Array(4) : () => undefined),
    set: (t, k, v) => { t[k as string] = v; return true; },
  });
};
/** An audio context whose `state` changes a moment after suspend() and resume(), one after the other, as in browsers. */
class SlowContext {
  state = 'running'; currentTime = 0; sampleRate = 8; destination = {}; sounds = 0;
  private queue: Promise<void> = Promise.resolve();
  createGain = node; createDynamicsCompressor = node; createConvolver = node; createBuffer = node; createBiquadFilter = node;
  createOscillator() { this.sounds++; return node(); }
  createBufferSource() { this.sounds++; return node(); }
  private to(s: string) { return (this.queue = this.queue.then(() => new Promise<void>((r) => setTimeout(() => { this.state = s; r(); }, 2)))); }
  suspend() { return this.to('suspended'); }
  resume() { return this.to('running'); }
}

interface Opts { status?: 'guest' | 'signed_in'; value?: unknown; coins?: number; grant?: boolean; login?: () => Promise<unknown>; muted?: boolean; old?: Record<string, string> }
/** A fake DareHop with one save and a Coin balance, and this browser's localStorage (`old`). */
function dareHop(o: Opts = {}) {
  const st = {
    value: (o.value ?? null) as any, revision: o.value ? 1 : 0, coins: o.coins ?? 100,
    /** Runs inside the next storage.set, before it is checked. */
    before: null as null | (() => void),
    /** The next storage.set: 'lost' = stored, but its answer is lost; 'offline' = never arrived. */
    next: [] as ('ok' | 'lost' | 'offline')[],
    /** So many storage.get calls fail. */
    getFails: 0,
  };
  const calls: string[] = [];
  const on: Record<string, ((d: unknown) => void)[]> = {};
  const store = new Map(Object.entries(o.old ?? {}));
  const sdk = {
    mode: 'host', ads: { enabled: false },
    on: (n: string, f: (d: unknown) => void) => { (on[n] ??= []).push(f); },
    init: async () => ({
      environment: 'portal', settings: { muted: !!o.muted }, player: { status: o.status ?? 'signed_in', storage: o.status === 'guest' ? 'local' : 'cloud' },
      capabilities: ['storage.read', 'storage.write', ...(o.grant === false ? [] : ['economy.balance.read'])],
    }),
    player: o.login ? { login: () => { calls.push('login'); return o.login!(); } } : {},
    game: { gameplayStart: () => { calls.push('play'); }, gameplayStop: () => { calls.push('stop'); } },
    economy: { getCoins: async () => ({ coins: st.coins }) },
    storage: {
      get: async () => { if (st.getFails > 0) { st.getFails--; throw err('network_error', true); } return { value: structuredClone(st.value), revision: st.revision }; },
      set: async (_k: string, value: unknown, w: { expectedRevision: number; coinsDelta?: number }) => {
        st.before?.(); st.before = null;
        const how = st.next.shift() ?? 'ok';
        if (how === 'offline') throw err('server_error');
        if (w.expectedRevision !== st.revision) throw Object.assign(err('save_conflict'), { details: { currentRevision: st.revision } });
        st.value = structuredClone(value); st.revision++;
        if (o.status !== 'guest') st.coins = Math.max(0, st.coins + (w.coinsDelta ?? 0));
        calls.push('set');
        if (how === 'lost') throw err('server_error');
        return { revision: st.revision, ...(w.coinsDelta === undefined ? {} : { coins: st.coins }) };
      },
    },
  };
  const localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } };
  return { st, sdk, calls, store, localStorage, emit: (n: string, d: unknown = {}) => { for (const f of on[n] ?? []) f(d); } };
}

let ctx: SlowContext;
/** Starts the game's start-up code on a fresh page, as main.ts and the Loading screen do. */
async function open(f: ReturnType<typeof dareHop>, beforeInit?: () => void) {
  vi.resetModules();
  vi.stubGlobal('window', { DareHop: f.sdk, localStorage: f.localStorage });
  vi.stubGlobal('AudioContext', class extends SlowContext { constructor() { super(); ctx = this; } });
  const { platform } = await import('../src/platform/darehop');
  const { hooks, setGame } = await import('../src/main-hooks');
  const audio = await import('../src/audio');
  const save = await import('../src/save');
  const { wallet } = await import('../src/coins');
  const play = { active: false, paused: 0, onPlatformPause() { this.paused++; } };
  const game = { isPaused: false, pause() { this.isPaused = true; }, resume() { this.isPaused = false; }, scene: { isActive: () => play.active, getScene: () => play } };
  const ready = platform.init(hooks);
  beforeInit?.();
  await ready;
  setGame(game as never);
  const p = await save.loadProgress();
  if (await wallet.setup(p) && save.hasSave()) void save.saveProgress(p);
  hooks.loaded();
  return { ...save, platform, hooks, audio, wallet, game, play };
}
const guestSave = { v: 1, unlocked: 3, complete: { 1: 3, 2: 2 }, sound: true, music: true, howtoSeen: true, coins: 240 };
afterEach(() => vi.unstubAllGlobals());

describe('login', () => {
  it('is offered to guests only, and only when DareHop can do it', async () => {
    const login = async () => ({});
    expect((await open(dareHop({ status: 'guest', login }))).platform.canLogin).toBe(true);
    expect((await open(dareHop({ status: 'guest' }))).platform.canLogin).toBe(false);
    expect((await open(dareHop({ login }))).platform.canLogin).toBe(false);
  });

  it('saves first (Coins included), and after a login this page saves nothing more', async () => {
    const f = dareHop({ status: 'guest', value: guestSave, login: async () => ({}) });
    const g = await open(f);
    g.wallet.earn(15);
    expect(await g.platform.login(g.saveForLogin)).toBe('done');
    expect(f.calls).toEqual(['set', 'login']);
    expect(f.st.value.coins).toBe(255);
    g.wallet.earn(1); void g.saveProgress();
    await later();
    expect(f.calls).toEqual(['set', 'login']);
    expect(g.platform.loginOpen).toBe(true);
  });

  it('closed or failed: what waited is saved, and saving works again', async () => {
    let code = 'cancelled', act = () => {};
    const f = dareHop({ status: 'guest', value: guestSave, login: async () => { act(); await later(); throw err(code); } });
    const g = await open(f);
    act = () => { g.wallet.earn(10); void g.saveProgress(); };
    expect(await g.platform.login(g.saveForLogin)).toBe('cancelled');
    await later();
    expect(f.calls).toEqual(['set', 'login', 'set']);
    expect(f.st.value.coins).toBe(250);
    code = 'server_error';
    expect(await g.platform.login(g.saveForLogin)).toBe('error');
    expect(g.platform.loginOpen).toBe(false);
  });

  it('does not log in when the game cannot be saved; a player with nothing to save logs in at once', async () => {
    let f = dareHop({ status: 'guest', value: guestSave, login: async () => ({}) });
    let g = await open(f);
    f.st.next = ['offline'];
    expect(await g.platform.login(g.saveForLogin)).toBe('not_saved');
    expect(f.calls).toEqual([]);
    f = dareHop({ status: 'guest', login: async () => ({}) });
    g = await open(f);
    expect(await g.platform.login(g.saveForLogin)).toBe('done');
    expect(f.calls).toEqual(['login']);
  });
});

describe('Coins of a guest', () => {
  it('in the save: go to the DareHop balance with the save that no longer has them', async () => {
    const f = dareHop({ value: guestSave });
    const g = await open(f);
    expect(g.wallet.balance).toBe(340);
    await later();
    expect([f.st.coins, f.st.value.coins, f.calls]).toEqual([340, undefined, ['set']]);
    expect((await open(f)).wallet.balance).toBe(340); // the next start adds nothing
    await later();
    expect(f.st.coins).toBe(340);
  });

  it('another tab moved them first: not added again, and what this tab earned still counts', async () => {
    const f = dareHop({ value: guestSave });
    f.st.before = () => { f.st.value = { ...guestSave, coins: undefined, coinGift: true, sid: 'other' }; f.st.revision++; f.st.coins = 340; };
    const g = await open(f);
    g.wallet.earn(15);
    await g.saveProgress();
    expect([f.st.coins, g.wallet.balance]).toEqual([355, 355]);
  });

  it('another tab saved without moving them: the Coins in that save are added once', async () => {
    const f = dareHop({ value: guestSave });
    f.st.before = () => { f.st.value = { ...guestSave, coins: 270, sid: 'other' }; f.st.revision++; };
    const g = await open(f);
    await g.saveProgress();
    expect([f.st.coins, g.wallet.balance, f.st.value.coins]).toEqual([370, 370, undefined]);
  });

  it('the answer got lost and the stored save cannot be read at first: still added once', async () => {
    const f = dareHop({ value: guestSave });
    f.st.next = ['lost'];
    const g = await open(f);
    await later();
    expect(f.st.coins).toBe(340);
    f.st.getFails = 1;
    g.wallet.earn(5);
    expect(await g.saveProgress()).toBe(true);
    expect([f.st.coins, g.wallet.balance]).toEqual([345, 345]);
  });

  it('all spent before a lost answer: nothing is taken twice', async () => {
    const f = dareHop({ value: guestSave });
    f.st.next = ['offline', 'lost'];
    const g = await open(f);
    await later();
    g.wallet.spend(240, 'hint'); // the change sent is now 0
    await g.saveProgress(); await g.saveProgress();
    expect([f.st.coins, g.wallet.balance]).toEqual([100, 100]);
  });

  it('old device Coins (before 1.5): into the guest save, then to the account, once', async () => {
    const { coins: _, ...before } = guestSave;
    let f = dareHop({ status: 'guest', value: before, old: { 'stretchbug:coins': '180' }, login: async () => ({}) });
    let g = await open(f);
    expect(g.wallet.balance).toBe(180);
    expect(f.store.get('stretchbug:coins')).toBe('180'); // kept until a save has them
    await g.platform.login(g.saveForLogin);
    expect([f.st.value.coins, f.store.has('stretchbug:coins')]).toEqual([180, false]);
    f = dareHop({ value: f.st.value });
    g = await open(f); await later();
    expect(f.st.coins).toBe(280);
    // Signed in on DareHop's own page instead: straight to the balance, also when the first write gets no answer.
    f = dareHop({ value: before, old: { 'stretchbug:coins': '180' } });
    f.st.next = ['lost'];
    g = await open(f); await later();
    expect(f.store.has('stretchbug:coins')).toBe(true);
    g = await open(f); await later();
    expect([f.st.coins, g.wallet.balance]).toEqual([280, 280]);
  });

  it('a save that could not be loaded keeps its Coins', async () => {
    const f = dareHop({ status: 'guest', value: guestSave });
    f.st.getFails = 1;
    const g = await open(f);
    g.wallet.earn(5);
    await g.saveProgress();
    expect(f.st.value.coins).toBe(245);
  });

  it('Reset progress keeps them', async () => {
    const f = dareHop({ status: 'guest', value: guestSave });
    const g = await open(f);
    await g.resetProgress();
    g.wallet.earn(5); await g.saveProgress();
    expect(f.st.value).toMatchObject({ coins: 245, complete: {} });
  });
});

it('opening and closing the game writes nothing for a new player; the welcome gift goes with the first save', async () => {
  for (const status of ['guest', 'signed_in'] as const) {
    const f = dareHop({ status, coins: 0 });
    const g = await open(f);
    await later();
    expect(f.calls).toEqual([]);
    expect(g.wallet.balance).toBe(50);
    await g.saveProgress();
    expect([f.st.coins, f.st.value.coins]).toEqual(status === 'guest' ? [0, 50] : [50, undefined]);
  }
});

describe("DareHop's pause and mute", () => {
  it('stop the game loop, the level and the sound; doubled or stray events do no harm', async () => {
    const f = dareHop();
    const g = await open(f);
    g.audio.resumeAudio();
    g.play.active = true;
    g.platform.firstInput();
    g.platform.gameplay(true);
    f.emit('resume');
    f.emit('pause', { reason: 'ad' }); f.emit('pause', { reason: 'hidden' });
    expect([g.game.isPaused, g.play.paused]).toEqual([true, 1]);
    g.audio.resumeAudio(); // a tap during the pause
    g.audio.sfx.click();
    await later();
    expect([ctx.state, ctx.sounds]).toEqual(['suspended', 0]);
    g.platform.gameplay(false); g.platform.gameplay(true); // waits for the resume
    expect(f.calls).toEqual(['play', 'stop']);
    for (const e of ['resume', 'pause', 'resume']) f.emit(e);
    await later(40);
    expect([ctx.state, g.game.isPaused, f.calls]).toEqual(['running', false, ['play', 'stop', 'play']]);
    g.audio.sfx.click();
    expect(ctx.sounds).toBeGreaterThan(0);
  });

  it('a pause and a mute that come before the game finished loading hold', async () => {
    const f = dareHop();
    const g = await open(f, () => { f.emit('pause', { reason: 'hidden' }); f.emit('settings', { muted: true }); });
    expect(g.game.isPaused).toBe(true);
    g.audio.resumeAudio(); void g.audio.loadMusic();
    await later();
    expect(g.audio.audioState()).toMatchObject({ state: 'suspended', level: 0, muted: true });
  });

  it('mute is silent at once, holds through pause and resume, and unmute respects the switches', async () => {
    const f = dareHop({ muted: true });
    const g = await open(f);
    g.audio.resumeAudio();
    g.audio.setSound(false); g.audio.setMusic(false);
    expect(g.audio.audioState().level).toBe(0); // the starting state, before the first sound
    for (const muted of [false, true]) f.emit('settings', { muted });
    f.emit('pause'); f.emit('resume');
    expect(g.audio.audioState().level).toBe(0);
    f.emit('settings', { muted: false });
    expect(g.audio.audioState()).toMatchObject({ level: 1, music: null });
    g.audio.sfx.click();
    expect(ctx.sounds).toBe(0);
    g.audio.setSound(true);
    g.audio.sfx.click();
    expect(ctx.sounds).toBeGreaterThan(0);
  });
});

describe('login only from the Coin counter', () => {
  it('a guest reads "Log in to use Coins" in the Coins popup; a signed-in player gets the packs', async () => {
    const login = async () => ({});
    const guest = await open(dareHop({ status: 'guest', login }));
    expect(guest.platform.canLogin).toBe(true);
    expect(guest.wallet.buyNote).toBe('Log in to use Coins.');
    const signedIn = await open(dareHop({ status: 'signed_in', login }));
    expect(signedIn.platform.canLogin).toBe(false);
    expect(signedIn.wallet.buyNote).not.toMatch(/log ?in/i);
  });
  it('no other Log in: player.login() and the "Log in" button only in the Coins popup', async () => {
    const { readFileSync, readdirSync, statSync } = await import('node:fs');
    const { join } = await import('node:path');
    const files = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? files(join(d, n)) : [join(d, n)]));
    const src = files('src').filter((f) => f.endsWith('.ts')).map((f) => [f.replace(/\\/g, '/'), readFileSync(f, 'utf8')] as const);
    expect(src.filter(([, t]) => /platform\.login\(/.test(t)).map(([f]) => f)).toEqual(['src/ui/coins-ui.ts']);
    expect(src.flatMap(([, t]) => t.match(/text: 'Log in'/g) ?? []).length).toBe(1);
    expect(readFileSync('index.html', 'utf8')).not.toMatch(/log ?in/i);
  });
});
