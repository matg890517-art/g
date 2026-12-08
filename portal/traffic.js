// What this browser downloaded from the test site (Resource Timing transferSize: cached files count 0).
// Per browser only; GitHub shows no bandwidth number for Pages (soft limit 100 GB per month for the whole site).
(function () {
  'use strict';
  const KEY = 'portal:traffic:v2';
  const month = () => new Date().toISOString().slice(0, 7);
  const day = () => new Date().toISOString().slice(0, 10);
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { months: {}, days: {} }; } catch { return { months: {}, days: {} }; } };
  const write = (t) => { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* */ } };

  // Site-wide counter: each report is a Google Form submission (portal/config.js), sent with sendBeacon as
  // form data, which needs no permission and no CORS preflight. Only the portal reports; games never call outside.
  const cfg = () => window.PORTAL_CONFIG || {};
  const form = () => { const f = cfg().trafficForm; return f && f.action && f.fields && f.fields.game ? f : null; };
  const pending = {};
  const visitor = (() => {
    try {
      let v = localStorage.getItem('portal:visitor');
      if (!v) { v = 'v_' + Math.random().toString(36).slice(2, 12); localStorage.setItem('portal:visitor', v); }
      return v;
    } catch { return 'v_unknown'; }
  })();
  let lastReport = '';
  function flush(final) {
    const f = form();
    if (!f) return;
    for (const [game, p] of Object.entries(pending)) {
      if (!p.bytes && !p.load) continue;
      const body = new URLSearchParams();
      body.set(f.fields.game, game);
      body.set(f.fields.bytes, String(p.bytes));
      body.set(f.fields.load, String(p.load));
      body.set(f.fields.visitor, visitor);
      body.set('fvv', '1'); body.set('pageHistory', '0');
      delete pending[game];
      if (final === true) { try { navigator.sendBeacon(f.action, body); } catch { /* */ } continue; }
      // no-cors: the answer can't be read, but a blocked request (ad blocker, offline) still shows as an error.
      fetch(f.action, { method: 'POST', mode: 'no-cors', body, keepalive: true })
        .then(() => { lastReport = `sent ${new Date().toLocaleTimeString()} (${game}, ${(p.bytes / 1048576).toFixed(1)} MB)`; })
        .catch((e) => { lastReport = `FAILED ${new Date().toLocaleTimeString()}: ${e.message} (blocked by an ad blocker or network?)`; });
    }
  }
  setInterval(flush, 60000);
  setTimeout(flush, 15000);
  addEventListener('pagehide', () => flush(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(true); });

  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  /** "yyyy-mm" of a Sheets timestamp: 2026-12-08 …, 12/8/2026 … (US) or 8.12.2026 … (dots: day first). */
  function monthOf(ts) {
    const t = String(ts || '').trim();
    let x = t.match(/^(\d{4})-(\d{1,2})/); if (x) return `${x[1]}-${x[2].padStart(2, '0')}`;
    x = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (x) return `${x[3]}-${x[1].padStart(2, '0')}`;
    x = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/); if (x) return `${x[3]}-${x[2].padStart(2, '0')}`;
    return '';
  }

  /** All visitors this month from the published Summary tab, or null when not configured or unreachable.
   *  Summary layout: A–D = month, game, bytes, loads (one row per month × game); F–G = month, visitors. */
  async function site() {
    const url = cfg().summaryCsv;
    if (!url) return null;
    try {
      const rows = parseCsv(await (await fetch(url, { cache: 'no-store' })).text());
      const m = month();
      const out = { month: m, bytes: 0, loads: 0, visitors: 0, games: {}, limitShare: 0 };
      const head = (rows[0] || []).map((h) => h.trim().toLowerCase());
      if (head[0] === 'month') {
        // Summary tab: A–D month, game, bytes, loads; F–G month, visitors
        for (const r of rows.slice(1)) {
          if (r[0] === m && r[1]) {
            const bytes = Number(r[2]) || 0, loads = Number(r[3]) || 0;
            out.bytes += bytes; out.loads += loads; out.games[r[1]] = { bytes, loads };
          }
          if (r[5] === m) out.visitors = Number(r[6]) || 0;
        }
      } else {
        // Raw responses tab: Timestamp, game, bytes, load, visitor (added up here)
        const col = (n) => head.indexOf(n);
        const [ct, cg, cb, cl, cv] = [0, col('game'), col('bytes'), col('load'), col('visitor')];
        const seen = new Set();
        for (const r of rows.slice(1)) {
          if (!r[cg] || monthOf(r[ct]) !== m) continue;
          const bytes = Number(r[cb]) || 0, loads = Number(r[cl]) || 0;
          const g = (out.games[r[cg]] ??= { bytes: 0, loads: 0 });
          g.bytes += bytes; g.loads += loads; out.bytes += bytes; out.loads += loads;
          if (r[cv]) seen.add(r[cv]);
        }
        out.visitors = seen.size;
      }
      out.limitShare = out.bytes / (100 * 1024 ** 3);
      return out;
    } catch { return null; }
  }

  function add(slug, bytes, load) {
    if (!bytes && !load) return;
    if (slug) { const p = (pending[slug] ??= { bytes: 0, load: 0 }); p.bytes += bytes; if (load) p.load = 1; }
    const t = read();
    const m = (t.months[month()] ??= { total: 0, loads: 0, games: {} });
    m.total += bytes;
    if (slug) { const g = (m.games[slug] ??= { bytes: 0, loads: 0 }); g.bytes += bytes; if (load) g.loads++; }
    if (load) m.loads++;
    t.days[day()] = (t.days[day()] ?? 0) + bytes;
    for (const d of Object.keys(t.days)) if (d < new Date(Date.now() - 62 * 864e5).toISOString().slice(0, 10)) delete t.days[d];
    write(t);
  }

  /** Counts every new resource entry of the given windows (deduplicated), for the given game slug (or null). */
  function tracker(slug) {
    const seen = new Set();
    let thisLoad = 0;
    return {
      get thisLoad() { return thisLoad; },
      tally(...wins) {
        let n = 0;
        for (const w of wins) {
          try {
            for (const e of w.performance.getEntriesByType('resource')) {
              const k = e.name + '@' + e.startTime;
              if (!seen.has(k)) { seen.add(k); n += e.transferSize || 0; }
            }
          } catch { /* window gone or cross-origin */ }
        }
        thisLoad += n;
        add(slug, n, false);
        return n;
      },
      countLoad() { add(slug, 0, true); },
    };
  }

  function summary() {
    const t = read();
    return { month: month(), today: t.days[day()] ?? 0, ...(t.months[month()] ?? { total: 0, loads: 0, games: {} }) };
  }

  window.PortalTraffic = { tracker, summary, site, get lastReport() { return lastReport; }, reset() { try { localStorage.removeItem(KEY); } catch { /* */ } } };
})();
