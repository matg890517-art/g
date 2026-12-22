// Login from the game (SDK 1.3): save first, write nothing after it, and the guest's diamonds reach the
// DareHop balance exactly once. Also: no save for a player who only opened the game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createOffers } from '../src/offers.js';
import { createPlatform } from '../src/platform.js';
import { defaults } from '../src/save.js';

const err = (code, more) => Object.assign(new Error(code), { code, ...more });
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));

// A fake DareHop: one save with revisions, a Coin balance, and a login window.
function fake({ guest = false, value = null, login, coins = 100 } = {}) {
  const D = { coins, rev: value ? 1 : 0, value, calls: [], on: {}, before: null, loseAnswer: false, refuse: null, noCoins: false };
  D.sdk = {
    mode: 'host', on(name, fn) { D.on[name] = fn; },
    player: login ? { login: () => { D.calls.push('login'); return login(); } } : {},
    init: async () => ({ environment: 'portal', settings: {}, player: { status: guest ? 'guest' : 'signed_in', storage: guest ? 'local' : 'cloud' },
      capabilities: ['storage.read', 'storage.write', 'economy.balance.read'] }),
    economy: { getCoins: async () => { if (D.noCoins) throw err('server_error'); return { coins: D.coins }; } },
    storage: {
      get: async () => ({ value: structuredClone(D.value), revision: D.rev }),
      set: async (_key, v, o) => {
        if (D.before) { const f = D.before; D.before = null; f(); }
        if (D.refuse) throw D.refuse;
        if (o.expectedRevision !== D.rev) throw err('save_conflict');
        if (o.coinsDelta && D.denied) throw err('capability_denied');
        D.value = structuredClone(v); D.rev++; D.calls.push('set');
        if (!guest) D.coins += o.coinsDelta || 0;
        if (D.loseAnswer) { D.loseAnswer = false; throw err('network_error', { retryable: true }); }
        return guest ? { revision: D.rev } : { revision: D.rev, coins: D.coins };
      },
    },
  };
  return D;
}
const start = async (D, hooks) => { const p = createPlatform(D.sdk); await p.init(hooks); return p; };
const guestSave = (coins, more) => ({ ...defaults(), welcomed: true, ownCoins: true, maxLevel: 4, coins, ...more });

// ---- the button and the login
test('login is offered to guests only, and only where DareHop can do it', async () => {
  const login = async () => {};
  assert.equal((await start(fake({ guest: true, login }))).canLogin, true);
  assert.equal((await start(fake({ guest: true }))).canLogin, false);
  assert.equal((await start(fake({ login }))).canLogin, false);
  assert.equal(createPlatform(null).canLogin, false);
});
test('login saves first; after it this page writes nothing more, and no reload offer shows', async () => {
  const notes = [], D = fake({ guest: true, login: async () => { D.on.player({ reloadRecommended: true, status: 'signed_in' }); } });
  const p = await start(D, { note: m => notes.push(m) });
  p.state().maxLevel = 3; p.addCoins(5);
  assert.equal(await p.login(), null);
  assert.deepEqual(D.calls, ['set', 'login']);
  assert.equal(D.value.coins, 55); assert.equal(D.value.ownCoins, true);
  p.addCoins(5); p.commit(); p.flush(); await settle();            // the old page is being closed
  assert.deepEqual(D.calls, ['set', 'login']);
  assert.deepEqual(notes, []);
});
test('login closed or failed: what waited is written, and saving works again', async () => {
  let code = 'cancelled';
  const D = fake({ guest: true, login: async () => { p.addCoins(5); p.flush(); await settle(); throw err(code); } });
  const p = await start(D);
  assert.equal(await p.login(), '');
  await settle();
  assert.deepEqual(D.calls, ['login', 'set']);
  assert.equal(D.value.coins, 55);
  code = 'server_error';
  assert.equal(await p.login(), 'pm.loginFailed');
});
test('login does not open when the progress cannot be saved', async () => {
  const D = fake({ guest: true, login: async () => {} });
  const p = await start(D);
  D.refuse = err('server_error'); p.addCoins(5);
  assert.equal(await p.login(), 'pm.loginUnsaved');
  D.refuse = err('network_error', { retryable: true });            // still trying after 3 s
  assert.equal(await p.login(), 'pm.loginUnsaved');
  assert.deepEqual(D.calls, []);
  D.refuse = null;
});
test('the buttons are off while the window is open, stay off after a login, and no login runs during an ad', async () => {
  for (const [answer, locks] of [['', [true, false]], ['pm.loginFailed', [true, false]], [null, [true]]]) {
    const seen = [], o = createOffers({ login: async () => answer, event() {} }, on => seen.push(on));
    const [a, second] = await Promise.all([o.login(), o.login()]);
    assert.equal(a, answer); assert.equal(second, '');
    assert.deepEqual(seen, locks);
    assert.equal(o.busy, answer === null);
  }
  const o = createOffers({ login: () => assert.fail('opened during an ad'), event() {} });
  o.busy = true; assert.equal(await o.login(), '');
});

// ---- diamonds of a guest save, at the first start with DareHop Coins
test('guest diamonds move to the balance with the save that empties them, once', async () => {
  const D = fake({ value: guestSave(80) });
  const p = await start(D);
  assert.equal(p.coins(), 180);
  await settle();
  assert.equal(D.coins, 180); assert.equal(D.value.coins, 0); assert.equal(D.value.maxLevel, 4);
  assert.equal(p.coins(), 180);
  const again = await start(D); again.flush(); await settle();
  assert.equal(D.coins, 180); assert.equal(again.coins(), 180);
  assert.deepEqual(D.calls, ['set']);
});
test('another tab moved them first: not added again', async () => {
  const D = fake({ value: guestSave(80) });
  D.before = () => { D.value = guestSave(0, { saveId: 'other' }); D.rev = 2; D.coins = 180; };
  const p = await start(D); await settle();
  assert.equal(D.coins, 180); assert.equal(p.coins(), 180);
});
test('another tab saved without moving them: added once, with what that save holds', async () => {
  const D = fake({ value: guestSave(80) });
  D.before = () => { D.value = guestSave(85, { saveId: 'other' }); D.rev = 2; };
  const p = await start(D); await settle();
  assert.equal(D.coins, 185); assert.equal(p.coins(), 185); assert.equal(D.value.coins, 0);
});
test('the answer got lost: the retry does not add them twice', async () => {
  const D = fake({ value: guestSave(80) });
  D.loseAnswer = true;
  const p = await start(D); await settle(1700);                    // the retry comes after 1.5 s
  assert.equal(D.coins, 180); assert.equal(p.coins(), 180);
  p.addCoins(5); p.commit(); await settle();
  assert.equal(D.coins, 185); assert.equal(p.coins(), 185);
});
test('DareHop refuses Coins: the diamonds stay in the save', async () => {
  const D = fake({ value: guestSave(80) });
  D.denied = true;
  const p = await start(D); await settle();
  assert.equal(p.coinsOn, false); assert.equal(p.coins(), 80); assert.equal(D.value.coins, 80);
});
test('saves from before 1.2.0: their 50 start diamonds may be in the balance already, so only more than that moves', async () => {
  for (const [coins, moved] of [[50, 0], [85, 35], [20, 0]]) {
    const v = guestSave(coins); delete v.ownCoins;
    const D = fake({ value: v }), p = await start(D);
    p.addCoins(5); p.commit(); await settle();
    assert.equal(D.coins, 105 + moved); assert.equal(D.value.coins, 0); assert.equal(D.value.ownCoins, true);
  }
});
test('an old guest save opened as a guest is marked, so all of it moves after the login', async () => {
  const v = guestSave(60); delete v.ownCoins;
  const G = fake({ guest: true, value: v }), g = await start(G);
  g.addCoins(5); g.commit(); await settle();
  const D = fake({ value: G.value }); await start(D); await settle();
  assert.equal(D.coins, 165);
});
test('balance not available at one start: diamonds won then move later, the old 50 do not', async () => {
  const v = guestSave(50); delete v.ownCoins;
  const D = fake({ value: v }); D.noCoins = true;
  const p = await start(D); p.addCoins(5); p.commit(); await settle();
  assert.equal(D.value.coins, 55);
  D.noCoins = false; await start(D); await settle();
  assert.equal(D.coins, 105);
});
test('a tab without the balance never writes moved diamonds back', async () => {
  const D = fake({ value: guestSave(80) }); D.noCoins = true;
  const blind = await start(D);
  D.noCoins = false; await start(D); await settle();
  assert.equal(D.coins, 180);
  blind.addCoins(5); blind.commit(); await settle();
  assert.equal(D.value.coins, 5);
});

// ---- no empty save, and the welcome gift
test('opening and closing the game writes nothing', async () => {
  for (const guest of [true, false]) {
    const D = fake({ guest }), p = await start(D);
    p.commit(); p.flush(); await settle();
    assert.deepEqual(D.calls, []);
    assert.equal(p.coins(), guest ? 50 : 150);
  }
});
test('the 50 welcome diamonds come once, also from two tabs', async () => {
  const D = fake(), one = await start(D), two = await start(D);
  one.addCoins(5); one.commit(); await settle();
  two.addCoins(5); two.commit(); await settle();
  assert.equal(D.coins, 160); assert.equal(two.coins(), 160);
  assert.equal((await start(D)).coins(), 160);
});

test('the login texts exist in every language; the message is "Log in to use diamonds"', () => {
  const i18n = readFileSync('src/i18n.js', 'utf8');
  for (const k of ['logIn:', "'pm.logIn':", "'pm.loginDone':", "'pm.loginUnsaved':", "'pm.loginFailed':"]) assert.equal(i18n.split(` ${k} "`).length - 1, 7, k);
  assert.match(i18n, /'pm\.logIn': "Log in to use diamonds"/);
  assert.doesNotMatch(i18n, /loginNote/);
});
test('the only Log in in the game: a guest who opens the Diamond Shop sees it in place of the packs', () => {
  const main = readFileSync('src/main.js', 'utf8');
  assert.equal(main.match(/data-k="login"/g).length, 1, 'one Log in button');
  const shop = main.slice(main.indexOf('function openShop('), main.indexOf('function wireDiamondAd('));
  assert.match(shop, /data-k="login"/, 'it is in the Diamond Shop');
  // guest: the message and the button instead of the packs; signed in: the packs
  assert.match(shop, /\$\{login \? `<div class="watch-offer login-offer"><p class="note" data-pm="pm\.logIn"><\/p><button[^`]*data-k="login"[^`]*` : packs\.map\(/);
  assert.match(shop, /offers\.login\(\)/);
  assert.doesNotMatch(main.replace(shop, ''), /logIn|offers\.login|canLogin/, 'nowhere else');
  assert.doesNotMatch(readFileSync('index.html', 'utf8'), /log ?in/i);
});
test('Log in from the shop: offers.login saves, then calls DareHop.player.login; cancelled just goes on', async () => {
  const order = [], D = fake({ guest: true, login: async () => { order.push('login'); throw err('cancelled'); } });
  const p = await start(D);
  p.state().maxLevel = 3; p.save(); p.addCoins(5);
  const locks = [];
  const o = createOffers(p, on => locks.push(on));
  assert.equal(await o.login(), '');
  assert.deepEqual(D.calls, ['set', 'login'], 'the save first');
  assert.deepEqual(locks, [true, false]);
  assert.equal(o.busy, false);
  const signed = await start(fake({ login: async () => {} }));
  assert.equal(signed.canLogin, false, 'signed in: the packs, no Log in');
});
