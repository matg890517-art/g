// What this browser downloaded from the test site (Resource Timing transferSize: cached files count 0).
// Per browser only; GitHub shows no bandwidth number for Pages (soft limit 100 GB per month for the whole site).
(function () {
  'use strict';
  const KEY = 'portal:traffic:v2';
  const month = () => new Date().toISOString().slice(0, 7);
  const day = () => new Date().toISOString().slice(0, 10);
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { months: {}, days: {} }; } catch { return { months: {}, days: {} }; } };
  const write = (t) => { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* */ } };

  function add(slug, bytes, load) {
    if (!bytes && !load) return;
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

  window.PortalTraffic = { tracker, summary, reset() { try { localStorage.removeItem(KEY); } catch { /* */ } } };
})();
