/** 1.3 DareHop ads: the break ad between runs, the ad revive, the Coin ad and its limits, the platform wrapper. */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdFlow } from '../src/adflow';
import { REWARD_AD_WAIT_MS, RewardAdWait } from '../src/engine/adwait';
import { AD_REVIVES, BREAK_AD_MIN_S, COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS, breakAdFits, canAdRevive, claimCoinAd, clock, coinAdState, mergeCoinAds, reviveCost } from '../src/engine/rules';
import { type Mode, Run } from '../src/engine/run';
import { defaultSave, migrate } from '../src/engine/save';
import { MemoryBackend, SAVE_KEY, Store } from '../src/engine/store';
import { GridWorld } from '../src/engine/world';
import { LEVELS } from '../src/levels';
import { type AdResult, platform } from '../src/platform';

const viewed: AdResult = { rewarded: true, shown: true, status: 'viewed' };
const dismissed: AdResult = { rewarded: false, shown: true, status: 'dismissed' };
const noFill: AdResult = { rewarded: false, shown: false, status: 'no_fill' };

/** A run flown without steering until it crashes (real physics). */
function crashed(mode: Mode = 'classic') {
  const r = new Run(mode, new GridWorld(LEVELS[19]), 20);
  r.launch();
  while (!r.over) r.update(1 / 60, false, false);
  expect(r.ship.crashed).toBeTruthy();
  return r;
}
const host = (answer: AdResult, adsEnabled = true) => ({ adsEnabled, event: vi.fn(), adBreak: vi.fn(async () => answer), adRewarded: vi.fn(async () => answer) });

describe('break ad between runs', () => {
  it('after a cleared level or a long enough run, never after a quick crash', () => {
    const quick = crashed();
    expect(quick.flown).toBeGreaterThan(0);
    expect(quick.flown).toBeLessThan(BREAK_AD_MIN_S);
    expect(breakAdFits(quick)).toBe(false);
    const long = crashed();
    long.flown = BREAK_AD_MIN_S;
    expect(breakAdFits(long)).toBe(true);
    const clear = new Run('classic', new GridWorld(LEVELS[19]), 20);
    expect(breakAdFits(clear)).toBe(false); // still flying: never during play
    clear.ship.finished = true;
    expect(breakAdFits(clear)).toBe(true);
  });
  it('flown counts only real flying, not the countdown', () => {
    const r = new Run('classic', new GridWorld(LEVELS[19]), 20);
    r.autoLaunch = true;
    for (let i = 0; i < 60; i++) r.update(1 / 60, false, false);
    expect(r.flown).toBe(0);
    r.launch();
    r.update(0.05, false, false);
    expect(r.flown).toBeCloseTo(0.05);
  });
  it('is asked once, and the next run always starts', async () => {
    for (const a of [viewed, dismissed, noFill, ...['too_soon', 'disabled', 'busy', 'error'].map((status) => ({ ...noFill, status }))]) {
      const h = host(a), go = vi.fn(), lock = vi.fn(), run = crashed();
      run.flown = 20;
      await new AdFlow(h).nextRun(run, false, lock, go);
      expect(h.adBreak).toHaveBeenCalledExactlyOnceWith('run_end');
      expect(go).toHaveBeenCalledOnce();
      expect(lock.mock.calls).toEqual([[true], [false]]);
    }
  });
  it('none after a short crash, with test tools, or without ads: the run starts at once', () => {
    const long = crashed();
    long.flown = 20;
    for (const [run, noAds, enabled] of [[crashed(), false, true], [long, true, true], [long, false, false]] as const) {
      const h = host(viewed, enabled), go = vi.fn();
      void new AdFlow(h).nextRun(run, noAds, vi.fn(), go);
      expect(go).toHaveBeenCalledOnce();
      expect(h.adBreak).not.toHaveBeenCalled();
    }
  });
  it('two quick taps start one run', async () => {
    const h = host(noFill), go = vi.fn(), flow = new AdFlow(h), run = crashed();
    run.flown = 20;
    await Promise.all([flow.nextRun(run, false, vi.fn(), go), flow.nextRun(run, false, vi.fn(), go)]);
    expect(h.adBreak).toHaveBeenCalledOnce();
    expect(go).toHaveBeenCalledOnce();
  });
});

describe('ad revive', () => {
  it('offered beside the Coin revive, once per run, not in Practice, only with ads', () => {
    const r = crashed();
    expect(canAdRevive(r, true)).toBe(true);
    expect(canAdRevive(r, false)).toBe(false);
    expect(canAdRevive(crashed('practice'), true)).toBe(false);
    expect(r.revive(true)).toBe(true);
    expect(canAdRevive(r, true)).toBe(false); // flying again
    while (!r.over) { r.waiting = false; r.update(1 / 60, false, false); }
    expect(r.adRevives).toBe(AD_REVIVES);
    expect(canAdRevive(r, true)).toBe(false);
  });
  it('waits while the free checkpoint continue is unused', () => {
    const r = crashed();
    r.ringCp = { x: r.ship.x - 3, y: r.ship.y };
    expect(r.canCheckpoint).toBe(true);
    expect(canAdRevive(r, true)).toBe(false);
    r.cpUsed = true;
    expect(canAdRevive(r, true)).toBe(true);
  });
  it('flies on for an ad watched to the end; the Coin price stays 50', async () => {
    const r = crashed(), back = vi.fn(), say = vi.fn();
    await new AdFlow(host(viewed)).revive(r, () => true, vi.fn(), back, say);
    expect(back).toHaveBeenCalledOnce();
    expect(say).not.toHaveBeenCalled();
    expect([!!r.ship.crashed, r.waiting, r.adRevives, r.revives, reviveCost(r.revives)]).toEqual([false, true, 1, 0, 50]);
  });
  it('closed early or no ad: still crashed, the offer stays, the player reads why', async () => {
    for (const [a, words] of [[dismissed, 'closed early'], [noFill, 'No ad right now']] as const) {
      const r = crashed(), back = vi.fn(), say = vi.fn();
      await new AdFlow(host(a)).revive(r, () => true, vi.fn(), back, say);
      expect(back).not.toHaveBeenCalled();
      expect(say.mock.calls[0][0]).toContain(words);
      expect(canAdRevive(r, true)).toBe(true);
    }
  });
  it('two taps ask once; a reward never reaches another run', async () => {
    const r = crashed(), back = vi.fn(), h = host(viewed), flow = new AdFlow(h);
    await Promise.all([flow.revive(r, () => false, vi.fn(), back, vi.fn()), flow.revive(r, () => false, vi.fn(), back, vi.fn())]);
    expect(h.adRewarded).toHaveBeenCalledExactlyOnceWith('revive');
    expect(back).not.toHaveBeenCalled();
    expect(r.adRevives).toBe(0);
  });
});

const T = new Date(2026, 11, 15, 12, 0);
const after = (ms: number, from = T) => new Date(from.getTime() + ms);

describe('Coin ad', () => {
  it('150 Coins, 5 a day, 10 minutes apart', () => {
    expect([COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS]).toEqual([150, 5, 600_000]);
  });
  it('a new player and an older or broken save can watch one', () => {
    const { coinAdAt: _a, coinAdDay: _d, coinAdCount: _c, ...old } = defaultSave();
    for (const s of [defaultSave(), migrate(old), migrate({ ...old, coinAdAt: 'x', coinAdDay: NaN })]) expect(coinAdState(s, T)).toEqual({ ready: true, left: 5, waitMs: 0 });
  });
  it('waits to the millisecond, also after a reload', () => {
    const s = defaultSave();
    expect(claimCoinAd(s, T)).toBe(150);
    const again = migrate(JSON.parse(JSON.stringify(s)));
    expect(again.coins).toBe(150);
    expect(coinAdState(again, T)).toEqual({ ready: false, left: 4, waitMs: COIN_AD_WAIT_MS });
    expect(claimCoinAd(again, after(COIN_AD_WAIT_MS - 1))).toBe(0);
    expect(claimCoinAd(again, after(COIN_AD_WAIT_MS))).toBe(150);
  });
  it('5 a day, again the next day; midnight does not skip the wait', () => {
    const s = defaultSave();
    for (let i = 0; i < 20; i++) claimCoinAd(s, after(i * COIN_AD_WAIT_MS));
    expect(s.coins).toBe(750);
    expect(coinAdState(s, after(6 * 3600_000))).toEqual({ ready: false, left: 0, waitMs: 0 });
    expect(coinAdState(s, new Date(2026, 11, 16, 0, 1))).toEqual({ ready: true, left: 5, waitMs: 0 });
    const late = defaultSave();
    claimCoinAd(late, new Date(2026, 11, 15, 23, 58));
    expect(coinAdState(late, new Date(2026, 11, 16, 0, 1))).toEqual({ ready: false, left: 5, waitMs: 7 * 60_000 });
  });
  it('a clock set back gives nothing, also one ad later', () => {
    const s = defaultSave();
    for (let i = 0; i < 5; i++) claimCoinAd(s, after(i * COIN_AD_WAIT_MS));
    expect(claimCoinAd(s, new Date(2026, 11, 14, 12, 0))).toBe(0);
    const one = defaultSave();
    claimCoinAd(one, T);
    expect(claimCoinAd(one, after(-3600_000))).toBe(0);
  });
  it('two saves: the stricter limit, either way round', () => {
    const a = defaultSave(), b = defaultSave();
    claimCoinAd(a, T);
    claimCoinAd(a, after(COIN_AD_WAIT_MS));
    claimCoinAd(b, after(-86_400_000));
    const a2 = { ...a }, b2 = { ...b };
    mergeCoinAds(a2, b);
    mergeCoinAds(b2, a);
    for (const m of [a2, b2]) expect(coinAdState(m, after(COIN_AD_WAIT_MS))).toMatchObject({ ready: false, left: 3 });
  });
  it('a save conflict takes the other tab\'s limit over', async () => {
    const b = new MemoryBackend(), one = new Store(b), two = new Store(b);
    await one.load();
    await two.load();
    claimCoinAd(one.data, T);
    await one.save();
    two.data.howToSeen = true;
    await two.save();
    const saved = migrate((await b.get(SAVE_KEY)).value);
    expect(saved.howToSeen).toBe(true);
    for (const s of [two.data, saved]) expect(coinAdState(s, T)).toMatchObject({ ready: false, left: 4 });
  });
  it('goes to DareHop Coins with the save, once', async () => {
    const b = new MemoryBackend(), s = new Store(b);
    b.coins = 20;
    await s.load();
    s.useDareCoins(20);
    const flow = new AdFlow(host(viewed));
    expect(await flow.coins(() => s.data, vi.fn())).toEqual({ coins: 150, line: '+150 Coins!' });
    await s.save();
    expect(await flow.coins(() => s.data, vi.fn())).toBeNull(); // waiting for the next one
    await s.save();
    expect([b.coins, s.data.coins]).toEqual([170, 170]);
  });
  it('closed early or no ad: no Coins, the try is not used up; two taps ask once', async () => {
    for (const a of [dismissed, noFill]) {
      const s = defaultSave(), h = host(a), flow = new AdFlow(h);
      const [r, second] = await Promise.all([flow.coins(() => s, vi.fn()), flow.coins(() => s, vi.fn())]);
      expect(h.adRewarded).toHaveBeenCalledExactlyOnceWith('coins');
      expect(second).toBeNull();
      expect(r!.line).toMatch(a.shown ? /closed early/ : /No ad right now/);
      expect([s.coins, coinAdState(s, new Date()).left]).toEqual([0, 5]);
    }
  });
  it('countdown text', () => {
    expect([600_000, 599_001, 61_000, 9_000, 1].map(clock)).toEqual(['10:00', '10:00', '1:01', '0:09', '0:01']);
  });
});

describe('platform', () => {
  afterEach(() => vi.unstubAllGlobals());
  const connect = async (ads: unknown) => {
    vi.stubGlobal('document', { hidden: false, addEventListener() {} });
    vi.stubGlobal('window', { DareHop: { mode: 'host', init: async () => ({ environment: 'portal', capabilities: [] }), on: () => () => {}, ads } });
    await platform.init();
  };
  it('passes the placement on and returns the answer', async () => {
    const rewarded = vi.fn(async () => viewed), brk = vi.fn(async () => ({ shown: false, status: 'too_soon' }));
    await connect({ enabled: true, rewarded, break: brk });
    expect(platform.adsEnabled).toBe(true);
    expect(await platform.adRewarded('revive')).toEqual(viewed);
    expect(await platform.adBreak('run_end')).toEqual({ rewarded: false, shown: false, status: 'too_soon' });
    expect(rewarded).toHaveBeenCalledWith('revive');
    expect(brk).toHaveBeenCalledWith('run_end');
  });
  it('disabled when ads are off or missing; a failed call never throws or rewards', async () => {
    for (const ads of [{ enabled: false, rewarded: vi.fn(), break: vi.fn() }, undefined]) {
      await connect(ads);
      expect(platform.adsEnabled).toBe(false);
      expect(await platform.adRewarded('revive')).toMatchObject({ rewarded: false, status: 'disabled' });
    }
    const fail = async () => Promise.reject(new Error('x'));
    await connect({ enabled: true, rewarded: fail, break: fail });
    expect(await platform.adRewarded('coins')).toMatchObject({ rewarded: false, status: 'error' });
    expect(await platform.adBreak('run_end')).toMatchObject({ shown: false, status: 'error' });
  });
});

it('the result windows use the ad flow; Pause, Home and Shop do not', () => {
  const src = readFileSync('src/scenes/Play.ts', 'utf8');
  const pause = src.slice(src.indexOf("case 'pause': {"), src.indexOf("case 'settings':"));
  expect(pause).not.toMatch(/after\(/);
  expect(src.match(/after\(\(\) =>/g)).toHaveLength(6);
});

describe('1.6: 2 minutes between reward ads', () => {
  it('starts only after an ad watched to the end', () => {
    const w = new RewardAdWait();
    w.done('dismissed', 1000); w.done('no_fill', 1000);
    expect([REWARD_AD_WAIT_MS, w.waitMs(1000), w.label(1000)]).toEqual([120_000, 0, null]);
    w.done('viewed', 1000);
    expect([w.label(1000), w.label(60_500), w.waitMs(121_000)]).toEqual(['Next ad in 2:00', 'Next ad in 1:01', 0]);
  });
  it('after an ad revive no reward ad plays for 2 minutes (revive or Coin ad)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const h = host(viewed), flow = new AdFlow(h);
      await flow.revive(crashed(), () => true, vi.fn(), vi.fn(), vi.fn());
      const r = crashed(), back = vi.fn();
      await flow.revive(r, () => true, vi.fn(), back, vi.fn());
      expect(await flow.coins(() => defaultSave(), vi.fn())).toBeNull();
      expect([h.adRewarded.mock.calls.length, back.mock.calls.length, flow.wait.label()]).toEqual([1, 0, 'Next ad in 2:00']);
      vi.setSystemTime(Date.now() + REWARD_AD_WAIT_MS);
      await flow.revive(r, () => true, vi.fn(), back, vi.fn());
      expect([h.adRewarded.mock.calls.length, back.mock.calls.length]).toEqual([2, 1]);
    } finally { vi.useRealTimers(); }
  });
  it('closed early: no revive, a short line, and no wait', async () => {
    const h = host(dismissed), flow = new AdFlow(h), r = crashed(), say = vi.fn();
    await flow.revive(r, () => true, vi.fn(), vi.fn(), say);
    expect([say.mock.calls[0][0], flow.wait.ready]).toEqual(['The ad was closed early, so no revive.', true]);
    await flow.revive(r, () => true, vi.fn(), vi.fn(), say);
    expect(h.adRewarded).toHaveBeenCalledTimes(2);
  });
  it('the crash popup shows the ad revive alone (no Coin price next to it), greyed with the countdown', () => {
    const src = readFileSync('src/scenes/Play.ts', 'utf8');
    const part = src.slice(src.indexOf('private reviveButtons('), src.indexOf('private tickAdWait('));
    const ad = part.slice(part.indexOf('const wait'));
    expect(ad).toContain("badge: 'WATCH AD'");
    expect(ad).toMatch(/label: wait, disabled: true/);
    expect(ad).not.toMatch(/reviveButton\(|price/);
  });
});
