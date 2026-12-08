/** Applies run abilities to a tank's base stats. */
import type { Stacks } from "../shared/cards/offer";
import type { TankSpec } from "../data/tanks";

export interface Effective extends TankSpec {
  /** Body gravity scale (Featherweight). */
  bodyGravity: number;
  /** Shell behaviours from abilities (player only; enemies leave them out = 0). */
  /** Tanks a shell goes through before it stops (Drill Shell). */
  pierce?: number;
  /** Ground bounces per shell (Skip Shell). */
  bounces?: number;
  /** A hit sends a second shell to the nearest other enemy (Rebound). */
  rebound?: boolean;
  /** Shells turn toward enemies, radians per second (Seeker). */
  seek?: number;
  /** Burn damage per 0.5 s pulse, as a share of the shell damage (Hot Shell). */
  burn?: number;
  /** Health repaired per kill (Scrap Repair). */
  scrap?: number;
  /** One free come-back per level at 50% health (Second Wind). */
  secondWind?: boolean;
}

export function applyAbilities(base: TankSpec, s: Stacks): Effective {
  const n = (id: string) => s[id] ?? 0;
  const e: Effective = { ...base, bodyGravity: 1 };
  e.shots = base.shots + n("multishot");
  e.shellR = base.shellR * Math.pow(1.45, n("bigshell"));
  // Big Shell trades fire rate for punch: +50% damage, reload 20% slower (per stack)
  e.dmg = base.dmg * Math.pow(1.5, n("bigshell")) * Math.pow(1.25, n("hardhitter"));
  e.reload = base.reload * Math.pow(0.75, n("quickload")) * Math.pow(1.2, n("bigshell"));
  e.hp = base.hp + 40 * n("thickarmor");
  e.speed = base.speed * Math.pow(1.25, n("turbo"));
  e.torque = base.torque * Math.pow(1.2, n("turbo"));
  if (n("featherweight")) {
    e.bodyGravity = 0.6;
    e.shellGravity = base.shellGravity * 0.5;
  }
  // Needle Shell: faster and flatter (easier to aim at range), a little weaker
  if (n("needle")) {
    e.shellSpeed = base.shellSpeed * 1.35;
    e.shellGravity = e.shellGravity * 0.55;
    e.shellR = e.shellR * 0.8;
    e.dmg = e.dmg * 0.85;
  }
  e.pierce = n("drill");
  e.bounces = n("skip");
  e.rebound = n("rebound") > 0;
  e.seek = n("seeker") ? 1.8 : 0;
  // Hot Shell: 6 pulses of 10% shell damage = +60% per hit (per stack)
  e.burn = 0.1 * n("hotshell");
  e.scrap = 12 * n("scrap");
  e.secondWind = n("secondwind") > 0;
  return e;
}
