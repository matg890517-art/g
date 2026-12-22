// DareHop ads (SDK 1.2): when the ad second chance is offered, the platform wrapper, and the game's two ad moments.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AD_CHANCES, adChanceOffered, BREAK_AD_MIN_SECONDS, COINS, secondChancePrice } from '../src/core/content';
import { classicCpu } from '../src/core/cpu';
import { Match } from '../src/core/match';
import { newSave } from '../src/core/save';
import { Game } from '../src/game';
import { Platform } from '../src/platform/platform';
import { chanceBtn } from '../src/ui/views';
import { REWARD_AD_WAIT_MS } from '../src/core/coin-ad';

describe('ad second chance offer', () => {
  it('only after the free one, once per match, and only where DareHop shows ads', () => {
    expect(adChanceOffered(0, 0, true)).toBe(false);
    expect(adChanceOffered(1, 0, true)).toBe(true);
    expect(adChanceOffered(1, AD_CHANCES, true)).toBe(false);
    expect(adChanceOffered(1, 0, false)).toBe(false);
  });
  it('the ad one stands in place of the Coin one, never both', () => {
    const ad = chanceBtn(30, true, true);
    expect(ad).not.toContain('data-a="second-chance"');
    expect(ad).not.toMatch(/Coins/);
    expect(ad).toContain('data-a="watch-chance"');
    expect(chanceBtn(30, true, false)).toContain('data-a="second-chance"');
    expect(chanceBtn(30, true, false)).not.toContain('watch-chance');
  });
  it('greyed with "Next ad in m:ss" while the wait runs', () => {
    expect(chanceBtn(30, true, true, 119_100)).toMatch(/disabled>.*Next ad in 2:00/);
    expect(chanceBtn(30, true, true, 0)).not.toContain('disabled');
  });
});

async function platformWith(ads: unknown) {
  vi.stubGlobal('window', {
    DareHop: {
      mode: 'host', ads, on: () => () => {},
      init: async () => ({ environment: 'portal', settings: { muted: false }, player: { status: 'guest' }, capabilities: [] }),
    },
  });
  const p = new Platform();
  await p.init();
  return p;
}
afterEach(() => vi.unstubAllGlobals());

describe('platform ads', () => {
  it('passes the placement on and returns the answer', async () => {
    const rewarded = vi.fn(async () => ({ rewarded: true, shown: true, status: 'viewed' }));
    const brk = vi.fn(async () => ({ shown: false, status: 'too_soon' }));
    const p = await platformWith({ enabled: true, rewarded, break: brk });
    expect(p.adsEnabled).toBe(true);
    expect(await p.adRewarded('second_chance')).toEqual({ rewarded: true, shown: true, status: 'viewed' });
    expect(await p.adBreak('match_end')).toEqual({ shown: false, status: 'too_soon' });
    expect(rewarded).toHaveBeenCalledWith('second_chance');
    expect(brk).toHaveBeenCalledWith('match_end');
  });
  it('answers disabled when ads are off, on older hosts and without the SDK', async () => {
    for (const p of [await platformWith({ enabled: false, rewarded: vi.fn(), break: vi.fn() }), await platformWith(undefined), new Platform()]) {
      expect(p.adsEnabled).toBe(false);
      expect((await p.adRewarded('second_chance')).rewarded).toBe(false);
      expect((await p.adBreak('match_end')).status).toBe('disabled');
    }
  });
  it('never throws and never rewards a failed call', async () => {
    const fail = async () => Promise.reject(new Error('x'));
    const p = await platformWith({ enabled: true, rewarded: fail, break: fail });
    expect(await p.adRewarded('second_chance')).toEqual({ rewarded: false, shown: false, status: 'error' });
    expect(await p.adBreak('match_end')).toEqual({ shown: false, status: 'error' });
  });
});

/** A real lost match, played to its end point by point. */
function lost() {
  const m = new Match({ kind: 'classic', points: 7, bestOf: 1 }, classicCpu('easy'), 1);
  for (let i = 0; i < 5000 && m.phase !== 'over'; i++) {
    if (m.phase !== 'point') m.point('cpu', 'missed');
    m.step(null);
  }
  m.events.length = 0;
  m.time = BREAK_AD_MIN_SECONDS;
  return m;
}

/** A Game without its screen (no WebGL): real rules and save, fake platform and drawing. */
function bareGame(platform: object, match = lost()) {
  const g = Object.create(Game.prototype);
  const save = newSave();
  Object.assign(g, {
    platform: {
      adsEnabled: true, event: vi.fn(), save: vi.fn(), gameplay: vi.fn(),
      coins: () => save.coins, earn: (_s: unknown, n: number) => { save.coins += n; }, ...platform,
    },
    match, save, mode: { kind: 'classic', diff: 'easy', points: 7, bestOf: 1 },
    autoplay: false, adBusy: false, chancesUsed: 1, adChances: 0,
    renderHud: vi.fn(), play: vi.fn(), act: vi.fn(),
  });
  return g;
}
const button = () => { const small = { textContent: '' }; return { small, querySelector: () => small }; };

describe('watch an ad: second chance', () => {
  it('takes back the last point once, and the next Coin price stays the same', async () => {
    const g = bareGame({ adRewarded: async () => ({ rewarded: true, shown: true, status: 'viewed' }) });
    expect(g.match.won).toBe(false);
    await g.adChance(button());
    expect(g.match.phase).toBe('serve');
    expect(g.match.cpu).toBe(6);
    expect(g.play).toHaveBeenCalledOnce();
    expect(g.adChances).toBe(1);
    expect(secondChancePrice(g.chancesUsed)).toBe(COINS.secondChanceBase);
    expect(g.adBusy).toBe(false);
  });
  it('closed early or no ad: still lost, and the button says why', async () => {
    for (const [r, words] of [[{ rewarded: false, shown: true, status: 'dismissed' }, 'closed early'], [{ rewarded: false, shown: false, status: 'no_fill' }, 'No ad right now']] as const) {
      const g = bareGame({ adRewarded: async () => r });
      const b = button();
      await g.adChance(b);
      expect(g.match.won).toBe(false);
      expect(g.adChances).toBe(0);
      expect(g.play).not.toHaveBeenCalled();
      expect(b.small.textContent).toContain(words);
    }
  });
  it('other buttons wait while the ad runs', async () => {
    let answer!: (r: unknown) => void;
    const g = bareGame({ adRewarded: () => new Promise((res) => { answer = res; }) });
    const running = g.adChance(button());
    g.action('home', undefined, button());
    g.action('second-chance', undefined, button());
    expect(g.act).not.toHaveBeenCalled();
    answer({ rewarded: false, shown: false, status: 'no_fill' });
    await running;
    g.action('home', undefined, button());
    expect(g.act).toHaveBeenCalledOnce();
  });
});

describe('break ad between matches', () => {
  const flush = () => new Promise((r) => setTimeout(r, 0));
  it('asks once before the next match, pays the loss once, and always goes on', async () => {
    for (const status of ['viewed', 'dismissed', 'too_soon', 'no_fill', 'disabled', 'error']) {
      const adBreak = vi.fn(async () => ({ shown: status === 'viewed', status }));
      const g = bareGame({ adBreak });
      g.action('classic-start', undefined, button());
      await flush();
      expect(adBreak).toHaveBeenCalledExactlyOnceWith('match_end');
      expect(g.act).toHaveBeenCalledOnce();
      expect(g.save.classic.losses).toBe(1);
      expect(g.settleLoss()).toBe(false);
      expect(g.save.coins).toBe(newSave().coins + COINS.classicLoss);
    }
  });
  it('none after a quick match, on Restart, from the menus, on the way Home or with autoplay', async () => {
    const adBreak = vi.fn(async () => ({ shown: false, status: 'too_soon' }));
    const quick = bareGame({ adBreak });
    quick.match.time = BREAK_AD_MIN_SECONDS - 1;
    const menu = bareGame({ adBreak });
    menu.mode = { kind: 'menu' };
    const auto = bareGame({ adBreak });
    auto.autoplay = true;
    const other = bareGame({ adBreak });
    for (const g of [quick, menu, auto]) g.action('classic-start', undefined, button());
    other.action('restart', undefined, button());
    other.action('home', undefined, button());
    await flush();
    expect(adBreak).not.toHaveBeenCalled();
    for (const g of [quick, menu, auto]) expect(g.act).toHaveBeenCalledOnce();
    expect(other.act).toHaveBeenCalledTimes(2);
  });
});

it('no class or id starts with ad-: ad blockers hide such elements', () => {
  const src = ['src/game.ts', 'src/ui/views.ts', 'src/ui/style.css'].map((f) => readFileSync(f, 'utf8')).join('\n');
  expect(src).not.toMatch(/["'\s.#]ads?-[a-z]/);
});

describe('2-minute wait between reward ads', () => {
  afterEach(() => vi.useRealTimers());
  const viewed = { rewarded: true, shown: true, status: 'viewed' };
  it('starts only after an ad watched to the end, lasts 120 s, and blocks the next ad meanwhile', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 20, 12));
    expect(REWARD_AD_WAIT_MS).toBeGreaterThanOrEqual(120_000);
    const adRewarded = vi.fn(async () => viewed);
    const g = bareGame({ adRewarded });
    await g.adChance(button());
    expect(g.rewardWait()).toBe(REWARD_AD_WAIT_MS);
    // the next lost match: the ad waits
    const next = bareGame({ adRewarded });
    Object.assign(next, { lastRewardAt: g.lastRewardAt });
    await next.adChance(button());
    expect(adRewarded).toHaveBeenCalledOnce();
    expect(next.match.won).toBe(false);
    expect(next.coinAdNow()).toMatchObject({ ready: false, waitMs: REWARD_AD_WAIT_MS });
    vi.setSystemTime(Date.now() + REWARD_AD_WAIT_MS);
    expect(next.rewardWait()).toBe(0);
    await next.adChance(button());
    expect(adRewarded).toHaveBeenCalledTimes(2);
    expect(next.match.phase).toBe('serve');
  });
  it('closed early or no ad: no reward and no wait', async () => {
    for (const r of [{ rewarded: false, shown: true, status: 'dismissed' }, { rewarded: false, shown: false, status: 'no_fill' }]) {
      const g = bareGame({ adRewarded: async () => r });
      await g.adChance(button());
      expect(g.match.won).toBe(false);
      expect(g.rewardWait()).toBe(0);
    }
  });
});
