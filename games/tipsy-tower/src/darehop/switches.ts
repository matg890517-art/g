/*
 * switches.ts — URL test switches (GAME ECOSYSTEM rules, TEST TOOLS).
 *   ?unlock    every level, round and mode open; the save is not changed
 *   ?level=N   start straight in level / round / stage N
 *   ?autoplay  the game plays itself
 *   ?speed=N   run time N times faster (1–8)
 *   ?seed=N    repeat the same random game
 *   ?bg=flat   lighter graphics
 *   ?edit      level editor (games that have one)
 * All of them are off when the game runs on DareHop for real players (environment "portal"),
 * so a real save never changes. They work locally, on the playable test link and in preview.
 */
import type { Environment } from "./platform";

export interface Switches {
  unlock: boolean;
  level: number | null;
  autoplay: boolean;
  speed: number;
  seed: number | null;
  flatBg: boolean;
  edit: boolean;
  /** True when any switch is on (the game may show a small "TEST" badge). */
  any: boolean;
  /** Raw params, for game-specific extras (read them only when !isPortal). */
  params: URLSearchParams;
}

const num = (v: string | null) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const flag = (p: URLSearchParams, k: string) => p.has(k) && p.get(k) !== "0" && p.get(k) !== "false";

export function readSwitches(search: string, environment: Environment): Switches {
  const params = new URLSearchParams(environment === "portal" ? "" : search);
  const level = num(params.get("level"));
  const speed = Math.min(8, Math.max(1, num(params.get("speed")) ?? 1));
  const s: Switches = {
    unlock: flag(params, "unlock"),
    level: level != null && level >= 1 ? Math.floor(level) : null,
    autoplay: flag(params, "autoplay"),
    speed,
    seed: num(params.get("seed")),
    flatBg: params.get("bg") === "flat",
    edit: flag(params, "edit"),
    any: false,
    params,
  };
  s.any = s.unlock || s.level != null || s.autoplay || s.speed !== 1 || s.seed != null || s.flatBg || s.edit;
  return s;
}
