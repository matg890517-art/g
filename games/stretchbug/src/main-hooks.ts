import type Phaser from 'phaser';
import { setPortalMuted, suspendAudio } from './audio';

let game: Pick<Phaser.Game, 'scene' | 'pause' | 'resume'> | null = null;
export function setGame(g: NonNullable<typeof game>) { game = g; }
export function getGame() { return game; }

/** The Loading screen is done. Before that, DareHop's pause only stops the sound, so the files still load. */
let loaded = false;
let paused = false;

/** What DareHop's events do: mute, and pause and resume of the sound and the whole game loop (timers, animations, drawing). */
export const hooks = {
  mute(muted: boolean) { setPortalMuted(muted); },
  pause() {
    paused = true;
    suspendAudio(true, 'portal');
    if (!game || !loaded) return;
    if (game.scene.isActive('Play')) (game.scene.getScene('Play') as unknown as { onPlatformPause?: () => void }).onPlatformPause?.();
    game.pause();
  },
  resume() {
    paused = false;
    // The Pause menu stays open until the player resumes; the sound comes back now
    suspendAudio(false, 'portal');
    game?.resume();
  },
  loaded() {
    loaded = true;
    if (paused) game?.pause();   // it came while the game was still loading
  },
};
