// The Coin ad in the Coin shop: 30 Coins, 5 a day, 10 minutes apart.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { claimCoinAd, COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS, coinAdState, mergeCoinAds, waitText } from '../src/core/coin-ad';
import { loadSave, newSave } from '../src/core/save';
import { Game } from '../src/game';
import { Platform } from '../src/platform/platform';
import { coinsView } from '../src/ui/views';

const T = new Date(2026, 11, 15, 12, 0);
const after = (ms: number) => new Date(T.getTime() + ms);

describe('limits', () => {
  it('30 Coins, 5 a day, 10 minutes', () => {
    expect([COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS]).toEqual([30, 5, 600_000]);
  });
  it('a new player and an older save can watch one', () => {
    const { coinAdAt: _a, coinAdDay: _d, coinAdCount: _c, ...old } = newSave();
    for (const s of [newSave(), loadSave(old)]) expect(coinAdState(s, T)).toEqual({ ready: true, left: 5, waitMs: 0 });
  });
  it('the limit is still there after saving and loading', () => {
    const s = newSave();
    claimCoinAd(s, T);
    expect(coinAdState(loadSave(JSON.parse(JSON.stringify(s))), T)).toEqual({ ready: false, left: 4, waitMs: COIN_AD_WAIT_MS });
  });
  it('waits 10 minutes, to the millisecond', () => {
    const s = newSave();
    expect(claimCoinAd(s, T)).toBe(30);
    expect(claimCoinAd(s, after(COIN_AD_WAIT_MS - 1))).toBe(0);
    expect(claimCoinAd(s, after(COIN_AD_WAIT_MS))).toBe(30);
  });
  it('5 a day, then again the next day; midnight does not skip the wait', () => {
    const s = newSave();
    let got = 0;
    for (let i = 0; i < 20; i++) got += claimCoinAd(s, after(i * COIN_AD_WAIT_MS));
    expect(got).toBe(150);
    expect(coinAdState(s, after(6 * 3600_000))).toEqual({ ready: false, left: 0, waitMs: 0 });
    expect(coinAdState(s, new Date(2026, 11, 16, 0, 1))).toEqual({ ready: true, left: 5, waitMs: 0 });
    const late = newSave();
    claimCoinAd(late, new Date(2026, 11, 15, 23, 58));
    expect(coinAdState(late, new Date(2026, 11, 16, 0, 1))).toEqual({ ready: false, left: 5, waitMs: 7 * 60_000 });
  });
  it('a clock set back gives nothing', () => {
    const s = newSave();
    for (let i = 0; i < 5; i++) claimCoinAd(s, after(i * COIN_AD_WAIT_MS));
    expect(claimCoinAd(s, new Date(2026, 11, 14, 12, 0))).toBe(0);
    const one = newSave();
    claimCoinAd(one, T);
    expect(claimCoinAd(one, after(-3600_000))).toBe(0);
  });
  it('two saves: the stricter limit wins, whichever is merged into the other', () => {
    for (const swap of [false, true]) {
      const a = newSave();
      const b = newSave();
      claimCoinAd(a, T);
      claimCoinAd(a, after(COIN_AD_WAIT_MS));
      claimCoinAd(b, after(-86400_000));
      const [into, other] = swap ? [b, a] : [a, b];
      mergeCoinAds(into, other);
      expect(coinAdState(into, after(COIN_AD_WAIT_MS))).toMatchObject({ ready: false, left: 3 });
    }
  });
  it('countdown text', () => {
    expect([600_000, 599_001, 61_000, 9_000, 1].map(waitText)).toEqual(['10:00', '10:00', '1:01', '0:09', '0:01']);
  });
});

describe('the shop button', () => {
  it('ready, waiting, used up, and hidden where no ads are shown', () => {
    expect(coinsView(0, null, false, { ready: true, left: 5, waitMs: 0 })).toMatch(/data-a="watch-coins" >.*Watch ad · .*\+30.*5 left today/);
    expect(coinsView(0, null, false, { ready: false, left: 4, waitMs: 599_000 })).toMatch(/disabled>.*Next ad in 9:59.*4 left today/);
    expect(coinsView(0, null, false, { ready: false, left: 0, waitMs: 0 })).toMatch(/disabled>.*Come back tomorrow/);
    expect(coinsView(0, null, false, null)).not.toContain('watch-coins');
  });
});

afterEach(() => vi.unstubAllGlobals());

/** The real platform on a fake DareHop that keeps the player's Coins and one stored save. */
async function darehop(rewarded: () => Promise<unknown>) {
  const store = { value: null as unknown, revision: 0, coins: 100 };
  const set = vi.fn(async (_k: string, value: unknown, o: { expectedRevision: number; coinsDelta?: number }) => {
    if (o.expectedRevision !== store.revision) throw Object.assign(new Error('x'), { code: 'save_conflict' });
    store.value = value;
    store.coins += o.coinsDelta ?? 0;
    return { revision: ++store.revision, coins: store.coins };
  });
  vi.stubGlobal('window', {
    DareHop: {
      mode: 'host', on: () => () => {}, ads: { enabled: true, rewarded, break: vi.fn() },
      init: async () => ({ environment: 'portal', settings: { muted: false }, player: { status: 'signed_in' }, capabilities: ['economy.balance.read'] }),
      economy: { getCoins: async () => ({ coins: store.coins }) },
      storage: { get: async () => ({ value: store.value, revision: store.revision }), set },
      analytics: { event: vi.fn() },
    },
  });
  const platform = new Platform();
  await platform.init();
  return { platform, store, set };
}

/** A Game without its screen: real save, rules and platform; only the shop's Coin ad row is there. */
function shop(platform: Platform) {
  const span = { innerHTML: '' };
  const small = { textContent: '' };
  const button = { disabled: false, querySelector: () => span };
  const row = { querySelector: (q: string) => (q === 'button' ? button : small) };
  const g = Object.create(Game.prototype);
  Object.assign(g, {
    platform, save: newSave(), adBusy: false, autoplay: false, mode: { kind: 'menu' }, act: vi.fn(),
    sound: { coin: vi.fn() }, stage: { setYourBat: vi.fn() },
    popEl: { querySelector: (q: string) => (q === '.watch-coins' ? row : null) },
  });
  return { g, button, span, small };
}

describe('watching it', () => {
  it('pays once and sends the Coins with the save; a second tap asks for no ad', async () => {
    const rewarded = vi.fn(async () => ({ rewarded: true, shown: true, status: 'viewed' }));
    const { platform, store, set } = await darehop(rewarded);
    const { g, button, span, small } = shop(platform);
    const first = g.coinAd();
    void g.coinAd(); // double tap
    g.action('coins-close', undefined, {});
    expect(g.act).not.toHaveBeenCalled(); // the shop stays open while the ad runs
    await first;
    await g.coinAd(); // during the wait
    await platform.save(g.save);
    expect(rewarded).toHaveBeenCalledExactlyOnceWith('coins');
    expect(set.mock.calls[0][2].coinsDelta).toBe(30);
    expect(store.coins).toBe(130);
    expect(loadSave(store.value).coinAdCount).toBe(1);
    expect(button.disabled).toBe(true);
    expect(span.innerHTML).toMatch(/^Next ad in (10:00|9:59)$/);
    expect(small.textContent).toBe('+30 Coins! 4 left today');
  });
  it('closed early or no ad: no Coins, the try is not used up, and the line says why', async () => {
    for (const [r, words] of [[{ rewarded: false, shown: true, status: 'dismissed' }, 'closed early'], [{ rewarded: false, shown: false, status: 'no_fill' }, 'No ad right now']] as const) {
      const { platform, set } = await darehop(async () => r);
      const { g, button, small } = shop(platform);
      await g.coinAd();
      expect(platform.coins(g.save)).toBe(100);
      expect(set).not.toHaveBeenCalled();
      expect(coinAdState(g.save, new Date())).toMatchObject({ ready: true, left: 5 });
      expect(button.disabled).toBe(false);
      expect(small.textContent).toContain(words);
      g.refreshCoinAd(); // the timer leaves the message
      expect(small.textContent).toContain(words);
    }
  });
  it('another tab saved first: its Coin ad counts here too', async () => {
    const { platform, store } = await darehop(vi.fn());
    const { g } = shop(platform);
    const other = newSave();
    claimCoinAd(other, new Date());
    store.value = other;
    store.revision = 7;
    g.save.classic.wins = 1; // something to save: an untouched new save is not written
    await platform.save(g.save);
    expect(loadSave(store.value).coinAdCount).toBe(1);
    expect(coinAdState(g.save, new Date())).toMatchObject({ ready: false, left: 4 });
  });
  it('Reset game data keeps the limit', async () => {
    const { platform } = await darehop(vi.fn());
    const { g } = shop(platform);
    claimCoinAd(g.save, new Date());
    g.save.unlocked = 9;
    g.resetSave();
    expect(g.save.unlocked).toBe(1);
    expect(coinAdState(g.save, new Date())).toMatchObject({ ready: false, left: 4 });
  });
});
