/** Game-wide state: the save, sound, and the platform pause/mute wiring. */
import { platform } from "../platform/platform";
import { Store } from "../core/store";
import { sfx } from "../audio/sfx";
import type Phaser from "phaser";

export const store = new Store(platform);

export const app = {
  /** Paused by DareHop (tab hidden / dialog). */
  platformPaused: false,
  pauseListeners: [] as ((paused: boolean) => void)[],
};

export function isMuted(): boolean {
  return platform.muted || store.data.muted;
}

export function applyMute(): void {
  sfx.setMuted(isMuted());
}

export function toggleMute(): void {
  store.data.muted = !store.data.muted;
  applyMute();
  void store.save();
}

/** DareHop's pause also stops the timers, tweens and keys of every scene. Keys held at either end are let go. */
export function freezeScenes(scenes: Phaser.Scene[], p: boolean): void {
  for (const s of scenes) {
    if (!s.time) continue; // not started yet
    s.time.paused = p;
    s.tweens.paused = p;
    const kb = s.input.keyboard;
    if (!kb) continue;
    kb.enabled = !p;
    kb.resetKeys();
  }
}

export function wirePlatform(): void {
  platform.onMute(() => applyMute());
  const pause = (p: boolean) => {
    app.platformPaused = p;
    sfx.setPaused(p);
    // at once: in a hidden tab no frame comes to do it
    if (p) platform.gameplayStop();
    app.pauseListeners.forEach((f) => f(p));
  };
  platform.onPause(() => pause(true));
  platform.onResume(() => pause(false));
  if (platform.paused) pause(true); // it came while the game was loading
}
