// Ads: the limits (offers.js), the platform calls (platform.js) and the real game code (game.js) on a small fake page.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { claimCoinAd, coinAdState, coinAdWaitMs, countdown, hintOffer, keepStricterLimit, rewardAdWait, rewardAdWaitMs, rewardAdWatched } from './offers.js';

const noon = new Date(2026, 11, 15, 12, 0);
const after = ms => new Date(noon.getTime() + ms);

test('the ad hint comes after free and reserve hints, once per puzzle, only where ads are on', () => {
  const watch = (puzzle, shop, on = true) => hintOffer(puzzle, shop, on).watch;
  assert.equal(watch({hints: 1}, {reserveHints: 0}), false);
  assert.equal(watch({hints: 0}, {reserveHints: 1}), false);
  assert.equal(watch({hints: 0}, {reserveHints: 0}), true);
  assert.equal(watch({hints: 0}, {reserveHints: 0}, false), false);
  assert.equal(watch({hints: 0, adHints: 1}, {reserveHints: 0}), false);
});

test('reward ads: one 2-minute wait after a watched ad, shared by the hint and the Coin ad', () => {
  assert.equal(rewardAdWaitMs, 120_000);
  const shop = {};
  assert.equal(hintOffer({hints: 0}, shop, true, noon).waitMs, 0);
  rewardAdWatched(shop, noon);
  assert.equal(hintOffer({hints: 0}, shop, true, after(1000)).waitMs, 119_000);
  assert.equal(rewardAdWait(shop, after(rewardAdWaitMs)), 0);
  assert.equal(rewardAdWait(shop, after(-3600_000)), rewardAdWaitMs, 'a clock set back never waits longer');
  // a watched hint ad also holds the Coin ad, which is otherwise ready
  assert.deepEqual(coinAdState(shop, after(30_000)), {ready: false, left: 5, waitMs: 90_000});
  // and a Coin ad starts the shared wait too (its own 10 minutes are longer)
  const other = {};
  claimCoinAd(other, noon);
  assert.equal(other.rewardAdAt, noon.getTime());
  const merged = {};
  keepStricterLimit(merged, shop);
  assert.equal(merged.rewardAdAt, noon.getTime());
});

test('coin ads: 10 minutes apart, 5 a local day, again the next day', () => {
  const shop = {};
  assert.deepEqual(coinAdState(shop, noon), {ready: true, left: 5, waitMs: 0});
  assert.equal(claimCoinAd(shop, noon), 50);
  assert.equal(claimCoinAd(shop, after(coinAdWaitMs - 1)), 0);
  for (let i = 1; i < 9; i++) claimCoinAd(shop, after(i * coinAdWaitMs));
  assert.deepEqual(coinAdState(shop, after(6 * 3600_000)), {ready: false, left: 0, waitMs: 0});
  assert.deepEqual(coinAdState(shop, new Date(2026, 11, 16, 0, 1)), {ready: true, left: 5, waitMs: 0});
});

test('coin ads: a clock set back gives nothing, midnight does not skip the wait', () => {
  const shop = {};
  claimCoinAd(shop, new Date(2026, 11, 15, 23, 58));
  assert.equal(claimCoinAd(shop, new Date(2026, 11, 14, 12, 0)), 0);
  assert.deepEqual(coinAdState(shop, new Date(2026, 11, 16, 0, 1)), {ready: false, left: 5, waitMs: 7 * 60_000});
});

test('coin ads: the stricter limit of two saves stays, in both directions', () => {
  const make = () => {
    const today = {}, old = {};
    claimCoinAd(today, noon);
    claimCoinAd(old, after(-86_400_000));
    return [today, old];
  };
  for (const swap of [false, true]) {
    const [a, b] = swap ? make().reverse() : make();
    keepStricterLimit(a, b);
    assert.deepEqual(coinAdState(a, after(1000)), {ready: false, left: 4, waitMs: coinAdWaitMs - 1000});
  }
  assert.deepEqual([600_000, 599_001, 9_000, 1].map(countdown), ['10:00', '10:00', '0:09', '0:01']);
});

// ---------- the real game ----------

const solution = [...'534678912672195348198342567859761423426853791713924856961537284287419635345286179'].map(Number);
const viewed = {rewarded: true, shown: true, status: 'viewed'};
let runs = 0;

async function play({ads, hints = 0, reserve = 0, missing = 2, shop = {}, started = true} = {}) {
  const elements = {};
  function element() {
    const listeners = {};
    return {
      dataset: {}, style: {}, textContent: '', innerHTML: '', hidden: false, inert: false, open: false, disabled: false,
      classList: {toggle() {}, add() {}, remove() {}},
      addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
      fire(type, event = {}) { for (const fn of listeners[type] ?? []) fn(event); },
      append() {}, setAttribute() {}, focus() {}, select() {}, querySelector: () => element(),
      showModal() { this.open = true; },
      close() { if (this.open) { this.open = false; this.fire('close'); } }
    };
  }
  const page = element();
  const timers = [];
  let now = 0;
  const key = 'mayan-sudoku-v1';
  const values = solution.map((n, i) => i < missing ? 0 : n);
  const puzzle = {
    given: [...values], solution, values, level: 'Easy', date: null, notes: Array(81).fill(0), history: [],
    hints, seconds: 100, complete: false, started, number: 1
  };
  const store = {[key]: JSON.stringify({
    games: [puzzle], activeGame: 0, nextGameNumber: 2, stats: {solved: 0, daily: 0, expert: 0, best: null},
    shop: {coinAdjustment: 0, reserveHints: reserve, lastClaim: null, ...shop}
  })};
  const calls = [];
  const on = {};
  const DareHop = {
    mode: 'host', ads,
    init: async () => ({player: {status: 'guest'}}),
    on: (name, fn) => { on[name] = fn; },
    game: {
      loading() {}, gameplayStart: () => calls.push('start'), gameplayStop: () => calls.push('stop'),
      // Gone from DareHop (no rounds or scores): here only to catch a call.
      start: () => calls.push('game.start'), end: () => calls.push('game.end')
    },
    sessionStart: () => calls.push('sessionStart'), sessionEnd: () => calls.push('sessionEnd')
  };
  Object.assign(globalThis, {
    document: {
      ...page, hidden: false, body: element(), createElement: element,
      getElementById: id => elements[id] ??= element()
    },
    window: {scrollTo() {}, DareHop},
    localStorage: {getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }},
    setInterval: fn => timers.push(fn),
    clearInterval() {}
  });
  Object.defineProperty(globalThis, 'performance', {configurable: true, value: {now: () => now}});
  elements['game-screen'] = Object.assign(element(), {hidden: true});
  globalThis.mayanPlatform = vm.runInThisContext(
    '(() => {' + readFileSync(new URL('./platform.js', import.meta.url), 'utf8') + '\nreturn mayanPlatform; })()');
  await import('./game.js?run=' + runs++);
  const $ = id => document.getElementById(id);
  const game = {
    $, on, calls, page,
    saved: () => JSON.parse(store[key]),
    coins: () => { const s = game.saved(); return 2450 + s.stats.solved * 50 + s.shop.coinAdjustment; },
    press: dataset => $('modal-body').fire('click', {target: {closest: () => ({dataset})}}),
    wait(seconds) { for (let i = 0; i < seconds; i++) { now += 1000; for (const fn of [...timers]) fn(); } },
    settle: async () => { for (let i = 0; i < 10; i++) await null; },
    current: () => { const s = game.saved(); return s.games[s.activeGame]; }
  };
  game.press({game: '0'});
  await game.settle();
  return game;
}

test('free hints first; then one ad hint (no coin price beside it), watched to the end; then the coin price, 100', async () => {
  const asked = [];
  const g = await play({hints: 1, missing: 4, ads: {enabled: true, rewarded: async place => { asked.push(place); return viewed; }}});
  g.$('hint').onclick();
  assert.equal(g.current().hints, 0);
  assert.equal(g.$('modal').open, false);
  g.$('hint').onclick();
  assert.match(g.$('modal-body').innerHTML, /id="hint-watch"/);
  assert.doesNotMatch(g.$('modal-body').innerHTML, /hint-buy|Reveal a number · 100 coins/, 'never "ad or coins" for the same hint');
  assert.equal(g.$('hint-watch').textContent, 'Watch ad · reveal a number');
  await g.$('hint-watch').onclick();
  assert.deepEqual(asked, ['hint']);
  assert.equal(g.current().values.filter(Boolean).length, 79);
  assert.equal(g.current().adHints, 1);
  assert.equal(g.coins(), 2450);
  assert.ok(Math.abs(g.saved().shop.rewardAdAt - Date.now()) < 5000, 'the 2-minute wait starts after a watched ad');
  assert.equal(g.$('modal').open, false);
  g.$('hint').onclick();
  assert.match(g.$('modal-body').innerHTML, /100 coins/);
  assert.doesNotMatch(g.$('modal-body').innerHTML, /Watch ad/);
  g.$('hint-buy').onclick();
  assert.equal(g.coins(), 2350);
  assert.equal(g.saved().shop.reserveHints, 0);
  assert.equal(g.current().values.filter(Boolean).length, 80);
});

test('closed early or no ad: no hint, the offer stays, the player reads why', async () => {
  for (const [answer, words] of [[{rewarded: false, shown: true, status: 'dismissed'}, /closed early/], [{rewarded: false, shown: false, status: 'no_fill'}, /No ad right now/]]) {
    const g = await play({ads: {enabled: true, rewarded: async () => answer}});
    g.$('hint').onclick();
    await g.$('hint-watch').onclick();
    assert.match(g.$('hint-feedback').textContent, words);
    assert.equal(g.current().adHints, undefined);
    assert.equal(g.current().values.filter(Boolean).length, 79);
    assert.equal(g.$('modal').open, true);
    assert.equal(g.saved().shop.rewardAdAt, undefined, 'no wait after an ad that gave nothing');
    assert.equal(g.$('hint-watch').disabled, false);
  }
});

test('during the 2-minute wait the hint ad button is greyed with "Next ad in m:ss" and plays nothing', async () => {
  let asked = 0;
  const g = await play({shop: {rewardAdAt: Date.now() - 60_000}, ads: {enabled: true, rewarded: async () => { asked++; return viewed; }}});
  g.$('hint').onclick();
  assert.equal(g.$('hint-watch').disabled, true);
  assert.match(g.$('hint-watch').textContent, /^Next ad in (1:00|0:59)$/);
  await g.$('hint-watch').onclick();
  assert.equal(asked, 0);
  assert.equal(g.current().values.filter(Boolean).length, 79);
  // the Coin ad waits too
  g.$('modal').close();
  g.$('main-menu').onclick();
  g.$('coin-counter').onclick();
  assert.match(g.$('shop-watch').textContent, /^Next ad in (1:00|0:59)$/);
});

test('no login: the game never asks for one and has no Log in text (its coins are its own, not DareHop Coins)', () => {
  for (const file of ['game.js', 'platform.js', 'offers.js', 'index.html']) {
    assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), 'utf8'), /player\.login|log ?in\b/i, file);
  }
});

test('while an ad runs: one request, nothing reacts, and the host resume does not start play behind the popup', async () => {
  let answer, asked = 0;
  const g = await play({ads: {enabled: true, rewarded: () => { asked++; return new Promise(done => { answer = done; }); }}});
  g.$('hint').onclick();
  await g.settle();
  const before = g.calls.length;
  const first = g.$('hint-watch').onclick();
  g.$('hint-watch').onclick();
  assert.equal(asked, 1);
  assert.equal(g.coins(), 2450);
  g.on.pause();
  g.on.resume();
  assert.equal(g.$('modal').inert, true);
  let prevented = false;
  g.$('modal').fire('cancel', {preventDefault() { prevented = true; }});
  assert.equal(prevented, true);
  await g.settle();
  assert.deepEqual(g.calls.slice(before), []);
  answer(viewed);
  await first;
  assert.equal(g.$('modal').inert, false);
  await g.settle();
  assert.deepEqual(g.calls.slice(before), ['start']);
});

test('play time: first input, pause, resume, menu, host pause and a solved puzzle; never game.start or game.end', async () => {
  const g = await play({hints: 2, started: false});
  const key = name => g.page.fire('keydown', {key: name, preventDefault() {}});
  await g.settle();
  assert.deepEqual(g.calls, [], 'a new puzzle on screen is not play yet');
  key('ArrowRight');
  key('ArrowRight');
  await g.settle(); // the platform sends them a moment later
  assert.deepEqual(g.calls, ['start'], 'the first input starts it, once');
  g.$('pause').onclick();
  g.press({command: 'resume'});
  g.on.pause();
  g.on.resume();
  g.$('main-menu').onclick();
  g.press({game: '0'});
  g.$('hint').onclick();
  g.$('hint').onclick();
  assert.equal(g.current().complete, true);
  await g.settle();
  assert.deepEqual(g.calls, ['start', 'stop', 'start', 'stop', 'start', 'stop', 'start', 'stop']);
  assert.equal(readFileSync(new URL('./platform.js', import.meta.url), 'utf8').match(/game\.(start|end)\(|session(Start|End)/), null);
});

test('no ads on this host: the hint button is off at 0 hints, as before', async () => {
  for (const ads of [undefined, {enabled: false}]) {
    const g = await play({ads});
    assert.equal(g.$('hint').disabled, true);
    g.$('coin-counter').onclick();
    assert.doesNotMatch(g.$('modal-body').innerHTML, /shop-watch/);
  }
});

test('break ad: asked once after a solved puzzle, coins are settled first, the next puzzle always starts', async () => {
  for (const status of ['viewed', 'too_soon', 'no_fill', 'throws']) {
    const asked = [];
    let g;
    g = await play({hints: 2, ads: {enabled: true, rewarded() {}, break: async place => {
      asked.push([place, g.coins()]);
      if (status === 'throws') throw new Error('x');
      return {shown: status === 'viewed', status};
    }}});
    g.wait(60);
    g.$('hint').onclick();
    g.$('hint').onclick();
    assert.equal(g.current().complete, true);
    g.press({command: 'new'});
    g.press({level: 'Easy'});
    g.press({level: 'Easy'});
    await g.settle();
    assert.deepEqual(asked, [['puzzle_end', 2500]]);
    assert.equal(g.saved().games.length, 2);
    assert.equal(g.current().complete, false);
    g.press({level: 'Easy'});
    await g.settle();
    assert.equal(asked.length, 1);
  }
});

test('no break ad after under a minute, from an unfinished puzzle, or after the main menu', async () => {
  for (const kind of ['short', 'unfinished', 'menu']) {
    let asked = 0;
    const g = await play({hints: 2, ads: {enabled: true, rewarded() {}, break: async () => { asked++; return {}; }}});
    g.wait(kind === 'short' ? 59 : 60);
    g.$('hint').onclick();
    if (kind !== 'unfinished') g.$('hint').onclick();
    if (kind === 'menu') { g.$('modal').close(); g.$('main-menu').onclick(); }
    g.press({level: 'Easy'});
    await g.settle();
    assert.equal(asked, 0, kind);
    assert.equal(g.saved().games.length, 2);
  }
});

test('coin ad: 50 coins, saved once, then a countdown; closed early uses nothing up', async () => {
  let answer = {rewarded: false, shown: true, status: 'dismissed'}, asked = 0;
  const g = await play({ads: {enabled: true, rewarded: async () => { asked++; return answer; }}});
  g.$('main-menu').onclick();
  g.$('coin-counter').onclick();
  assert.equal(g.$('shop-watch').textContent, 'Watch ad · +50 coins');
  assert.equal(g.$('shop-watch-left').textContent, '5 left today');
  await g.$('shop-watch').onclick();
  assert.match(g.$('shop-feedback').textContent, /closed early/);
  assert.equal(g.coins(), 2450);
  answer = viewed;
  await g.$('shop-watch').onclick();
  await g.$('shop-watch').onclick();
  assert.equal(asked, 2);
  assert.equal(g.coins(), 2500);
  assert.equal(g.saved().shop.coinAdCount, 1);
  assert.equal(g.$('shop-watch').disabled, true);
  assert.match(g.$('shop-watch').textContent, /^Next ad in (10:00|9:59)$/);
});

test('no class, id or file name that ad blockers hide', () => {
  for (const file of ['game.js', 'style.css', 'index.html']) {
    assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), 'utf8'), /["'\s.#/]ads?[-.][a-z]/);
  }
});
