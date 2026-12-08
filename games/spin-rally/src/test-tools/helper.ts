// Console helper: window.__pong. Installed locally and on the playable test link, not for real players on DareHop.
import { LEVEL_COUNT } from '../core/content';
import type { Game } from '../game';

export function installHelper(game: Game) {
  const h = {
    app: game,
    get save() { return game.save; },
    get match() { return game.match; },
    /** Opens every level in Level Select (the save is not changed). */
    unlockAll() { game.unlockAll = true; return 'All levels open in Level Select (save unchanged).'; },
    /** Starts arcade level n (1–15). */
    goto(n: number) { game.startArcade(Math.max(1, Math.min(LEVEL_COUNT, n))); return `Level ${n}`; },
    /** Classic match with the current settings. */
    classic() { game.startClassic(); return 'Classic match'; },
    win() { game.forceWin(); return 'Won'; },
    lose() { game.forceLose(); return 'Lost (arcade: a point to the CPU; arcade levels cannot be lost)'; },
    point(side: 'you' | 'cpu' = 'you') { game.forcePoint(side); return `Point to ${side}`; },
    setCoins(n: number) { game.platform.setCoins(game.save, Math.max(0, Math.floor(n))); void game.platform.save(game.save); return game.platform.coins(game.save); },
    resetSave() { game.resetSave(); game.show('home'); return 'Save reset'; },
    autoplay(on = true) { game.setAutoplay(on); return `Autoplay ${on ? 'on' : 'off'}`; },
    speed(n = 1) { game.speed = Math.max(1, Math.min(8, Math.floor(n))); return `Speed x${game.speed}`; },
  };
  (window as unknown as { __pong: typeof h }).__pong = h;
}
