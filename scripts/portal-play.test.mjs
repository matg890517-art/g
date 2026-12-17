// The play page's own logic (portal/play.js): the game's address, the test switches and the saves of the old page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = {};
vm.runInNewContext(readFileSync(new URL('../portal/play.js', import.meta.url), 'utf8'), { window, URL, URLSearchParams });
const { gameUrl, withSwitch, carryOver } = window.PortalPlay;

/** A localStorage over a Map. */
function storage(entries = {}) {
  const m = new Map(Object.entries(entries).map(([k, v]) => [k, JSON.stringify(v)]));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)) };
}

test('the game gets every switch of the address, and its version', () => {
  const game = { slug: 'demo', version: '1.2.0' };
  const base = 'https://example.github.io/g/play.html?g=demo';
  assert.equal(gameUrl(game, '?g=demo', base), 'https://example.github.io/g/games/demo/index.html?v=1.2.0');
  assert.equal(gameUrl(game, '?g=demo&unlock&level=12&edit&view=portrait', base), 'https://example.github.io/g/games/demo/index.html?unlock&level=12&edit&v=1.2.0');
});

test('a switch changes only itself in the address', () => {
  assert.equal(withSwitch('?g=demo&level=3', 'unlock', ''), '?g=demo&level=3&unlock');
  assert.equal(withSwitch('?g=demo&level=3&unlock', 'level', '7'), '?g=demo&level=7&unlock');
  assert.equal(withSwitch('?g=demo&level=3&unlock', 'level', null), '?g=demo&unlock');
});

test('saves, Coins and Credits of the old page move over once, only for this game', () => {
  const store = storage({
    'portal:account': { signedIn: false, name: 'T', credits: 250 },
    'portal:game:demo': { coins: 70, economy: true, packs: null },
    'portal:save:demo:cloud:demo:save': { value: { level: 3 }, revision: 5 },
    'portal:save:demo:local:demo:save': { value: { level: 1 }, revision: 2 },
    'portal:save:demo-two:cloud:x': { value: 1, revision: 1 },
  });
  assert.equal(carryOver('demo', store), true);
  const kept = JSON.parse(store.getItem('portal:preview:demo'));
  assert.deepEqual(kept, {
    signedIn: false, credits: 250, coins: 70,
    guest: { 'v:demo:save': '{"level":1}', 'r:demo:save': '2' },
    account: { 'v:demo:save': '{"level":3}', 'r:demo:save': '5' },
  });
  store.setItem('portal:preview:demo', '{}');
  assert.equal(carryOver('demo', store), false);
  assert.equal(store.getItem('portal:preview:demo'), '{}');
  assert.equal(carryOver('new', store), false);
  assert.equal(store.getItem('portal:preview:new'), null);
});
