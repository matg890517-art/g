/**
 * Sound effects: our own, synthesised at run time with Web Audio.
 * Music: our own pieces, written as MIDI (tools/songs.mjs, tools/compose_music.mjs) and rendered to
 * seamless MP3 loops (tools/render_music.mjs), played as gapless Web Audio loops with a crossfade
 * between screens. Short win and fail jingles play on the music bus.
 * Sound effects follow the in-game Sound switch, music follows the Music switch, and when the
 * DareHop portal is muted everything is silent regardless of both switches (doc: Settings).
 * DareHop "pause" suspends all audio.
 */
type Sfx = "tap" | "select" | "swap" | "invalid" | "match" | "cascade" | "special" | "striped" | "bomb" | "rainbow" | "blocker" | "collect" | "goal" | "star" | "win" | "fail" | "coin" | "shuffle";

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];

/** Music: a menu waltz and three level themes that take turns every 8 levels (one map page). */
export type Track = "menu" | "garden1" | "garden2" | "garden3" | "jingleWin" | "jingleFail";
export const TRACK_FILE: Record<Track, string> = {
  menu: "mm_menu_greenhouse_waltz",
  garden1: "mm_level1_garden_path",
  garden2: "mm_level2_sugar_bloom",
  garden3: "mm_level3_honeybee_hop",
  jingleWin: "mm_jingle_win",
  jingleFail: "mm_jingle_fail",
};
const LEVEL_TRACKS: Track[] = ["garden1", "garden2", "garden3"];
/** Every track is rendered at the same loudness (-16 LUFS); this sets music under the sound effects. */
const MUSIC_LEVEL = 0.6;
export const trackForLevel = (level: number): Track => LEVEL_TRACKS[Math.floor((level - 1) / 8) % LEVEL_TRACKS.length];
const hz = (semi: number, base = 523.25) => base * Math.pow(2, semi / 12);

class Sound {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private master: GainNode | null = null;
  soundOn = true;
  musicOn = true;
  portalMuted = false;
  private platformPaused = false;

  /** Creates the audio context on the first user gesture (browsers require one). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.portalMuted ? 0 : 1; // before the first sound
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain(); this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = MUSIC_LEVEL; this.musicBus.connect(this.master);
      this.apply();
      void this.switchTo(this.wanted);
    }
    this.setPlatformPaused(this.platformPaused);
  }

  setPlatformPaused(p: boolean) {
    this.platformPaused = p;
    if (!this.ctx) return;
    // No look at ctx.state first: it lags behind, and the browser runs these in order, so the last one wins.
    if (p) void this.ctx.suspend(); else void this.ctx.resume();
  }

  apply() {
    if (!this.master || !this.sfxBus || !this.musicBus || !this.ctx) return;
    const t = this.ctx.currentTime;
    // At once, not as a fade: a mute that comes during a pause must hold from the first sample after it.
    this.master.gain.value = this.portalMuted ? 0 : 1;
    this.sfxBus.gain.setTargetAtTime(this.soundOn ? 0.9 : 0, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.musicOn ? MUSIC_LEVEL : 0, t, 0.05);
  }

  /** True when a sound would actually be heard. */
  audible(kind: "sfx" | "music") { return !this.portalMuted && (kind === "sfx" ? this.soundOn : this.musicOn); }

  private tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; delay?: number; slide?: number; attack?: number; bus?: GainNode | null } = {}) {
    if (!this.ctx) return;
    const bus = opts.bus ?? this.sfxBus;
    if (!bus) return;
    const t0 = this.ctx.currentTime + (opts.delay ?? 0);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = opts.type ?? "sine";
    o.frequency.setValueAtTime(freq, t0);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * opts.slide), t0 + dur);
    const peak = opts.gain ?? 0.25;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + (opts.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(bus);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, opts: { gain?: number; delay?: number; freq?: number } = {}) {
    if (!this.ctx || !this.sfxBus) return;
    const t0 = this.ctx.currentTime + (opts.delay ?? 0);
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = opts.freq ?? 1800; f.Q.value = 0.8;
    const g = this.ctx.createGain(); g.gain.value = opts.gain ?? 0.2;
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t0);
  }

  play(s: Sfx, n = 0) {
    // While DareHop pauses the game the audio clock stands still: sounds started now would all play at once later.
    if (!this.ctx || this.platformPaused || !this.audible("sfx")) return;
    switch (s) {
      case "tap": this.tone(880, 0.07, { type: "triangle", gain: 0.15 }); break;
      case "select": this.tone(hz(7), 0.09, { type: "sine", gain: 0.18 }); break;
      case "swap": this.tone(hz(0), 0.1, { type: "triangle", gain: 0.12, slide: 1.25 }); break;
      case "invalid": this.tone(300, 0.12, { type: "triangle", gain: 0.16 }); this.tone(240, 0.14, { type: "triangle", gain: 0.14, delay: 0.09 }); break;
      case "match": { const k = Math.min(n, 6); this.tone(hz(PENTA[k % 8]), 0.16, { type: "sine", gain: 0.22 }); this.tone(hz(PENTA[k % 8] + 12), 0.1, { type: "triangle", gain: 0.06 }); this.noise(0.08, { gain: 0.05, freq: 3000 }); break; }
      case "cascade": this.tone(hz(PENTA[Math.min(n + 2, 7)]), 0.18, { type: "sine", gain: 0.2 }); break;
      case "special": [0, 4, 7, 12].forEach((x, i) => this.tone(hz(x), 0.12, { type: "triangle", gain: 0.13, delay: i * 0.05 })); break;
      case "striped": this.tone(1400, 0.28, { type: "sawtooth", gain: 0.05, slide: 0.3 }); this.noise(0.25, { gain: 0.12, freq: 2500 }); break;
      case "bomb": this.tone(140, 0.35, { type: "sine", gain: 0.4, slide: 0.4 }); this.noise(0.3, { gain: 0.18, freq: 700 }); break;
      case "rainbow": [0, 4, 7, 11, 14, 19].forEach((x, i) => this.tone(hz(x), 0.22, { type: "sine", gain: 0.12, delay: i * 0.045 })); break;
      case "blocker": this.noise(0.12, { gain: 0.16, freq: 900 }); this.tone(220, 0.1, { type: "triangle", gain: 0.12 }); break;
      case "collect": [7, 12, 16].forEach((x, i) => this.tone(hz(x), 0.14, { type: "sine", gain: 0.16, delay: i * 0.06 })); break;
      case "goal": this.tone(hz(12), 0.1, { type: "sine", gain: 0.12 }); break;
      case "star": this.tone(hz(PENTA[Math.min(n * 2 + 2, 7)]), 0.3, { type: "triangle", gain: 0.2 }); this.tone(hz(PENTA[Math.min(n * 2 + 2, 7)] + 12), 0.25, { type: "sine", gain: 0.08, delay: 0.02 }); break;
      case "win": [0, 4, 7, 12, 16].forEach((x, i) => this.tone(hz(x), 0.3, { type: "triangle", gain: 0.16, delay: i * 0.11 })); break;
      case "fail": [7, 4, 0].forEach((x, i) => this.tone(hz(x - 5), 0.3, { type: "sine", gain: 0.15, delay: i * 0.16 })); break;
      case "coin": this.tone(1318, 0.07, { type: "square", gain: 0.05 }); this.tone(1760, 0.16, { type: "square", gain: 0.05, delay: 0.06 }); break;
      case "shuffle": for (let i = 0; i < 6; i++) this.tone(hz(PENTA[i]), 0.08, { type: "triangle", gain: 0.08, delay: i * 0.04 }); break;
    }
  }

  /* ------------------------------------------------------------------ music */

  /** Background music: rendered loops of our own pieces (see README "Music"). */
  private wanted: Track = "menu";
  current: { track: Track; src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private bytes = new Map<Track, Promise<ArrayBuffer | null>>();
  private decoded = new Map<Track, Promise<AudioBuffer | null>>();
  private loops: Promise<Record<string, { loopStart: number; loopEnd: number }>> | null = null;

  /** Starts downloading a track before the first tap (decoding needs the audio context). */
  prefetch(t: Track) {
    if (!this.bytes.has(t)) this.bytes.set(t, fetch(`art/music/${TRACK_FILE[t]}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
    if (!this.loops) this.loops = fetch("art/music/music.json").then((r) => r.json()).catch(() => ({}));
  }

  /** Chooses the music for the current screen; crossfades when it changes. */
  setTrack(t: Track) {
    this.wanted = t;
    this.prefetch(t);
    void this.switchTo(t);
  }

  private decode(t: Track): Promise<AudioBuffer | null> {
    if (!this.ctx) return Promise.resolve(null);
    const ctx = this.ctx;
    if (!this.decoded.has(t)) {
      this.prefetch(t);
      this.decoded.set(t, this.bytes.get(t)!.then((b) => (b ? ctx.decodeAudioData(b.slice(0)) : null)).catch(() => null));
    }
    return this.decoded.get(t)!;
  }

  private async switchTo(t: Track) {
    if (!this.ctx || !this.musicBus || this.current?.track === t) return;
    const [buf, loops] = await Promise.all([this.decode(t), this.loops ?? Promise.resolve({} as Record<string, { loopStart: number; loopEnd: number }>)]);
    if (!buf || !this.ctx || !this.musicBus || this.wanted !== t || this.current?.track === t) return;
    const ctx = this.ctx;
    const lp = loops[TRACK_FILE[t]] ?? { loopStart: 0, loopEnd: buf.duration };
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = lp.loopStart;
    src.loopEnd = lp.loopEnd;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    src.connect(gain); gain.connect(this.musicBus);
    const now = ctx.currentTime;
    src.start(now, lp.loopStart);
    gain.gain.exponentialRampToValueAtTime(1, now + 0.9);
    const old = this.current;
    if (old) {
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setValueAtTime(Math.max(0.0001, old.gain.gain.value), now);
      old.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      old.src.stop(now + 1);
    }
    this.current = { track: t, src, gain };
  }

  /**
   * Level end: with music on, the win or fail jingle plays while the background music dips, then the
   * music comes back. With music off (or the jingle not loaded yet), the short synthesised sound plays
   * instead, under the Sound switch.
   */
  async jingle(kind: "win" | "fail") {
    const t: Track = kind === "win" ? "jingleWin" : "jingleFail";
    const buf = this.ctx && this.audible("music") ? await Promise.race([this.decode(t), new Promise<null>((r) => setTimeout(() => r(null), 400))]) : null;
    if (!buf || !this.ctx || !this.musicBus) { this.play(kind); return; }
    const ctx = this.ctx, now = ctx.currentTime;
    const cur = this.current;
    if (cur) {
      cur.gain.gain.cancelScheduledValues(now);
      cur.gain.gain.setValueAtTime(Math.max(0.0001, cur.gain.gain.value), now);
      cur.gain.gain.exponentialRampToValueAtTime(0.08, now + 0.25);
      cur.gain.gain.setValueAtTime(0.08, now + buf.duration - 1.5);
      cur.gain.gain.exponentialRampToValueAtTime(1, now + buf.duration + 1);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.musicBus);
    src.start(now + 0.05);
    this.lastJingle = kind;
  }
  lastJingle: "win" | "fail" | null = null;

  stop() { this.current?.src.stop(); this.current = null; }
}

export const sound = new Sound();
