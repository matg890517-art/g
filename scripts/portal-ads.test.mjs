import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function preview() {
  let now = 0, receive, finish;
  const events = [], replies = new Map();
  const origin = 'https://preview.example';
  const window = { addEventListener(_, fn) { receive = fn; } };
  const frame = { contentWindow: { postMessage(msg) {
    if (msg.kind === 'event') events.push(msg);
    else replies.get(msg.id)(msg);
  } } };
  const ui = {
    log() {}, refresh() {}, adMode: () => 'viewed', pacing: () => true,
    showAd: () => new Promise(resolve => { finish = resolve; }),
  };
  vm.runInNewContext(readFileSync(new URL('../portal/host.js', import.meta.url), 'utf8'), {
    window, document: { addEventListener() {} }, location: { origin }, performance: { now: () => now },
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
