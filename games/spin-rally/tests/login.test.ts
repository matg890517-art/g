// Log in from the Coin shop (0.16.0), and the Coins of a guest save becoming DareHop Coins exactly once. A fake DareHop.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newSave, SaveData } from '../src/core/save';
import { Game } from '../src/game';
import { Platform } from '../src/platform/platform';
import { coinsView } from '../src/ui/views';

type Stored = Partial<SaveData> & { wid?: string };
const error = (code: string) => Object.assign(new Error(code), { code });
const settle = () => new Promise((r) => setTimeout(r, 20));
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
let platform: Platform;
let save: SaveData;

/** One save with revisions, and a Coin balance (guests have none). */
function fake(o: { guest?: boolean; value?: Stored | null; login?: () => Promise<unknown> } = {}) {
  const on: Record<string, (d?: unknown) => void> = {};
  const calls: string[] = [];
  const db = { value: o.value ?? null, revision: o.value ? 1 : 0, coins: 100 };
  const next = { before: null as null | (() => void), loseAnswer: false, fail: false, getFails: false };
  const sdk = {
    mode: 'host', on: (n: string, f: (d?: unknown) => void) => { on[n] = f; },
    init: async () => ({
      environment: 'portal', capabilities: ['economy.balance.read', 'economy.exchange'],
      player: { status: o.guest ? 'guest' : 'signed_in' }, settings: { muted: false },
    }),
    player: o.login ? { login: () => { calls.push('login'); return o.login!(); } } : {},
    analytics: { event: async () => undefined },
    economy: { getCoins: async () => ({ coins: db.coins }) },
    storage: {
      get: async () => { if (next.getFails) { next.getFails = false; throw error('network_error'); } return copy({ value: db.value, revision: db.revision }); },
      set: async (_k: string, value: Stored, w: { expectedRevision: number; coinsDelta?: number }) => {
        next.before?.();
        next.before = null;
        if (next.fail) throw error('server_error');
        if (w.expectedRevision !== db.revision) throw error('save_conflict');
        db.value = copy(value);
        db.revision++;
        if (!o.guest) db.coins += w.coinsDelta ?? 0;
        calls.push('set');
        if (next.loseAnswer) { next.loseAnswer = false; throw error('network_error'); }
        return { revision: db.revision, ...(o.guest ? {} : { coins: db.coins }) };
      },
    },
  };
  vi.stubGlobal('window', { DareHop: sdk });
  return { db, next, calls, on };
}

async function start() {
  platform = new Platform();
  await platform.init();
  save = await platform.load();
  await settle();
}
/** A cleared level that pays 10 Coins. */
async function win(level = 1) {
  save.cleared.push(level);
  platform.earn(save, 10);
  await platform.save(save);
}
const old = (coins: number, more: Stored = {}): Stored => ({ ...newSave(), coins, cleared: [1], unlocked: 2, ...more });

beforeEach(() => { vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined }); });

describe('login', () => {
  it('only for guests, and only where DareHop can do it', async () => {
    for (const [guest, login, can] of [[true, async () => ({}), true], [true, undefined, false], [false, async () => ({}), false]] as const) {
      fake({ guest, login });
      await start();
      expect(platform.canLogin).toBe(can);
    }
  });

  it('saves first; after a login this page writes nothing more and shows no reload question', async () => {
    const f = fake({ guest: true, login: async () => ({}) });
    await start();
    const asked = vi.fn();
    platform.on('player', asked);
    void win();
    expect(await platform.login()).toBeNull();
    f.on.player({ reloadRecommended: true, status: 'signed_in' });
    await win(2);
    await settle();
    expect(f.calls).toEqual(['set', 'login']);
    expect(f.db.value).toMatchObject({ coins: 10, cleared: [1] });
    expect(asked).not.toHaveBeenCalled();
    expect([platform.loginOpen, await platform.login()]).toEqual([true, '']);
  });

  it('closed: what waited is written, and saving goes on', async () => {
    const f = fake({ guest: true, login: async () => { await win(); await settle(); expect(f.calls).toEqual(['login']); throw error('cancelled'); } });
    await start();
    expect(await platform.login()).toBe('');
    await settle();
    expect(f.calls).toEqual(['login', 'set']);
    expect(platform.loginOpen).toBe(false);
  });

  it("no login when the game can't be saved; the next try saves it", async () => {
    const f = fake({ guest: true, login: async () => ({}) });
    await start();
    f.next.fail = true;
    void win();
    expect(await platform.login()).toMatch(/couldn't be saved/);
    expect(f.calls).toEqual([]);
    f.next.fail = false;
    expect(await platform.login()).toBeNull();
    expect(f.calls).toEqual(['set', 'login']);
  });

  it('shop: Log in for guests only, and no other button works while it is open', async () => {
    expect(coinsView(5, null, false, null, true)).toContain('data-a="login"');
    expect(coinsView(5, null, false, null, false)).toContain('Sign in on DareHop');
    expect(coinsView(5, null, false, null, false)).not.toContain('data-a="login"');
    let close!: () => void;
    const f = fake({ guest: true, login: () => new Promise((_r, no) => { close = () => no(error('server_error')); }) });
    await start();
    const button = { disabled: false };
    const note = { textContent: '' };
    const g = Object.create(Game.prototype);
    Object.assign(g, { platform, adBusy: false, popEl: { querySelector: () => ({ querySelector: (q: string) => (q === 'button' ? button : note) }) }, act: vi.fn() });
    const open = g.logIn();
    void g.logIn();
    g.action('coins-close', undefined, {});
    await settle();
    expect([button.disabled, g.act.mock.calls.length, f.calls]).toEqual([true, 0, ['login']]);
    close();
    await open;
    expect([button.disabled, g.adBusy]).toEqual([false, false]);
    expect(note.textContent).toMatch(/try again/);
  });
});

describe('no empty save', () => {
  it('an untouched new save is not written', async () => {
    const f = fake({ guest: true });
    await start();
    await platform.save(save);
    expect(f.calls).toEqual([]);
    save.muted = true;
    await platform.save(save);
    expect(f.calls).toEqual(['set']);
  });

  it('closing the first help leaves none', async () => {
    const f = fake({ guest: true });
    await start();
    const g = Object.create(Game.prototype);
    Object.assign(g, { platform, save, play: vi.fn() });
    g.act('help-ok', undefined, {});
    await settle();
    expect(f.calls).toEqual([]);
    await win();
    expect(f.db.value?.seenHelp).toBe(true);
  });
});

describe('Coins earned as a guest become DareHop Coins once', () => {
  it('in the write that empties them, and not again at the next start', async () => {
    const f = fake({ value: old(40) });
    await start();
    expect([f.db.coins, f.db.value?.coins, platform.coins(save), f.calls.length]).toEqual([140, 0, 140, 1]);
    await start();
    expect([f.db.coins, platform.coins(save), f.calls.length]).toEqual([140, 140, 1]);
  });

  it('another tab moved them first', async () => {
    const f = fake({ value: old(40) });
    f.next.before = () => { f.db.value = old(0); f.db.revision++; f.db.coins = 140; };
    await start();
    expect([f.db.coins, platform.coins(save)]).toEqual([140, 140]);
  });

  it('another writer had not moved them: they still count once', async () => {
    const f = fake({ value: old(40) });
    f.next.before = () => { f.db.value = old(45, { muted: true }); f.db.revision++; };
    await start();
    expect([f.db.coins, platform.coins(save), f.db.value?.coins]).toEqual([145, 145, 0]);
  });

  it('the answer was lost: the next save does not add them again', async () => {
    const f = fake({ value: old(40) });
    f.next.loseAnswer = true;
    await start();
    expect(f.db.coins).toBe(140);
    await win(2);
    expect([f.db.coins, platform.coins(save), f.calls.length]).toEqual([150, 150, 2]);
  });

  it('the write never arrived: the next save adds them', async () => {
    const f = fake({ value: old(40) });
    f.next.fail = true;
    await start();
    f.next.fail = false;
    await win(2);
    expect([f.db.coins, platform.coins(save)]).toEqual([150, 150]);
  });

  it('the save could not be read at the start: its Coins still count once', async () => {
    const f = fake({ value: old(40) });
    f.next.getFails = true;
    await start();
    await win(2);
    expect([f.db.coins, f.db.value?.coins]).toEqual([150, 0]);
  });
});
