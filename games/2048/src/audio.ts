/*
 * audio.ts: our own sounds, made live with WebAudio (no sound files).
 * Soft slide, a merge note that rises with the tile value, new best, milestone, win,
 * game over, undo and button ticks. Silent while muted (our toggle or DareHop's) or paused.
 */

// Pentatonic steps (semitones) for merges: 4, 8, 16 … climb a major pentatonic scale.
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36, 38, 40, 43];
const BASE_HZ = 293.66; // D4

class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private userMuted = false;
  private hostMuted = false;
  private paused = false;

  /** Creates the audio context; call from a user gesture (browsers need one). */
  unlock(): void {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.55;
        this.master.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 0.25);
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      } catch { this.ctx = null; return; }
      this.apply();
      this.onReady();
      return;
    }
    this.apply();
  }

  /** Called once the audio context exists (the music starts from here). */
  onReady: () => void = () => {};
  /** The shared audio context, output and noise (for the music player). */
  get context(): AudioContext | null { return this.ctx; }
  get output(): GainNode | null { return this.master; }
  get noiseBuffer(): AudioBuffer | null { return this.noise; }

  setUserMuted(m: boolean): void { this.userMuted = m; this.apply(); }
  setHostMuted(m: boolean): void { this.hostMuted = m; this.apply(); }
  setPaused(p: boolean): void { this.paused = p; this.apply(); }
  get muted(): boolean { return this.userMuted || this.hostMuted; }

  private apply(): void {
    if (!this.ctx) return;
    // Always asked, whatever `state` says: it lags behind, so after a quick mute and unmute (or pause and resume) it is
    // still the old one. The browser runs these calls in order, so the last one wins. The gain is silent at once.
    const silent = this.muted || this.paused;
    this.master!.gain.value = silent ? 0 : 0.55;
    void (silent ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  private get live(): boolean { return !!this.ctx && !this.muted && !this.paused; }

  private tone(freq: number, at: number, dur: number, vol: number, type: OscillatorType = "triangle", glideTo?: number): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(this.master!);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  private hiss(at: number, dur: number, vol: number, from: number, to: number): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f).connect(g).connect(this.master!);
    s.start(at);
    s.stop(at + dur + 0.02);
  }

  /** A soft whoosh for every move. */
  slide(): void {
    if (!this.live) return;
    this.hiss(this.ctx!.currentTime, 0.09, 0.16, 1400, 500);
  }

  /** Merge note: higher for bigger tiles. */
  merge(v: number): void {
    if (!this.live) return;
    const step = PENTA[Math.min(PENTA.length - 1, Math.max(0, Math.log2(v) - 2))];
    const f = BASE_HZ * 2 ** (step / 12);
    const t = this.ctx!.currentTime + 0.06;
    this.tone(f, t, 0.22, 0.22, "triangle");
    this.tone(f * 2, t, 0.12, 0.05, "sine");
  }

  newBest(): void {
    if (!this.live) return;
    const t = this.ctx!.currentTime + 0.08;
    [0, 4, 7, 12].forEach((s, i) => this.tone(587.33 * 2 ** (s / 12), t + i * 0.07, 0.25, 0.12, "sine"));
  }

  milestone(): void {
    if (!this.live) return;
    const t = this.ctx!.currentTime + 0.1;
    this.tone(880, t, 0.3, 0.12, "sine");
    this.tone(1318.5, t + 0.1, 0.4, 0.12, "sine");
  }

  win(): void {
    if (!this.live) return;
    const t = this.ctx!.currentTime + 0.1;
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this.tone(392 * 2 ** (s / 12), t + i * 0.09, 0.5, 0.13, "triangle"));
    this.hiss(t + 0.6, 0.6, 0.05, 6000, 9000);
  }

  /** Big tile made: a bright chord and a run of sparkles; grander for a new highest tile. */
  celebrate(big: boolean): void {
    if (!this.live) return;
    const t = this.ctx!.currentTime + 0.1;
    const chord = big ? [0, 4, 7, 12, 16] : [0, 7, 12];
    chord.forEach((s, i) => this.tone(523.25 * 2 ** (s / 12), t + i * 0.045, big ? 0.9 : 0.5, 0.08, "triangle"));
    const n = big ? 14 : 6;
    for (let i = 0; i < n; i++) this.tone(1500 + Math.random() * 1800, t + 0.12 + i * (big ? 0.055 : 0.05), 0.12, 0.035, "sine");
    if (big) { this.hiss(t, 0.35, 0.09, 800, 5000); this.hiss(t + 0.08, 0.3, 0.06, 900, 6000); }
  }

  /** Coin landing: two bright pings. */
  coin(): void {
    if (!this.live) return;
    const t = this.ctx!.currentTime;
    this.tone(1975.5, t, 0.08, 0.06, "square");
    this.tone(2637, t + 0.06, 0.18, 0.05, "sine");
  }

  /** Coins spent. */
  spend(): void {
    if (!this.live) return;
    const t = this.ctx!.currentTime;
    this.hiss(t, 0.12, 0.08, 3000, 6000);
    this.tone(1318.5, t + 0.04, 0.12, 0.06, "triangle");
    this.tone(1760, t + 0.1, 0.25, 0.06, "triangle");
  }

  /** Rush clock tick for the last 10 seconds. */
  tick(last = false): void {
    if (!this.live) return;
    const t = this.ctx!.currentTime;
    this.tone(last ? 1320 : 1760, t, 0.05, last ? 0.09 : 0.05, "square");
  }

  /** Rush: time's up. */
  timeUp(): void {
    if (!this.live) return;
    const t = this.ctx!.currentTime + 0.02;
    this.tone(880, t, 0.18, 0.1, "square");
    this.tone(660, t + 0.2, 0.18, 0.1, "square");
    this.tone(440, t + 0.4, 0.4, 0.1, "triangle");
  }

  gameOver(): void {
    if (!this.live) return;
    const t = this.ctx!.currentTime + 0.05;
    [7, 3, 0].forEach((s, i) => this.tone(220 * 2 ** (s / 12), t + i * 0.16, 0.35, 0.14, "triangle"));
  }

  undo(): void {
    if (!this.live) return;
    const t = this.ctx!.currentTime;
    this.hiss(t, 0.14, 0.12, 400, 1600);
    this.tone(500, t, 0.14, 0.06, "sine", 300);
  }

  tap(): void {
    if (!this.live) return;
    this.tone(660, this.ctx!.currentTime, 0.05, 0.06, "sine");
  }
}

export const sound = new Sound();
