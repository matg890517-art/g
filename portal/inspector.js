// SDK inspector of the play page: every call the game makes (what it sent, how it ended, how long it took) and
// every event the page sent back, newest first. host.js reports them to message(); play.html owns the panel.
// Same tool as the SDK inspector in the DareHop developer console. Values come from games: text only, never HTML.
(function () {
  'use strict';
  const MAX_LINES = 500;             // older lines are dropped
  const SHOWN = 4000, COPIED = 600;  // characters of one value shown, and copied
  const FILTERS = [['all', 'All'], ['error', 'Errors'], ['call', 'Calls'], ['event', 'Events']];

  function json(v, max, indent) {
    let s;
    try { s = JSON.stringify(v, null, indent) ?? 'undefined'; } catch { s = String(v); }
    return s.length > max ? `${s.slice(0, max)}… (${s.length.toLocaleString('en-US')} characters)` : s;
  }
  /** A call's params on one line, without the outer braces. Long values, such as a save, come last. */
  function brief(v) {
    const size = (x) => (x && typeof x === 'object' ? 1 : 0);
    const s = json(v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort((a, b) => size(a[1]) - size(b[1]))) : v, 300);
    return s === '{}' || s === 'null' || s === 'undefined' ? '' : s.replace(/^\{/, '').replace(/\}$/, '');
  }
  const clock = (at) => new Date(at).toLocaleTimeString('en-US', { hour12: false });
  const took = (ms) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  /**
   * @param root The element the inspector fills.
   * @param about Returns what is being tested, for the first line of a copied log.
   * @param onErrors Called with the number of failed calls when it changes.
   */
  function create({ root, about, onErrors }) {
    let entries = [];                // newest first; each has its <li> in e.li
    let filter = 'all', sdk = null, late = false;
    const open = new Map();          // request id → its line, until it is answered

    const bar = el('div', 'insp-bar');
    const filters = el('div', 'insp-filters');
    filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', 'Show');
    const buttons = FILTERS.map(([id, text]) => {
      const b = el('button', 'btn mini', text);
      b.type = 'button';
      b.addEventListener('click', () => { filter = id; show(); });
      filters.append(b);
      return [id, b];
    });
    const count = el('span', 'insp-n');
    buttons[1][1].append(count);
    const copyBtn = el('button', 'insp-link', 'Copy'), clearBtn = el('button', 'insp-link', 'Clear');
    copyBtn.type = clearBtn.type = 'button';
    bar.append(filters, el('span', 'grow'), copyBtn, clearBtn);
    const list = el('ol', 'insp-list'), empty = el('p', 'insp-empty'), foot = el('p', 'insp-sdk');
    root.append(bar, list, empty, foot);

    const matches = (e) => filter === 'all' || (filter === 'error' ? e.state === 'error' : e.kind === filter);
    function show() {
      const errors = entries.filter((e) => e.state === 'error').length;
      for (const [id, b] of buttons) b.setAttribute('aria-pressed', String(filter === id));
      count.textContent = errors || ''; count.hidden = !errors;
      let shown = 0;
      for (const e of entries) { const m = matches(e); e.li.hidden = !m; if (m) shown++; }
      list.hidden = !shown; empty.hidden = !!shown;
      empty.textContent = entries.length ? 'Nothing of this kind yet.'
        : sdk ? 'Cleared. New calls show here.'
        : late ? 'The game has not called the SDK. Does it load ./__darehop/sdk.js and call DareHop.init()?'
        : 'Waiting for the game’s first call…';
      copyBtn.disabled = clearBtn.disabled = !entries.length;
      foot.hidden = !sdk; foot.textContent = sdk ? `The game uses SDK ${sdk}` : '';
      onErrors(errors);
    }

    function part(label, value) {
      const d = el('div', 'insp-part');
      d.append(el('span', 'dim', label), el('pre', 'insp-pre', typeof value === 'string' ? value : json(value, SHOWN, 2)));
      return d;
    }
    /** Draws one line again after it changed; a call or an event opens on click. */
    function draw(e) {
      const li = e.li;
      if (e.kind === 'note') { li.className = 'insp-note'; li.replaceChildren(el('span', '', e.text), el('time', '', clock(e.at))); return; }
      const call = e.kind === 'call', failed = e.state === 'error';
      // The button stays the same element, so a line keeps the keyboard focus while its answer comes in.
      if (!e.button) {
        e.button = el('button', 'insp-line'); e.button.type = 'button';
        e.button.addEventListener('click', () => { e.open = !e.open; draw(e); });
        li.append(e.button);
      }
      li.className = failed ? 'err' : '';
      e.button.setAttribute('aria-expanded', String(!!e.open));
      const m = el('span', 'm');
      m.append(el('b', '', e.name));
      if (e.times > 1) m.append(el('i', '', ` ×${e.times}`));
      m.append(el('em', '', ' ' + brief(call ? e.params : e.data)));
      e.button.replaceChildren(m, !call ? el('span', 'r ev', 'event')
        : e.state === 'ok' ? el('span', 'r ok', took(e.ms))
        : failed ? el('span', 'r bad', 'Failed')
        : el('span', 'r wait', e.state));
      const more = [];
      if (failed) more.push(el('div', 'insp-why', `${e.error.message} (${e.error.code})`));
      if (e.open) {
        const d = el('div', 'insp-open');
        d.append(el('span', 'dim', clock(e.at)), part(call ? 'The game sent' : 'The game received', call ? e.params : e.data));
        if (failed) d.append(part(`Error after ${took(e.ms)}${e.error.retryable ? ' (the game may try again)' : ''}`, `${e.error.code}: ${e.error.message}${e.error.details ? '\n' + json(e.error.details, SHOWN, 2) : ''}`));
        else if (e.state === 'ok') d.append(part(`Answer after ${took(e.ms)}`, e.result));
        more.push(d);
      }
      li.replaceChildren(e.button, ...more);
    }
    function add(e) {
      Object.assign(e, { at: Date.now(), li: el('li') });
      draw(e);
      entries.unshift(e);
      list.prepend(e.li);
      for (const old of entries.splice(MAX_LINES)) old.li.remove();
      show();
      return e;
    }

    /** One SDK message, as host.js reports it: call, progress, answer or event. */
    function message(t) {
      if (t.type === 'event') return void add({ kind: 'event', name: t.name, data: t.data });
      if (t.type === 'call') {
        if (t.method === 'core.init') sdk = String(t.params?.sdkVersion ?? '?');
        // Loading progress comes many times a second: one line with the newest value.
        const top = entries[0];
        const same = t.method === 'game.loading' && top?.kind === 'call' && top.name === t.method ? top : null;
        const e = same ? Object.assign(same, { params: t.params, times: same.times + 1, state: 'running' })
          : add({ kind: 'call', name: t.method, params: t.params, times: 1, state: 'running' });
        if (same) draw(e);
        open.set(t.id, { e, t0: performance.now() });
        return;
      }
      const c = open.get(t.id);
      if (!c) return;
      if (t.type === 'progress') c.e.state = t.state === 'waiting_for_player' ? 'waiting' : 'running';
      else {
        open.delete(t.id);
        Object.assign(c.e, { ms: Math.round(performance.now() - c.t0) }, t.error ? { state: 'error', error: t.error } : { state: 'ok', result: t.result });
      }
      draw(c.e);
      show();
    }

    /** The lines as text for a bug report, oldest first. */
    function asText() {
      return [`${about()} · SDK ${sdk ?? 'not started'} · ${new Date().toISOString()}`, ...entries.slice().reverse().map((e) => {
        if (e.kind === 'note') return `${clock(e.at)}  -- ${e.text}`;
        if (e.kind === 'event') return `${clock(e.at)}  event ${e.name} ${json(e.data, COPIED)}`;
        const end = e.state === 'ok' ? `ok ${json(e.result, COPIED)} (${took(e.ms)})` : e.state === 'error' ? `ERROR ${e.error.code}: ${e.error.message} (${took(e.ms)})` : 'no answer yet';
        return `${clock(e.at)}  ${e.name}${e.times > 1 ? ` x${e.times}` : ''} ${json(e.params, COPIED)} -> ${end}`;
      })].join('\n');
    }
    copyBtn.addEventListener('click', () => {
      (navigator.clipboard ? navigator.clipboard.writeText(asText()) : Promise.reject())
        .then(() => { copyBtn.textContent = 'Copied'; }, () => { copyBtn.textContent = 'Could not copy'; })
        .then(() => setTimeout(() => { copyBtn.textContent = 'Copy'; }, 2000));
    });
    clearBtn.addEventListener('click', () => { entries = []; list.replaceChildren(); show(); });
    // Nothing after a few seconds usually means the SDK script is missing.
    setTimeout(() => { late = true; show(); }, 8000);
    show();
    return { message, note: (text) => void add({ kind: 'note', text }), errorsOnly() { filter = 'error'; show(); } };
  }

  window.PortalInspector = { create };
})();
