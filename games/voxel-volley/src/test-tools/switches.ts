/**
 * URL test switches. They work locally and on the playable test link; on DareHop for real players
 * (environment "portal") they are all ignored, so a real save never changes.
 *   ?unlock      every mission open (the save is not changed)
 *   ?level=N     start straight in mission N (&boss: skip the guard)
 *   ?autoplay    the player's tank aims perfectly by itself; next mission starts by itself
 *   ?speed=N     run time N times faster (1–8)
 *   ?seed=N      same wind and damage rolls every time
 *   ?bg=flat     pixel ratio 1, no shadows
 */
export interface Switches {
  unlock: boolean;
  level: number | null;
  boss: boolean;
  autoplay: boolean;
  speed: number;
  seed: number | null;
  flat: boolean;
}

export const NO_SWITCHES: Switches = { unlock: false, level: null, boss: false, autoplay: false, speed: 1, seed: null, flat: false };

/**
 * Hash form for links that cannot carry a query string (the artifact test link): words joined by
 * hyphens, a number after the switch it belongs to, e.g. #unlock-level-7-autoplay-speed-4-seed-3
 * or #bg-flat. Turned into the same switches as the ?query form.
 */
export function hashToQuery(hash: string): string {
  const t = hash.replace(/^#/, "").toLowerCase().split("-").filter(Boolean);
  const q = new URLSearchParams();
  for (let i = 0; i < t.length; i++) {
    const k = t[i];
    const next = t[i + 1];
    if (k === "bg" && next === "flat") {
      q.set("bg", "flat");
      i++;
    } else if (next !== undefined && /^\d+$/.test(next)) {
      q.set(k, next);
      i++;
    } else q.set(k, "");
  }
  return q.toString();
}

export function readSwitches(search = location.search, hash = location.hash): Switches {
  const q = new URLSearchParams(search);
  for (const [k, v] of new URLSearchParams(hashToQuery(hash))) if (!q.has(k)) q.set(k, v);
  const num = (k: string) => {
    const v = q.get(k);
    if (v === null || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  return {
    unlock: q.has("unlock"),
    level: num("level"),
    boss: q.has("boss"),
    autoplay: q.has("autoplay"),
    speed: Math.max(1, Math.min(8, num("speed") ?? 1)),
    seed: num("seed"),
    flat: q.get("bg") === "flat",
  };
}
