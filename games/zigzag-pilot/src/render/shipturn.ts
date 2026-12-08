/**
 * The ship's drawn angle (1.0.3) as a small spring, shared by Play and the Home preview (1.0.4) so
 * both turn the same way: the level frame swings to ±45° in about 0.1 s with a small overshoot,
 * and stretches a little while turning fast.
 */
import type { ShipId } from '../engine/ships';

/** Engine nozzle offset of each ship (manifest, source px of the 256 px frame, along the hull). */
export const NOZZLE: Record<ShipId, number> = { vanguard: -134, comet: -154, orbiter: -154, flux: -149, prism: -154, eclipse: -154 };

export class ShipTurn {
  ang = 0;
  vel = 0;

  /** Flight angle for the ship's vertical direction (screen y points down). */
  static target(vy: number, steep = false) {
    // 1.0.9 steep ring: climbs and dives at atan(2) ≈ 63°.
    const a = steep ? Math.atan(2) : Math.PI / 4;
    return vy === 1 ? -a : vy === -1 ? a : 0;
  }

  snap(target: number) { this.ang = target; this.vel = 0; }

  /** Slightly under-damped spring, integrated in small steps. */
  step(target: number, dt: number) {
    const w = 24, z = 0.62;
    for (let left = dt; left > 1e-6; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      this.vel += (w * w * (target - this.ang) - 2 * z * w * this.vel) * h;
      this.ang += this.vel * h;
    }
  }

  /** [scaleX, scaleY] multipliers: longer and thinner while turning fast. */
  flex(): [number, number] {
    const u = Math.min(1, Math.abs(this.vel) / 14);
    return [1 + 0.1 * u, 1 - 0.16 * u];
  }
}
