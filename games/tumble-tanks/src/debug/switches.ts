/**
 * URL test switches. Work locally (npm run dev) and on the playable test link.
 * Ignored for real players on DareHop (environment "portal"), so a real save never changes.
 * While any switch that changes play is on, the game does not write the save ("TEST" tag shows).
 */
import { LEVEL_COUNT } from "../data/levels";
import { ABILITY_IDS } from "../data/abilities";

export interface Switches {
  unlock: boolean;
  level: number | null;
  autoplay: boolean;
  speed: number;
  seed: number | null;
  flat: boolean;
  god: boolean;
  pick: string | null;
  /** Draws the physics shapes on top (outline). */
  debug: boolean;
  /** Any switch that changes play or the save is on. */
  active: boolean;
}

export const SW: Switches = { unlock: false, level: null, autoplay: false, speed: 1, seed: null, flat: false, god: false, pick: null, debug: false, active: false };

export function readSwitches(ignore: boolean): Switches {
  if (ignore) return SW;
  const q = new URLSearchParams(location.search);
  const has = (k: string) => q.has(k) && q.get(k) !== "0" && q.get(k) !== "false";
  SW.unlock = has("unlock");
  const lv = parseInt(q.get("level") ?? "", 10);
  SW.level = isFinite(lv) ? Math.max(1, Math.min(LEVEL_COUNT, lv)) : null;
  SW.autoplay = has("autoplay");
  const sp = parseFloat(q.get("speed") ?? "");
  SW.speed = isFinite(sp) ? Math.max(1, Math.min(8, sp)) : 1;
  const sd = parseInt(q.get("seed") ?? "", 10);
  SW.seed = isFinite(sd) ? sd : null;
  SW.flat = q.get("bg") === "flat";
  SW.god = has("god");
  const pk = (q.get("pick") ?? "").toLowerCase();
  SW.pick = (ABILITY_IDS as string[]).includes(pk) ? pk : null;
  SW.debug = has("debug");
  SW.active = SW.unlock || SW.level !== null || SW.autoplay || SW.god || SW.pick !== null || SW.seed !== null;
  return SW;
}
