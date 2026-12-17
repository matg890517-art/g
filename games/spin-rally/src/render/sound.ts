// All sounds are made in code with WebAudio (no files). Muted or paused: master gain 0 and the context suspended.
const VOLUME = 0.8;

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;
  private paused = false;

  /** Call from a user gesture (browsers start audio only then). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.2);
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    this.apply();
  }

  setMuted(m: boolean) { this.muted = m; this.apply(); }
  setPaused(p: boolean) { this.paused = p; this.apply(); }
  private get silent() { return this.muted || this.paused; }
  /**
   * Suspends or resumes every time, whatever `ctx.state` says: it lags behind after quick changes. The browser runs the
   * calls in order, so the last one wins. The gain is silent at once.
   */
  private apply() {
    if (!this.master || !this.ctx) return;
    this.master.gain.value = this.silent ? 0 : VOLUME;
    void (this.silent ? this.ctx.suspend() : this.ctx.resume()).catch(() => undefined);
  }
  /** For the console helper: what the sound does now. */
  state() { return { muted: this.muted, paused: this.paused, context: this.ctx?.state ?? 'none', gain: this.master?.gain.value ?? null }; }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slide = 0) {
    if (!this.ctx || !this.master || this.silent) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private click(vol: number, freq: number, dur = 0.05) {
    if (!this.ctx || !this.master || !this.noise || this.silent) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 2.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  hit(power: number) {
    this.click(0.9, 1400 + power * 900, 0.06);
    this.tone(520 + power * 260, 0.07, 'triangle', 0.25);
  }
  bounce() {
    this.click(0.5, 2600, 0.035);
    this.tone(1250, 0.04, 'sine', 0.12);
  }
  net() { this.click(0.5, 500, 0.12); }
  floor() { this.click(0.3, 1800, 0.04); }
  pointWon() { this.tone(660, 0.12, 'triangle', 0.25); this.tone(990, 0.18, 'triangle', 0.25, 0.1); }
  pointLost() { this.tone(440, 0.14, 'sine', 0.22); this.tone(300, 0.22, 'sine', 0.2, 0.11); }
  cheer() { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.12, 'square', 0.06, i * 0.06)); }
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.22, i * 0.11)); }
  lose() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.2, i * 0.14)); }
  button() { this.tone(880, 0.05, 'sine', 0.12); }
  target() { this.tone(880, 0.08, 'triangle', 0.22); this.tone(1320, 0.14, 'triangle', 0.22, 0.07); }
  squash() { this.click(0.7, 380, 0.09); this.tone(220, 0.1, 'square', 0.08, 0, -120); }
  wave() { [659, 880, 1109].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.16, i * 0.07)); }
  award() { [784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.16, i * 0.08)); }
  coin() { this.tone(1320, 0.07, 'square', 0.07); this.tone(1760, 0.1, 'square', 0.07, 0.06); }
}
