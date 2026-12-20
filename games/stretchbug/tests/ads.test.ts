// DareHop ads (SDK 1.2): the hint ad, the break ad between levels, the Coin ad and its limit.
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { claimCoinAd, clock, COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS, coinAdLabel, coinAdState, type CoinAdLimit } from '../src/coin-ad-limit';
import type { RunHelp } from '../src/rules/engine';

const VIEWED = { rewarded: true, shown: true, status: 'viewed' };
const CLOSED = { rewarded: false, shown: true, status: 'dismissed' };
const NO_FILL = { rewarded: false, shown: false, status: 'no_fill' };
const T = new Date(2026, 11, 15, 12, 0);
const after = (ms: number) => new Date(T.getTime() + ms);

/** A fake DareHop with these ads; the game's modules are loaded fresh and connected to it. */
async function game(ads: unknown, opts: { coins?: number } = {}) {
  vi.resetModules();
  const on: Record<string, (d: unknown) => void> = {};
  const dh = { revision: 0, value: null as unknown, coins: opts.coins ?? 100 };
  const sdk = {
    mode: 'host', ads,
    init: async () => ({
      environment: 'portal', settings: { muted: false }, player: { status: 'signed_in', storage: 'cloud' },
      capabilities: ['storage.read', 'storage.write', 'economy.balance.read', 'analytics.event'],
    }),
    on: (name: string, fn: (d: unknown) => void) => { on[name] = fn; },
    game: { gameplayStart: vi.fn(), gameplayStop: vi.fn(), start: vi.fn(), end: vi.fn() },
    sessionStart: vi.fn(), sessionEnd: vi.fn(),
    analytics: { event: vi.fn(async () => ({})) },
    economy: { getCoins: async () => ({ coins: dh.coins }) },
    storage: {
      get: async () => ({ value: dh.value, revision: dh.revision }),
      set: async (_k: string, value: unknown, o: { expectedRevision: number; coinsDelta?: number }) => {
        if (o.expectedRevision !== dh.revision) throw Object.assign(new Error('x'), { code: 'save_conflict' });
        dh.value = structuredClone(value); dh.revision++; dh.coins += o.coinsDelta ?? 0;
        return { revision: dh.revision, coins: dh.coins };
      },
    },
  };
  vi.stubGlobal('window', { DareHop: sdk });
  const { platform } = await import('../src/platform/darehop');
  const A = await import('../src/ads');
  const save = await import('../src/save');
  const { wallet } = await import('../src/coins');
  const engine = await import('../src/rules/engine');
  await platform.init({ mute() {}, pause() {}, resume() {} });
  await save.loadProgress();
  save.getProgress().coinGift = true;
  await wallet.setup(save.getProgress());
  return { ...A, ...save, ...engine, platform, wallet, sdk, dh, emit: (n: string) => on[n]({}) };
}
const answers = (r: unknown) => ({ enabled: true, rewarded: vi.fn(async () => r), break: vi.fn(async () => r) });
const lock = vi.fn();
beforeEach(() => lock.mockClear());
afterEach(() => vi.unstubAllGlobals());

describe('platform', () => {
  it('passes the placement on; off, older hosts and failing calls never reward and never throw', async () => {
    const ads = answers(VIEWED);
    let g = await game(ads);
    expect(await g.platform.adRewarded('hint')).toEqual(VIEWED);
    expect(ads.rewarded).toHaveBeenCalledWith('hint');
    for (const off of [undefined, { ...answers(VIEWED), enabled: false }]) {
      g = await game(off);
      expect(g.platform.adsEnabled).toBe(false);
      expect(await g.platform.adRewarded('hint')).toEqual({ rewarded: false, shown: false, status: 'disabled' });
      expect((await g.platform.adBreak('level_end')).status).toBe('disabled');
    }
    const fail = async () => { throw new Error('x'); };
    g = await game({ enabled: true, rewarded: fail, break: fail });
    expect(await g.platform.adRewarded('hint')).toEqual({ rewarded: false, shown: false, status: 'error' });
    expect(await g.platform.adBreak('level_end')).toEqual({ shown: false, status: 'error' });
  });
  it('gameplayStart waits until DareHop resumes the game, and a stop meanwhile cancels it', async () => {
    const g = await game(answers(VIEWED));
    const starts = g.sdk.game.gameplayStart;
    g.platform.firstInput();
    g.emit('pause'); g.platform.gameplay(true);
    expect(starts).not.toHaveBeenCalled();
    g.emit('resume');
    expect(starts).toHaveBeenCalledTimes(1);
    g.platform.gameplay(false);
    g.emit('pause'); g.platform.gameplay(true); g.platform.gameplay(false); g.emit('resume');
    expect(starts).toHaveBeenCalledTimes(1);
  });
  it('play time: starts on the first move, stops at pause and level end, again on Resume; no rounds or scores', async () => {
    const g = await game(answers(VIEWED));
    const { gameplayStart: starts, gameplayStop: stops } = g.sdk.game;
    g.platform.levelStart();
    g.platform.gameplay(true); // the level is open, nobody has moved yet
    expect(starts).not.toHaveBeenCalled();
    g.platform.firstInput();
    g.platform.firstInput();
    g.platform.gameplay(true);
    expect(starts).toHaveBeenCalledTimes(1);
    g.platform.gameplay(false); // Pause menu
    g.platform.gameplay(true); // Resume
    g.emit('pause'); g.platform.gameplay(false); // DareHop's pause (Play.onPlatformPause)
    g.emit('resume');
    expect([starts.mock.calls.length, stops.mock.calls.length]).toEqual([2, 2]);
    g.platform.gameplay(true); // Resume
    g.platform.gameplay(false); // level won or stuck
    expect([starts.mock.calls.length, stops.mock.calls.length]).toEqual([3, 3]);
    g.platform.levelStart(); // the next level waits for its first move again
    g.platform.gameplay(true);
    expect(starts).toHaveBeenCalledTimes(3);
    for (const f of [g.sdk.game.start, g.sdk.game.end, g.sdk.sessionStart, g.sdk.sessionEnd]) expect(f).not.toHaveBeenCalled();
  });
});

describe('watch ad for a hint', () => {
  it('offered once per visit to a level, only where ads are on and never while testing', async () => {
    const g = await game(answers(VIEWED));
    const v = g.newVisit();
    expect(g.hintAdOffered(v, false)).toBe(true);
    expect(g.hintAdOffered(v, true)).toBe(false);
    expect(await g.watchForHint(v, 3, () => true, lock)).toEqual({ hint: true, note: '' });
    expect(g.hintAdOffered(v, false)).toBe(false);
    expect(await g.watchForHint(v, 3, () => true, lock)).toBeNull();
    expect(g.wallet.balance).toBe(100);                    // the ad costs no Coins
    const old = await game(undefined);
    expect(old.hintAdOffered(old.newVisit(), false)).toBe(false);
  });
  it('closed early or no ad: no hint, not used up, and the player reads why', async () => {
    for (const [r, words] of [[CLOSED, 'closed early'], [NO_FILL, 'No ad right now']] as const) {
      const g = await game(answers(r)); const v = g.newVisit();
      expect(await g.watchForHint(v, 3, () => true, lock)).toEqual({ hint: false, note: expect.stringContaining(words) });
      expect(g.hintAdOffered(v, false)).toBe(true);
    }
  });
  it('a hint counts for the stars however it was paid, and goes on from the last step', async () => {
    const { takeHint, starsFor, starsReason } = await game(undefined);
    const help: RunHelp = { tries: 1, undoUsed: false, hintUsed: false };
    expect(starsFor(help)).toBe(3);
    expect([takeHint(help, 0), takeHint(help, 1), takeHint(help, 2), takeHint(help, 3)]).toEqual([1, 2, 3, 3]);
    expect(starsFor(help)).toBe(1);
    expect(starsReason(help)).toBe('Hint used');
    // Play has one place that shows a hint, for both the Coin button and the ad button
    const play = readFileSync('src/scenes/Play.ts', 'utf8');
    expect(play.match(/takeHint\(this\.help, app\.hintStage\)/g)).toHaveLength(1);
    expect(play.match(/await this\.playHint\(\)/g)).toHaveLength(2);
  });
  it('a double tap asks for one ad, input is locked meanwhile, and another level never gets the hint', async () => {
    let answer!: (r: unknown) => void;
    const ads = { enabled: true, rewarded: vi.fn(() => new Promise((res) => { answer = res; })), break: vi.fn() };
    const g = await game(ads); const v = g.newVisit(); v.slides = 9;
    let there = true;
    const first = g.watchForHint(v, 3, () => there, lock);
    expect(g.adBusy()).toBe(true);
    expect(await g.watchForHint(v, 3, () => there, lock)).toBeNull();
    expect(await g.watchForCoins(lock)).toBeNull();
    expect(await g.breakAd(v, 3, false, lock)).toBe(false);
    expect(ads.rewarded).toHaveBeenCalledTimes(1);
    expect(lock.mock.calls).toEqual([[true]]);
    there = false; answer(VIEWED);
    expect(await first).toBeNull();
    expect(v.hintAds).toBe(0);
    expect(lock.mock.calls).toEqual([[true], [false]]);
    expect(g.adBusy()).toBe(false);
  });
});

describe('break ad between levels', () => {
  it('asked once, and the next level starts whatever the answer', async () => {
    for (const status of ['viewed', 'dismissed', 'too_soon', 'no_fill', 'disabled', 'busy', 'error']) {
      const ads = answers({ shown: status === 'viewed', status });
      const g = await game(ads);
      expect(await g.breakAd({ slides: g.BREAK_MIN_SLIDES, hintAds: 0 }, 1, false, lock)).toBe(true);
      expect(ads.break.mock.calls).toEqual([['level_end']]);
    }
  });
  it('none after a very short try or while testing', async () => {
    const ads = answers(VIEWED); const g = await game(ads);
    expect(await g.breakAd({ slides: g.BREAK_MIN_SLIDES - 1, hintAds: 0 }, 1, false, lock)).toBe(true);
    expect(await g.breakAd({ slides: 20, hintAds: 0 }, 1, true, lock)).toBe(true);
    expect(ads.break).not.toHaveBeenCalled();
  });
  it('only Next and Retry on Level Complete ask; Stuck and Restart never do', () => {
    const play = readFileSync('src/scenes/Play.ts', 'utf8');
    expect(play.match(/this\.playAfterBreak\(/g)).toHaveLength(2);
    expect(play.match(/[^.\w]breakAd\(/g)).toHaveLength(1);
  });
});

describe('Coin ad', () => {
  it('30 Coins, 5 a day, 10 minutes apart; a save without the limit can watch one', () => {
    expect([COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS]).toEqual([30, 5, 600_000]);
    const p: CoinAdLimit = {};
    expect(coinAdState(p, T)).toEqual({ ready: true, left: 5, waitMs: 0 });
    expect(claimCoinAd(p, T)).toBe(30);
    expect(coinAdState(p, T)).toEqual({ ready: false, left: 4, waitMs: 600_000 });
    expect(claimCoinAd(p, after(599_999))).toBe(0);
    let got = 30;
    for (let i = 1; i < 12; i++) got += claimCoinAd(p, after(i * 600_000));
    expect(got).toBe(150);
    expect(coinAdState(p, after(6 * 3600_000))).toEqual({ ready: false, left: 0, waitMs: 0 });
    expect(coinAdState(p, new Date(2026, 11, 16, 0, 1)).left).toBe(5);
  });
  it('midnight does not skip the wait, and a clock set back gives nothing', () => {
    const late: CoinAdLimit = {};
    claimCoinAd(late, new Date(2026, 11, 15, 23, 58));
    expect(coinAdState(late, new Date(2026, 11, 16, 0, 1))).toEqual({ ready: false, left: 5, waitMs: 7 * 60_000 });
    const p: CoinAdLimit = {};
    claimCoinAd(p, T);
    expect(claimCoinAd(p, after(-3600_000))).toBe(0);
    for (let i = 1; i < 5; i++) claimCoinAd(p, after(i * 600_000));
    expect(claimCoinAd(p, after(-86_400_000))).toBe(0);
  });
  it('texts', () => {
    expect([600_000, 599_001, 61_000, 9_000, 1].map(clock)).toEqual(['10:00', '10:00', '1:01', '0:09', '0:01']);
    expect(coinAdLabel({ ready: true, left: 5, waitMs: 0 })).toEqual({ label: 'Watch ad · +30', note: '5 left today' });
    expect(coinAdLabel({ ready: false, left: 4, waitMs: 599_000 }).label).toBe('Next ad in 9:59');
    expect(coinAdLabel({ ready: false, left: 0, waitMs: 0 }).label).toBe('Come back tomorrow');
  });
  it('pays once and reaches DareHop with the save; then it waits', async () => {
    const ads = answers(VIEWED); const g = await game(ads);
    expect(await g.watchForCoins(lock)).toEqual({ coins: 30, note: '+30 Coins!' });
    expect(await g.watchForCoins(lock)).toBeNull();
    await g.platform.store.flush();
    expect([g.dh.coins, g.wallet.balance]).toEqual([130, 130]);
    expect(g.dh.value).toMatchObject({ coinAdCount: 1 });
    expect(ads.rewarded).toHaveBeenCalledTimes(1);
  });
  it('closed early or no ad: no Coins, nothing used up', async () => {
    for (const [r, words] of [[CLOSED, 'closed early'], [NO_FILL, 'No ad right now']] as const) {
      const g = await game(answers(r));
      expect(await g.watchForCoins(lock)).toEqual({ coins: 0, note: expect.stringContaining(words) });
      expect([g.wallet.balance, coinAdState(g.getProgress()).left]).toEqual([100, 5]);
    }
  });
  it('another tab or device: the stricter limit is kept; Reset progress keeps it too', async () => {
    const g = await game(answers(VIEWED));
    const other: CoinAdLimit = {};
    claimCoinAd(other, T); claimCoinAd(other, after(600_000));
    g.dh.value = { v: 1, unlocked: 1, complete: {}, ...other }; g.dh.revision = 7;   // the other one saved meanwhile
    g.getProgress().complete['1'] = 3;
    await g.saveProgress();
    expect(g.dh.value).toMatchObject({ complete: { 1: 3 }, ...other });
    expect(coinAdState(g.getProgress(), after(600_000))).toMatchObject({ ready: false, left: 3 });
    await g.resetProgress();
    expect(g.getProgress().complete).toEqual({});
    expect(coinAdState(g.getProgress(), after(600_000))).toMatchObject({ ready: false, left: 3 });
  });
});

it('no file is named ad- or ads-: ad blockers hide such files', () => {
  const names = ['src', 'public'].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).map((f) => f.split(/[\\/]/).pop()!));
  expect(names.filter((n) => /^ads?-/.test(n))).toEqual([]);
});

describe('2-minute wait between reward ads (hint ad and Coin ad share it)', () => {
  afterEach(() => vi.useRealTimers());
  it('starts only after an ad watched to the end, lasts 120 s, and holds the next ad', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T);
    const ads = answers(VIEWED);
    const g = await game(ads);
    expect(g.REWARD_AD_WAIT_MS).toBeGreaterThanOrEqual(120_000);
    expect(g.rewardWaitMs()).toBe(0);
    expect((await g.watchForHint(g.newVisit(), 3, () => true, lock))?.hint).toBe(true);
    expect(g.rewardWaitMs()).toBe(g.REWARD_AD_WAIT_MS);
    vi.setSystemTime(after(1000));
    expect(clock(g.rewardWaitMs())).toBe('1:59'); // the Hint button reads "Next ad in 1:59"
    expect(await g.watchForHint(g.newVisit(), 4, () => true, lock)).toBeNull();
    expect(g.coinAdNow()).toMatchObject({ ready: false, waitMs: g.REWARD_AD_WAIT_MS - 1000 });
    expect(coinAdLabel(g.coinAdNow()).label).toBe('Next ad in 1:59');
    expect(await g.watchForCoins(lock)).toBeNull();
    expect(ads.rewarded).toHaveBeenCalledTimes(1);
    vi.setSystemTime(after(g.REWARD_AD_WAIT_MS));
    expect((await g.watchForCoins(lock))?.coins).toBe(COIN_AD_COINS);
    expect(await g.watchForHint(g.newVisit(), 4, () => true, lock)).toBeNull(); // the Coin ad started it again
    vi.setSystemTime(after(2 * g.REWARD_AD_WAIT_MS));
    expect((await g.watchForHint(g.newVisit(), 4, () => true, lock))?.hint).toBe(true);
    expect(g.coinAdNow().ready).toBe(false); // the Coin ad keeps its own 10 minutes
  });
  it('closed early or no ad: no reward and no wait', async () => {
    for (const r of [CLOSED, NO_FILL]) {
      const g = await game(answers(r));
      expect((await g.watchForHint(g.newVisit(), 3, () => true, lock))?.hint).toBe(false);
      expect((await g.watchForCoins(lock))?.coins).toBe(0);
      expect(g.rewardWaitMs()).toBe(0);
    }
  });
  it('Play: the Hint slot is either the ad or the Coin Hint, never both', () => {
    const play = readFileSync('src/scenes/Play.ts', 'utf8');
    expect(play).toMatch(/if \(this\.hintIsAd\) this\.hintBtn = act\([^)]*'Watch ad'/);
    expect(play.match(/priceTag\(this, hintX/g)).toHaveLength(1);
    expect(play).toContain('Next ad in ${clock(ms)}');
  });
});
