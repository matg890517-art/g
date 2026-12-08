import '@fontsource/fredoka/latin-400.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import './ui/style.css';
import { Game } from './game';
import { Platform } from './platform/platform';
import { installHelper } from './test-tools/helper';
import { ART_FILES } from './ui/views';
import { hashToQuery, NO_SWITCHES, readSwitches } from './test-tools/switches';

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

async function boot() {
  const root = document.getElementById('app')!;
  const ui = document.getElementById('ui')!;
  const platform = new Platform();
  platform.loading(0.1);
  if (!hasWebGL()) {
    ui.innerHTML = '<div class="screen"><div class="panel"><h2>WebGL needed</h2><p>This game needs WebGL (3D graphics). Please try another browser or turn on hardware acceleration.</p></div></div>';
    platform.loading(1);
    return;
  }
  // Art for menus and popups: load it now so no popup shows half-drawn.
  const art = Promise.all(ART_FILES.map((src) => new Promise<void>((done) => { const im = new Image(); im.onload = im.onerror = () => done(); im.src = src; })));
  await platform.init();
  platform.loading(0.4);
  await art;
  const save = await platform.load();
  platform.loading(0.7);
  // Test switches never apply for real players on DareHop.
  const sw = platform.env === 'portal' ? NO_SWITCHES : readSwitches(location.search + '&' + (location.hash.includes('=') ? location.hash.slice(1) : hashToQuery(location.hash)));
  const game = new Game(root, ui, platform, save, sw);
  if (platform.env !== 'portal') installHelper(game);
  platform.loading(1);
  if (sw.mode === 'classic') {
    if (sw.diff) save.classic.difficulty = sw.diff;
    if (sw.games) save.classic.bestOf = sw.games;
    game.startClassic();
  } else if (sw.mode === 'career') {
    if (sw.games) save.career.bestOf = sw.games;
    game.startCareer();
  } else if (sw.mode === 'target') game.startTarget();
  else if (sw.mode === 'bugs') game.startBugs();
  else if (sw.level) game.startArcade(sw.level);
  else game.show('home');
}

void boot();
