/**
 * Test switches (README, "Testing levels and rounds"). They work locally and on the playable
 * test link; inside DareHop for real players (environment "portal") they are all ignored.
 */
export interface Switches {
  unlock: boolean;
  level: number | null;
  autoplay: boolean;
  speed: number;
  seed: number | null;
  flat: boolean;
  edit: boolean;
}

export const switches: Switches = {
  unlock: false, level: null, autoplay: false, speed: 1, seed: null, flat: false, edit: false,
};

export function readSwitches(environment: string): void {
  if (environment === "portal") return;
  const q = new URLSearchParams(location.search);
  switches.unlock = q.has("unlock");
  const lv = Number(q.get("level"));
  switches.level = q.has("level") && lv >= 1 ? Math.floor(lv) : null;
  switches.autoplay = q.has("autoplay");
  const sp = Number(q.get("speed"));
  switches.speed = q.has("speed") && sp > 0 ? Math.min(8, Math.max(1, sp)) : 1;
  const sd = Number(q.get("seed"));
  switches.seed = q.has("seed") && Number.isFinite(sd) ? Math.floor(sd) >>> 0 : null;
  switches.flat = q.get("bg") === "flat";
  switches.edit = q.has("edit");
}
