// Fake DareHop host for the test portal.
// The game's sdk.js runs in "host" mode inside our iframe (#host=<origin>) and sends every call here, so games
// run their real DareHop code: player, saves with revisions, rounds, Coins, Coin packages, the purchase dialog,
// the login window, pause / mute / sign-in events. Every message is also reported to ui.message (inspector.js). Everything is kept in this browser's localStorage under "portal:".
// Protocol: darehop-dev docs/SDK_Protocol.md (message format 1, host version 1.3, environment "preview").
(function () {
  'use strict';
  const CHANNEL = 'darehop-sdk';
  const BASE_CAPS = ['player.read', 'storage.read', 'storage.write', 'game.session', 'game.score.submit', 'analytics.event'];
  const ECONOMY_CAPS = ['economy.balance.read', 'economy.exchange'];
  const MAX_SAVE = 64 * 1024;
  const RESERVED = ['wallet.', 'economy.', 'rewards.', 'store.'];
  const CREDIT_PACKS = [
    { id: 'handful', title: 'Handful', usd: '0.99', credits: 99 },
    { id: 'pouch', title: 'Pouch', usd: '4.99', credits: 549 },
    { id: 'chest', title: 'Chest', usd: '9.99', credits: 1199 },
    { id: 'vault', title: 'Vault', usd: '19.99', credits: 2599 },
  ];
  const PACK_ID = /^[a-z0-9_-]{1,32}$/;

  const ls = {
    get(k, d) { try { const v = localStorage.getItem('portal:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('portal:' + k, JSON.stringify(v)); } catch { /* full or blocked */ } },
    del(k) { try { localStorage.removeItem('portal:' + k); } catch { /* */ } },
    keys(prefix) { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('portal:' + prefix)) out.push(k.slice(7)); } } catch { /* */ } return out; },
  };

  class Err extends Error {
    constructor(code, message, details) { super(message); this.code = code; this.details = details; }
  }

  function create({ frame, game, ui }) {
    const slug = game.slug;
    // Account: one fake DareHop player for every game in this browser.
    const account = () => ls.get('account', { signedIn: true, name: 'Test Player', credits: 1000 });
    const saveAccount = (a) => { ls.set('account', a); ui.refresh(); };
    // Per-game state: Coins, whether ops granted the two economy capabilities, and the Coins tab packages.
    const gameState = () => ls.get('game:' + slug, { coins: 0, economy: true, packs: null });
    const saveGame = (g) => { ls.set('game:' + slug, g); ui.refresh(); };
    const settings = () => ls.get('settings', { muted: false, language: 'en' });

    // Fixed for this launch (protocol §7): where saves go, decided when the game loaded.
    const launch = { signedIn: account().signedIn, storage: account().signedIn ? 'cloud' : 'local' };
    const playerId = 'p_' + Array.from(slug + '|' + account().name).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
    const caps = () => BASE_CAPS.concat(gameState().economy ? ECONOMY_CAPS : []);
    let initialized = false;
    let openSession = null;
    let sessionCount = 0;
    const status = { loading: 0, playing: false, paused: false };
    let lastNaturalStop = false;

    const packages = () => {
      const g = gameState();
      return (g.packs ?? game.coinPacks ?? []).map((p) => ({ id: p.id, title: p.title, credits: p.credits, coins: p.coins }));
    };
    const player = () => ({ id: playerId, status: launch.signedIn ? 'signed_in' : 'guest', storage: launch.storage });
    const saveKey = (key) => `save:${slug}:${launch.storage}:${key}`;
    const cloudGuard = () => {
      if (launch.storage === 'cloud' && !account().signedIn) throw new Err('not_signed_in', 'Signed out: cloud saves are unavailable until reload');
    };
    const need = (cap) => { if (!caps().includes(cap)) throw new Err('capability_denied', `This game was not granted ${cap}`); };
    const needSignedIn = () => {
      if (!launch.signedIn || !account().signedIn) throw new Err('not_signed_in', 'Coins need a signed-in player');
    };

    function post(msg) { frame.contentWindow?.postMessage(Object.assign({ channel: CHANNEL, v: 1 }, msg), location.origin); }
    function event(name, data) { post({ kind: 'event', name, data }); ui.message({ type: 'event', name, data }); }
    function progress(id, state) { post({ kind: 'progress', id, state }); ui.message({ type: 'progress', id, state }); }

    let breakAfter;
    let adActive = false;
    // The buy or login window is open.
    let dialogOpen = false;
    const effectiveSettings = () => adActive ? { ...settings(), muted: true } : settings();
    function resumeIfReady() {
      if (!adActive && !dialogOpen && !status.paused && !document.hidden) event('resume', {});
    }

    /** Pauses the game and waits for the player's answer in a window. The caller resumes the game. */
    async function inDialog(id, ask) {
      if (adActive || dialogOpen) throw new Err('busy', 'Another dialog is open');
      dialogOpen = true;
      progress(id, 'waiting_for_player');
      event('pause', { reason: 'dialog' });
      try { return await ask(); } finally { dialogOpen = false; }
    }

    async function ad(reward, { placement = 'default' }) {
      if (typeof placement !== 'string' || !/^[a-zA-Z0-9_-]{1,32}$/.test(placement)) {
        throw new Err('invalid_request', 'Invalid ad placement');
      }
      function result(status) {
        const shown = status === 'viewed' || status === 'dismissed';
        return reward ? { rewarded: status === 'viewed', shown, status } : { shown, status };
      }
      const mode = ui.adMode();
      if (adActive || dialogOpen) return result('busy');
      if (mode === 'disabled') return result(mode);
      if (!reward && !lastNaturalStop) return result('not_at_pause');
      if (!reward && ui.pacing() && performance.now() < breakAfter) return result('too_soon');
      if (ui.noAdOnce?.()) return result('no_fill');
      if (mode === 'no_fill' || mode === 'error') return result(mode);

      adActive = true;
      event('pause', { reason: 'ad' });
      event('settings', effectiveSettings());
      try {
        const outcome = await ui.showAd(reward, placement, mode);
        breakAfter = performance.now() + 120_000;
        return result(outcome);
      } finally {
        adActive = false;
        event('settings', settings());
        resumeIfReady();
      }
    }

    const handlers = {
      'ads.break': (p) => ad(false, p),
      'ads.rewarded': (p) => ad(true, p),
      'core.init'() {
        if (!initialized) breakAfter = performance.now() + 60_000;
        initialized = true;
        return { protocol: 1, hostVersion: '1.3', environment: 'preview', capabilities: caps(), player: player(), settings: effectiveSettings(), ads: { enabled: ui.adMode() !== 'disabled' } };
      },
      'player.get'() { need('player.read'); return player(); },
      async 'player.login'(p, id) {
        need('player.read');
        if (launch.signedIn && account().signedIn) return player();
        if (!(await inDialog(id, () => ui.confirmLogin()))) {
          resumeIfReady();
          throw new Err('cancelled', 'The player closed the login window');
        }
        // The guest's saves move to the account only when the account has none for this game (like DareHop).
        const from = `save:${slug}:local:`, to = `save:${slug}:cloud:`;
        const guest = ls.keys(from);
        let note = 'Logged in. The game started again.';
        if (guest.length && ls.keys(to).length) note += ' The account has its own saves, so the guest’s saves did not move.';
        else if (guest.length) {
          for (const k of guest) { ls.set(to + k.slice(from.length), { value: ls.get(k, null)?.value ?? null, revision: 1 }); ls.del(k); }
          note += ' The guest’s saves moved to the account.';
        }
        const a = account(); a.signedIn = true; saveAccount(a);
        ui.restart(note);
        return new Promise(() => {}); // the game starts again as the signed-in player, so this call is never answered
      },
      'settings.get'() { return effectiveSettings(); },
      'storage.get'(p) {
        need('storage.read');
        cloudGuard();
        if (typeof p.key !== 'string' || !p.key) throw new Err('invalid_request', 'key is required');
        const s = ls.get(saveKey(p.key), null);
        return { key: p.key, value: s ? s.value : null, revision: s ? s.revision : 0 };
      },
      'storage.set'(p) {
        need('storage.write');
        cloudGuard();
        if (typeof p.key !== 'string' || !p.key) throw new Err('invalid_request', 'key is required');
        const hasDelta = p.coinsDelta !== undefined && p.coinsDelta !== null;
        if (hasDelta) need('economy.balance.read');
        if (JSON.stringify(p.value ?? null).length > MAX_SAVE) throw new Err('save_too_large', 'Save is over 64 KB');
        if (ui.failSaveOnce?.()) throw new Err('network_error', 'You asked for this: the save failed, and the game may try again');
        const cur = ls.get(saveKey(p.key), null);
        const rev = cur ? cur.revision : 0;
        if (p.expectedRevision !== undefined && p.expectedRevision !== null && p.expectedRevision !== rev) {
          throw new Err('save_conflict', 'This save changed since you read it', { currentRevision: rev });
        }
        ls.set(saveKey(p.key), { value: p.value ?? null, revision: rev + 1 });
        const out = { key: p.key, revision: rev + 1 };
        if (hasDelta && launch.storage === 'cloud') {
          const g = gameState();
          g.coins = Math.max(0, g.coins + Math.trunc(Number(p.coinsDelta) || 0));
          saveGame(g);
          out.coins = g.coins;
        }
        return out;
      },
      'storage.remove'(p) {
        need('storage.write');
        cloudGuard();
        const cur = ls.get(saveKey(p.key), null);
        if (cur && p.expectedRevision !== undefined && p.expectedRevision !== null && p.expectedRevision !== cur.revision) {
          throw new Err('save_conflict', 'This save changed since you read it', { currentRevision: cur.revision });
        }
        ls.del(saveKey(p.key));
        return { key: p.key, removed: !!cur };
      },
      'game.loading'(p) { status.loading = Math.max(0, Math.min(1, Number(p.progress) || 0)); ui.refresh(); return null; },
      'game.gameplayStart'() { status.playing = true; ui.refresh(); return null; },
      'game.gameplayStop'() { status.playing = false; lastNaturalStop = true; ui.refresh(); return null; },
      'game.sessionStart'() {
        need('game.session');
        if (openSession) throw new Err('session_already_open', 'A round is already open', { sessionId: openSession });
        openSession = 's_' + Date.now().toString(36) + '_' + (++sessionCount);
        ui.refresh();
        return { sessionId: openSession };
      },
      'game.sessionEnd'(p) {
        need('game.session');
        if (!openSession || p.sessionId !== openSession) throw new Err('session_not_found', 'No open round with that id');
        if (p.score !== null && p.score !== undefined) need('game.score.submit');
        const id = openSession; openSession = null; ui.refresh();
        return { sessionId: id, status: 'preview', note: 'Test portal: nothing is recorded', credits: 0 };
      },
      'analytics.event'() { need('analytics.event'); return { accepted: true, persisted: false }; },
      'diagnostics.error'() { return { accepted: true, persisted: false }; },
      'economy.getCoins'() { need('economy.balance.read'); needSignedIn(); return { coins: gameState().coins }; },
      'economy.getPackages'() { need('economy.balance.read'); needSignedIn(); return { packages: packages() }; },
      async 'economy.buyPackage'(p, id) {
        need('economy.exchange'); needSignedIn();
        const pack = packages().find((x) => x.id === p.packageId);
        if (!pack) throw new Err('package_not_found', 'No such Coin package');
        let ok;
        try { ok = await inDialog(id, () => ui.confirmPurchase(pack, account().credits)); }
        finally { resumeIfReady(); }
        if (!ok) throw new Err('cancelled', 'The player closed the purchase dialog');
        const a = account();
        if (a.credits < pack.credits) throw new Err('insufficient_credits', 'Not enough Credits');
        progress(id, 'processing');
        a.credits -= pack.credits; saveAccount(a);
        const g = gameState(); g.coins += pack.coins; saveGame(g);
        return { packageId: pack.id, coins: pack.coins, coinsTotal: g.coins, creditsSpent: pack.credits };
      },
    };

    async function handle(method, params, id) {
      if (method !== 'core.init' && method !== 'game.loading' && method !== 'diagnostics.error' && !initialized) {
        throw new Err('not_initialized', 'Call init first');
      }
      const h = handlers[method];
      if (h) return h(params, id);
      if (RESERVED.some((r) => method.startsWith(r))) throw new Err('not_supported', `${method} is not available`);
      throw new Err('unknown_method', `Unknown method ${method}`);
    }

    window.addEventListener('message', (e) => {
      if (e.source !== frame.contentWindow || e.origin !== location.origin) return;
      const d = e.data;
      if (!d || d.channel !== CHANNEL || d.kind !== 'request' || typeof d.method !== 'string') return;
      ui.message({ type: 'call', id: d.id, method: d.method, params: d.params });
      Promise.resolve().then(() => handle(d.method, d.params || {}, d.id)).then(
        (result) => { post({ kind: 'response', id: d.id, ok: true, result: result ?? null }); ui.message({ type: 'answer', id: d.id, result: result ?? null }); },
        (err) => {
          const code = err.code || 'server_error';
          const error = { code, message: err.message || String(err), retryable: code === 'network_error' || code === 'server_error', details: err.details };
          post({ kind: 'response', id: d.id, ok: false, error });
          ui.message({ type: 'answer', id: d.id, error });
        },
      );
    });

    // The tab hidden → pause, shown → resume (like the real portal).
    document.addEventListener('visibilitychange', () => {
      if (!initialized) return;
      if (document.hidden) event('pause', { reason: 'hidden' }); else resumeIfReady();
    });

    return {
      status,
      launch,
      account,
      gameState,
      packages,
      defaultPacks: () => (game.coinPacks ?? []).map((p) => ({ ...p })),
      get initialized() { return initialized; },
      get openSession() { return openSession; },
      setMuted(m) { const s = settings(); s.muted = m; ls.set('settings', s); if (initialized) event('settings', effectiveSettings()); ui.refresh(); },
      setPaused(p) { status.paused = p; if (initialized) p ? event('pause', { reason: 'dialog' }) : resumeIfReady(); ui.refresh(); },
      setSignedIn(on) {
        const a = account(); a.signedIn = on; saveAccount(a);
        const storage = on ? 'cloud' : 'local';
        if (initialized) event('player', { status: on ? 'signed_in' : 'guest', storage: launch.storage, reloadRecommended: storage !== launch.storage });
      },
      setName(n) { const a = account(); a.name = n || 'Test Player'; saveAccount(a); },
      setCredits(n) { const a = account(); a.credits = Math.max(0, Math.floor(n) || 0); saveAccount(a); },
      addCredits(n) { const a = account(); a.credits += n; saveAccount(a); },
      setCoins(n) { const g = gameState(); g.coins = Math.max(0, Math.floor(n) || 0); saveGame(g); },
      setEconomy(on) { const g = gameState(); g.economy = on; saveGame(g); },
      /** Saves the Coins tab list; returns an error message or null. Same rules as DareHop's Coins tab. */
      setPacks(list) {
        if (list.length > 6) return 'At most 6 packages per game.';
        const ids = new Set();
        for (const p of list) {
          if (!PACK_ID.test(p.id)) return `Bad id "${p.id}": 1–32 lowercase letters, digits, - or _.`;
          if (ids.has(p.id)) return `Duplicate id "${p.id}".`;
          ids.add(p.id);
          if (!p.title || p.title.length > 40) return `Title of "${p.id}" must be 1–40 characters.`;
          if (!Number.isInteger(p.credits) || p.credits < 1 || p.credits > 1e6) return `Credits of "${p.id}" must be a whole number 1–1,000,000.`;
          if (!Number.isInteger(p.coins) || p.coins < 1 || p.coins > 1e9) return `Coins of "${p.id}" must be a whole number 1–1,000,000,000.`;
        }
        const g = gameState(); g.packs = list; saveGame(g);
        return null;
      },
      resetPacks() { const g = gameState(); g.packs = null; saveGame(g); },
      resetGame() {
        for (const k of ls.keys(`save:${slug}:`)) ls.del(k);
        ls.del('game:' + slug);
        ui.refresh();
      },
      CREDIT_PACKS,
    };
  }

  window.PortalHost = { create };
})();
