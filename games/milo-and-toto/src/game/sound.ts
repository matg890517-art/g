// Small sounds made in code (no audio files). Silent while muted or paused.
let ctx: AudioContext | null = null;
let out: GainNode;
let muted = false, portalMuted = false, held = false;
/** Makes it so at once. No look at ctx.state first: it lags behind, and the browser runs these in order, so the last one wins. */
function apply() {
  if (!ctx) return;
  out.gain.value = isMuted() ? 0 : 1;
  void (held ? ctx.suspend() : ctx.resume());
}
/** The player's own sound button. */
export function setMuted(m: boolean) { muted = m; apply(); }
/** DareHop's mute. The player's own choice stays and counts again after it. */
export function setPortalMuted(m: boolean) { portalMuted = m; apply(); }
export function isMuted() { return muted || portalMuted; }
export function hold(on: boolean) { held = on; apply(); }
/** For tests and the console. */
export const soundState = () => ({ context: ctx?.state, level: ctx ? out.gain.value : undefined, muted, portalMuted, held });
function ac() {
  if (!ctx) { try { ctx = new AudioContext(); } catch { return null; } out = ctx.createGain(); out.connect(ctx.destination); }
  apply();
  return ctx;
}
function tone(f0: number, f1: number, dur: number, type: OscillatorType = "square", vol = 0.08, delay = 0) {
  if (isMuted() || held) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
export const sfx: Record<string, () => void> = {
  jump: () => tone(330, 620, 0.12, "triangle", 0.07),
  land: () => tone(140, 70, 0.08, "triangle", 0.06),
  star: () => { tone(880, 1320, 0.1, "square", 0.05); tone(1320, 1760, 0.12, "square", 0.05, 0.08); },
  win: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, f * 1.01, 0.18, "triangle", 0.08, i * 0.12)); },
  "button-down": () => { tone(200, 150, 0.08, "square", 0.05); grind(0.9); },
  "slabs-out": () => tone(120, 60, 0.16, "square", 0.07),
  "slabs-in": () => grind(0.6),
  "button-up": () => tone(150, 200, 0.08, "square", 0.04),
  switch: () => { tone(300, 150, 0.08, "square", 0.06); tone(520, 700, 0.08, "triangle", 0.05, 0.05); },
  "gate-up": () => { tone(220, 330, 0.2, "triangle", 0.05); grind(0.8); },
  "gate-down": () => { grind(0.6); tone(110, 55, 0.18, "square", 0.07, 0.5); },
  smash: () => { tone(160, 60, 0.14, "square", 0.09); noise(0.25, 900, 0.16); },
  crumble: () => noise(0.7, 500, 0.12),
  throw: () => { tone(300, 900, 0.22, "triangle", 0.07); noise(0.18, 2400, 0.05); },
  coco: () => tone(500, 800, 0.1, "triangle", 0.05),
  bonk: () => { tone(700, 300, 0.09, "square", 0.06); tone(1000, 1300, 0.06, "triangle", 0.04, 0.06); },
  thud: () => tone(180, 90, 0.08, "triangle", 0.05),
};
/** A low stone-on-stone rumble while the slabs slide. */
function grind(dur: number) {
  if (isMuted() || held) return;
  const c = ac(); if (!c) return;
  const len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) * 0.6;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf; f.type = "lowpass"; f.frequency.value = 380; g.gain.value = 0.12;
  src.connect(f).connect(g).connect(out); src.start();
}
/** A burst of filtered noise (crumbling stone, whoosh). */
function noise(dur: number, cut: number, vol: number) {
  if (isMuted() || held) return;
  const c = ac(); if (!c) return;
  const len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf; f.type = "lowpass"; f.frequency.value = cut; g.gain.value = vol;
  src.connect(f).connect(g).connect(out); src.start();
}
/** Browsers start audio only after a key press or click. */
export function unlock() { ac(); }
