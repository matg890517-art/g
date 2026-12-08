/** Game-wide state: the save, sound, and the platform pause/mute wiring. */
import { platform } from "../platform/platform";
import { Store } from "../core/store";
import { sfx } from "../audio/sfx";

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

export function wirePlatform(): void {
  platform.onMute(() => applyMute());
  platform.onPause(() => {
    app.platformPaused = true;
    sfx.setPaused(true);
    app.pauseListeners.forEach((f) => f(true));
  });
  platform.onResume(() => {
    app.platformPaused = false;
    sfx.setPaused(false);
    app.pauseListeners.forEach((f) => f(false));
  });
}
