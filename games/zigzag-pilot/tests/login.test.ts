/** 1.4 login from the Coins window (SDK 1.3): saved first, nothing written while or after it, guest coins move once. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { AdFlow } from '../src/adflow';
import { type SaveData, defaultSave } from '../src/engine/save';
import { Store } from '../src/engine/store';

type Opts = { player?: 'guest' | 'signed_in'; stored?: Partial<SaveData> | null; login?: () => Promise<unknown> };

/** A fake DareHop: one save with revisions, and a Coin balance of 100. */
function fakeDareHop({ player = 'guest', stored = null, login }: Opts = {}) {
  const fail = (code: string) => Object.assign(new Error(code), { code });
  const listeners: Record<string, (d: unknown) => void> = {};
  const dh = {
    mode: 'host',
    coins: 100,
    value: (stored && { ...defaultSave(), ...stored }) as SaveData | null,
    revision: stored ? 1 : 0,
    calls: [] as string[],
    /** Runs inside the next storage.set, before it is checked. */
    before: null as null | (() => void),
    /** The next storage.set is stored, but its answer is lost. */
    loseAnswer: false,
    /** Every storage.set fails. */
    down: false,
    emit: (name: string, d: unknown = {}) => listeners[name]?.(d),
    on: (name: string, f: (d: unknown) => void) => (listeners[name] = f),
    init: async () => ({ environment: 'portal', settings: { muted: false }, player: { status: player }, capabilities: ['economy.balance.read'] }),
    player: login ? { login: () => (dh.calls.push('login'), login()) } : {},
    analytics: { event: async () => undefined },
    economy: { getCoins: async () => ({ coins: dh.coins }) },
    storage: {
      get: async () => ({ value: structuredClone(dh.value), revision: dh.revision }),
      set: async (_k: string, value: SaveData, o: { expectedRevision: number; coinsDelta?: number }) => {
        dh.before?.();
        dh.before = null;
        if (dh.down) throw fail('network_error');
        if (o.expectedRevision !== dh.revision) throw fail('save_conflict');
        dh.value = structuredClone(value);
        dh.revision++;
        dh.calls.push('set');
        if (o.coinsDelta !== undefined) dh.coins += o.coinsDelta;
        if (dh.loseAnswer) { dh.loseAnswer = false; throw fail('network_error'); }
        return { revision: dh.revision, ...(o.coinsDelta !== undefined ? { coins: dh.coins } : {}) };
      },
    },
  };
  return dh;
}

/** A fresh page: the platform, the save and the Coins as main.ts starts them. */
async function start(dh: ReturnType<typeof fakeDareHop>) {
  vi.resetModules();
  vi.stubGlobal('window', { DareHop: dh });
  vi.stubGlobal('document', { hidden: false, addEventListener() {} });
  const { platform } = await import('../src/platform');
  const store = new Store(await platform.init());
  await store.load();
  if (platform.dareCoins) store.useDareCoins((await platform.getCoins())!);
  const ads = new AdFlow(platform), lock = vi.fn();
  return { platform, store, ads, lock, logIn: () => ads.login(platform, store, lock) };
}
const idle = () => new Promise((r) => setTimeout(r, 20));
afterEach(() => vi.unstubAllGlobals());

describe('login', () => {
  it('is offered to guests only, where DareHop can do it', async () => {
    const login = async () => ({});
    expect((await start(fakeDareHop())).platform.canLogin).toBe(false);
    expect((await start(fakeDareHop({ login }))).platform.canLogin).toBe(true);
    expect((await start(fakeDareHop({ login, player: 'signed_in' }))).platform.canLogin).toBe(false);
  });

  it('a login outside the game: no button, and coins stay in the guest save until the next start', async () => {
    const dh = fakeDareHop({ login: async () => ({}), stored: { coins: 40 } });
    const { platform, store } = await start(dh);
    dh.emit('player', { status: 'signed_in', storage: 'cloud', reloadRecommended: true });
    expect([platform.canLogin, platform.dareCoins]).toEqual([false, false]);
    store.data.coins += 10;
    await store.save();
    expect([dh.value!.coins, dh.coins]).toEqual([50, 100]);
  });

  it('saves first; after a login this page writes nothing more and takes no taps', async () => {
    const dh = fakeDareHop({ login: async () => ({}) });
    const { store, logIn, lock, platform, ads } = await start(dh);
    store.data.coins = 40;
    void store.save();
    expect(await logIn()).toMatch(/Loading/);
    expect(dh.calls).toEqual(['set', 'login']);
    expect(dh.value!.coins).toBe(40);
    store.data.coins = 45;
    void store.save();
    await idle();
    expect(dh.calls).toEqual(['set', 'login']);
    expect([platform.loginOpen, ads.busy, lock.mock.calls]).toEqual([true, true, [[true]]]);
  });

  it('cancelled or failed: what waited is written, and taps work again; a double tap asks once', async () => {
    for (const [code, words] of [['cancelled', ''], ['server_error', "Login didn't work. Please try again."]]) {
      let t!: Awaited<ReturnType<typeof start>>;
      const dh = fakeDareHop({
        login: async () => {
          t.store.data.coins = 7;
          void t.store.save();
          await idle();
          expect(dh.calls).toEqual(['login']);
          throw Object.assign(new Error('x'), { code });
        },
      });
      t = await start(dh);
      const first = t.logIn();
      expect(await t.logIn()).toBeNull();
      expect(await first).toBe(words);
      await idle();
      expect(dh.calls).toEqual(['login', 'set']);
      expect(dh.value!.coins).toBe(7);
      expect([t.platform.loginOpen, t.ads.busy, t.lock.mock.calls]).toEqual([false, false, [[true], [false]]]);
    }
  });

  it('not while an ad runs', async () => {
    const t = await start(fakeDareHop({ login: async () => ({}) }));
    t.ads.busy = true;
    expect(await t.logIn()).toBeNull();
  });

  it("a game that can't be saved: no login, and saving goes on later", async () => {
    const dh = fakeDareHop({ login: async () => ({}) });
    const { store, logIn, ads } = await start(dh);
    dh.down = true;
    store.data.coins = 40;
    await store.save();
    expect(await logIn()).toMatch(/couldn't be saved/);
    expect([dh.calls, ads.busy]).toEqual([[], false]);
    dh.down = false;
    await store.save();
    expect(dh.value!.coins).toBe(40);
  });

  it('gives up waiting for a save that never ends', async () => {
    const dh = fakeDareHop();
    const { store } = await start(dh);
    dh.storage.set = () => new Promise(() => {});
    void store.save();
    expect(await store.saveAndLock(30)).toBe(false);
  });
});

describe('coins of a guest save', () => {
  const moved = () => fakeDareHop({ player: 'signed_in', stored: { coins: 40, endlessBest: 300 } });

  it('go to the balance with one write, and not again at the next start', async () => {
    const dh = moved();
    const { store } = await start(dh);
    expect(store.data.coins).toBe(140);
    await idle();
    expect([dh.coins, dh.value!.coinsMoved, dh.value!.endlessBest, store.data.coins]).toEqual([140, true, 300, 140]);
    const again = await start(dh);
    await idle();
    expect([dh.coins, dh.calls.length, again.store.data.coins]).toEqual([140, 1, 140]);
  });

  it('the copy of the balance in an account save is never added', async () => {
    const dh = fakeDareHop({ player: 'signed_in', stored: { coins: 900, coinsMoved: true } });
    const { store } = await start(dh);
    await idle();
    expect([dh.coins, store.data.coins, dh.calls]).toEqual([100, 100, []]);
  });

  it('stay in the save of a guest, and a start without coins writes nothing', async () => {
    for (const o of [{ stored: { coins: 40 } }, {}, { player: 'signed_in' as const }]) {
      const dh = fakeDareHop(o);
      await start(dh);
      await idle();
      expect(dh.calls).toEqual([]);
    }
  });

  it('another tab moved them first: not added again', async () => {
    const dh = moved();
    dh.before = () => {
      dh.value = { ...dh.value!, coins: 140, coinsMoved: true, id: 'other' };
      dh.revision++;
      dh.coins = 140;
    };
    const { store } = await start(dh);
    await idle();
    expect(dh.coins).toBe(140);
    store.data.coins += 10;
    await store.save();
    expect([dh.coins, store.data.coins]).toEqual([150, 150]);
  });

  it('another tab saved without moving them: added once', async () => {
    const dh = moved();
    dh.before = () => { dh.value = { ...dh.value!, id: 'other' }; dh.revision++; };
    const { store } = await start(dh);
    await idle();
    expect([dh.coins, dh.value!.coinsMoved, store.data.coins]).toEqual([140, true, 140]);
  });

  it("the answer got lost: the next save doesn't add them again", async () => {
    const dh = moved();
    dh.loseAnswer = true;
    const { store } = await start(dh);
    await idle();
    store.data.coins += 10;
    store.data.endlessBest = 400;
    await store.save();
    expect([dh.coins, dh.value!.endlessBest, store.data.coins]).toEqual([150, 400, 150]);
  });

  it('the answer got lost and another tab wrote after it: not added again', async () => {
    const dh = moved();
    dh.loseAnswer = true;
    const { store } = await start(dh);
    await idle();
    dh.value = { ...dh.value!, id: 'other' };
    dh.revision++;
    await store.save();
    expect([dh.coins, store.data.coins]).toEqual([140, 140]);
  });
});

describe('1.6: Log in only from the Coin counter', () => {
  it("a guest's Log in saves first, then calls player.login(); a signed-in player has no login", async () => {
    const dh = fakeDareHop({ login: () => new Promise(() => {}) });
    const t = await start(dh);
    t.store.data.coins = 12;
    void t.store.save();
    void t.logIn();
    await idle();
    expect(dh.calls).toEqual(['set', 'login']);
    const s = await start(fakeDareHop({ login: async () => ({}), player: 'signed_in' }));
    expect([s.platform.canLogin, await s.logIn()]).toEqual([false, null]);
  });
  it('the guest message stands in place of the packs; no other Log in anywhere', () => {
    const coins = readFileSync('src/ui/coins.ts', 'utf8');
    expect(coins).toMatch(/if \(platform\.canLogin\) \{ loginOffer\(\); return; \}/);
    expect(coins).toContain("'Log in to use Coins'");
    expect(coins).toMatch(/if \(line === ''\) close\(\);/);
    for (const f of ['src/scenes/Menu.ts', 'src/scenes/Play.ts', 'src/ui/popups.ts', 'src/ui/kit.ts', 'src/app.ts']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/label: 'Log in'|login\(|save your progress/i);
    }
    expect(coins.match(/label: 'Log in'/g)?.length).toBe(1);
  });
});
