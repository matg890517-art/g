// Sound effects are our own: synthesised in the browser with the Web Audio API and rendered once into
// AudioBuffers at start-up. Background music is two loops from the team's MIDI pack, rendered to MP3 by
// tools/music/build_music.py (Home: Starlight Menu at 96 BPM; Game: Cloud Hop at 100 BPM). They are decoded
// in the background after the effects and loop through Web Audio on an exact window, so there is no gap.
// Sound and Music follow the game's switches; DareHop's mute silences both, and DareHop's pause suspends
// the audio clock.

import musicHomeUrl from './assets/music/music_home.mp3?url';
import musicGameUrl from './assets/music/music_game.mp3?url';
import musicInfo from './assets/music/music.json';

export type Sfx =
  | 'dice' | 'pop' | 'tick' | 'chime' | 'capture' | 'finish' | 'buzz' | 'fanfare' | 'win' | 'gentle' | 'click';
export type Track = 'home' | 'game';

const RATE = 22050;
type Ctx = BaseAudioContext;

/** Plays a note on `ctx` into `out`. */
function tone(ctx: Ctx, out: AudioNode, t: number, freq: number, dur: number, opts: {
  type?: OscillatorType; gain?: number; attack?: number; to?: number; release?: number;
} = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
  const peak = opts.gain ?? 0.3;
  const a = opts.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + (opts.release ?? 0));
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + (opts.release ?? 0) + 0.02);
}

function noise(ctx: Ctx, out: AudioNode, t: number, dur: number, opts: { gain?: number; freq?: number; q?: number; type?: BiquadFilterType } = {}) {
  const len = Math.max(1, Math.floor(dur * ctx.sampleRate));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = opts.type ?? 'bandpass';
  f.frequency.value = opts.freq ?? 2000;
  f.Q.value = opts.q ?? 1.5;
  const g = ctx.createGain();
  g.gain.setValueAtTime(opts.gain ?? 0.4, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t);
}

const note = (n: number) => 440 * Math.pow(2, (n - 69) / 12); // MIDI note -> Hz

const SFX: Record<Sfx, [number, (c: Ctx, o: AudioNode) => void]> = {
  dice: [0.65, (c, o) => {
    // A rattle: clicks that get further apart as the dice settles.
    let t = 0.01;
    for (let i = 0; i < 9; i++) {
      noise(c, o, t, 0.035, { gain: 0.5 - i * 0.03, freq: 1800 + Math.random() * 1600, q: 4 });
      tone(c, o, t, 700 + Math.random() * 500, 0.03, { type: 'triangle', gain: 0.12 });
      t += 0.035 + i * 0.008;
    }
  }],
  pop: [0.2, (c, o) => tone(c, o, 0, 320, 0.13, { to: 780, gain: 0.45 })],
  tick: [0.08, (c, o) => tone(c, o, 0, 1250, 0.04, { type: 'triangle', gain: 0.25 })],
  chime: [0.55, (c, o) => {
    tone(c, o, 0, note(88), 0.45, { gain: 0.18 });
    tone(c, o, 0.04, note(95), 0.4, { gain: 0.1 });
  }],
  capture: [0.4, (c, o) => {
    tone(c, o, 0, 190, 0.22, { to: 55, gain: 0.7, type: 'sine' });
    noise(c, o, 0, 0.18, { gain: 0.5, freq: 900, q: 0.8 });
    tone(c, o, 0.02, 520, 0.12, { to: 260, type: 'square', gain: 0.08 });
  }],
  finish: [0.7, (c, o) => {
    [84, 88, 91, 96].forEach((n, i) => tone(c, o, i * 0.07, note(n), 0.35, { gain: 0.18, type: 'triangle' }));
  }],
  buzz: [0.45, (c, o) => {
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 900; f.connect(o);
    tone(c, f, 0, 130, 0.32, { type: 'square', gain: 0.18, to: 105 });
  }],
  fanfare: [0.9, (c, o) => {
    [[72, 0], [76, 0.1], [79, 0.2], [84, 0.32]].forEach(([n, t]) => tone(c, o, t, note(n), t === 0.32 ? 0.5 : 0.12, { type: 'triangle', gain: 0.22 }));
    tone(c, o, 0.32, note(76), 0.5, { type: 'sine', gain: 0.1 });
  }],
  win: [2.0, (c, o) => {
    const mel: [number, number, number][] = [[72, 0, 0.12], [76, 0.12, 0.12], [79, 0.24, 0.12], [84, 0.36, 0.3], [79, 0.7, 0.12], [84, 0.82, 0.12], [88, 0.94, 0.8]];
    mel.forEach(([n, t, d]) => tone(c, o, t, note(n), d, { type: 'triangle', gain: 0.22, release: 0.1 }));
    [[48, 0], [55, 0.36], [60, 0.94]].forEach(([n, t]) => tone(c, o, t, note(n), 0.6, { gain: 0.15 }));
  }],
  gentle: [1.6, (c, o) => {
    const mel: [number, number][] = [[67, 0], [72, 0.25], [71, 0.5], [67, 0.75], [69, 1.0]];
    mel.forEach(([n, t]) => tone(c, o, t, note(n), 0.35, { type: 'sine', gain: 0.18, release: 0.1 }));
    tone(c, o, 0, note(48), 1.3, { gain: 0.08 });
  }],
  click: [0.07, (c, o) => tone(c, o, 0, 950, 0.035, { type: 'triangle', gain: 0.22 })],
};

/** The music files and the exact loop window inside each (the file has 0.5 s of padding at both ends). */
const MUSIC: Record<Track, { url: string; loopStart: number; loopLength: number }> = {
  home: { url: musicHomeUrl, loopStart: musicInfo.music_home.loopStart, loopLength: musicInfo.music_home.loopLength },
  game: { url: musicGameUrl, loopStart: musicInfo.music_game.loopStart, loopLength: musicInfo.music_game.loopLength },
};

/** Music level under the effects: the files are mastered at about -18 LUFS. */
const MUSIC_LEVEL = 0.42;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private sfxGain!: GainNode;
  private musicGain!: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private musicSrc: AudioBufferSourceNode | null = null;
  private wanted: Track | null = null;
  private playingTrack: Track | null = null;
  soundOn = true;
  musicOn = true;
  platformMuted = false;
  private platformPaused = false;

  /** Renders every sound. Safe to call before any user gesture. */
  async init(onProgress?: (p: number) => void) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.sfxGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain.connect(this.ctx.destination);
    this.musicGain.connect(this.ctx.destination);
    this.apply();
    if (this.platformPaused) this.clock();
    const render = async (key: string, dur: number, fn: (c: Ctx, o: AudioNode) => unknown) => {
      try {
        const off = new OfflineAudioContext(1, Math.ceil(dur * RATE) + 64, RATE);
        const out = off.createGain();
        out.connect(off.destination);
        fn(off, out);
        this.buffers.set(key, await off.startRendering());
      } catch (e) { console.warn('[ludo] could not render sound', key, e); }
    };
    // Effects first (short; the game needs them at once)...
    const sfx = Object.entries(SFX) as [Sfx, [number, (c: Ctx, o: AudioNode) => void]][];
    let done = 0;
    for (const [key, [dur, fn]] of sfx) {
      await render(key, dur, fn);
      onProgress?.(++done / sfx.length);
    }
    // ...then the music files are fetched and decoded in the background, so loading doesn't wait for them.
    void (async () => {
      for (const k of Object.keys(MUSIC) as Track[]) {
        try {
          const res = await fetch(MUSIC[k].url);
          const data = await res.arrayBuffer();
          const buf = await new Promise<AudioBuffer>((ok, fail) => this.ctx!.decodeAudioData(data, ok, fail));
          this.buffers.set('music:' + k, buf);
        } catch (e) {
          console.warn('[ludo] could not load music', k, e);
          continue;
        }
        if (this.wanted === k && !this.playingTrack) this.music(k);
      }
    })();
    const unlock = () => { if (!this.platformPaused) this.clock(); };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
  }

  /**
   * Stops or starts the audio clock. Always calls suspend() or resume(): ctx.state lags behind, so a check of it
   * leaves the game silent after a quick pause and resume. The browser runs the calls in order; the last one wins.
   */
  private clock() {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.platformPaused) { ctx.suspend().catch(() => {}); return; }
    ctx.resume().then(() => { if (this.wanted && !this.playingTrack) this.music(this.wanted); }, () => {});
  }

  private apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const silent = this.platformMuted || this.platformPaused;
    // Off at once, on with a short fade.
    const set = (g: AudioParam, level: number, fade: number) => {
      g.cancelScheduledValues(t);
      if (level) g.setTargetAtTime(level, t, fade); else g.setValueAtTime(0, t);
    };
    set(this.sfxGain.gain, this.soundOn && !silent ? 0.9 : 0, 0.02);
    set(this.musicGain.gain, this.musicOn && !silent ? MUSIC_LEVEL : 0, 0.05);
  }

  /** For tests: the audio clock, the two volumes (0 = silent) and the music that plays. */
  get status() {
    return {
      context: this.ctx?.state ?? 'none', sfx: this.sfxGain?.gain.value ?? 0, music: this.musicGain?.gain.value ?? 0,
      track: this.playingTrack, muted: this.platformMuted, paused: this.platformPaused,
    };
  }

  setSound(on: boolean) { this.soundOn = on; this.apply(); }
  setMusic(on: boolean) { this.musicOn = on; this.apply(); }
  setPlatformMuted(m: boolean) { this.platformMuted = m; this.apply(); }
  /** DareHop pause: volume off at once, and the audio clock stops, so music goes on where it was. */
  setPlatformPaused(p: boolean) {
    this.platformPaused = p;
    this.apply();
    this.clock();
  }

  play(name: Sfx, volume = 1) {
    const ctx = this.ctx;
    const buf = this.buffers.get(name);
    if (!ctx || !buf || ctx.state !== 'running' || !this.soundOn || this.platformMuted || this.platformPaused) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(this.sfxGain);
    src.start();
  }

  /** Starts a music loop (or keeps it if it already plays); null stops the music. */
  music(track: Track | null) {
    this.wanted = track;
    if (!this.ctx) return;
    if (track === this.playingTrack && this.musicSrc) return;
    if (this.musicSrc) {
      const old = this.musicSrc;
      try { old.stop(this.ctx.currentTime + 0.05); } catch { /* already stopped */ }
      this.musicSrc = null;
      this.playingTrack = null;
    }
    const buf = track ? this.buffers.get('music:' + track) : null;
    if (!track || !buf || this.ctx.state !== 'running') return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    // Loop the exact window; the padding around it holds the loop's own end and start, so the seam is clean.
    const m = MUSIC[track];
    src.loop = true;
    src.loopStart = m.loopStart;
    src.loopEnd = m.loopStart + m.loopLength;
    src.connect(this.musicGain);
    src.start(0, m.loopStart);
    this.musicSrc = src;
    this.playingTrack = track;
  }
}

export const audio = new AudioEngine();
