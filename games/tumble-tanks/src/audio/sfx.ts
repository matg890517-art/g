/**
 * Our own sounds, made with WebAudio at run time (no sound files).
 * Muted by the game's sound button or by DareHop; suspended on pause.
 */
type SoundId = "click" | "shot" | "eshot" | "boom" | "bigboom" | "hit" | "phit" | "blocked" | "pick" | "levelup" | "crate" | "repair" | "shield" | "win" | "lose" | "down" | "coin" | "flip" | "cards";

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  muted = false;
  private paused = false;
  private last: Record<string, number> = {};

  /** Creates the audio context on the first user gesture (browsers require it). */
  unlock(): void {
    if (this.ctx) return this.apply();
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC() as AudioContext;
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 0.6;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.apply();
  }

  /**
   * Always asks for the wanted state, whatever `state` says: it lags behind, so after a quick pause and resume it is
   * still the old one. The browser runs these calls in order, so the last one wins. The gain changes at once.
   */
  private apply(): void {
    if (!this.ctx || !this.master) return;
    this.master.gain.value = this.muted || this.paused ? 0 : 0.6;
    (this.paused ? this.ctx.suspend() : this.ctx.resume()).catch(() => undefined);
  }

  /** For checks in a browser: what the sound does now. */
  get status() {
    return { context: this.ctx?.state ?? "none", volume: this.master?.gain.value ?? null, muted: this.muted, paused: this.paused };
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.apply();
  }

  /** Pause: stop all sound (DareHop pause, tab hidden, pause popup does NOT stop UI clicks). */
  setPaused(p: boolean): void {
    this.paused = p;
    this.apply();
  }

  play(id: SoundId, vol = 1): void {
    if (!this.ctx || !this.master || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    // limit repeats of the same sound (many shells at once)
    if (this.last[id] && now - this.last[id] < 0.035) return;
    this.last[id] = now;
    switch (id) {
      case "click":
        this.tone(660, 0.05, "square", 0.12 * vol, 880);
        break;
      case "shot":
        this.burst(0.18, 900, 0.5 * vol);
        this.tone(140, 0.16, "sine", 0.6 * vol, 50);
        break;
      case "eshot":
        this.burst(0.14, 700, 0.25 * vol);
        this.tone(120, 0.12, "sine", 0.3 * vol, 50);
        break;
      case "boom":
        this.burst(0.35, 500, 0.45 * vol);
        this.tone(90, 0.3, "sine", 0.5 * vol, 30);
        break;
      case "bigboom":
        this.burst(0.8, 350, 0.7 * vol);
        this.tone(70, 0.7, "sine", 0.8 * vol, 22);
        break;
      case "hit":
        this.tone(1250, 0.08, "triangle", 0.25 * vol, 700);
        this.burst(0.06, 2500, 0.15 * vol);
        break;
      case "phit":
        this.tone(220, 0.15, "square", 0.22 * vol, 110);
        this.burst(0.1, 1200, 0.25 * vol);
        break;
      case "blocked":
        this.tone(1500, 0.12, "sine", 0.2 * vol, 2200);
        break;
      case "pick":
        this.tone(520, 0.08, "triangle", 0.3, 780);
        this.tone(780, 0.12, "triangle", 0.25, 1040, 0.07);
        break;
      case "cards":
        this.tone(400, 0.1, "triangle", 0.2, 600);
        break;
      case "levelup":
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.12, "triangle", 0.25, f, i * 0.07));
        break;
      case "crate":
      case "repair":
        [440, 660, 880].forEach((f, i) => this.tone(f, 0.1, "sine", 0.3, f * 1.05, i * 0.06));
        break;
      case "shield":
        this.tone(300, 0.4, "sine", 0.3, 900);
        break;
      case "coin":
        this.tone(988, 0.07, "square", 0.12, 988);
        this.tone(1319, 0.14, "square", 0.12, 1319, 0.07);
        break;
      case "win":
        [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.16, "triangle", 0.28, f, i * 0.11));
        break;
      case "lose":
        [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.22, "triangle", 0.25, f * 0.98, i * 0.16));
        break;
      case "down":
        this.tone(300, 0.6, "sawtooth", 0.2, 60);
        break;
      case "flip":
        this.tone(200, 0.2, "sine", 0.25, 500);
        break;
    }
  }

  private tone(f0: number, dur: number, type: OscillatorType, vol: number, f1 = f0, delay = 0): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(dur: number, cutoff: number, vol: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(cutoff, t);
    f.frequency.exponentialRampToValueAtTime(80, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master!);
    src.start(t);
    src.stop(t + dur);
  }
}

export const sfx = new Sfx();
