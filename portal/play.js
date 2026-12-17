// The play page: one game inside the shared build preview (preview.js, made by scripts/update-preview.mjs), the same page
// as the preview in the developer console. This file adds what only this test site has: the game's test switches in the
// page's address, the packages of its COIN_PACKS.md, the traffic counter, and the saves of the page before this one.
(function () {
  'use strict';

  /** ?unlock&autoplay, not ?unlock=&autoplay= */
  const bare = (q) => q.toString().replace(/=(?=&|$)/g, '');
  const KEEP = (slug) => `portal:preview:${slug}`; // where the preview keeps the test player of a game

  /**
   * The game's address. Everything in the page's address except "g" goes to the game, so switches without a field
   * here (?edit, ?god) work too.
   */
  function gameUrl(game, search, base) {
    const q = new URLSearchParams(search);
    q.delete('g'); q.delete('view'); // "view" is from links to the old page
    // GitHub Pages lets browsers keep a page for 10 minutes; without the version the frame could still run the
    // old game after an update. Games ignore "v".
    q.set('v', game.version);
    return new URL(`games/${encodeURIComponent(game.slug)}/index.html?${bare(q)}`, base).href;
  }
  /** The page's address after one switch changed; '' or null turns it off. */
  function withSwitch(search, name, value) {
    const q = new URLSearchParams(search);
    if (value === null) q.delete(name); else q.set(name, value);
    return `?${bare(q)}`;
  }

  /**
   * Takes over the saves, Coins and Credits of the old play page, once per game. The old entries stay.
   * @param store The browser's localStorage.
   */
  function carryOver(slug, store) {
    if (store.getItem(KEEP(slug)) !== null) return false;
    const read = (k) => { try { return JSON.parse(store.getItem(k)); } catch { return null; } };
    const saves = { cloud: {}, local: {} };
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      for (const where of ['cloud', 'local']) {
        const start = `portal:save:${slug}:${where}:`;
        if (!k.startsWith(start)) continue;
        const save = read(k), name = k.slice(start.length);
        if (!save) continue;
        saves[where][`v:${name}`] = JSON.stringify(save.value ?? null);
        saves[where][`r:${name}`] = String(save.revision || 1);
      }
    }
    const game = read(`portal:game:${slug}`), player = read('portal:account');
    if (!game && !Object.keys(saves.cloud).length && !Object.keys(saves.local).length) return false;
    store.setItem(KEEP(slug), JSON.stringify({
      signedIn: player?.signedIn !== false, credits: player?.credits ?? 1000, coins: game?.coins ?? 0,
      guest: saves.local, account: saves.cloud,
    }));
    return true;
  }

  window.PortalPlay = { gameUrl, withSwitch, carryOver };
  if (!window.GamePreview) return; // the tests

  const { createElement: h, useEffect, useState, createRoot, BuildPreview } = window.GamePreview;
  const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
  const frame = () => document.querySelector('.bp-stage iframe');
  const back = h('a', { className: 'btn sec', href: './' }, '← Games');

  /** A number switch: used when the field is left or on Enter, not at every key. */
  function NumberSwitch({ value, onPick, ...more }) {
    const [text, setText] = useState(value);
    const done = () => { if (text !== value) onPick(text || null); };
    return h('input', { type: 'number', value: text, onChange: (e) => setText(e.target.value), onBlur: done,
      onKeyDown: (e) => { if (e.key === 'Enter') done(); }, ...more });
  }
  // The switches a game can list (games.json ← package.json "darehop.switches"): name → [label, field].
  const check = (name, on = '') => (q, pick) => h('input', { type: 'checkbox', checked: q.has(name), onChange: (e) => pick(name, e.target.checked ? on : null) });
  const number = (name, more) => (q, pick) => h(NumberSwitch, { value: q.get(name) ?? '', onPick: (v) => pick(name, v), ...more });
  const SWITCHES = {
    unlock: ['Unlock everything', check('unlock')],
    level: ['Level', number('level', { min: 1 })],
    autoplay: ['Plays by itself', check('autoplay')],
    speed: ['Speed', (q, pick) => h('select', { value: q.get('speed') ?? '', onChange: (e) => pick('speed', e.target.value || null) },
      [['', '1×'], ['2', '2×'], ['4', '4×'], ['8', '8×']].map(([v, text]) => h('option', { key: v, value: v }, text)))],
    seed: ['Seed', number('seed')],
    bg: ['Flat background', check('bg', 'flat')],
  };

  /** Counts what the game downloads, and shows it. A restart of the game counts as a new load. */
  function Traffic({ slug }) {
    const [text, setText] = useState('');
    const [title, setTitle] = useState('');
    useEffect(() => {
      const traffic = PortalTraffic.tracker(slug);
      const count = () => {
        traffic.tally(window, frame()?.contentWindow);
        setText(`This page ${mb(traffic.thisLoad)} · this month ${mb(PortalTraffic.summary().total)}`);
        setTitle(PortalTraffic.lastReport ? `Sheet report: ${PortalTraffic.lastReport}` : 'Sheet report: not sent yet (first one after 15 s)');
      };
      const loaded = (e) => {
        if (e.target !== frame()) return;
        traffic.countLoad();
        try { e.target.contentWindow.performance.setResourceTimingBufferSize(5000); } catch { /* */ }
        count();
        // The keyboard goes to the game, unless the tester is typing in a field.
        if (!document.activeElement?.matches('input,select,textarea')) e.target.focus({ preventScroll: true });
      };
      document.addEventListener('load', loaded, true); // load events of a frame do not bubble
      const timer = setInterval(count, 3000); // files the game loads later
      return () => { document.removeEventListener('load', loaded, true); clearInterval(timer); };
    }, [slug]);
    return h('span', { className: 'pl-traffic', title }, text);
  }

  function Play({ game }) {
    const [search, setSearch] = useState(location.search);
    // A new number restarts the game.
    const [version, setVersion] = useState(0);
    const pick = (name, value) => {
      const next = withSwitch(search, name, value);
      history.replaceState(null, '', next);
      setSearch(next);
      setVersion(version + 1);
    };
    const q = new URLSearchParams(search), url = gameUrl(game, search, location.href);
    const switches = game.switches.filter((s) => SWITCHES[s]);
    return h(BuildPreview, {
      title: `${game.title} ${game.version}`, tag: 'Test build', lead: back, label: 'preview', version,
      previewUrl: url, previewOrigin: location.origin, storeKey: KEEP(game.slug),
      packages: game.coinPacks.map(({ id, title, credits, coins }) => ({ id, title, credits, coins })),
      packagesHelp: 'They come from the game’s COIN_PACKS.md.',
      actions: [h(Traffic, { key: 'traffic', slug: game.slug }), h('a', { key: 'alone', className: 'bp-btn', href: url, target: '_blank', rel: 'noopener', title: 'Without DareHop: saves stay in the browser' }, 'Open the game alone')],
      notice: switches.length > 0 && h('div', { className: 'pl-switches', role: 'group', 'aria-label': 'Test switches' },
        switches.map((s) => h('label', { key: s }, SWITCHES[s][0], SWITCHES[s][1](q, pick)))),
    });
  }

  const root = createRoot(document.getElementById('root'));
  const message = (text) => root.render(h('main', { className: 'pl-message' }, h('h1', null, text), back));
  const slug = new URLSearchParams(location.search).get('g');
  fetch('games.json', { cache: 'no-cache' }).then((r) => r.json()).then(({ games }) => {
    const game = games.find((x) => x.slug === slug);
    if (!game) return message(slug ? `There is no game “${slug}” here.` : 'Pick a game first.');
    document.title = `${game.title} ${game.version} — FairPlay test site`;
    try { carryOver(slug, localStorage); } catch { /* blocked or full: a new test player */ }
    root.render(h(Play, { game }));
  }, () => message('The list of games did not load. Reload the page.'));
})();
