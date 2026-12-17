/**
 * Our own sounds and music, synthesised with WebAudio at run time (no audio files, nothing from
 * any reference game). Sound and Music switches, DareHop mute and pause all go through audioGains.
 */
import { audioGains } from './engine/audiomix';
import menuSong from './music/menu.json';
import classicSong from './music/classic.json';
import hardSong from './music/hard.json';
import endlessSong from './music/endless.json';

/**
 * 1.1 music (owner sent the "Jumper 3D" MIDI pack: "choose from these"): four of its tracks,
 * turned into note lists by tools/midi2json.py and played by the synth below — still no audio files.
 */
export type Track = 'menu' | 'classic' | 'hard' | 'endless';
type Song = { bpm: number; beats: number; notes: [number, number, number, number, string][] };
const SONGS: Record<Track, Song> = { menu: menuSong as Song, classic: classicSong as Song, hard: hardSong as Song, endless: endlessSong as Song };

export type Sfx = 'click' | 'crash' | 'place' | 'pop' | 'chime' | 'finish' | 'buy' | 'equip' | 'whoosh' | 'deny';

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  sound = true;
  music = true;
  portalMuted = false;
  paused = false;
  private track: Track | null = null;
  private timer: number | null = null;
  /** Song position: the context time of beat 0 of this loop, and the next note to schedule. */
  private songT0 = 0;
  private idx = 0;

  /** Creates or resumes the context; call from a user gesture. */
  unlock() {
    try {
      if (!this.ctx) {
        const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!C) return;
        this.ctx = new C();
        const master = this.master = this.ctx.createGain();
        master.connect(this.ctx.destination);
        this.sfxBus = this.ctx.createGain();
        this.musicBus = this.ctx.createGain();
        this.sfxBus.connect(master);
        this.musicBus.connect(master);
        const n = this.ctx.sampleRate;
        this.noise = this.ctx.createBuffer(1, n, n);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      }
      this.apply();
    } catch { this.ctx = null; }
  }

  /**
   * Re-applies switches, mute and pause, at once. It always asks for the wanted state, whatever `state` says: that
   * lags behind, so after a quick pause and resume it is still the old one. The browser runs these calls in order, so
   * the last one wins.
   */
  apply() {
    if (!this.ctx) return;
    const g = audioGains(this.sound, this.music, this.portalMuted, this.paused);
    this.master.gain.value = this.portalMuted || this.paused ? 0 : 0.8;
    this.sfxBus.gain.value = g.sfx;
    this.musicBus.gain.value = g.music * 0.55;
    (this.paused ? this.ctx.suspend() : this.ctx.resume()).catch(() => undefined);
    this.schedule();
  }

  /** For checks in a browser: what the sound does now. */
  get status() {
    return { context: this.ctx?.state ?? 'none', volume: this.ctx ? this.master.gain.value : null, musicRuns: this.timer != null, muted: this.portalMuted, paused: this.paused };
  }

  setTrack(t: Track | null) {
    if (t === this.track) return;
    this.track = t;
    this.idx = 0;
    if (this.ctx) this.songT0 = this.ctx.currentTime + 0.08;
    this.schedule();
  }

  private schedule() {
    const want = !!this.ctx && !!this.track && this.music && !this.portalMuted && !this.paused;
    if (want && this.timer == null) {
      // Coming back (unmute, resume): carry on from the next note, re-timed to now.
      const song = SONGS[this.track!], spb = 60 / song.bpm, n = song.notes[this.idx];
      const due = this.songT0 + (n ? n[0] : song.beats) * spb, now = this.ctx!.currentTime + 0.08;
      if (due < now) this.songT0 += now - due;
      this.timer = window.setInterval(() => this.tick(), 40);
    } else if (!want && this.timer != null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  // ---------- sound effects ----------
  play(s: Sfx) {
    const c = this.ctx;
    if (!c || !this.sound || this.portalMuted || this.paused) return;
    const t = c.currentTime + 0.005;
    switch (s) {
      case 'click': this.tone('triangle', 880, 1320, t, 0.06, 0.25); break;
      case 'whoosh': this.noiseHit(t, 0.08, 2400, 0.06, 'bandpass'); break;
      case 'crash':
        this.noiseHit(t, 0.45, 900, 0.5, 'lowpass');
        this.tone('sawtooth', 180, 40, t, 0.35, 0.35);
        this.tone('square', 90, 30, t + 0.02, 0.3, 0.2);
        break;
      case 'place': this.tone('sine', NOTE(76), NOTE(76), t, 0.12, 0.3); this.tone('sine', NOTE(83), NOTE(83), t + 0.08, 0.2, 0.3); break;
      case 'pop': this.tone('sine', 300, 900, t, 0.09, 0.35); break;
      case 'chime': [79, 83, 86, 91].forEach((n, k) => this.tone('triangle', NOTE(n), NOTE(n), t + k * 0.07, 0.25, 0.22)); break;
      case 'finish': [72, 76, 79, 84, 79, 84, 88].forEach((n, k) => this.tone(k < 4 ? 'square' : 'triangle', NOTE(n), NOTE(n), t + k * 0.09, k === 6 ? 0.6 : 0.16, 0.16)); break;
      case 'buy': this.tone('square', NOTE(88), NOTE(88), t, 0.07, 0.15); this.tone('square', NOTE(93), NOTE(93), t + 0.07, 0.22, 0.15); break;
      case 'equip': this.tone('triangle', NOTE(67), NOTE(79), t, 0.18, 0.3); this.tone('sine', NOTE(86), NOTE(86), t + 0.12, 0.2, 0.2); break;
      case 'deny': this.tone('square', 220, 160, t, 0.14, 0.15); break;
    }
  }

  private tone(type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number, bus?: GainNode) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus ?? this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noiseHit(t: number, dur: number, freq: number, vol: number, kind: BiquadFilterType, bus?: GainNode) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = kind;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, freq / 6), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus ?? this.sfxBus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  // ---------- music: the owner's tracks through our own synth voices ----------
  private tick() {
    const c = this.ctx;
    if (!c || !this.track) return;
    const song = SONGS[this.track], spb = 60 / song.bpm, horizon = c.currentTime + 0.25;
    for (let guard = 0; guard < 400; guard++) {
      if (this.idx >= song.notes.length) { this.idx = 0; this.songT0 += song.beats * spb; } // loop on whole bars
      const [b, len, n, v, voice] = song.notes[this.idx];
      const t = this.songT0 + b * spb;
      if (t > horizon) break;
      this.idx++;
      if (t < c.currentTime - 0.05) continue; // too late (tab was hidden): skip
      if (voice === 'drum') this.drum(n, Math.max(t, c.currentTime), v);
      else this.voice(voice, n, Math.max(t, c.currentTime), Math.max(0.06, len * spb), v);
    }
  }

  /** One synth note: oscillators → low-pass → envelope → music bus. */
  private voice(kind: string, n: number, t: number, dur: number, vel: number) {
    const c = this.ctx!, f = NOTE(n);
    type V = { osc: [OscillatorType, number, number][]; cut: number; vol: number; a: number; d: number; s: number; r: number };
    const V: Record<string, V> = {
      square: { osc: [['square', 1, 0]], cut: 3800, vol: 0.05, a: 0.004, d: 0.12, s: 0.6, r: 0.06 },
      saw: { osc: [['sawtooth', 1, -6], ['sawtooth', 1, 6]], cut: 3200, vol: 0.035, a: 0.006, d: 0.15, s: 0.65, r: 0.08 },
      lead: { osc: [['sawtooth', 1, 0], ['square', 0.5, 0]], cut: 2600, vol: 0.046, a: 0.006, d: 0.15, s: 0.6, r: 0.08 },
      pad: { osc: [['sawtooth', 1, -9], ['sawtooth', 1, 9], ['triangle', 0.5, 0]], cut: 1500, vol: 0.022, a: 0.05, d: 0.3, s: 0.8, r: 0.25 },
      bass: { osc: [['sawtooth', 1, 0], ['sine', 0.5, 0]], cut: 700, vol: 0.09, a: 0.004, d: 0.12, s: 0.7, r: 0.05 },
      organ: { osc: [['square', 1, 0], ['sine', 2, 0]], cut: 2200, vol: 0.04, a: 0.005, d: 0.05, s: 0.9, r: 0.05 },
      keys: { osc: [['triangle', 1, 0], ['sine', 2, 3]], cut: 4000, vol: 0.07, a: 0.004, d: 0.6, s: 0.15, r: 0.2 },
      bell: { osc: [['sine', 1, 0], ['sine', 3.01, 0]], cut: 8000, vol: 0.05, a: 0.002, d: 0.9, s: 0.05, r: 0.3 },
    };
    const p = V[kind] ?? V.lead;
    const g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = p.cut;
    const peak = p.vol * (0.4 + 0.6 * vel), end = t + dur;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + p.a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * p.s), t + p.a + p.d);
    g.gain.setValueAtTime(Math.max(0.0001, peak * p.s), Math.max(t + p.a + p.d, end));
    g.gain.exponentialRampToValueAtTime(0.0001, Math.max(t + p.a + p.d, end) + p.r);
    lp.connect(g).connect(this.musicBus);
    for (const [type, mul, cents] of p.osc) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f * mul;
      o.detune.value = cents;
      o.connect(lp);
      o.start(t);
      o.stop(Math.max(t + p.a + p.d, end) + p.r + 0.02);
    }
  }

  /** General MIDI drum notes, synthesised. */
  private drum(n: number, t: number, vel: number) {
    const bus = this.musicBus, v = 0.4 + 0.6 * vel;
    if (n === 35 || n === 36) { this.tone('sine', 150, 42, t, 0.16, 0.45 * v, bus); return; }
    if (n === 38 || n === 40) { this.noiseHit(t, 0.13, 3200, 0.2 * v, 'highpass', bus); this.tone('triangle', 220, 140, t, 0.08, 0.12 * v, bus); return; }
    if (n === 39) { [0, 0.012, 0.024].forEach((d) => this.noiseHit(t + d, 0.06, 1800, 0.12 * v, 'bandpass', bus)); return; }
    if (n === 37) { this.noiseHit(t, 0.03, 2500, 0.12 * v, 'bandpass', bus); return; }
    if (n === 42 || n === 44) { this.noiseHit(t, 0.035, 9000, 0.05 * v, 'highpass', bus); return; }
    if (n === 46) { this.noiseHit(t, 0.18, 8000, 0.05 * v, 'highpass', bus); return; }
    if (n === 49 || n === 57 || n === 51 || n === 59) { this.noiseHit(t, 0.9, 6000, 0.07 * v, 'highpass', bus); return; }
    if (n === 56) { this.tone('square', 800, 800, t, 0.08, 0.05 * v, bus); this.tone('square', 540, 540, t, 0.08, 0.04 * v, bus); return; }
    if (n >= 41 && n <= 50) { const f = 70 + (n - 41) * 18; this.tone('sine', f * 1.6, f, t, 0.22, 0.28 * v, bus); return; }
    this.noiseHit(t, 0.05, 5000, 0.05 * v, 'highpass', bus);
  }
}

export const audio = new Audio();
