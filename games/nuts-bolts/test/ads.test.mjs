// DareHop ads (src/offers.js, src/platform.js): offers, limits, saves, and the game's own Session.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Matter as M } from '../tools/matter.mjs';
import { Session } from '../src/game.js';
import { LEVELS } from '../src/levels.js';
import { CONTINUE, levelMode } from '../src/modes.js';
import { AD_CONTINUES, BREAK_AD_MIN_S, COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS, REWARD_AD_WAIT_MS, breakAdFits, canWatchContinue, claimCoinAd, clock, coinAdState, createOffers, mergeCoinAds, rewardAdWait } from '../src/offers.js';
import { createPlatform } from '../src/platform.js';
import { SAVE_KEY, defaults, loadLocal } from '../src/save.js';

const VIEWED = { rewarded: true, shown: true, status: 'viewed' };
const EARLY = { rewarded: false, shown: true, status: 'dismissed' };
const NO_FILL = { rewarded: false, shown: false, status: 'no_fill' };
const T = new Date(2026, 11, 15, 12, 0);
const after = (ms, from = T) => new Date(from.getTime() + ms);

const newSession = (n = 2) => new Session(M, n, LEVELS[n - 1], new Proxy({}, { get: () => () => {} }));
// A platform that answers every ad with `answer` and writes down what was asked.
function host(answer, adsEnabled = true) {
  const asked = [], events = [];
  const ad = kind => async placement => { asked.push(kind + ':' + placement); return answer; };
  return { adsEnabled, asked, events, adBreak: ad('break'), adRewarded: ad('rewarded'), event: (n, d) => events.push([n, d]) };
}

// ---- break ad
test('played counts real play only: from the first tap, not while paused, not after the end', () => {
  const s = newSession();
  s.update(0.05); assert.equal(s.played, 0);
  s.firstTouch = true; s.update(0.05); s.update(0.05);
  s.paused = true; s.update(0.05);
  assert.ok(Math.abs(s.played - 0.1) < 1e-9);
  s.paused = false; s.ended = true; s.update(0.05);
  assert.ok(Math.abs(s.played - 0.1) < 1e-9);
});
test('break ad: asked once after a finished level of 20 s or more, and the next level always starts', async () => {
  for (const a of [VIEWED, EARLY, NO_FILL, ...['too_soon', 'busy', 'error', 'disabled'].map(status => ({ ...NO_FILL, status }))]) {
    const h = host(a), s = newSession(), locks = [];
    s.ended = true; s.played = BREAK_AD_MIN_S;
    let went = 0;
    const o = createOffers(h, on => locks.push(on));
    const first = o.nextLevel(s, () => went++);
    assert.equal(o.busy, true);
    await Promise.all([first, o.nextLevel(s, () => went++)]);   // a second tap does nothing
    assert.deepEqual(h.asked, ['break:level_end']);
    assert.equal(went, 1);
    assert.deepEqual(locks, [true, false]);
    assert.equal(o.busy, false);
  }
});
test('break ad: none after a short level, during play or without ads; the level starts at once', () => {
  const s = newSession(); s.played = 100;
  assert.equal(breakAdFits(s), false, 'still playing');
  s.ended = true; assert.equal(breakAdFits(s), true);
  const short = newSession(); short.ended = true; short.played = BREAK_AD_MIN_S - 1;
  for (const [h, x] of [[host(VIEWED), short], [host(VIEWED, false), s]]) {
    let went = 0;
    createOffers(h).nextLevel(x, () => went++);
    assert.equal(went, 1); assert.deepEqual(h.asked, []);
  }
});

// ---- continue
test('continue ad: from the first time, once per attempt, only with ads; the price stays 75', async () => {
  for (const n of [2, 4]) {
    const s = newSession(n), kind = levelMode(n), C = CONTINUE[kind], h = host(VIEWED), o = createOffers(h);
    const left = () => (kind === 'move' ? s.movesLeft : s.timer);
    const before = left(), add = () => (kind === 'move' ? s.addMoves(C.add) : s.addTime(C.add));
    assert.equal(canWatchContinue(s, false), false);
    assert.equal(canWatchContinue(s, true), true);
    assert.equal(await o.continueLevel(s, add, () => true), null);
    assert.equal(left() - before, kind === 'move' ? 5 : 60);
    assert.equal(s.bought, C.add, 'does not count for stars');
    assert.equal(s.used, 0, 'costs no star');
    assert.equal(s.adContinues, AD_CONTINUES);
    assert.equal(canWatchContinue(s, true), false);
    await o.continueLevel(s, add, () => true);
    assert.deepEqual(h.asked, ['rewarded:continue']);
    assert.equal(C.cost, 75);
    assert.equal(canWatchContinue(newSession(n), true), true, 'a new attempt has its own');
  }
});
test('continue ad: closed early or no ad gives nothing and uses nothing up', async () => {
  for (const [a, line] of [[EARLY, 'adEarly'], [NO_FILL, 'adNone']]) {
    const s = newSession(); let added = 0;
    assert.equal(await createOffers(host(a)).continueLevel(s, () => added++, () => true), line);
    assert.equal(added, 0);
    assert.equal(canWatchContinue(s, true), true);
  }
});
test('continue ad: two taps ask once, and a reward never reaches another level', async () => {
  const s = newSession(), h = host(VIEWED), o = createOffers(h); let added = 0;
  await Promise.all([o.continueLevel(s, () => added++, () => false), o.continueLevel(s, () => added++, () => false)]);
  assert.deepEqual(h.asked, ['rewarded:continue']);
  assert.equal(added, 0); assert.equal(s.adContinues, 0);
});

// ---- the 2-minute wait between reward ads
test('reward ads: 2 minutes after a continue watched to the end, shared with the diamond ad', async () => {
  assert.equal(REWARD_AD_WAIT_MS, 120_000);
  const save = defaults(), s = newSession(), h = host(VIEWED), o = createOffers(h, () => {}, () => save);
  const t0 = Date.now();
  assert.equal(await o.continueLevel(s, () => {}, () => true), null);
  assert.ok(save.rewardAdAt >= t0, 'the wait starts');
  const wait = rewardAdWait(save, new Date());
  assert.ok(wait > 119_000 && wait <= 120_000);
  assert.equal(clock(wait), '2:00');
  // a new attempt has its continue again, but the ad waits; the diamond ad waits too
  assert.equal(await o.continueLevel(newSession(), () => {}, () => true), null);
  assert.deepEqual(h.asked, ['rewarded:continue']);
  assert.equal(coinAdState(save, new Date()).ready, false);
  assert.equal(await o.diamonds(() => save), null);
  assert.equal(rewardAdWait(save, new Date(save.rewardAdAt + REWARD_AD_WAIT_MS)), 0);
  assert.equal(rewardAdWait(save, new Date(save.rewardAdAt - 3600_000)), REWARD_AD_WAIT_MS, 'a clock set back never waits longer');
});
test('reward ads: a closed-early or missing ad starts no wait', async () => {
  for (const a of [EARLY, NO_FILL]) {
    const save = defaults(), o = createOffers(host(a), () => {}, () => save);
    await o.continueLevel(newSession(), () => {}, () => true);
    await o.diamonds(() => save);
    assert.equal(save.rewardAdAt, 0);
    assert.equal(rewardAdWait(save, new Date()), 0);
  }
});
test('reward ads: a diamond ad also starts the 2-minute wait, and two saves keep the later one', () => {
  const a = defaults(), b = defaults();
  claimCoinAd(a, T);
  assert.equal(a.rewardAdAt, T.getTime());
  assert.equal(rewardAdWait(a, after(1000)), 119_000);
  assert.equal(mergeCoinAds({ ...b }, a).rewardAdAt, T.getTime());
  assert.equal(mergeCoinAds({ ...a }, {}).rewardAdAt, T.getTime());
});
test('main.js: Out of time / moves gives the ad continue only by ad, with "Next ad in" while waiting', () => {
  const main = readFileSync('src/main.js', 'utf8');
  const cont = main.slice(main.indexOf('function openContinue('), main.indexOf('function openOutOfTime('));
  assert.match(cont, /\$\{byAd \? `<div class="row"><button class="btn orange md" data-k="watch"><\/button><\/div>`\s*: `\$\{costPill\(C\.cost\)\}/, 'no diamond price beside the ad');
  assert.match(cont, /t\('adNext'\)/);
  assert.match(cont, /b\.disabled = wait > 0/);
});

// ---- diamond ad
test('diamond ad: 25 diamonds, 5 a day, 10 minutes apart', () => {
  assert.deepEqual([COIN_AD_COINS, COIN_AD_PER_DAY, COIN_AD_WAIT_MS], [25, 5, 600_000]);
  const s = defaults();
  assert.deepEqual(coinAdState(s, T), { ready: true, left: 5, waitMs: 0 });
  assert.equal(claimCoinAd(s, T), 25);
  assert.deepEqual(coinAdState(s, T), { ready: false, left: 4, waitMs: 600_000 });
  assert.equal(claimCoinAd(s, after(599_999)), 0);
  let got = 25; for (let i = 1; i < 20; i++) got += claimCoinAd(s, after(i * 600_000));
  assert.equal(got, 125);
  assert.deepEqual(coinAdState(s, after(6 * 3600_000)), { ready: false, left: 0, waitMs: 0 });
  assert.deepEqual(coinAdState(s, new Date(2026, 11, 16, 0, 1)), { ready: true, left: 5, waitMs: 0 });
});
test('diamond ad: midnight keeps the wait; a clock set back gives nothing', () => {
  const s = defaults();
  claimCoinAd(s, new Date(2026, 11, 15, 23, 58));
  assert.deepEqual(coinAdState(s, new Date(2026, 11, 16, 0, 1)), { ready: false, left: 5, waitMs: 420_000 });
  assert.equal(claimCoinAd(s, new Date(2026, 11, 14, 12, 0)), 0);
});
test('diamond ad: an older or broken browser save still loads', () => {
  for (const extra of [{}, { coinAdAt: null, coinAdDay: 'x' }]) {
    const { coinAdAt, coinAdDay, coinAdCount, ...old } = defaults();
    const s = loadLocal({ getItem: () => JSON.stringify({ ...old, coins: 7, ...extra }) });
    assert.equal(s.coins, 7);
    assert.deepEqual(coinAdState(s, T), { ready: true, left: 5, waitMs: 0 });
  }
});
test('diamond ad: two saves merge to the stricter limit, either way round', () => {
  const a = defaults(), b = defaults();
  claimCoinAd(a, T); claimCoinAd(a, after(600_000)); claimCoinAd(b, after(-86_400_000));
  for (const m of [mergeCoinAds({ ...a }, b), mergeCoinAds({ ...b }, a)]) {
    const st = coinAdState(m, after(600_000));
    assert.deepEqual([st.ready, st.left], [false, 3]);
  }
  assert.equal(coinAdState(mergeCoinAds({ ...a }, {}), after(600_000)).left, 3, 'an older save on the other side');
});
test('diamond ad: closed early or no ad gives nothing; two taps ask once', async () => {
  for (const [a, line] of [[EARLY, 'adEarly'], [NO_FILL, 'adNone']]) {
    const s = defaults(), h = host(a), o = createOffers(h);
    const [r, second] = await Promise.all([o.diamonds(() => s), o.diamonds(() => s)]);
    assert.deepEqual(r, { coins: 0, line }); assert.equal(second, null);
    assert.deepEqual(h.asked, ['rewarded:coins']);
    assert.equal(coinAdState(s, new Date()).left, 5);
  }
});
test('countdown text', () => assert.deepEqual([600_000, 599_001, 61_000, 9_000, 1].map(clock), ['10:00', '10:00', '1:01', '0:09', '0:01']));

// ---- the platform with a fake DareHop: revision-checked storage and a Coin balance
function fakeDareHop(ads, value = null) {
  const D = { coins: 100, rev: value ? 1 : 0, value, deltas: [] };
  D.sdk = {
    mode: 'host', ads, on() {},
    init: async () => ({ environment: 'portal', capabilities: ['storage.read', 'storage.write', 'economy.balance.read'], player: { status: 'signed_in', storage: 'cloud' }, settings: {} }),
    economy: { getCoins: async () => ({ coins: D.coins }) },
    storage: {
      get: async () => ({ value: D.value && structuredClone(D.value), revision: D.rev }),
      set: async (key, v, o) => {
        assert.equal(key, SAVE_KEY);
        if (o.expectedRevision !== D.rev) throw Object.assign(new Error('conflict'), { code: 'save_conflict' });
        D.value = structuredClone(v); D.rev++;
        if (o.coinsDelta) { D.coins += o.coinsDelta; D.deltas.push(o.coinsDelta); }
        return { revision: D.rev, coins: D.coins };
      },
    },
  };
  return D;
}
const settle = () => new Promise(r => setTimeout(r, 20));

test('diamond ad on DareHop: the diamonds go out once as coinsDelta, with the limit in the same save', async () => {
  const D = fakeDareHop({ enabled: true, rewarded: async () => VIEWED, break: async () => NO_FILL }, { ...defaults(), welcomed: true });
  const p = createPlatform(D.sdk); await p.init();
  const r = await createOffers(p).diamonds(() => p.state());
  assert.deepEqual(r, { coins: 25, line: null });
  p.addCoins(r.coins); p.commit(); await settle();
  p.flush(); await settle();
  assert.deepEqual(D.deltas, [25]);
  assert.equal(p.coins(), 125);
  assert.equal(D.value.coinAdCount, 1);
});
test('a save conflict keeps the other device\'s limit', async () => {
  const D = fakeDareHop(undefined, { ...defaults(), welcomed: true });
  const one = createPlatform(D.sdk), two = createPlatform(D.sdk);
  await one.init(); await two.init();
  claimCoinAd(one.state(), T); one.save(); one.commit(); await settle();
  two.state().maxLevel = 9; two.save(); two.commit(); await settle();
  assert.equal(D.value.maxLevel, 9);
  for (const s of [D.value, two.state()]) assert.equal(coinAdState(s, T).left, 4);
});
test('platform: passes placements on; disabled, missing and failing ads never reward or throw', async () => {
  const asked = [], ok = { enabled: true, rewarded: async x => { asked.push(x); return VIEWED; }, break: async x => { asked.push(x); return { shown: false, status: 'too_soon' }; } };
  const p = createPlatform(fakeDareHop(ok).sdk);
  assert.equal(p.adsEnabled, false, 'not before init');
  await p.init();
  assert.equal(p.adsEnabled, true);
  assert.deepEqual(await p.adRewarded('continue'), VIEWED);
  assert.deepEqual(await p.adBreak('level_end'), { rewarded: false, shown: false, status: 'too_soon' });
  assert.deepEqual(asked, ['continue', 'level_end']);
  for (const sdk of [fakeDareHop({ ...ok, enabled: false }).sdk, fakeDareHop(undefined).sdk, null]) {
    const q = createPlatform(sdk); await q.init();
    assert.equal(q.adsEnabled, false);
    assert.equal((await q.adRewarded('coins')).rewarded, false);
    assert.equal((await q.adBreak('level_end')).status, 'disabled');
  }
  const bad = async () => { throw new Error('x'); };
  const f = createPlatform(fakeDareHop({ enabled: true, rewarded: bad, break: bad }).sdk); await f.init();
  assert.equal((await f.adRewarded('coins')).rewarded, false);
  assert.equal((await f.adBreak('level_end')).status, 'error');
});

test('main.js: break ads only from Win and Failed; texts exist in every language; no name an ad blocker hides', () => {
  const main = readFileSync('src/main.js', 'utf8'), i18n = readFileSync('src/i18n.js', 'utf8');
  assert.equal(main.match(/afterBreak\(/g).length, 3);            // its definition, Next, Retry
  for (const k of ['watchAd', 'adLeft', 'adNext', 'adTomorrow', 'adUsedUp', 'adEarly', 'adNone']) assert.equal(i18n.split(` ${k}: "`).length - 1, 7, k);
  assert.doesNotMatch(main + readFileSync('style.css', 'utf8'), /["'\s.#]ads?-[a-z]/);
});
