// URL test switches. They work locally and on the playable test link, and are ignored on DareHop
// for real players (environment "portal"), so a real save never changes.
//   ?unlock     every room open in Level Select (the save is not changed)
//   ?level=N    start straight in room N (1 = room 1-1, counting every playable room in order)
//   ?autoplay   the room plays its recorded solve
//   ?speed=N    run time N times faster (1–8)
//   ?bg=flat    plain background
// ?seed is not used: the game has no randomness (watchmen follow fixed routes).
// The same switches also work as a hash, for hosts that pass only #name (the playable test link):
//   #unlock  #level-3  #level-3-autoplay-speed-4  #flat

export interface Switches { unlock: boolean; level: number | null; autoplay: boolean; speed: number; flat: boolean; any: boolean }

export function readSwitches(isPortal: boolean): Switches {
  const q = new URLSearchParams(location.search);
  // hash form: tokens separated by "-", numbers follow their switch name
  const tokens = location.hash.replace(/^#/, "").toLowerCase().split("-").filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i], n = tokens[i + 1];
    if ((t === "level" || t === "speed") && n && /^\d+$/.test(n)) { q.set(t, n); i++; }
    else if (t === "flat") q.set("bg", "flat");
    else if (["unlock", "autoplay"].includes(t)) q.set(t, "");
  }
  const off: Switches = { unlock: false, level: null, autoplay: false, speed: 1, flat: false, any: false };
  if (isPortal) return off;
  const lvl = q.get("level");
  const speed = Math.max(1, Math.min(8, Math.round(Number(q.get("speed") ?? 1)) || 1));
  const s: Switches = {
    unlock: q.has("unlock"),
    level: lvl !== null && /^\d+$/.test(lvl) ? Number(lvl) : null,
    autoplay: q.has("autoplay"),
    speed,
    flat: q.get("bg") === "flat",
    any: false,
  };
  s.any = s.unlock || s.level !== null || s.autoplay || s.speed !== 1 || s.flat;
  return s;
}
