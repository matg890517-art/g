/**
 * Sounds made with Web Audio at run time (no sound files). One master gain: mute sets it to 0
 * (sounds under way end silently), pause does too and suspends the AudioContext.
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;
  private suspended = false;

  /** Call from a user gesture (browsers start audio only then). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    this.apply();
  }

  /**
   * Always asks for the wanted state, whatever `state` says: it lags behind, so after a quick pause and resume it is
   * still the old one. The browser runs these calls in order, so the last one wins. The gain changes at once.
   */
  private apply() {
    if (!this.ctx || !this.master) return;
    this.master.gain.value = this.muted || this.suspended ? 0 : 0.8;
    (this.suspended ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  /** For checks in a browser: what the sound does now. */
  get status() {
    return { context: this.ctx?.state ?? "none", volume: this.master?.gain.value ?? null, muted: this.muted, paused: this.suspended };
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.apply();
  }

  pause() {
    this.suspended = true;
    this.apply();
  }

  resume() {
    this.suspended = false;
    this.apply();
  }

  private ok() {
    return this.ctx && this.master && !this.muted && !this.suspended;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0) {
    if (!this.ok()) return;
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(dur: number, vol: number, freq: number, q = 0.8) {
    if (!this.ok() || !this.noise) return;
    const c = this.ctx!;
    const t = c.currentTime;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.15), t + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master!);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  click() {
    this.tone(660, 0.06, "square", 0.08);
  }
  fire() {
    this.burst(0.35, 0.7, 1800);
    this.tone(140, 0.25, "sine", 0.5, 60);
  }
  boom(big = false) {
    this.burst(big ? 0.9 : 0.6, big ? 1 : 0.8, big ? 1200 : 900);
    this.tone(big ? 70 : 90, big ? 0.7 : 0.45, "sine", 0.7, 35);
  }
  hit() {
    this.tone(220, 0.12, "square", 0.15, 110);
  }
  split() {
    this.tone(900, 0.1, "triangle", 0.15, 500);
  }
  turn() {
    this.tone(520, 0.09, "triangle", 0.15);
    this.tone(780, 0.12, "triangle", 0.15, undefined, 0.09);
  }
  coin() {
    this.tone(990, 0.08, "square", 0.08);
    this.tone(1320, 0.12, "square", 0.08, undefined, 0.07);
  }
  win() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, "triangle", 0.2, undefined, i * 0.13));
  }
  lose() {
    [392, 330, 262].forEach((f, i) => this.tone(f, 0.3, "triangle", 0.18, undefined, i * 0.18));
  }
  countdown(n: number) {
    this.tone(n > 0 ? 440 : 880, n > 0 ? 0.1 : 0.2, "square", 0.1);
  }
}
