/**
 * Plays one level without graphics (npm test, tools/sim.ts). Same code path as ?autoplay.
 */
import { Battle } from "./battle";
import { Bot } from "./bot";
import { STEP } from "../shared/physics/world";
import { LEVELS } from "../data/levels";
import type { PlayerTankId } from "../data/tanks";

export interface RunResult {
  level: number;
  won: boolean;
  state: string;
  time: number;
  kills: number;
  enemies: number;
  stars: number;
  hpLeft: number;
  revives: number;
  flips: number;
  picks: string[];
  shotsFired: number;
  hitsTaken: number;
}

export function playLevel(n: number, opts: { seed?: number; god?: boolean; tank?: PlayerTankId; maxTime?: number; revives?: number; pick?: string } = {}): RunResult {
  const b = new Battle({ level: LEVELS[n - 1], tank: opts.tank ?? "rookie", seed: opts.seed ?? 1, god: opts.god ?? true, pick: opts.pick ?? null });
  const bot = new Bot();
  const maxSteps = Math.round((opts.maxTime ?? 120) / STEP);
  let flips = 0;
  let shots = 0;
  let hits = 0;
  let revivesLeft = opts.revives ?? 1;
  for (let i = 0; i < maxSteps * 3; i++) {
    if (b.state === "pick") b.choose(bot.choose(b));
    else if (b.state === "down") {
      if (revivesLeft-- > 0) b.revive();
      else b.giveUp();
    } else if (b.state === "won" || b.state === "lost") break;
    else {
      bot.update(b, STEP);
      b.step();
    }
    for (const e of b.events) {
      if (e.t === "flip") flips++;
      if (e.t === "shot" && e.team === "player") shots++;
      if (e.t === "hit" && e.team === "player") hits++;
    }
    b.events.length = 0;
    if (b.time > (opts.maxTime ?? 120)) break;
  }
  const res: RunResult = {
    level: n,
    won: b.state === "won",
    state: b.state,
    time: +b.time.toFixed(1),
    kills: b.kills,
    enemies: b.enemies.length,
    stars: b.stars,
    hpLeft: Math.round(b.player.hp),
    revives: b.revivesUsed,
    flips,
    picks: b.taken,
    shotsFired: shots,
    hitsTaken: hits,
  };
  b.dispose();
  return res;
}
