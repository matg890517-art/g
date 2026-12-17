/** Our own sounds, made with WebAudio at run time (no sound files). */
type Kind = "shoot" | "bounce" | "stick" | "pop" | "fall" | "free" | "ice" | "win" | "lose" | "click" | "swap" | "coin" | "boom" | "catch" | "rainbow" | "aim";

const VOLUME = 0.5;

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** Game sound setting (our button). */
  enabled = true;
  /** DareHop mute (wins over ours). */
  platformMuted = false;
  /** Paused by DareHop. */
  paused = false;

  private get on(): boolean {
    return this.enabled && !this.platformMuted && !this.paused;
  }

  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.on ? VOLUME : 0;
      this.master.connect(this.ctx.destination);
    }
    this.apply();
  }

  apply(): void {
    if (!this.ctx || !this.master) return;
    // Always asked, whatever `state` says: it lags behind after quick changes. The browser runs the calls in order, so
    // the last one wins. The gain is silent at once.
    this.master.gain.value = this.on ? VOLUME : 0;
    void (this.on ? this.ctx.resume() : this.ctx.suspend()).catch(() => undefined);
  }

  /** For the test helper: what the sound does now. */
  state() {
    return { silent: !this.on, gameSound: this.enabled, hostMuted: this.platformMuted, paused: this.paused, context: this.ctx?.state ?? "none", gain: this.master?.gain.value ?? null };
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0): void {
    if (!this.ctx || !this.master || !this.on) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  play(kind: Kind, n = 0): void {
    switch (kind) {
      case "shoot": this.tone(320, 0.12, "triangle", 0.25, 620); break;
      case "bounce": this.tone(500, 0.06, "square", 0.08, 420); break;
      case "stick": this.tone(180, 0.08, "sine", 0.25, 120); break;
      case "pop": this.tone(600 + (n % 8) * 70, 0.09, "sine", 0.22, 1100 + (n % 8) * 90); break;
      case "fall": this.tone(420, 0.25, "triangle", 0.12, 160); break;
      case "ice": this.tone(1800, 0.08, "square", 0.06, 2600); this.tone(2400, 0.06, "square", 0.05, 3000, 0.04); break;
      case "free": [660, 880, 1100].forEach((f, i) => this.tone(f, 0.12, "sine", 0.2, f * 1.2, i * 0.07)); break;
      case "win": [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, "triangle", 0.25, undefined, i * 0.12)); break;
      case "lose": [392, 330, 262].forEach((f, i) => this.tone(f, 0.28, "triangle", 0.22, undefined, i * 0.16)); break;
      case "click": this.tone(900, 0.04, "sine", 0.15); break;
      case "swap": this.tone(500, 0.07, "sine", 0.15, 750); break;
      case "coin": this.tone(1200, 0.08, "square", 0.08); this.tone(1600, 0.12, "square", 0.08, undefined, 0.07); break;
      case "boom": this.tone(160, 0.35, "sawtooth", 0.22, 40); this.tone(90, 0.3, "square", 0.12, 45, 0.02); break;
      case "catch": [880, 1320].forEach((f, i) => this.tone(f, 0.1, "triangle", 0.18, f * 1.15, i * 0.06)); break;
      case "rainbow": [523, 659, 784, 988, 1175].forEach((f, i) => this.tone(f, 0.1, "sine", 0.16, undefined, i * 0.04)); break;
      case "aim": this.tone(700, 0.12, "sine", 0.15, 1400); break;
    }
  }
}

export const sfx = new Sfx();
