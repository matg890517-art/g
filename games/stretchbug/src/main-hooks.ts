import type Phaser from 'phaser';

let game: Phaser.Game | null = null;
export function setGame(g: Phaser.Game) { game = g; }
export function getGame() { return game; }

export const hooks = {
  mute(muted: boolean) {
    import('./audio').then(({ setPortalMuted }) => setPortalMuted(muted));
  },
  pause() {
    import('./audio').then(({ suspendAudio }) => suspendAudio(true, 'portal'));   // DareHop pause stops all sound
    const g = game;
    if (!g) return;
    if (!g.scene.isActive('Play')) return;   // DareHop's pause only matters while a level is being played
    const play = g.scene.getScene('Play') as unknown as { onPlatformPause?: () => void };
    play?.onPlatformPause?.();
  },
  resume() {
    // Pause stays open until the player resumes; sound comes back now
    import('./audio').then(({ suspendAudio }) => suspendAudio(false, 'portal'));
  },
};
