import { platform } from "../platform/platform";
import { ads } from "./ads";
import { sfx } from "./audio";

/** What a pause needs from a screen. */
export interface Pausable {
  tweens: { pauseAll(): unknown; resumeAll(): unknown };
  time: { paused: boolean };
  /** The level only. */
  openPause?(): void;
  waitsForPlayer?: boolean;
}

/**
 * DareHop's mute and pause. Pause stops sound and everything that moves, and opens the pause popup over a level that is
 * being played; there resume only brings sound back, and the player taps Resume. `screens`: the ones that are open.
 */
export function wireHost(screens: () => Pausable[]): void {
  sfx.platformMuted = platform.muted;
  sfx.paused = platform.paused; // a pause that came while the game loaded
  platform.onMuteChange((m) => { sfx.platformMuted = m; sfx.apply(); });
  platform.on("pause", () => {
    sfx.paused = true;
    sfx.apply();
    for (const s of screens()) {
      s.tweens.pauseAll();
      s.time.paused = true;
      // Around an ad or the login the game already waits behind its popup: no pause popup on top of it.
      if (!ads.busy) s.openPause?.();
    }
  });
  platform.on("resume", () => {
    sfx.paused = false;
    sfx.apply();
    for (const s of screens()) {
      if (s.waitsForPlayer) continue;
      s.tweens.resumeAll();
      s.time.paused = false;
    }
  });
}

/** For the test helper. */
export function hostState() {
  return { paused: platform.paused, muted: platform.muted, signedIn: platform.info.signedIn, canLogin: platform.canLogin, loginOpen: platform.loginOpen, sound: sfx.state() };
}
