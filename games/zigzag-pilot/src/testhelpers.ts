/**
 * 1.2 console helper window.__zp (project rule TEST TOOLS). Installed only where test tools are
 * allowed (locally, the playable test link, DareHop preview) — never on DareHop for real players.
 *
 *   __zp.goto(12)      open Classic level 12
 *   __zp.win()         clear the level being played
 *   __zp.lose()        crash where the ship is
 *   __zp.unlockAll()   every level open in Level Select (TEST MODE; the save is not changed)
 *   __zp.setCoins(500) set the coin count (kept in the save)
 *   __zp.resetSave()   back to a new player's save
 *   __zp.status()      sound, pause, mute, gameplay, login (what DareHop's events did)
 *   __zp.app / .save / .game / .audio
 */
import Phaser from 'phaser';
import { app } from './app';
import { audio } from './audio';
import { type SaveData, defaultSave } from './engine/save';
import { platform } from './platform';
import { PlayScene } from './scenes/Play';
import { test } from './testtools';

export function installTestHelpers(game: Phaser.Game) {
  test.onChange = () => game.events.emit('relayout');
  const active = () => game.scene.getScenes(true)[0] as Phaser.Scene | undefined;
  const coinsChanged = () => { app.persist(); game.events.emit('coins', app.save.coins); };
  const zp = {
    game, app, audio, test,
    get save() { return app.save; },
    status() {
      const play = PlayScene.current;
      return {
        sound: audio.status, playing: platform.isPlaying, paused: platform.paused, muted: platform.muted, signedIn: platform.signedIn, loginOpen: platform.loginOpen,
        scenes: ['boot', 'menu', 'play'].filter((k) => game.scene.isActive(k) || game.scene.isPaused(k)).map((k) => `${k}: ${game.scene.isPaused(k) ? 'frozen' : 'running'}`),
        shipX: play?.shipX ?? null,
      };
    },
    goto(n: number) {
      if (PlayScene.current && game.scene.isActive('play')) { PlayScene.current.testGoto(n); return `level ${n}`; }
      active()?.scene.start('play', { mode: 'classic', level: Math.max(1, Math.floor(n)) });
      return `level ${n}`;
    },
    win() { return PlayScene.current && game.scene.isActive('play') ? PlayScene.current.testWin() : false; },
    lose() { return PlayScene.current && game.scene.isActive('play') ? PlayScene.current.testLose() : false; },
    unlockAll() { if (!test.mode) test.toggle(); return 'TEST MODE on: every level open'; },
    setCoins(n: number) {
      // DareHop Coins are real money outside test mode: never changed from here.
      if (app.store.dare && platform.environment !== 'test') return 'Coins are DareHop Coins here: not changed';
      app.save.coins = Math.max(0, Math.floor(n)); coinsChanged(); return app.save.coins;
    },
    resetSave() {
      const keep: Partial<SaveData> = { sound: app.save.sound, music: app.save.music };
      if (app.store.dare) Object.assign(keep, { coins: app.save.coins, coinsMoved: true }); // DareHop Coins stay
      Object.assign(app.save, defaultSave(), keep);
      coinsChanged();
      active()?.scene.start('menu', { view: 'home' });
      return 'save reset';
    },
  };
  (window as unknown as { __zp: typeof zp }).__zp = zp;
}
