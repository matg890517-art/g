// Ludo — entry point. Phaser 4 game at the design size of the current orientation
// (1920x1080 landscape or 1080x1920 portrait), scaled to fit the window.

import Phaser from 'phaser';
import { app } from './app';
import { hooks, setGame } from './main-hooks';
import { platform } from './platform/darehop';
import { Decide } from './scenes/Decide';
import { Game } from './scenes/Game';
import { Home } from './scenes/Home';
import { Boot, Loading } from './scenes/Loading';
import { Overlay } from './scenes/Overlay';
import { Result } from './scenes/Result';
import { Setup } from './scenes/Setup';
import { LAND, PORT } from './ui/theme';

export { VERSION } from './version';

async function loadFonts() {
  const faces = [
    new FontFace('Baloo2', 'url(fonts/baloo-2-latin-800-normal.woff2)', { weight: '800' }),
    new FontFace('Baloo2', 'url(fonts/baloo-2-latin-600-normal.woff2)', { weight: '600' }),
  ];
  await Promise.all(faces.map(async (f) => {
    try { document.fonts.add(await f.load()); } catch (e) { console.warn('[ludo] font failed', e); }
  }));
}

const isLandscape = () => window.innerWidth >= window.innerHeight;

class Start extends Phaser.Scene {
  constructor() { super('Start'); }
  create() {
    this.scene.launch('Overlay');
    this.scene.start('Boot');
  }
}

const NO_WEBGL = 'This game needs WebGL. Please try another browser or turn on hardware acceleration.';

/** WebGL 2 or 1 is available (the game draws with WebGL only). */
function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Shows the no-WebGL message in #game and lets DareHop hide its loading bar. No network calls. */
function showNoWebGL() {
  const root = document.getElementById('game');
  if (root) {
    root.innerHTML = '';
    const box = document.createElement('div');
    box.setAttribute('role', 'alert');
    Object.assign(box.style, {
      position: 'absolute', inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '24px', boxSizing: 'border-box', textAlign: 'center',
    } as CSSStyleDeclaration);
    const msg = document.createElement('p');
    msg.textContent = NO_WEBGL;
    Object.assign(msg.style, {
      maxWidth: '520px', margin: '0', padding: '24px 28px', borderRadius: '24px', background: '#fff3dc',
      border: '5px solid #8a1d14', color: '#3a2a20', font: `800 22px/1.35 Baloo2, Arial, sans-serif`,
    } as CSSStyleDeclaration);
    box.appendChild(msg);
    root.appendChild(box);
  }
  platform.loading(1);
  platform.ready();
}

async function main() {
  platform.loading(0.05);
  await loadFonts();
  if (!hasWebGL()) { showNoWebGL(); return; }
  let land = isLandscape();
  const size = land ? LAND : PORT;
  let game: Phaser.Game;
  try {
    game = new Phaser.Game({
      // WebGL only: nine-sliced buttons and ribbons don't draw in Phaser's Canvas renderer.
      type: Phaser.WEBGL,
      parent: 'game',
      width: size.w,
      height: size.h,
      backgroundColor: '#3d8fe0',
      banner: false,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      render: { antialias: true, roundPixels: false },
      // ?speed=N changes the frame step later, once the SDK says whether test tools are allowed (testtools.ts).
      fps: { target: 60 },
      input: { activePointers: 2 },
      // Sound is our own Web Audio (src/audio.ts); Phaser's sound manager is not used.
      audio: { noAudio: true },
      scene: [Start, Boot, Loading, Home, Setup, Decide, Game, Result, Overlay],
    });
  } catch (e) {
    console.warn('[ludo] could not start:', e);
    showNoWebGL();
    return;
  }
  setGame(game);

  const check = () => {
    // Don't flip while a name is being typed: the phone keyboard shrinks the window.
    if (document.activeElement instanceof HTMLInputElement) return;
    const l = isLandscape();
    if (l === land) return;
    land = l;
    const s = l ? LAND : PORT;
    game.scale.setGameSize(s.w, s.h);
  };
  window.addEventListener('resize', check);
  window.addEventListener('orientationchange', () => setTimeout(check, 200));

  // Outside DareHop, a hidden tab pauses too (inside DareHop the SDK sends pause/resume).
  document.addEventListener('visibilitychange', () => {
    if (platform.mode === 'sdk') return;
    if (document.hidden) hooks.pause(); else hooks.resume();
  });
}

void main();
