// DareHop platform layer: the one place the game talks to the DareHop SDK (docs/sdk.md in the darehop
// repo). It keeps the progress save, the diamonds (DareHop game Coins), rounds, and DareHop's pause /
// mute signals. Without the SDK (page opened on its own, not on localhost) the game still runs and
// saves to localStorage. Adapted from games/headcount-rush/src/platform.js.
//
// Messages for the player are translation keys ('pm.*', see src/i18n.js; 'pm.bought|N' carries a number).
// Diamonds come from winning levels, from the diamond ad (src/offers.js) and from DareHop Coin packages.
//
// Coins (docs/ECONOMY.md section 9):
//  - A signed-in player whose saves go to their account, in a game DareHop granted
//    economy.balance.read, has DareHop game Coins. DareHop holds the balance. Coins earned or spent
//    are collected in `pending`, shown at once (balance + pending), and sent once, as coinsDelta,
//    with the progress save.
//  - Everyone else (guests, a game without the grant, the console preview) plays with the game's own
//    coins, kept in the progress save (`coins`). At the first start with DareHop Coins they move to the
//    DareHop balance, once: the write that sets them to 0 in the save carries them as coinsDelta
//    (`taken`, movable()).
//  - One save per level: changes are only recorded while the player plays or shops (save()); the game
//    sends them when a level ends (commit()), and as a last chance when the page is hidden or closed
//    (flush()).
//  - Coin packages (economy.exchange) are bought through DareHop's own dialog.
//  - Saves and package purchases run one at a time, so a purchase never lands between a save and its answer.
//
// Login (SDK 1.3): login() saves, then opens DareHop's login window. After a login DareHop moves the guest
// save to the account (only if the account has none) and starts the game again, so from the moment the
// window opens this page writes nothing (`locked`).
import { fixCoinAds, mergeCoinAds } from './offers.js';
import { DEFAULTS, SAVE_KEY, defaults, loadLocal, writeLocal } from './save.js';

// SDK: window.DareHop (or a fake in tests). env: { storage, on(event, fn) } from the browser.
export function createPlatform(SDK, env = {}) {
  const api = {
    mode: 'offline',          // 'sdk' once DareHop.init() succeeded
    environment: null,        // 'portal' | 'preview' | 'test'
    signedIn: false,
    coinsOn: false,           // the player has DareHop Coins in this game (else the game's own coins)
    coinsMsg: 'pm.openDareHop',   // why coins cannot be bought
    canBuy: false,            // Coin packages can be bought
    packages: [],
  };
  let caps = new Set(), rev = 0, balance = 0, pending = 0, state = null, version = 0;
  let inflight = null;        // { id, sent, version } of a save that has not been answered, or may have arrived
  let dirty = false;          // something changed since the last save went out
  let needed = false;         // progress or coins changed (not just a setting): worth a save at level end
  let queued = false, writing = false;
  let taken = 0;              // the part of `pending` that comes from the save's own coins (movable)
  let base = 0;               // the own coins in the save as DareHop last had it
  let locked = false;         // the login window is open, or the player logged in: nothing may be written
  let chain = Promise.resolve();                               // saves and purchases, one at a time
  let round = Promise.resolve(), sessionId = null, playing = false;
  let hooks = {};
  const usable = () => !!(SDK && SDK.mode && SDK.mode !== 'none');
  const has = c => caps.has(c);
  const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const inOrder = fn => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };
  const note = text => { if (text && hooks.note) hooks.note(text); };

  api.loading = p => { if (SDK && SDK.game) try { SDK.game.loading(p); } catch (e) { /* not in DareHop */ } };

  const own = v => (Number.isInteger(v.coins) ? Math.max(0, v.coins) : 0);
  // The coins of a stored save that are the player's own and not in the DareHop balance yet. Saves from
  // before 1.2.0 have no `ownCoins` mark: with DareHop Coins they kept the 50 of the defaults, although
  // those had been given through DareHop, so these 50 never count.
  const movable = v => (v.ownCoins === true || !v.welcomed ? own(v) : Math.max(0, own(v) - DEFAULTS.coins));

  // Another tab or device wrote the save: `stored` is what this page will write over.
  function mergeCoins(stored) {
    if (!stored || typeof stored !== 'object') return;
    if (api.coinsOn) {                                         // take what that save still holds, instead of what ours held
      pending -= taken; taken = movable(stored); pending += taken;
    } else {                                                   // keep its coins, plus what changed here
      state.coins = Math.max(0, own(stored) + (state.coins || 0) - base);
      state.ownCoins = !api.signedIn || stored.ownCoins === true;
    }
    base = own(stored);
  }

  // Progress only grows, whichever copy of the save is newer: furthest level, best stars per level.
  function grow(into, from) {
    if (!from || typeof from !== 'object') return into;
    for (const k of ['level', 'maxLevel']) if (Number.isInteger(from[k])) into[k] = Math.max(into[k] || 1, from[k]);
    if (from.stars && typeof from.stars === 'object') {
      const st = { ...into.stars };
      for (const [lv, v] of Object.entries(from.stars)) st[lv] = Math.max(st[lv] || 0, v | 0);
      into.stars = st;
    }
    if (from.boosters && typeof from.boosters === 'object') {
      const bo = { ...into.boosters };
      for (const [k, v] of Object.entries(from.boosters)) if (Number.isInteger(v)) bo[k] = Math.max(bo[k] || 0, v);
      into.boosters = bo;
    }
    into.tutorialSeen = !!(into.tutorialSeen || from.tutorialSeen);
    into.welcomed = !!(into.welcomed || from.welcomed);
    mergeCoinAds(into, from);
    return into;
  }

  // DareHop's events. Called first thing at boot, so a pause that comes while the game loads counts too.
  // h: { mute(bool), pause(bool), language(code), merged(state), note(text) }.
  let listening = false;
  api.listen = h => {
    hooks = h;
    if (listening || !usable()) return;
    listening = true;
    SDK.on('settings', s => { if (hooks.mute) hooks.mute(!!(s && s.muted)); if (s && s.language && hooks.language) hooks.language(s.language); });
    SDK.on('pause', () => hooks.pause && hooks.pause(true));
    SDK.on('resume', () => hooks.pause && hooks.pause(false));
    SDK.on('player', d => {
      if (d && d.reloadRecommended && !locked) note(d.status === 'signed_in' ? 'pm.signedIn' : 'pm.signedOut');
    });
  };

  // Start the SDK and load the save. Resolves to the save object; the game keeps that object and changes
  // it in place. Writes nothing for a new player: an empty save in an account would keep guest progress
  // from moving there.
  api.init = async (h = {}) => {
    api.listen(h);
    state = defaults();
    let stored = null;
    if (!usable()) { state = loadLocal(env.storage); state.welcomed = true; return state; }
    let info;
    try { info = await SDK.init(); } catch (e) { console.warn('[nuts-bolts] DareHop init failed:', e && e.code); state = loadLocal(env.storage); state.welcomed = true; return state; }
    api.language = info.settings && info.settings.language || null;
    api.mode = 'sdk';
    caps = new Set(info.capabilities || []);
    api.environment = info.environment;
    api.signedIn = !!(info.player && info.player.status === 'signed_in');
    if (hooks.mute) hooks.mute(!!(info.settings && info.settings.muted));
    if (has('storage.read')) {
      try {
        const r = await SDK.storage.get(SAVE_KEY);
        rev = r.revision || 0;
        if (r.value && typeof r.value === 'object') stored = r.value;
        if (r.value && typeof r.value === 'object') { const d = defaults(); state = Object.assign(d, r.value, { boosters: { ...d.boosters, ...(r.value.boosters || {}) } }); fixCoinAds(state); }
      } catch (e) { console.warn('[nuts-bolts] could not load the save:', e && e.code); }
    }
    delete state.saveId;
    await setupCoins(info);
    // New players get 50 diamonds once: the coins of the save defaults. With DareHop Coins they move to the
    // balance like every coin of the save.
    base = state.coins;
    if (api.coinsOn) {
      pending = taken = stored ? movable(stored) : DEFAULTS.coins;
      state.coins = 0;
      state.ownCoins = true;
      if (stored && taken) { api.save(); kick(); }
    } else state.ownCoins = !stored || !api.signedIn || stored.ownCoins === true;
    state.welcomed = true;
    return state;
  };

  async function setupCoins(info) {
    api.coinsOn = false; api.canBuy = false; api.packages = [];
    if (!api.signedIn) { api.coinsMsg = 'pm.signIn'; return; }
    if (info.player.storage !== 'cloud') { api.coinsMsg = 'pm.reload'; return; }
    if (!has('economy.balance.read') || !has('storage.write')) { api.coinsMsg = 'pm.notForGame'; return; }
    try { balance = (await SDK.economy.getCoins()).coins || 0; }
    catch (e) { api.coinsMsg = 'pm.unavailable'; return; }
    api.coinsOn = true;
    api.coinsMsg = 'pm.noPacks';
    if (has('economy.exchange')) {
      try { api.packages = (await SDK.economy.getPackages()).packages || []; } catch (e) { api.packages = []; }
      api.canBuy = api.packages.length > 0;
    }
  }

  async function refreshBalance() {
    try { balance = (await SDK.economy.getCoins()).coins || 0; } catch (e) { /* keep the last known balance */ }
  }

  // ---- coins and progress
  api.state = () => state;
  // Coins the player can spend: DareHop's balance plus what was earned and minus what was spent since
  // the last save; or the game's own coins.
  api.coins = () => api.coinsOn ? Math.max(0, balance + pending) : (state.coins || 0);
  // Change the coins (plus earned, minus spent). Returns false for a spend the player cannot afford.
  api.addCoins = delta => {
    if (!Number.isInteger(delta)) return false;
    if (delta < 0 && api.coins() + delta < 0) return false;
    if (api.coinsOn) pending += delta; else state.coins = (state.coins || 0) + delta;
    api.save();
    return true;
  };
  // Record that the save object changed; nothing is sent until commit() or flush().
  // opts.minor: only a setting changed (sound, colour worn), which alone does not need a save.
  api.save = opts => {
    version++;
    dirty = true;
    if (!(opts && opts.minor)) needed = true;
    if (api.mode !== 'sdk') writeLocal(env.storage, state);
  };
  // A level ended (won or lost): send the coins and progress it changed, in one save.
  api.commit = () => { if (needed || pending !== taken) kick(); };
  // The page is being hidden or closed: send anything not sent yet.
  api.flush = () => { if (dirty || needed || pending !== taken) kick(); };
  // Whether there are coins or progress the game has not sent yet.
  api.unsaved = () => api.mode === 'sdk' && (needed || pending !== taken);

  function kick() {
    if (api.mode !== 'sdk' || !has('storage.write')) return;
    if (queued || locked) return;                              // a save already waiting will take this change too
    queued = true;
    inOrder(async () => {
      queued = false; dirty = false; needed = false; writing = true;
      try { if (!(await write())) dirty = true; } finally { writing = false; }
    });
  }

  async function write() {
    for (let tries = 0; tries < 6; tries++) {
      if (!inflight) inflight = { id: newId(), sent: api.coinsOn ? pending : 0, version };
      const value = Object.assign({}, state, { saveId: inflight.id });
      const opts = { expectedRevision: rev };
      if (inflight.sent) opts.coinsDelta = inflight.sent;
      try {
        const r = await SDK.storage.set(SAVE_KEY, value, opts);
        rev = r.revision;
        pending -= inflight.sent; inflight = null; taken = 0; base = value.coins;
        if (typeof r.coins === 'number') balance = r.coins;
        return true;
      } catch (e) {
        const code = e && e.code;
        if (code === 'save_conflict') {
          // Another tab or device saved, or our last save arrived without an answer.
          let cur;
          try { cur = await SDK.storage.get(SAVE_KEY); } catch (e2) { await wait(1500 * (tries + 1)); continue; }
          rev = cur.revision || 0;
          if (cur.value && cur.value.saveId === inflight.id) {      // it arrived: its Coins are counted
            const v = inflight.version;
            pending -= inflight.sent; inflight = null; taken = 0; base = own(cur.value);
            if (api.coinsOn) await refreshBalance();
            if (v === version) return true;                         // and nothing changed since
          } else {
            inflight = null;                                        // not stored: merge and send again
            grow(state, cur.value);
            mergeCoins(cur.value);
            if (api.coinsOn) await refreshBalance();
            if (hooks.merged) hooks.merged(state);
          }
        } else if (e && e.retryable) {
          await wait(1500 * (tries + 1));                           // keep inflight: we can't tell if it arrived
        } else if (code === 'capability_denied' && inflight.sent) {
          // DareHop took the Coin grant back: keep saving progress, with the game's own coins.
          console.warn('[nuts-bolts] DareHop Coins were switched off for this game');
          api.coinsOn = false; api.canBuy = false; api.coinsMsg = 'pm.notForGame';
          state.coins = Math.max(0, pending);                       // the save still held them: nothing is lost
          pending = 0; taken = 0; inflight = null;
        } else {
          console.warn('[nuts-bolts] save failed:', code);
          if (code === 'not_signed_in') { note('pm.signedOut'); api.coinsOn = false; api.canBuy = false; api.coinsMsg = 'pm.signIn'; }
          inflight = null;
          return false;
        }
      }
    }
    return false;                                               // out of tries: the next commit or flush sends it
  }

  // ---- login
  // A guest, on a DareHop that can log players in from the game.
  Object.defineProperty(api, 'canLogin', { get: () => api.mode === 'sdk' && !api.signedIn && has('storage.write') && !!SDK.player && typeof SDK.player.login === 'function' });
  // Save, then open DareHop's login window. Resolves to null after a login (DareHop starts the game again;
  // nothing is written any more), '' when the player closed the window, or a message for the player.
  api.login = async () => {
    if (!api.canLogin || locked) return '';
    api.flush();
    for (let i = 0; i < 60 && (queued || writing); i++) await wait(50);      // 3 s at most
    if (queued || writing || dirty || needed) return 'pm.loginUnsaved';
    locked = true;
    try { await SDK.player.login(); return null; }
    catch (e) {
      locked = false;
      if (dirty || needed) kick();
      return e && e.code === 'cancelled' ? '' : 'pm.loginFailed';
    }
  };

  // Buy a Coin package. DareHop shows its own dialog with the real price.
  // Resolves to a message for the player, or null when they cancelled.
  api.buyPackage = id => inOrder(async () => {
    if (!api.canBuy) return api.coinsMsg;
    try {
      const r = await SDK.economy.buyPackage(id);           // DareHop shows its own dialog and waits
      balance = r.coinsTotal;                                // diamonds only after DareHop confirms
      api.event('coin_purchase', { pkg: id, coins: r.coins });
      needed = true; kick();                                 // then save (queued after this purchase)
      return 'pm.bought|' + r.coins;
    } catch (e) {
      const code = e && e.code;
      if (code === 'cancelled') return null;
      if (code === 'insufficient_credits') return 'pm.noCredits';
      if (code === 'wallet_locked') return 'pm.walletLocked';
      if (code === 'package_not_found') { api.packages = api.packages.filter(p => p.id !== id); api.canBuy = api.packages.length > 0; return 'pm.packGone'; }
      return 'pm.buyFailed';
    }
  });

  // ---- rounds: one per level attempt. Calls are chained so only one round is ever open.
  api.startRound = () => {
    if (api.mode !== 'sdk' || !has('game.session')) return;
    round = round.then(async () => {
      if (sessionId) { try { await SDK.game.end(sessionId, {}); } catch (e) { /* already closed */ } sessionId = null; }
      try { sessionId = (await SDK.game.start()).sessionId; }
      catch (e) { if (e && e.code === 'session_already_open' && e.details) sessionId = e.details.sessionId; }
    });
  };
  // score: the level number when it was won, or null for a lost level.
  api.endRound = score => {
    if (api.mode !== 'sdk' || !has('game.session')) return;
    round = round.then(async () => {
      if (!sessionId) return;
      const id = sessionId; sessionId = null;
      try {
        const r = await SDK.game.end(id, score != null && has('game.score.submit') ? { score } : {});
        if (r && r.note) note(r.note);
      } catch (e) { /* the round was already closed */ }
    });
  };

  // ---- the player is actively playing (true) or on a break (false): menus, pauses, level end
  api.playing = on => {
    if (on === playing || api.mode !== 'sdk') return;
    playing = on;
    try { if (on) SDK.game.gameplayStart(); else SDK.game.gameplayStop(); } catch (e) { /* not in DareHop */ }
  };

  // ---- ads (SDK 1.2). DareHop plays them over the game, paces break ads, and sends pause / mute / resume
  // around them. These calls never throw.
  // Whether DareHop shows ads here: offer "Watch ad" only then. False on older hosts and without the SDK.
  Object.defineProperty(api, 'adsEnabled', { get: () => { const a = api.mode === 'sdk' && SDK.ads; return !!a && typeof a.rewarded === 'function' && a.enabled === true; } });
  async function ad(kind, placement) {
    if (!api.adsEnabled) return { rewarded: false, shown: false, status: 'disabled' };
    try {
      const r = await SDK.ads[kind](placement) || {};
      return { rewarded: kind === 'rewarded' && r.rewarded === true, shown: r.shown === true, status: r.status || 'error' };
    } catch (e) { return { rewarded: false, shown: false, status: 'error' }; }
  }
  // A break ad between two levels; DareHop decides whether one plays.
  api.adBreak = placement => ad('break', placement);
  // An ad the player chose to watch: give the reward only when `rewarded` is true.
  api.adRewarded = placement => ad('rewarded', placement);

  api.event = (name, data) => {
    if (api.mode !== 'sdk' || !has('analytics.event')) return;
    try { const p = SDK.analytics.event(name, data || {}); if (p && p.catch) p.catch(() => {}); } catch (e) { /* fire and forget */ }
  };

  // Leaving or hiding the page: send what is waiting.
  if (env.on) {
    env.on('visibilitychange', () => { if (env.hidden && env.hidden()) api.flush(); });
    env.on('pagehide', () => api.flush());
  }

  return api;
}

export const platform = typeof window !== 'undefined'
  ? createPlatform(window.DareHop || null, {
    storage: (() => { try { return window.localStorage; } catch (_) { return null; } })(),
    on: (ev, fn) => window.addEventListener(ev, fn),
    hidden: () => document.visibilityState === 'hidden',
  })
  : null;
