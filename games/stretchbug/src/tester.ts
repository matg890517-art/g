import Phaser from 'phaser';
import { platform } from './platform/darehop';

/**
 * Test tools (project rule "TEST TOOLS", since 1.3.6/1.3.7). Everything here is ignored when the game runs on
 * DareHop with the real SDK, so players can't use it and a real save never changes.
 *
 * URL switches (combine with &):
 *   ?unlock      every pack and level open in Level Select (the save is not changed); turns on tester mode
 *   ?level=N     start straight in level N (1-100)
 *   ?autoplay    the bug solves each level by itself, then goes on to the next one (watch the whole game)
 *   ?speed=N     run animations and timers N times faster (1-8)
 *   ?bg=flat     lighter graphics (Flowers off: fewer flower effects) for slow computers
 *   (?seed is not used: Stretchbug has no randomness that changes play.)
 * Tester mode (?unlock, or 5 taps on the version number in Settings): free Undo/Hint and a TEST bar in levels
 *   with ◀ Prev · Solve · Next ▶ (keys [ ] Enter).
 * Console: window.__sb (see main.ts) — app, save, unlockAll(), goto(n), win(), lose(), setCoins(n), resetSave().
 */
const KEY = 'stretchbug:tester';
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const num = (k: string) => { const v = Number(q.get(k)); return Number.isFinite(v) && v > 0 ? v : 0; };

export const tester = {
  /** false on DareHop's player site (real SDK, environment "portal"): no switches, no tester mode, no console helper.
   *  Allowed without the SDK, in the SDK's debug mode, and in "preview" hosts (console preview, our test portal). */
  get allowed(): boolean { return !platform.sdk || platform.environment !== 'portal'; },
  /** tester mode: all levels open, free Undo/Hint, TEST bar */
  get on(): boolean {
    if (!this.allowed) return false;
    if (q.has('unlock')) return true;
    try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
  },
  set(on: boolean) { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* */ } },
  /** ?level=N (0 = not given) */
  get startLevel(): number { return this.allowed ? Math.floor(num('level')) : 0; },
  get autoplay(): boolean { return this.allowed && q.has('autoplay'); },
  get speed(): number { return this.allowed ? Math.min(8, Math.max(1, num('speed') || 1)) : 1; },
  get flat(): boolean { return this.allowed && q.get('bg') === 'flat'; },
  /** Call in every scene's create(): ?speed makes tweens and timers faster. */
  applySpeed(scene: Phaser.Scene) {
    const s = this.speed;
    if (s === 1) return;
    scene.tweens.timeScale = s;
    scene.time.timeScale = s;
  },
};
