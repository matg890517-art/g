import Phaser from 'phaser';
import { app } from './app';
import { wallet } from './coins';
import { LEVEL_COUNT } from './rules/levels';
import { audioState } from './audio';
import { getProgress, resetProgress, saveProgress } from './save';
import { tester } from './tester';
import { hooks, setGame } from './main-hooks';
import { platform } from './platform/darehop';
import { Boot, Loading } from './scenes/Loading';
import { Home } from './scenes/Home';
import { LevelSelect } from './scenes/LevelSelect';
import { Play } from './scenes/Play';
import { HowTo } from './scenes/HowTo';
import { Settings } from './scenes/Settings';
import { LAND, PORT } from './ui/theme';

export { VERSION } from './version';

async function loadFonts() {
  const faces = [
    new FontFace('Baloo2', 'url(fonts/baloo-2-latin-800-normal.woff2)', { weight: '800' }),
    new FontFace('Baloo2', 'url(fonts/baloo-2-latin-600-normal.woff2)', { weight: '600' }),
  ];
  await Promise.all(faces.map(async (f) => {
    try { document.fonts.add(await f.load()); } catch (e) { console.warn('[stretchbug] font failed', e); }
  }));
}

const isLandscape = () => window.innerWidth >= window.innerHeight;

function webglOk(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl') || c.getContext('experimental-webgl'));
  } catch { return false; }
}

class Start extends Phaser.Scene {
  constructor() { super('Start'); }
  create() { this.scene.start('Boot'); }
}

async function main() {
  if (!webglOk()) {
    document.getElementById('nowebgl')?.classList.add('show');
    platform.loading(1);
    return;
  }
  platform.loading(0.05);
  await loadFonts();
  await platform.init({
    mute: hooks.mute,
    pause: hooks.pause,
    resume: hooks.resume,
  });
  let land = isLandscape();
  app.land = land;
  const size = land ? LAND : PORT;
  const game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: 'game',
    width: size.w,
    height: size.h,
    backgroundColor: '#5a9a4a',
    banner: false,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true, roundPixels: false },
    fps: { target: 60 },
    input: { activePointers: 2 },
    audio: { noAudio: true },
    scene: [Start, Boot, Loading, Home, LevelSelect, Play, HowTo, Settings],
  });
  setGame(game);
  installTestConsole(game);

  window.addEventListener('resize', () => {
    const next = isLandscape();
    if (next === land) return;
    land = next;
    app.land = land;
    const s = land ? LAND : PORT;
    game.scale.setGameSize(s.w, s.h);   // resize() is for NONE mode; in FIT it kept the old aspect
    // FIT keeps the old display size after a resize to the other aspect (the canvas showed a squashed strip after
    // turning the phone); refresh now and again once the browser has settled its new window size
    game.scale.refresh();
    setTimeout(() => game.scale.refresh(), 150);
    // restart the current scene for the new layout, with the data it was started with (e.g. Settings { from: 'Play' });
    // Play keeps its level (board, tries, help used, what was open) through a snapshot
    const cur = game.scene.getScenes(true)[0];
    const key = cur?.scene.key;
    if (key && key !== 'Boot' && key !== 'Loading' && key !== 'Start') {
      if (key === 'Play') (cur as unknown as { snapshot: () => void }).snapshot();
      game.scene.start(key, cur.sys.settings.data);
    }
  });
}

/** window.__sb, the test console (project rule TEST TOOLS). Not installed on DareHop. */
function installTestConsole(game: Phaser.Game) {
  if (!tester.allowed) return;
  type PlayTest = Phaser.Scene & { testSolve: () => Promise<void>; testLose: () => void };
  const play = () => game.scene.getScene('Play') as PlayTest;
  const startLevel = (n: number) => {
    app.levelId = Math.max(1, Math.min(LEVEL_COUNT, Math.floor(n)));
    app.resume = null;
    for (const s of game.scene.getScenes(true)) if (s.scene.key !== 'Play') s.scene.stop();
    game.scene.start('Play');
  };
  (window as unknown as Record<string, unknown>).__sb = {
    app,
    get save() { return getProgress(); },
    tester,
    /** every level open (tester mode on; the save is not changed) */
    unlockAll() { tester.set(true); const cur = game.scene.getScenes(true)[0]; if (cur) game.scene.start(cur.scene.key, cur.sys.settings.data); return 'tester mode on'; },
    goto(n: number) { startLevel(n); return `level ${app.levelId}`; },
    /** solve the open level (plays the solution, then Level Complete) */
    win() { const p = play(); if (!p.scene.isActive()) return 'open a level first'; void p.testSolve(); return 'solving'; },
    /** make the open level stuck */
    lose() { const p = play(); if (!p.scene.isActive()) return 'open a level first'; p.testLose(); return 'stuck'; },
    setCoins(n: number) { wallet.testSet(n); void saveProgress(); return wallet.balance; },
    /** DareHop's Coins, login and pause as the game sees them */
    wallet,
    platform,
    /** what can be heard: audio clock state, master level (0 = muted), held by DareHop's pause or a hidden tab */
    get sound() { return audioState(); },
    game,
    async resetSave() { await resetProgress(); tester.set(false); location.reload(); },
  };
  console.info('[Stretchbug] test console: __sb.goto(12), __sb.win(), __sb.lose(), __sb.unlockAll(), __sb.setCoins(500), __sb.sound, __sb.resetSave()');
}

main();

// Dev only (never in the build): render the background music offline for listening previews.
// Used by the preview script: window.__renderMusic('menu' | 'play', seconds) → base64 16-bit stereo WAV.
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__renderMusic = async (name: 'menu' | 'play', seconds: number, only?: number) => {
    const { renderSong } = await import('./music/player');
    const url = name === 'menu' ? (await import('./assets/music/bgm_menu.mid?inline')).default : (await import('./assets/music/bgm_play.mid?inline')).default;
    const buf = await (await fetch(url)).arrayBuffer();
    const { SONG_GAIN } = await import('./audio');
    const ab = await renderSong(buf, seconds, 44100, only, SONG_GAIN[name]);
    const n = ab.length, chs = [ab.getChannelData(0), ab.getChannelData(1)];
    let peak = 0, sum = 0;
    const pcm = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) {
      const v = chs[c][i]; peak = Math.max(peak, Math.abs(v)); sum += v * v;
      pcm[i * 2 + c] = Math.max(-1, Math.min(1, v)) * 32767;
    }
    const head = new DataView(new ArrayBuffer(44));
    const w = (o: number, s: string) => { for (let i = 0; i < 4; i++) head.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); head.setUint32(4, 36 + pcm.byteLength, true); w(8, 'WAVE'); w(12, 'fmt ');
    head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 2, true); head.setUint32(24, ab.sampleRate, true);
    head.setUint32(28, ab.sampleRate * 4, true); head.setUint16(32, 4, true); head.setUint16(34, 16, true); w(36, 'data');
    head.setUint32(40, pcm.byteLength, true);
    const bytes = new Uint8Array(44 + pcm.byteLength);
    bytes.set(new Uint8Array(head.buffer), 0); bytes.set(new Uint8Array(pcm.buffer), 44);
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { wav: btoa(bin), peak, rms: Math.sqrt(sum / (n * 2)) };
  };
}
