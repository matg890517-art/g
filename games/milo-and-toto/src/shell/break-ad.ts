// The break ad between levels. The game's only ad: it has no Coins and its hint is free.
import { platform } from "./platform";

/** A break ad may follow a level only after this much play: 20 seconds (60 steps a second) since it started or restarted. */
export const BREAK_MIN_FRAMES = 20 * 60;

let busy = false;

/**
 * From the level-complete card to the next level: DareHop may play a break ad, and the game goes on whatever the
 * answer. `lock` stops (true) and frees (false) the card's buttons meanwhile. False: another request still runs.
 */
export async function breakAd(o: { level: string; frames: number; autoplay: boolean; lock: (on: boolean) => void }): Promise<boolean> {
  if (busy) return false;
  if (o.autoplay || o.frames < BREAK_MIN_FRAMES) return true;
  busy = true;
  o.lock(true);
  try {
    const r = await platform.adBreak("level_end");
    if (r.shown) platform.event("ad_break", { placement: "level_end", level: o.level, status: r.status });
  } finally { busy = false; o.lock(false); }
  return true;
}
