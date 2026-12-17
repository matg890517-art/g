// DareHop's pause, resume and settings events: from a fake DareHop through src/platform.js to the sound
// (src/audio.js) and a running level (src/game.js), wired as in src/main.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matter as M } from '../tools/matter.mjs';
import { audio } from '../src/audio.js';
import { Session } from '../src/game.js';
import { LEVELS } from '../src/levels.js';
import { createPlatform } from '../src/platform.js';

const settle = (ms = 200) => new Promise(r => setTimeout(r, ms));

// An audio context whose `state` changes a moment after suspend() and resume(), in order, as in browsers.
let ac = null, started = 0;
const param = () => ({ value: 1, setTargetAtTime(v) { this.value = v; }, setValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
const node = () => ({ gain: param(), frequency: param(), Q: param(), connect() {}, start() { started++; }, stop() {} });
class SlowContext {
  constructor() { ac = this; this.state = 'running'; this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; this.queue = Promise.resolve(); }
  createGain() { return node(); } createOscillator() { return node(); } createBufferSource() { return node(); } createBiquadFilter() { return node(); }
  createBuffer() { return { getChannelData: () => new Float32Array(8) }; }
  to(state) { return (this.queue = this.queue.then(() => new Promise(r => setTimeout(() => { this.state = state; r(); }, 5)))); }
  suspend() { return this.to('suspended'); }
  resume() { return this.to('running'); }
}
globalThis.window = { AudioContext: SlowContext };
globalThis.fetch = async () => { throw new Error('no music in this test'); };

// A fake DareHop that fires events and writes down the rounds and the play markers.
function fake(muted = false) {
  const on = { pause: [], resume: [], settings: [], player: [] }, calls = [];
  let open = null, n = 0;
  return {
    calls, fire: (name, data = {}) => on[name].forEach(f => f(data)), listeners: name => on[name].length,
    sdk: {
      mode: 'host', on: (name, f) => on[name].push(f),
      init: async () => ({ environment: 'portal', capabilities: ['game.session'], player: { status: 'guest', storage: 'local' }, settings: { muted } }),
      game: {
        gameplayStart: () => calls.push('play'), gameplayStop: () => calls.push('stop'),
        start: async () => { assert.equal(open, null); open = 's' + ++n; calls.push('start'); return { sessionId: open }; },
        end: async id => { assert.equal(id, open); open = null; calls.push('end'); },
      },
    },
  };
}
const wire = p => ({ mute: muted => audio.set({ muted }), pause: paused => { audio.set({ paused }); if (p) p(paused); } });
const quiet = async () => { await settle(); return audio.volume === 0 && ac.state === 'suspended'; };

test('the starting mute is there before the first sound; unmuting brings it back', async () => {
  const D = fake(true), p = createPlatform(D.sdk);
  await p.init(wire());
  audio.play('button'); assert.equal(started, 0);
  audio.unlock(); assert.equal(audio.volume, 0); assert.ok(await quiet());
  D.fire('settings', { muted: false }); assert.equal(audio.volume, 1);
  await settle(); assert.equal(ac.state, 'running');
  audio.play('button'); assert.ok(started > 0);
});
test('mute silences at once, also later sounds; the last of quick changes wins', async () => {
  const D = fake(); await createPlatform(D.sdk).init(wire());
  for (const muted of [true, false, true]) D.fire('settings', { muted });
  assert.equal(audio.volume, 0); assert.ok(await quiet());
  const before = started; audio.play('hammer'); assert.equal(started, before);
  D.fire('settings', { muted: false }); D.fire('pause'); D.fire('resume');
  await settle(); assert.equal(ac.state, 'running'); assert.equal(audio.volume, 1);
});
test('pause twice, resume without a pause, taps during a pause', async () => {
  const D = fake(); await createPlatform(D.sdk).init(wire());
  D.fire('resume'); await settle(); assert.equal(ac.state, 'running');
  D.fire('pause', { reason: 'ad' }); D.fire('pause', { reason: 'hidden' }); assert.ok(await quiet());
  audio.unlock(); assert.ok(await quiet(), 'a tap does not start the sound');
  D.fire('resume'); await settle(); assert.equal(ac.state, 'running'); assert.equal(audio.volume, 1);
});
test('muted during a pause: still silent after resume; an ad\'s pause, mute, unmute, resume end with sound', async () => {
  const D = fake(); await createPlatform(D.sdk).init(wire());
  D.fire('pause'); D.fire('settings', { muted: true }); D.fire('resume'); assert.equal(audio.volume, 0); assert.ok(await quiet());
  D.fire('settings', { muted: false });
  D.fire('pause', { reason: 'ad' }); D.fire('settings', { muted: true }); D.fire('settings', { muted: false }); assert.ok(await quiet());
  D.fire('resume'); await settle(); assert.equal(audio.volume, 1); assert.equal(ac.state, 'running');
});
test('unmuting respects the game\'s own sound switch', async () => {
  const D = fake(); await createPlatform(D.sdk).init(wire());
  audio.set({ sound: false });
  D.fire('settings', { muted: true }); D.fire('settings', { muted: false });
  const before = started; audio.play('button'); assert.equal(started, before);
  audio.set({ sound: true }); audio.play('button'); assert.ok(started > before);
});
test('a pause while the game still loads holds; the events are listened to once', async () => {
  const D = fake(), p = createPlatform(D.sdk); let paused = false;
  const hooks = wire(on => { paused = on; });
  p.listen(hooks);
  D.fire('pause', { reason: 'hidden' });
  await p.init(hooks);
  assert.equal(paused, true); assert.ok(await quiet());
  assert.equal(D.listeners('pause'), 1);
  D.fire('resume'); assert.equal(paused, false);
});
test('a paused level stands still: timer, planks and taps; it goes on without a jump', () => {
  const s = new Session(M, 2, LEVELS[1], new Proxy({}, { get: () => () => {} }));
  s.firstTouch = true; for (let i = 0; i < 25; i++) s.update(0.05);
  const before = [s.timer, s.played, s.tAcc];
  s.paused = true; for (let i = 0; i < 100; i++) s.update(0.05);
  s.tap(100, 100); assert.deepEqual([s.timer, s.played, s.tAcc], before);
  s.paused = false; s.update(600);                                 // the first frame after a long pause
  assert.ok(s.played - before[1] <= 0.05 + 1e-9); assert.ok(before[0] - s.timer <= 1);
});
test('play markers are sent on changes only, and rounds stay balanced', async () => {
  const D = fake(), p = createPlatform(D.sdk); await p.init(wire());
  p.startRound(); p.playing(true); p.playing(true); p.playing(false); p.playing(false); p.playing(true);
  p.startRound(); p.endRound(2); p.endRound(null);
  await settle();
  assert.deepEqual(D.calls.filter(c => c === 'play' || c === 'stop'), ['play', 'stop', 'play']);
  assert.deepEqual(D.calls.filter(c => c === 'start' || c === 'end'), ['start', 'end', 'start', 'end']);
});
