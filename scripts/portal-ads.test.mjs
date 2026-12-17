import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/** One run of a game on the play page. `store` is the browser's localStorage, to share between runs. */
function preview(store = new Map()) {
  let now = 0, receive, finish;
  const events = [], replies = new Map();
  const origin = 'https://preview.example';
  const window = { addEventListener(_, fn) { receive = fn; } };
  const frame = { contentWindow: { postMessage(msg) {
    if (msg.kind === 'event') events.push(msg);
    else if (msg.kind === 'response') replies.get(msg.id)(msg);
  } } };
  const ui = {
    message() {}, refresh() {}, adMode: () => 'viewed', pacing: () => true,
    showAd: () => new Promise(resolve => { finish = resolve; }),
  };
  vm.runInNewContext(readFileSync(new URL('../portal/host.js', import.meta.url), 'utf8'), {
    window, document: { addEventListener() {} }, location: { origin }, localStorage: {
      get length() { return store.size; }, key: i => [...store.keys()][i] ?? null,
      getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k),
    }, performance: { now: () => now },
  });
  const host = window.PortalHost.create({ frame, game: { slug: 'demo' }, ui });
  const call = (method, params) => new Promise(resolve => {
    const id = replies.size;
    replies.set(id, resolve);
    receive({ origin, source: frame.contentWindow, data: { channel: 'darehop-sdk', kind: 'request', method, params, id } });
  });
  return { call, events, host, ui, advance(ms) { now += ms; }, end(status) { finish(status); } };
}

test('break pacing, overlapping requests and dismissed rewards', async () => {
  const { call, advance, end, events } = preview();
  assert.equal((await call('core.init')).result.ads.enabled, true);
  assert.equal((await call('ads.break')).result.status, 'not_at_pause'); // only after gameplayStop
  await call('game.gameplayStop');
  advance(59999);
  assert.equal((await call('ads.break')).result.status, 'too_soon');
  advance(1);
  const first = call('ads.break');
  assert.equal((await call('ads.rewarded')).result.status, 'busy');
  assert.equal((await call('settings.get')).result.muted, true);
  end('viewed');
  assert.equal((await first).result.shown, true);
  assert.deepEqual(events.map(e => e.name), ['pause', 'settings', 'settings', 'resume']);
  assert.equal(events[0].data.reason, 'ad');
  assert.equal(events[2].data.muted, false);
  advance(100000);
  const reward = call('ads.rewarded', { placement: 'hint' });
  await call('settings.get');
  end('dismissed');
  const { result } = await reward;
  assert.equal(result.shown, true);
  assert.equal(result.rewarded, false);
  advance(119999);
  assert.equal((await call('ads.break')).result.status, 'too_soon');
});

test('failure modes never grant rewards or interrupt play', async () => {
  const { call, ui, events } = preview();
  for (const mode of ['disabled', 'no_fill', 'error']) {
    ui.adMode = () => mode;
    assert.equal((await call('core.init')).result.ads.enabled, mode !== 'disabled');
    const { result } = await call('ads.rewarded');
    assert.deepEqual({ ...result }, { shown: false, rewarded: false, status: mode });
  }
  assert.equal((await call('ads.break', { placement: 'bad name' })).error.code, 'invalid_request');
  assert.equal(events.length, 0);
});

test('completed reward preserves a manual pause', async () => {
  const { host, call, events, ui } = preview();
  ui.showAd = async () => 'viewed';
  await call('core.init');
  host.setPaused(true);
  assert.equal((await call('ads.rewarded')).result.rewarded, true);
  assert.ok(!events.some(e => e.name === 'resume'));
});

test('login: closing cancels, logging in moves the guest saves only to an empty account', async () => {
  const store = new Map();
  store.set('portal:account', JSON.stringify({ signedIn: false, name: 'T', credits: 0 }));
  const { call, ui, events } = preview(store);
  const notes = [];
  ui.restart = (text) => notes.push(text);
  ui.confirmLogin = async () => false;
  assert.equal((await call('core.init')).result.player.status, 'guest');
  await call('storage.set', { key: 'save', value: { level: 3 } });
  assert.equal((await call('player.login')).error.code, 'cancelled');
  assert.deepEqual(events.map(e => e.name), ['pause', 'resume']);
  ui.confirmLogin = async () => true;
  call('player.login'); // never answered: the page starts the game again
  await new Promise(setImmediate);
  assert.match(notes[0], /saves moved/);

  const next = preview(store);
  assert.equal((await next.call('core.init')).result.player.status, 'signed_in');
  assert.deepEqual({ ...(await next.call('storage.get', { key: 'save' })).result.value }, { level: 3 });
  assert.equal((await next.call('player.login')).result.status, 'signed_in');

  // A guest again, with new progress: the account keeps its own.
  next.host.setSignedIn(false);
  const guest = preview(store);
  await guest.call('core.init');
  await guest.call('storage.set', { key: 'save', value: { level: 1 } });
  guest.ui.confirmLogin = async () => true;
  guest.ui.restart = (text) => notes.push(text);
  guest.call('player.login');
  await new Promise(setImmediate);
  assert.match(notes[1], /did not move/);
  assert.equal(JSON.parse(store.get('portal:save:demo:cloud:save')).value.level, 3);
});

test('a problem for one save and one ad, and every message reaches the inspector', async () => {
  const { call, ui } = preview();
  const seen = [];
  let fail = true, noAd = true;
  ui.message = (t) => seen.push(t);
  ui.failSaveOnce = () => { const f = fail; fail = false; return f; };
  ui.noAdOnce = () => { const n = noAd; noAd = false; return n; };
  ui.showAd = async () => 'viewed';
  await call('core.init');
  const { error } = await call('storage.set', { key: 'save', value: 1 });
  assert.equal(error.code, 'network_error');
  assert.equal(error.retryable, true);
  assert.equal((await call('storage.set', { key: 'save', value: 1 })).ok, true);
  assert.equal((await call('ads.rewarded')).result.status, 'no_fill');
  assert.equal((await call('ads.rewarded')).result.rewarded, true);
  assert.equal(seen.filter(t => t.type === 'call').length, 5);
  assert.equal(seen.filter(t => t.type === 'answer').length, 5);
  assert.ok(seen.some(t => t.type === 'event' && t.name === 'pause'));
});
