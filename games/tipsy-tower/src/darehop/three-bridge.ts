/*
 * three-bridge.ts — a frame loop for Three.js (or any canvas) games that obeys Platform pause,
 * ?speed=N and a max step, so a hidden tab or a DareHop dialog stops the game cleanly.
 *
 *   const loop = new FrameLoop(platform, switches.speed, (dt) => { update(dt); renderer.render(scene, camera); });
 *   loop.start();
 *
 * dt is in seconds, already multiplied by speed and capped at 0.1 s per frame (× speed).
 * While DareHop or the tab pauses, no frames run at all. The game's own pause ("menu") keeps
 * rendering (the pause panel is visible) but `loop.gameplayFrozen` is true: skip game updates.
 */
import type { Platform } from "./platform";

export class FrameLoop {
  private raf = 0;
  private last = 0;
  private running = false;
  private hostPaused = false;
  gameplayFrozen = false;

  constructor(platform: Platform, public speed: number, private frame: (dt: number) => void) {
    platform.onState((s) => {
      this.hostPaused = s.reasons.includes("host") || s.reasons.includes("hidden");
      this.gameplayFrozen = s.paused;
      if (this.running && !this.hostPaused && !this.raf) this.kick();
    });
  }

  start() { this.running = true; this.kick(); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.raf = 0; }

  private kick() {
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (!this.running || this.hostPaused) return;
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000)) * this.speed;
    this.last = now;
    this.frame(dt);
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  };
}
