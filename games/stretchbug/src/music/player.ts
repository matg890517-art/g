import { MidiSong, parseMidi } from './midi';
import { makeReverb, playNote } from './synth';

/**
 * Background music: plays the MIDI songs in src/assets/music with the game's synthesised instruments.
 * Seamless loops (notes are scheduled a little ahead on the audio clock), 0.8 s crossfades between songs,
 * ducking under popups. One instance, created by audio.ts on the game's AudioContext.
 */
export class MusicPlayer {
  private songs = new Map<string, MidiSong>();
  private gains = new Map<string, number>();
  private bus: GainNode;          // all music → duck → out
  private duckGain: GainNode;
  private current: Voice | null = null;
  private timer: number | null = null;
  private duckLevel = 1;
  private pulseUntil = 0;

  constructor(private ctx: AudioContext, out: AudioNode, private volume = 0.55) {
    this.duckGain = ctx.createGain();
    this.duckGain.connect(out);
    this.bus = ctx.createGain();
    this.bus.gain.value = volume;
    const verb = makeReverb(ctx);
    const wet = ctx.createGain(); wet.gain.value = 0.28;
    this.bus.connect(this.duckGain);
    this.bus.connect(verb); verb.connect(wet); wet.connect(this.duckGain);
  }

  /** `gain`: this song's level (the level song is sparser, so it is lifted to sit ~2 dB under the menu song). */
  async load(name: string, url: string, gain = 1) {
    this.gains.set(name, gain);
    const r = await fetch(url);
    if (!r.ok) throw new Error(`music ${name}: ${r.status}`);
    this.songs.set(name, parseMidi(await r.arrayBuffer()));
  }

  has(name: string) { return this.songs.has(name); }
  get playing() { return this.current?.name ?? null; }

  play(name: string, fade = 0.8) {
    const song = this.songs.get(name);
    if (!song) return false;
    if (this.current?.name === name) return true;
    const now = this.ctx.currentTime;
    if (this.current) this.current.fadeOut(now, fade);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(this.gains.get(name) ?? 1, now + (this.current ? fade : 0.3));
    g.connect(this.bus);
    this.current = new Voice(this.ctx, name, song, g, now + 0.05);
    if (this.timer == null) this.timer = window.setInterval(() => this.tick(), 90);
    this.tick();
    return true;
  }

  stop(fade = 0.4) {
    if (!this.current) return;
    this.current.fadeOut(this.ctx.currentTime, fade);
    this.current = null;
    if (this.timer != null) { clearInterval(this.timer); this.timer = null; }
  }

  /** Hold the music at `level` (1 = full) until duck(1). */
  duck(level: number) {
    this.duckLevel = level;
    this.applyDuck();
  }

  /** Dip to `level` for `ms`, then back to the held level. */
  pulse(level: number, ms: number) {
    const t = this.ctx.currentTime;
    this.pulseUntil = t + ms / 1000;
    const p = this.duckGain.gain;
    p.cancelScheduledValues(t); p.setTargetAtTime(Math.min(level, this.duckLevel), t, 0.06);
    p.setTargetAtTime(this.duckLevel, this.pulseUntil, 0.25);
  }

  private applyDuck() {
    const t = Math.max(this.ctx.currentTime, this.pulseUntil);
    const p = this.duckGain.gain;
    p.cancelScheduledValues(t); p.setTargetAtTime(this.duckLevel, t, 0.12);
  }

  private tick() {
    this.current?.schedule(this.ctx.currentTime + 0.45);
  }
}

class Voice {
  private loopStart: number;
  private i = 0;
  private stopped = false;

  constructor(private ctx: BaseAudioContext, readonly name: string, private song: MidiSong, private out: GainNode, start: number) {
    this.loopStart = start;
  }

  schedule(until: number) {
    if (this.stopped) return;
    const { notes, length, programs } = this.song;
    if (!notes.length || length <= 0) return;
    // if the tab was asleep, skip ahead instead of firing a burst of old notes
    while (this.loopStart + length < this.ctx.currentTime) { this.loopStart += length; this.i = 0; }
    for (let guard = 0; guard < 2000; guard++) {
      if (this.i >= notes.length) { this.loopStart += length; this.i = 0; }
      const n = notes[this.i];
      const at = this.loopStart + n.t;
      if (at > until) break;
      if (at >= this.ctx.currentTime - 0.01) {
        playNote(this.ctx, this.out, programs[n.ch] ?? 0, n.ch === 9, n.key, n.vel, Math.max(at, this.ctx.currentTime), n.dur);
      }
      this.i++;
    }
  }

  fadeOut(now: number, fade: number) {
    this.stopped = true;
    const p = this.out.gain;
    p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); p.linearRampToValueAtTime(0, now + fade);
    setTimeout(() => { try { this.out.disconnect(); } catch { /* */ } }, (fade + 3) * 1000);
  }
}

/** Render `seconds` of a song offline (for listening previews; used by tools/render-music via the dev server). */
export async function renderSong(buf: ArrayBuffer, seconds: number, sampleRate = 44100, only?: number, gain = 1): Promise<AudioBuffer> {
  const song = parseMidi(buf);
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 3; comp.knee.value = 12;
  comp.connect(ctx.destination);
  const bus = ctx.createGain(); bus.gain.value = 0.55 * gain;
  const verb = makeReverb(ctx); const wet = ctx.createGain(); wet.gain.value = 0.28;
  bus.connect(comp); bus.connect(verb); verb.connect(wet); wet.connect(comp);
  for (let start = 0; start < seconds; start += song.length) {
    for (const n of song.notes) {
      const t = start + n.t;
      if (t >= seconds) break;
      if (only !== undefined && n.ch !== only) continue;
      playNote(ctx, bus, song.programs[n.ch] ?? 0, n.ch === 9, n.key, n.vel, t, n.dur);
    }
  }
  return ctx.startRendering();
}
