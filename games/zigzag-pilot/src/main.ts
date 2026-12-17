/** Zigzag Pilot — entry point: DareHop handshake, save, fonts, then the Phaser game. */
import Phaser from 'phaser';
import { app, sizeFor } from './app';
import { audio } from './audio';
import { Store } from './engine/store';
import { freezeScenes, wireHost } from './host';
import { platform } from './platform';
import { BootScene } from './scenes/Boot';
import { MenuScene } from './scenes/Menu';
import { PlayScene } from './scenes/Play';
import { installTestHelpers } from './testhelpers';
import { VERSION, test } from './testtools';

export { VERSION };

platform.loading(0); // allowed before init

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

function noWebGL() {
  const el = document.getElementById('nowebgl');
  if (el) el.style.display = 'flex';
  platform.loading(1);
}

async function start() {
  const backend = await platform.init();
  if (!hasWebGL()) { noWebGL(); return; }
  app.store = new Store(backend);
  await app.store.load();
  // 1.2: signed in on DareHop with the Coins grant → the coins are DareHop Coins.
  if (platform.dareCoins) {
    const balance = await platform.getCoins();
    if (balance !== null) app.store.useDareCoins(balance);
  }
  app.applyAudio();
  // DareHop pause / resume (or a hidden tab): silence audio, freeze the run and the scenes.
  let game: Phaser.Game | null = null;
  wireHost(() => PlayScene.current, () => { if (game) freezeScenes(game); });
  // Fonts (Baloo 2, SIL OFL) before any text is drawn; never wait more than 3 s.
  await Promise.race([
    Promise.all([document.fonts.load("800 40px ZPX"), document.fonts.load("600 40px ZPS")]).catch(() => undefined),
    new Promise((r) => setTimeout(r, 3000)),
  ]);
  const s = sizeFor(window.innerWidth, window.innerHeight);
  let g: Phaser.Game;
  try {
    g = game = new Phaser.Game({
      type: Phaser.WEBGL,
      parent: 'game',
      width: s.w,
      height: s.h,
      backgroundColor: '#0b0830',
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      audio: { noAudio: true },
      input: { activePointers: 4 },
      render: { antialias: true, powerPreference: 'high-performance' },
      fps: { target: 60 },
      banner: false,
      scene: [BootScene, MenuScene, PlayScene],
    });
  } catch {
    noWebGL();
    return;
  }
  g.events.on('prestep', () => freezeScenes(g));
  // 1.2 test helper window.__zp (locally and on the test link; never on DareHop for real players).
  if (test.allowed) installTestHelpers(g);
  // Coin balance updates (a save came back from DareHop, a Coin package was bought) → every coin pill.
  app.store.onCoins = (c) => g.events.emit('coins', c);
  // The layout switches when the window turns.
  let last = `${s.w}x${s.h}`;
  const onResize = () => {
    const n = sizeFor(window.innerWidth, window.innerHeight);
    const key = `${n.w}x${n.h}`;
    if (key === last) { g.scale.refresh(); return; }
    last = key;
    g.scale.setGameSize(n.w, n.h);
    g.events.emit('relayout');
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 150));
  // Audio needs a user gesture.
  const unlock = () => audio.unlock();
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
}

void start();
