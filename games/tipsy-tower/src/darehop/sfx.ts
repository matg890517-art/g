/*
 * sfx.ts — tiny synthesized sounds (no files) for plain-shape builds, obeying pause and mute.
 * Real games can keep their engine's sound system and only follow Platform.onState (see
 * phaser-bridge.ts / three-bridge.ts). Browsers start audio only after a tap or key: unlock()
 * is called on the first pointerdown/keydown automatically.
 */
import type { Platform } from "./platform";

export type Tone = { f: number; t?: number; type?: OscillatorType; gain?: number; slide?: number };

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private silent = false;

  constructor(platform: Platform) {
    platform.onState((s) => {
      this.silent = s.silent;
      if (!this.ctx) return;
      this.master!.gain.value = s.silent ? 0 : 1;
      if (s.paused) void this.ctx.suspend(); else void this.ctx.resume();
    });
    if (typeof window !== "undefined") {
      const unlock = () => { this.unlock(); window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); };
      window.addEventListener("pointerdown", unlock);
      window.addEventListener("keydown", unlock);
    }
  }

  unlock() {
    if (this.ctx) return;
    const AC = (window as any).AudioContext ?? (window as any).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC() as AudioContext;
    this.master = this.ctx.createGain();
    this.master.gain.value = this.silent ? 0 : 1;
    this.master.connect(this.ctx.destination);
  }

  /** Plays one or more tones in sequence. */
  play(...tones: Tone[]) {
    if (!this.ctx || this.silent || this.ctx.state !== "running") return;
    let at = this.ctx.currentTime;
    for (const tn of tones) {
      const dur = tn.t ?? 0.08;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = tn.type ?? "triangle";
      o.frequency.setValueAtTime(tn.f, at);
      if (tn.slide) o.frequency.linearRampToValueAtTime(tn.f + tn.slide, at + dur);
      g.gain.setValueAtTime(tn.gain ?? 0.15, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(this.master!);
      o.start(at); o.stop(at + dur + 0.02);
      at += dur;
    }
  }
}
