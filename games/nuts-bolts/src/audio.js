// Sound effects are synthesised with Web Audio (one function per sound in the doc's feedback table).
// Background music is 4 looping MP3s in assets/music (built by tools/music/build_music.py): menu,
// play_a / play_b (odd / even chapters) and hurry (last 20 s of a Time level). Sound and music follow
// their own toggles, and DareHop's mute (and pause) silences both.
let ac = null, master = null, sfxBus = null, musicBus = null, duckBus = null;
const st = { sound: true, music: true, muted: false, paused: false };
const MUSIC_VOL = 0.35;
const MUSIC_DIR = 'assets/music/';
let meta = null, cur = null, want = null;                         // cur: { name, src, g }
const buffers = {}, loading = {};

function ctx() {
  if (ac) return ac;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ac = new AC();
  master = ac.createGain(); master.connect(ac.destination);
  sfxBus = ac.createGain(); sfxBus.gain.value = 0.7; sfxBus.connect(master);
  musicBus = ac.createGain(); musicBus.gain.value = MUSIC_VOL; musicBus.connect(master);
  duckBus = ac.createGain(); duckBus.connect(musicBus);
  apply();
  return ac;
}
function apply() {
  if (!ac) return;
  // The volume is set at once, and the context stops too, so music and effects wait where they are. suspend()
  // or resume() is always called, whatever ac.state says: it lags behind, and the browser runs the calls in
  // order, so the last mute or pause wins.
  const silent = st.muted || st.paused;
  master.gain.value = silent ? 0 : 1;
  const p = silent ? ac.suspend() : ac.resume();
  if (p && p.catch) p.catch(() => {});                            // refused before the first tap: unlock() asks again
  sfxBus.gain.setTargetAtTime(st.sound ? 0.7 : 0, ac.currentTime, 0.02);
  musicBus.gain.setTargetAtTime(st.music ? MUSIC_VOL : 0, ac.currentTime, 0.2);
  if (st.music && !cur) playMusic(want);                          // turned back on: start what this screen wants
}

export const audio = {
  // call from a user gesture
  unlock() { if (ctx()) apply(); if (ac && !cur) playMusic(want); },
  set(opts) { Object.assign(st, opts); apply(); },
  get state() { return st; },
  get context() { return ac; },                                    // for tests: null until the first tap
  get volume() { return master ? master.gain.value : null; },      // 0 while muted or paused
  // which loop should play ('menu' | 'play_a' | 'play_b' | 'hurry' | null) and how loud:
  // level 1 normal, 0.4 under a popup, 0.15 after a win or fail (the track keeps its place)
  music(name, level = 1) {
    if (name !== want) playMusic(name);
    if (duckBus) duckBus.gain.setTargetAtTime(level, ac.currentTime, level < 1 ? 0.1 : 0.25);
  },
  play(name) { if (!st.sound || st.muted || st.paused) return; const c = ctx(); if (!c) return; const f = SFX[name]; if (f) f(c.currentTime); },
};

// ---- building blocks
function tone(t, f, dur, { type = 'sine', vol = 0.3, f2 = null, attack = 0.005, bus = null } = {}) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus || sfxBus); o.start(t); o.stop(t + dur + 0.05);
}
let noiseBuf = null;
function noise(t, dur, { vol = 0.3, f = 1200, q = 1, type = 'bandpass', f2 = null } = {}) {
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + dur + 0.05);
}

const SFX = {
  screw_click(t) { noise(t, 0.04, { vol: 0.5, f: 4200, q: 4 }); tone(t + 0.01, 900, 0.12, { type: 'triangle', vol: 0.18, f2: 1500 }); tone(t + 0.08, 1800, 0.08, { type: 'sine', vol: 0.12 }); },
  screw_insert(t) { tone(t, 1400, 0.1, { type: 'triangle', vol: 0.15, f2: 700 }); noise(t + 0.1, 0.05, { vol: 0.55, f: 3200, q: 5 }); tone(t + 0.1, 520, 0.09, { type: 'square', vol: 0.06 }); },
  wood_hit(t) { tone(t, 190, 0.14, { type: 'sine', vol: 0.4, f2: 90 }); noise(t, 0.08, { vol: 0.35, f: 900, q: 1.5 }); },
  fall(t) { noise(t, 0.45, { vol: 0.25, f: 500, f2: 2200, q: 0.8 }); },
  button(t) { tone(t, 620, 0.09, { type: 'sine', vol: 0.25, f2: 880 }); },
  reverse(t) { noise(t, 0.35, { vol: 0.3, f: 2400, f2: 400, q: 1.2 }); tone(t, 900, 0.3, { type: 'triangle', vol: 0.12, f2: 300 }); },
  unscrew(t) { tone(t, 300, 0.25, { type: 'sawtooth', vol: 0.06, f2: 1400 }); noise(t + 0.2, 0.06, { vol: 0.4, f: 3000, q: 3 }); tone(t + 0.22, 1300, 0.12, { vol: 0.2 }); },
  hammer(t) { tone(t, 120, 0.3, { vol: 0.6, f2: 45 }); noise(t, 0.25, { vol: 0.6, f: 700, q: 0.7 }); noise(t + 0.03, 0.18, { vol: 0.35, f: 2600, q: 2 }); },
  drill(t) { for (let i = 0; i < 8; i++) tone(t + 0.15 + i * 0.075, 240 + i * 20, 0.085, { type: 'sawtooth', vol: 0.07 }); noise(t + 0.15, 0.62, { vol: 0.14, f: 1800, q: 6 }); },
  success(t) { tone(t, 1046, 0.25, { vol: 0.25 }); tone(t + 0.08, 1568, 0.35, { vol: 0.2 }); },
  victory(t) { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(t + i * 0.11, f, i === 5 ? 0.6 : 0.18, { type: 'triangle', vol: 0.25 })); tone(t + 0.66, 1318, 0.6, { vol: 0.12 }); },
  fail(t) { [392, 370, 349, 262].forEach((f, i) => tone(t + i * 0.2, f, i === 3 ? 0.6 : 0.22, { type: 'triangle', vol: 0.25, f2: i === 3 ? 200 : null })); },
  coin(t) { tone(t, 1318, 0.08, { type: 'square', vol: 0.06 }); tone(t + 0.07, 1760, 0.2, { type: 'square', vol: 0.06 }); },
  star(t) { tone(t, 880, 0.18, { type: 'triangle', vol: 0.2, f2: 1320 }); },
  pop(t) { tone(t, 400, 0.08, { vol: 0.25, f2: 900 }); },
  tick(t) { noise(t, 0.025, { vol: 0.45, f: 5200, q: 6 }); tone(t, 2400, 0.04, { type: 'square', vol: 0.05 }); },
};

// ---- background music: decoded once, looped without a gap
// Each MP3 holds the loop with 0.5 s of its own end before it and 0.5 s of its start after it, so the
// loop window [start, start + loop] is seamless whatever silence the MP3 decoder adds at the edges.
function load(name) {
  if (buffers[name]) return Promise.resolve(buffers[name]);
  if (!loading[name]) {
    loading[name] = (async () => {
      if (!meta) meta = await (await fetch(MUSIC_DIR + 'music.json')).json();
      const data = await (await fetch(MUSIC_DIR + name + '.mp3')).arrayBuffer();
      const buf = await new Promise((ok, fail) => ac.decodeAudioData(data, ok, fail));
      return (buffers[name] = buf);
    })().catch(e => { loading[name] = null; throw e; });
  }
  return loading[name];
}
function playMusic(name) {
  want = name;
  if (!ac) return;                                                // started on the first tap (unlock)
  if (cur && cur.name === name) return;
  if (cur) {                                                      // fade the old loop out (0.4 s), then stop it
    const old = cur; cur = null;
    old.g.gain.setTargetAtTime(0, ac.currentTime, 0.12);
    setTimeout(() => { try { old.src.stop(); } catch (e) {} }, 700);
  }
  if (!name || !st.music || !ac) return;
  load(name).then(buf => {
    if (want !== name || (cur && cur.name === name) || !st.music) return;
    const m = meta[name], src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = buf; src.loop = true; src.loopStart = m.start; src.loopEnd = m.start + m.loop;
    g.gain.value = 0; g.gain.setTargetAtTime(1, ac.currentTime, 0.15);
    src.connect(g); g.connect(duckBus);
    src.start(0, m.start);
    cur = { name, src, g };
  }).catch(() => {});                                             // no music file: the game just stays quiet
}
