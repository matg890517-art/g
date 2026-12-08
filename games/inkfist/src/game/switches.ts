/** URL test switches. Ignored for real players on DareHop (platform.live), so a real save never changes. */
import { platform } from "./platform";

export interface Switches {
  unlock: boolean;
  level: number | null; // 1-based stage
  autoplay: boolean;
  speed: number; // 1..8
  seed: number | null;
  flat: boolean;
  god: boolean;
}

export const SW: Switches = { unlock: false, level: null, autoplay: false, speed: 1, seed: null, flat: false, god: false };

export function readSwitches() {
  if (platform.live) return;
  const q = new URLSearchParams(location.search);
  SW.unlock = q.has("unlock");
  const lv = Number(q.get("level"));
  SW.level = q.has("level") && Number.isFinite(lv) && lv >= 1 ? Math.floor(lv) : null;
  SW.autoplay = q.has("autoplay");
  const sp = Number(q.get("speed"));
  SW.speed = q.has("speed") && sp > 0 ? Math.min(8, Math.max(1, Math.round(sp))) : 1;
  const sd = Number(q.get("seed"));
  SW.seed = q.has("seed") && Number.isFinite(sd) ? Math.floor(sd) : null;
  SW.flat = q.get("bg") === "flat";
  SW.god = q.has("god");
}
