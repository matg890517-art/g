// What happens when DareHop pauses, resumes or mutes the game (requirements doc: "Pause and mute from
// the platform pause the game (open the Pause popup) and mute all audio").

import type Phaser from 'phaser';
import { app } from './app';
import { audio } from './audio';
import { platform, type PlatformHooks } from './platform/darehop';
import type { Game } from './scenes/Game';
import { overlay } from './scenes/Overlay';

let game: Phaser.Game | null = null;
export const setGame = (g: Phaser.Game) => { game = g; };

export const hooks: PlatformHooks = {
  mute(m) { audio.setPlatformMuted(m); },
  pause() {
    app.platformPaused = true;
    audio.setPlatformPaused(true);
    platform.gameplay(false);
    if (!game) return;
    // A match in play: open the Pause popup (it pauses the Game scene).
    if (game.scene.isActive('Game')) (game.scene.getScene('Game') as Game).openPause();
    // "Who starts?": hold it, so the match can't begin (and computers can't play) while paused.
    if (game.scene.isActive('Decide')) game.scene.pause('Decide');
  },
  resume() {
    app.platformPaused = false;
    audio.setPlatformPaused(false);
    // The Pause popup stays open until the player taps Resume; "Who starts?" carries on by itself.
    if (game && game.scene.isPaused('Decide') && !overlay().isOpen()) game.scene.resume('Decide');
  },
};
