// Background worker for the dead-end check (see solver.js). Classic worker: Matter.js is a plain script.
// Message in: { key, level, snap }; message out: { key, verdict, states }.
importScripts('../vendor/matter.min.js');
const ready = import('./solver.js');
self.onmessage = async e => {
  const { key, level, snap } = e.data;
  try {
    const { solve } = await ready;
    const r = solve(self.Matter, level, snap);
    self.postMessage({ key, verdict: r.verdict, states: r.states });
  } catch (err) {
    self.postMessage({ key, verdict: 'unknown', error: String(err && err.message || err) });
  }
};
