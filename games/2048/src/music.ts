/*
 * music.ts: our own background music, played live with WebAudio (no audio files, nothing
 * licensed). Two moods made from the same instruments, so switching feels like one score:
 *
 *  - calm  (Home, Classic): 78 BPM, soft electric-piano chords, a ceramic "tink" melody
 *           (marimba-like), warm bass, very quiet brushed hats. Fmaj9 – Dm9 – B♭maj9 – C6/9.
 *  - rush  (Rush mode): 120 BPM, kick, steady hats, eighth-note bass, chord arpeggios.
 *           Am – F – C – G. Intensity 1 (last 30 s) adds sixteenth hats and an upper arpeggio.
 *
 * The score (chords, melody, rhythms) is pure and tested; the Player schedules it ahead
 * on the audio clock, so it never drifts and stops cleanly when the context is suspended
 * (pause, mute, hidden tab).
 */

export type Mood = "calm" | "rush";

/** One note to play. step = 16th note within the bar; len in 16ths; vel 0..1. */
export interface Note { inst: "keys" | "tink" | "bass" | "hat" | "kick" | "arp"; midi: number; step: number; len: number; vel: number }

interface MoodDef {
  bpm: number;
  /** Chords as MIDI notes (low to high), one per bar, looped. */
  chords: number[][];
  /** Bass root per bar (MIDI). */
  roots: number[];
  /** Notes the melody may use (MIDI). */
  scale: number[];
}

export const MOODS: Record<Mood, MoodDef> = {
  calm: {
    bpm: 78,
    // Fmaj9, Dm9, B♭maj9, C6/9 (voiced around middle C)
    chords: [[53, 57, 60, 64, 67], [50, 53, 57, 60, 64], [46, 50, 53, 57, 60], [48, 52, 55, 57, 62]],
    roots: [41, 38, 34, 36],
    // F major pentatonic, two octaves above middle C
    scale: [72, 74, 77, 79, 81, 84, 86, 89],
  },
  rush: {
    bpm: 120,
    // Am, F, C, G
    chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
    roots: [45, 41, 36, 43],
    scale: [69, 72, 74, 76, 79, 81, 84],
  },
};

/** Small seeded random (mulberry32), so a bar always plays the same way. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Melody rhythms for the calm mood (16th steps); one is picked per bar. Rests are part of the music. */
const CALM_RHYTHMS = [[0, 6, 10], [2, 8, 12, 14], [0, 4, 10], [6, 8, 14], [0, 10], [4, 6, 12]];

/**
 * Every note of one bar. `bar` counts from 0 and keeps rising; the chord loop is 4 bars, the
 * melody changes over a 32-bar cycle so the music doesn't feel like a short loop.
 */
export function barNotes(mood: Mood, bar: number, intensity = 0): Note[] {
  const m = MOODS[mood];
  const i = bar % m.chords.length;
  const chord = m.chords[i];
  const root = m.roots[i];
  const r = rng(bar % 32 * 7919 + (mood === "rush" ? 101 : 0));
  const out: Note[] = [];
  if (mood === "calm") {
    // keys: the chord, held the whole bar; a soft re-strike on beat 3 every other bar
    for (const n of chord) out.push({ inst: "keys", midi: n, step: 0, len: 16, vel: 0.55 });
    if (bar % 2 === 1) for (const n of chord.slice(1)) out.push({ inst: "keys", midi: n, step: 8, len: 8, vel: 0.3 });
    // bass: root on 1, fifth on the "and" of 3
    out.push({ inst: "bass", midi: root, step: 0, len: 10, vel: 0.8 });
    out.push({ inst: "bass", midi: root + 7, step: 10, len: 6, vel: 0.5 });
    // melody: rests in 1 bar of 4 (breathing room), else a pentatonic phrase that moves by steps
    if (bar % 4 !== 3) {
      const rhythm = CALM_RHYTHMS[Math.floor(r() * CALM_RHYTHMS.length)];
      let idx = Math.floor(r() * m.scale.length);
      for (const step of rhythm) {
        idx = Math.max(0, Math.min(m.scale.length - 1, idx + Math.floor(r() * 5) - 2));
        out.push({ inst: "tink", midi: m.scale[idx], step, len: 4, vel: 0.5 + r() * 0.3 });
      }
    }
    // brushed hats on the off-beats, very quiet
    for (const step of [4, 12]) out.push({ inst: "hat", midi: 0, step, len: 1, vel: 0.25 });
  } else {
    // kick on every beat, hats on eighths (sixteenths when intense)
    for (const step of [0, 4, 8, 12]) out.push({ inst: "kick", midi: 0, step, len: 1, vel: 1 });
    const hatEvery = intensity ? 1 : 2;
    for (let step = 0; step < 16; step += hatEvery) out.push({ inst: "hat", midi: 0, step, len: 1, vel: step % 4 === 2 ? 0.6 : 0.35 });
    // bass on eighths, octave jump on the last one
    for (let step = 0; step < 16; step += 2) out.push({ inst: "bass", midi: step === 14 ? root + 12 : root, step, len: 2, vel: 0.7 });
    // keys stab on 1, arpeggio up the chord in eighths
    for (const n of chord) out.push({ inst: "keys", midi: n, step: 0, len: 4, vel: 0.35 });
    for (let k = 0; k < 8; k++) out.push({ inst: "arp", midi: chord[k % chord.length] + 12, step: k * 2, len: 2, vel: 0.45 });
    if (intensity) for (let k = 0; k < 8; k++) out.push({ inst: "arp", midi: chord[(k + 1) % chord.length] + 24, step: k * 2 + 1, len: 1, vel: 0.3 });
    // a short tink hook every other bar
    if (bar % 2 === 1) for (const [j, step] of [[0, 10], [1, 12], [2, 14]] as const) out.push({ inst: "tink", midi: m.scale[(i * 2 + j) % m.scale.length], step, len: 2, vel: 0.5 });
  }
  return out;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Plays a mood on the shared audio context. */
export class Player {
  private ctx: AudioContext;
  private bus: GainNode;
  private noise: AudioBuffer;
  private mood: Mood | null = null;
  private intensity = 0;
  private bar = 0;
  private nextBarAt = 0;
  private timer = 0;
  /** Music level per mood (rush is denser but thinner, so it sits a little higher). */
  private static LEVEL: Record<Mood, number> = { calm: 0.62, rush: 0.85 };
  private gainOn = 0.62;

  constructor(ctx: AudioContext, out: AudioNode, noise: AudioBuffer) {
    this.ctx = ctx;
    this.noise = noise;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    // a gentle low-pass keeps the music behind the sound effects
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 5200;
    this.bus.connect(lp).connect(out);
  }

  get playing(): Mood | null { return this.mood; }

  /** Starts (or switches to) a mood with a short fade. */
  play(mood: Mood): void {
    if (this.mood === mood) return;
    const t = this.ctx.currentTime;
    const switching = this.mood !== null;
    this.mood = mood;
    this.gainOn = Player.LEVEL[mood];
    this.intensity = 0;
    this.bar = 0;
    // switching moods: dip, then the new mood starts on the next bar line
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setValueAtTime(this.bus.gain.value, t);
    if (switching) this.bus.gain.linearRampToValueAtTime(0.0001, t + 0.35);
    this.nextBarAt = t + (switching ? 0.4 : 0.05);
    this.bus.gain.linearRampToValueAtTime(this.gainOn, this.nextBarAt + 1.2);
    if (!this.timer) this.timer = window.setInterval(() => this.schedule(), 50);
    this.schedule();
  }

  /** Fades out and stops. */
  stop(): void {
    if (!this.mood) return;
    const t = this.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setValueAtTime(this.bus.gain.value, t);
    this.bus.gain.linearRampToValueAtTime(0.0001, t + 0.6);
    this.mood = null;
    window.clearInterval(this.timer);
    this.timer = 0;
  }

  /** 0 = normal, 1 = more drive (Rush: last 30 s). Takes effect from the next bar. */
  setIntensity(level: number): void { this.intensity = level ? 1 : 0; }

  /** Lowers the music under a big sound (win fanfare, game over) for `sec` seconds. */
  duck(sec: number): void {
    if (!this.mood) return;
    const t = this.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setValueAtTime(this.bus.gain.value, t);
    this.bus.gain.linearRampToValueAtTime(this.gainOn * 0.25, t + 0.15);
    this.bus.gain.setValueAtTime(this.gainOn * 0.25, t + sec);
    this.bus.gain.linearRampToValueAtTime(this.gainOn, t + sec + 1.2);
  }

  /** Offline preview: schedules `seconds` of a mood from time 0 (intensity 1 from `hotFrom` s). */
  renderAll(mood: Mood, seconds: number, hotFrom = Infinity): void {
    this.mood = mood;
    this.gainOn = Player.LEVEL[mood];
    this.bus.gain.setValueAtTime(this.gainOn, 0);
    this.bus.gain.setValueAtTime(this.gainOn, Math.max(0, seconds - 2));
    this.bus.gain.linearRampToValueAtTime(0.0001, seconds);
    const barSec = (60 / MOODS[mood].bpm) * 4, step = barSec / 16;
    for (let t = 0.05, bar = 0; t < seconds; t += barSec, bar++) {
      for (const n of barNotes(mood, bar, t >= hotFrom ? 1 : 0)) this.note(n, t + n.step * step, n.len * step);
    }
    this.mood = null;
  }

  /** Schedules every bar that starts in the next 0.3 s (audio clock; nothing piles up while suspended). */
  private schedule(): void {
    if (!this.mood || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    if (this.nextBarAt < now - 0.2) this.nextBarAt = now + 0.05; // came back from a pause: restart on time
    const barSec = (60 / MOODS[this.mood].bpm) * 4;
    while (this.nextBarAt < now + 0.3) {
      const step = barSec / 16;
      for (const n of barNotes(this.mood, this.bar, this.intensity)) this.note(n, this.nextBarAt + n.step * step, n.len * step);
      this.nextBarAt += barSec;
      this.bar++;
    }
  }

  private env(at: number, peak: number, attack: number, hold: number, release: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.setValueAtTime(peak, at + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
    g.connect(this.bus);
    return g;
  }

  private osc(type: OscillatorType, freq: number, at: number, end: number, to: AudioNode, detune = 0): void {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    o.detune.value = detune;
    o.connect(to);
    o.start(at);
    o.stop(end + 0.05);
  }

  private note(n: Note, at: number, dur: number): void {
    const f = hz(n.midi);
    switch (n.inst) {
      case "keys": { // soft electric piano: two slightly detuned sines + a quiet octave
        const rel = Math.min(1.6, dur);
        const g = this.env(at, 0.05 * n.vel, 0.06, Math.max(0, dur - 0.1), rel);
        this.osc("sine", f, at, at + dur + rel, g, -4);
        this.osc("sine", f, at, at + dur + rel, g, 4);
        const g2 = this.env(at, 0.012 * n.vel, 0.01, 0.05, 0.6);
        this.osc("triangle", f * 2, at, at + 0.8, g2);
        break;
      }
      case "tink": { // glazed "tink": a sine with a fast-falling bright partial, like a marimba bar
        const g = this.env(at, 0.07 * n.vel, 0.005, 0.02, 0.9);
        this.osc("sine", f, at, at + 1, g);
        const g2 = this.env(at, 0.025 * n.vel, 0.003, 0, 0.18);
        this.osc("sine", f * 4, at, at + 0.25, g2);
        break;
      }
      case "arp": {
        const g = this.env(at, 0.035 * n.vel, 0.005, 0.02, Math.min(0.25, dur + 0.1));
        this.osc("triangle", f, at, at + 0.4, g);
        break;
      }
      case "bass": {
        const g = this.env(at, 0.16 * n.vel, 0.02, Math.max(0, dur - 0.08), 0.12);
        this.osc("sine", f, at, at + dur + 0.2, g);
        const g2 = this.env(at, 0.03 * n.vel, 0.01, Math.max(0, dur - 0.08), 0.1);
        this.osc("triangle", f * 2, at, at + dur + 0.2, g2);
        break;
      }
      case "kick": {
        const g = this.env(at, 0.22 * n.vel, 0.002, 0.01, 0.16);
        const o = this.ctx.createOscillator();
        o.frequency.setValueAtTime(130, at);
        o.frequency.exponentialRampToValueAtTime(44, at + 0.12);
        o.connect(g);
        o.start(at);
        o.stop(at + 0.25);
        break;
      }
      case "hat": {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noise;
        const hp = this.ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 7000;
        const g = this.env(at, 0.022 * n.vel, 0.002, 0.005, 0.04);
        src.connect(hp).connect(g);
        src.start(at);
        src.stop(at + 0.08);
        break;
      }
    }
  }
}

/** Renders a mood to an AudioBuffer offline (tools/music-preview.html uses it for listening). */
export async function renderMood(mood: Mood, seconds: number, hotFrom = Infinity): Promise<AudioBuffer> {
  const sr = 44100;
  const ctx = new OfflineAudioContext(2, Math.ceil(sr * seconds), sr);
  const master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  const noise = ctx.createBuffer(1, Math.floor(sr * 0.25), sr);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  new Player(ctx as unknown as AudioContext, master, noise).renderAll(mood, seconds, hotFrom);
  return ctx.startRendering();
}
