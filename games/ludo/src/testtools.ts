// Test tools: the ?speed=N switch and the window.__ludo console helper. They work without the SDK, in DareHop's
// test mode and in "preview" hosts (DareHop console preview, the test portal); they are off only on DareHop's
// player site (SDK environment "portal"). Applied after platform.init(), once the environment is known.
import type Phaser from 'phaser';
import { app } from './app';
import { audio } from './audio';
import { platform } from './platform/darehop';
import { VERSION } from './version';

/** false on DareHop's player site (real players): no switches, no console helper. */
export function testToolsAllowed(): boolean {
  return platform.mode !== 'sdk' || platform.environment !== 'portal';
}

/** ?speed=N: matches run N times faster (1 when off or not allowed). */
export function speedSwitch(): number {
  if (!testToolsAllowed()) return 1;
  return Math.max(1, Number(new URLSearchParams(location.search).get('speed')) || 1);
}

export function applyTestTools(game: Phaser.Game) {
  if (!testToolsAllowed()) return;
  if (new URLSearchParams(location.search).has('speed')) {
    // Real time per frame even when a test browser renders slowly.
    const loop = game.loop as unknown as { smoothStep: boolean; minFps: number; _min: number };
    loop.smoothStep = false;
    loop.minFps = 1;
    loop._min = 1000;
  }
  (window as unknown as { __ludo?: unknown }).__ludo = { game, app, audio, version: VERSION };
}
