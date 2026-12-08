/** Applies run abilities to a tank's base stats. */
import type { Stacks } from "../shared/cards/offer";
import type { TankSpec } from "../data/tanks";

export interface Effective extends TankSpec {
  /** Body gravity scale (Featherweight). */
  bodyGravity: number;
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
  return e;
}
