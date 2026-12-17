/** Sound effects made in code with WebAudio (no sound files). Follows mute and DareHop pause. */
const VOLUME = 0.5;

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private off = false;
  paused = false;

  get muted() { return this.off; }
  /** Silences sounds that are already playing too. */
  set muted(m: boolean) {
    this.off = m;
    if (this.master) this.master.gain.value = m ? 0 : VOLUME;
  }

  /** For the test helper: what the sound does now. */
  state() { return { muted: this.off, paused: this.paused, context: this.ctx?.state ?? "none", gain: this.master?.gain.value ?? null }; }

  private ensure(create = false) {
    if (this.ctx || !create) return this.ctx;
    try {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx!.createGain();
      this.master.gain.value = this.off ? 0 : VOLUME;
      this.master.connect(this.ctx!.destination);
    } catch { this.ctx = null; }
    return this.ctx;
  }

  unlock() {
    const c = this.ensure(true);
    if (!c) return;
    if (this.paused) c.suspend().catch(() => {});
    else c.resume().catch(() => {});
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (!this.ctx) return;
    if (p) this.ctx.suspend().catch(() => {});
    else this.ctx.resume().catch(() => {});
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
    if (this.muted || this.paused) return;
    const c = this.ensure();
    if (!c || !this.master) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, hp = 800, delay = 0) {
    if (this.muted || this.paused) return;
    const c = this.ensure();
    if (!c || !this.master) return;
    const t = c.currentTime + delay;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = hp;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
  }

  swing() { this.noise(0.09, 0.12, 2500); }
  hit(big: boolean) { this.tone(big ? 110 : 160, big ? 0.18 : 0.1, "square", big ? 0.25 : 0.16, -60); this.noise(big ? 0.12 : 0.06, big ? 0.3 : 0.18, 600); }
  block() { this.tone(900, 0.08, "triangle", 0.15, -200); }
  heroHurt() { this.tone(220, 0.16, "sawtooth", 0.16, -120); }
  coin() { this.tone(1320, 0.06, "square", 0.06); this.tone(1760, 0.08, "square", 0.05, 0, 0.05); }
  kit() { this.tone(520, 0.1, "sine", 0.2, 300); this.tone(780, 0.14, "sine", 0.16, 200, 0.08); }
  smash() { this.noise(0.22, 0.32, 300); this.tone(90, 0.2, "square", 0.15, -40); }
  throw() { this.noise(0.15, 0.12, 1500); }
  jump() { this.tone(300, 0.1, "sine", 0.12, 260); }
  land() { this.noise(0.08, 0.12, 200); }
  shoot() { this.tone(700, 0.08, "triangle", 0.12, -400); this.noise(0.05, 0.08, 3000); }
  slam() { this.tone(60, 0.4, "square", 0.3, -20); this.noise(0.4, 0.35, 120); }
  levelUp() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, "square", 0.08, 0, i * 0.07)); }
  portal() { [392, 523, 659].forEach((f, i) => this.tone(f, 0.3, "sine", 0.12, 0, i * 0.1)); }
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.22, "triangle", 0.12, 0, i * 0.09)); }
  lose() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.3, "triangle", 0.12, 0, i * 0.15)); }
  lift() { this.tone(180, 0.18, "sawtooth", 0.1, 120); }
  toss() { this.noise(0.25, 0.25, 900); this.tone(260, 0.3, "square", 0.14, -180); }
  click() { this.tone(660, 0.05, "square", 0.06); }
  death() { this.noise(0.25, 0.2, 400); this.tone(140, 0.3, "sawtooth", 0.12, -80); }
}

export const sfx = new Sfx();
