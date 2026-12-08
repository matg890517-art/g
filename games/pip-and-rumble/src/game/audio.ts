// Sound effects and a soft night-time music loop, made in code with Web Audio (no sound files).
// Stops completely when DareHop pauses the game or mutes it.

type Note = { f: number; t: number; d: number; type?: OscillatorType; v?: number; slide?: number };

class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  sfxOn = true;
  musicOn = true;
  platformMuted = false;
  paused = false;
  private musicTimer: number | null = null;
  private nextBar = 0;
  private bar = 0;

  /** Call from a user gesture (browsers only allow audio after one). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.35;
      this.musicGain.connect(this.master);
    }
    if (this.ctx.state === "suspended" && !this.paused) void this.ctx.resume();
    this.apply();
    this.startMusic();
  }

  apply() {
    if (!this.ctx || !this.master) return;
    const silent = this.platformMuted || this.paused;
    this.master.gain.value = silent ? 0 : 0.5;
    if (this.musicGain) this.musicGain.gain.value = this.musicOn ? 0.35 : 0;
    if (this.paused) void this.ctx.suspend(); else if (!silent) void this.ctx.resume();
  }

  setPaused(p: boolean) { this.paused = p; this.apply(); }

  private tone(n: Note, dest: AudioNode | null = this.master) {
    if (!this.ctx || !dest) return;
    const t0 = this.ctx.currentTime + n.t;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = n.type ?? "square";
    o.frequency.setValueAtTime(n.f, t0);
    if (n.slide) o.frequency.exponentialRampToValueAtTime(n.slide, t0 + n.d);
    const v = n.v ?? 0.15;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.d);
    o.connect(g); g.connect(dest);
    o.start(t0); o.stop(t0 + n.d + 0.02);
  }

  private noise(t: number, d: number, v = 0.2, freq = 800) {
    if (!this.ctx || !this.master) return;
    const len = Math.floor(this.ctx.sampleRate * d);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; data[i] = ((seed / 0x7fffffff) * 2 - 1) * (1 - i / len); }
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = v;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(this.ctx.currentTime + t);
  }

  play(name: string) {
    if (!this.sfxOn || !this.ctx) return;
    switch (name) {
      case "jump-small": this.tone({ f: 520, slide: 980, t: 0, d: 0.12, type: "square", v: 0.08 }); break;
      case "jump-big": this.tone({ f: 160, slide: 320, t: 0, d: 0.18, type: "triangle", v: 0.25 }); break;
      case "kick": this.noise(0, 0.08, 0.15, 500); break;
      case "kick-box": this.tone({ f: 120, slide: 60, t: 0, d: 0.15, type: "triangle", v: 0.3 }); this.noise(0, 0.1, 0.2, 900); break;
      case "box-stop": case "box-land": this.tone({ f: 90, slide: 50, t: 0, d: 0.1, type: "triangle", v: 0.2 }); break;
      case "break": this.noise(0, 0.35, 0.35, 1400); this.tone({ f: 140, slide: 50, t: 0, d: 0.25, type: "sawtooth", v: 0.1 }); break;
      case "ko": this.tone({ f: 700, slide: 200, t: 0, d: 0.25, type: "sine", v: 0.2 }); this.tone({ f: 330, t: 0.25, d: 0.4, type: "sine", v: 0.08 }); break;
      case "button-on": this.tone({ f: 880, t: 0, d: 0.06, type: "square", v: 0.06 }); this.tone({ f: 1320, t: 0.05, d: 0.08, type: "square", v: 0.06 }); break;
      case "button-off": this.tone({ f: 660, t: 0, d: 0.06, type: "square", v: 0.05 }); break;
      case "star": [988, 1319, 1760].forEach((f, i) => this.tone({ f, t: i * 0.06, d: 0.18, type: "sine", v: 0.15 })); break;
      case "exit-in": this.tone({ f: 784, t: 0, d: 0.15, type: "sine", v: 0.12 }); break;
      case "caught": [0, 0.18, 0.36].forEach((t, i) => this.tone({ f: i % 2 ? 620 : 880, t, d: 0.16, type: "sawtooth", v: 0.1 })); break;
      case "fell": this.tone({ f: 600, slide: 80, t: 0, d: 0.5, type: "triangle", v: 0.2 }); break;
      case "won": [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone({ f, t: i * 0.11, d: 0.22, type: "square", v: 0.08 })); break;
      case "click": this.tone({ f: 1200, t: 0, d: 0.04, type: "square", v: 0.05 }); break;
      case "coins": [1568, 2093].forEach((f, i) => this.tone({ f, t: i * 0.07, d: 0.12, type: "square", v: 0.06 })); break;
      case "rewind": this.tone({ f: 900, slide: 200, t: 0, d: 0.4, type: "sine", v: 0.15 }); break;
      case "switch": this.tone({ f: 420, t: 0, d: 0.05, type: "square", v: 0.07 }); this.tone({ f: 630, t: 0.06, d: 0.07, type: "square", v: 0.07 }); this.noise(0, 0.04, 0.12, 2500); break;
      case "alarm": this.tone({ f: 1400, slide: 2100, t: 0, d: 0.14, type: "sine", v: 0.12 }); this.tone({ f: 1400, slide: 2100, t: 0.18, d: 0.14, type: "sine", v: 0.12 }); break;
      case "bell": for (let i = 0; i < 8; i++) this.tone({ f: i % 2 ? 1180 : 1320, t: i * 0.07, d: 0.09, type: "triangle", v: 0.12 }); break;
      case "guard-turn": this.tone({ f: 300, t: 0, d: 0.05, type: "triangle", v: 0.05 }); break;
    }
  }

  // ---- music: a sneaky pizzicato bass + soft bells, 4 bars, 96 bpm ----
  private startMusic() {
    if (this.musicTimer !== null || !this.ctx) return;
    this.nextBar = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.schedule(), 200);
  }
  private schedule() {
    if (!this.ctx || !this.musicGain || this.paused) return;
    const beat = 60 / 96;
    if (this.nextBar < this.ctx.currentTime) this.nextBar = this.ctx.currentTime + 0.05;
    const bass = [[110, 0, 165, 0, 147, 0, 165, 0], [98, 0, 147, 0, 131, 0, 147, 0], [87, 0, 131, 0, 117, 0, 131, 0], [98, 0, 147, 0, 165, 147, 131, 123]];
    const bell = [[0, 0, 0, 659, 0, 0, 587, 0], [0, 0, 0, 523, 0, 0, 494, 0], [0, 0, 0, 440, 0, 523, 0, 0], [0, 494, 0, 0, 0, 0, 0, 0]];
    while (this.nextBar < this.ctx.currentTime + 1.0) {
      const b = this.bar % 4;
      for (let i = 0; i < 8; i++) {
        const t = this.nextBar - this.ctx.currentTime + (i * beat) / 2;
        if (bass[b][i]) this.tone({ f: bass[b][i], t, d: 0.18, type: "triangle", v: 0.22 }, this.musicGain);
        if (bell[b][i]) this.tone({ f: bell[b][i] * 2, t, d: 0.5, type: "sine", v: 0.05 }, this.musicGain);
      }
      this.nextBar += beat * 4;
      this.bar++;
    }
  }
}

export const audio = new Audio();
