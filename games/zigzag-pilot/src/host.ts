/** 1.4: DareHop's pause, resume and mute (or a hidden tab) → the sound, the flight and the scenes. */
import type Phaser from 'phaser';
import { app } from './app';
import { audio } from './audio';
import { platform } from './platform';

/** The running Play scene, as much of it as a pause needs. */
export interface Flight { platformPause(): void; platformResume(): void }

export function wireHost(flight: () => Flight | null, freeze: () => void) {
  platform.onMute(() => app.applyAudio());
  const set = (p: boolean) => {
    audio.paused = p;
    audio.apply();
    if (p) {
      platform.setPlaying(false); // at once: in a hidden tab no frame comes to do it
      flight()?.platformPause();
    } else flight()?.platformResume();
    freeze();
  };
  platform.onPause(() => set(true));
  platform.onResume(() => set(false));
  if (platform.paused) set(true); // it came while the game was loading
}

/**
 * Stops the menu and the flight as a whole (timers, tweens, particles, taps) and lets them go on without a jump.
 * Called on every change and before every frame, because a scene can also start during a pause. Loading goes on.
 */
export function freezeScenes(game: Phaser.Game) {
  for (const key of ['menu', 'play']) {
    const sys = game.scene.getScene(key)?.sys;
    if (!sys) continue;
    if (platform.paused && sys.isActive()) sys.pause();
    else if (!platform.paused && sys.isPaused()) sys.resume();
  }
}
