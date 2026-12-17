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
    /** Starts arcade level n (1–50). */
    goto(n: number) { game.startArcade(Math.max(1, Math.min(LEVEL_COUNT, n))); return `Level ${n}`; },
    /** Quick match (classic) with the current settings. */
    classic() { game.startClassic(); return 'Quick match'; },
    /** Career: plays the current round against its opponent. */
    career() { game.startCareer(); return `Career season ${game.save.career.season + 1}, round ${game.save.career.round}`; },
    /** Target challenge run. */
    target() { game.startTarget(); return 'Target challenge'; },
    /** Bug Squash run. */
    bugs() { game.startBugs(); return 'Bug Squash'; },
    /** Ends a challenge run now, or wins the match / level. */
    win() { game.forceWin(); return 'Won'; },
    lose() { game.forceLose(); return 'Lost (arcade: a point to the CPU, levels cannot be lost; challenges: the run ends)'; },
    point(side: 'you' | 'cpu' = 'you') { game.forcePoint(side); return `Point to ${side}`; },
    setCoins(n: number) { game.platform.setCoins(game.save, Math.max(0, Math.floor(n))); void game.platform.save(game.save); return game.platform.coins(game.save); },
    /** Opens the Coin shop (from the menus). */
    coins() { if (game.mode.kind !== 'menu') return 'Only from the menus'; void game.openCoins(); return 'Coin shop'; },
    /** Pause, mute, login and sound state. */
    host() { return game.hostState(); },
    resetSave() { game.resetSave(); game.show('home'); return 'Save reset'; },
    autoplay(on = true) { game.setAutoplay(on); return `Autoplay ${on ? 'on' : 'off'}`; },
    speed(n = 1) { game.speed = Math.max(1, Math.min(8, Math.floor(n))); return `Speed x${game.speed}`; },
  };
  (window as unknown as { __pong: typeof h }).__pong = h;
}
