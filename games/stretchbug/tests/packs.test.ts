import { beforeEach, describe, expect, it, vi } from 'vitest';

// A fake DareHop: signed in, Coins granted, and getPackages answers whatever each test sets.
const fake = vi.hoisted(() => {
  const state = { answers: [] as (() => Promise<unknown>)[], calls: 0 };
  const sdk = {
    economy: {
      getCoins: async () => ({ coins: 100 }),
      getPackages: () => { state.calls++; const a = state.answers.shift(); return a ? a() : Promise.resolve({ packages: [] }); },
      buyPackage: async () => ({ packageId: 'p', coins: 1, coinsTotal: 1, creditsSpent: 1 }),
    },
  };
  return { state, sdk };
});
vi.mock('../src/platform/darehop', () => ({
  platform: {
    sdk: fake.sdk,
    player: { status: 'signed_in', storage: 'cloud' },
    can: () => true,
    event: () => {},
  },
}));

const { wallet, packsError } = await import('../src/coins');
const fail = (code: string, message = '') => () => Promise.reject(Object.assign(new Error(message), { code, message }));
const ok = (packages: unknown[]) => () => Promise.resolve({ packages });
const PACK = { id: 'small', title: 'Small', credits: 10, coins: 1000 };

describe('Coin packs (1.3.8: fresh each time, with the reason)', () => {
  beforeEach(async () => { fake.state.answers = []; fake.state.calls = 0; await wallet.setup({ coinGift: true }); });

  it('lists the packs', async () => {
    fake.state.answers.push(ok([PACK]));
    expect(await wallet.loadPackages()).toEqual({ ok: true, packages: [PACK] });
  });
  it('a failure is not remembered: the next open asks again', async () => {
    fake.state.answers.push(fail('capability_denied'), ok([PACK]));
    expect((await wallet.loadPackages()).ok).toBe(false);
    expect(await wallet.loadPackages()).toEqual({ ok: true, packages: [PACK] });
  });
  it('an empty list is not remembered either', async () => {
    fake.state.answers.push(ok([]), ok([PACK]));
    expect(await wallet.loadPackages()).toEqual({ ok: true, packages: [] });
    expect(await wallet.loadPackages()).toEqual({ ok: true, packages: [PACK] });
  });
  it('a lost connection is retried once by itself', async () => {
    fake.state.answers.push(fail('network_error'), ok([PACK]));
    expect(await wallet.loadPackages()).toEqual({ ok: true, packages: [PACK] });
    expect(fake.state.calls).toBe(2);
  });
  it('a denied grant is not retried, and the code comes back', async () => {
    fake.state.answers.push(fail('capability_denied', 'This game may not use economy.balance.read'));
    expect(await wallet.loadPackages()).toMatchObject({ ok: false, code: 'capability_denied' });
    expect(fake.state.calls).toBe(1);
  });
  it('broken entries are dropped', async () => {
    fake.state.answers.push(ok([PACK, null, { id: '', coins: 5 }, { id: 'zero', coins: 0, credits: 1, title: 'x' }]));
    expect(await wallet.loadPackages()).toEqual({ ok: true, packages: [PACK] });
  });
  it('every reason has words for the player', () => {
    expect(packsError('capability_denied', '')).toMatch(/turned on/);
    expect(packsError('rate_limited', '')).toMatch(/Wait/);
    expect(packsError('timeout', '')).toMatch(/reach DareHop/);
    expect(packsError('server_error', 'This game session expired. Reload the game to continue.')).toMatch(/Reload/);
    expect(packsError('server_error', 'boom')).toMatch(/server_error/);
  });
});
