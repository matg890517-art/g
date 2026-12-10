import Phaser from 'phaser';
import { CRASH_REVEAL_SECONDS } from './crash.ts';
import { createStage } from './stage.ts';
import { loadAssets } from './vehicles.ts';
import { connect } from './platform.ts';
import { QUEUE_MODELS, Traffic } from './traffic.ts';
import './style.css';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id)! as T;
const board = el('board');
const launch = el<HTMLButtonElement>('launch');
const pause = el<HTMLButtonElement>('pause');
const overlay = el('overlay');
const action = el<HTMLButtonElement>('action');
const count = el('queue-count');
const status = el('status');
const statusText = el('status-text');
const hintText = el('hint-text');
const dots = QUEUE_MODELS.map(() => el('queue-dots').appendChild(document.createElement('i')));
const traffic = new Traffic();

async function boot() {
  let hostPaused = false;
  let userPaused = false;
  let onPauseChange = () => {};
  const platform = await connect(paused => {
    hostPaused = paused;
    onPauseChange();
  });
  platform.loading(0.2);
  let stage: ReturnType<typeof createStage>;
  try {
    stage = createStage(el('canvas'), await loadAssets(), traffic);
  } catch (error) {
    platform.loading(1);
    throw error;
  }

  const params = new URLSearchParams(location.search);
  const testTools = platform.environment !== 'portal';
  const autoplay = testTools && params.has('autoplay');
  const speed = testTools ? Math.max(1, Math.min(8, Number(params.get('speed')) || 1)) : 1;
  let lastScreen = '';
  let lastStatus = '';
  let lastQueue = -1;
  let outcomeHandled = false;
  let crashElapsed = 0;
  const running = () => !hostPaused && !userPaused && !document.hidden && traffic.state === 'playing';

  const sync = () => {
    const revealingCrash = traffic.state === 'failed' && crashElapsed < CRASH_REVEAL_SECONDS;
    const screen = revealingCrash ? '' : traffic.state !== 'playing' ? traffic.state : (hostPaused || userPaused ? 'paused' : '');
    if (screen !== lastScreen) {
      lastScreen = screen;
      overlay.hidden = !screen;
      overlay.dataset.screen = screen;
      if (screen) {
        const [icon, title, detail, button] = screen === 'complete'
          ? ['✓', 'Loop complete', 'All seven cars merged safely.', 'Play again']
          : screen === 'failed'
            ? ['!', 'Collision', 'Two cars got too close on the loop.', 'Retry']
            : ['Ⅱ', 'Paused', hostPaused ? 'Resume in DareHop to continue.' : 'Traffic will resume where you left it.', 'Resume'];
        el('result-icon').textContent = icon;
        el('message').textContent = title;
        el('detail').textContent = detail;
        action.textContent = button;
        action.hidden = screen === 'paused' && hostPaused;
        if (!action.hidden) action.focus({ preventScroll: true });
      }
    }
    if (screen === 'paused') {
      action.hidden = hostPaused;
      el('detail').textContent = hostPaused ? 'Resume in DareHop to continue.' : 'Traffic will resume where you left it.';
    }
    const playable = running();
    platform.gameplay(playable);
    launch.disabled = !playable || !traffic.queue.length;
    pause.disabled = !playable;
    board.dataset.playing = String(playable);
    if (lastQueue !== traffic.queue.length) {
      lastQueue = traffic.queue.length;
      count.textContent = String(lastQueue);
      dots.forEach((dot, i) => dot.toggleAttribute('data-sent', i >= lastQueue));
    }
    const state = (revealingCrash ? 'failed' : screen) || traffic.feedback?.kind || (traffic.safe ? 'safe' : traffic.ready ? 'wait' : 'merging');
    if (lastStatus !== state) {
      lastStatus = state;
      const labels: Record<string, string> = {
        safe: 'Gap open', accepted: 'Car released', wait: 'Wait for a gap', buffered: 'Release queued',
        merging: 'Merging…', paused: 'Paused', failed: 'Collision', complete: 'Loop complete',
      };
      status.dataset.state = state;
      statusText.textContent = labels[state];
    }
    if (traffic.state !== 'playing' && !outcomeHandled) {
      outcomeHandled = true;
      platform.finish(QUEUE_MODELS.length - traffic.queue.length - Number(!!traffic.entering));
    }
  };

  const request = () => {
    if (!running()) return;
    traffic.request();
    sync();
  };

  board.addEventListener('click', event => { if (!overlay.contains(event.target as Node)) request(); });
  launch.addEventListener('click', request);
  pause.addEventListener('click', () => {
    userPaused = true;
    sync();
  });
  const retry = () => {
    if (hostPaused) return;
    if (traffic.state === 'playing') {
      userPaused = false;
    } else {
      traffic.reset();
      crashElapsed = 0;
      stage.reset();
      outcomeHandled = false;
      platform.start();
    }
    sync();
    launch.focus({ preventScroll: true });
  };
  action.addEventListener('click', retry);
  window.addEventListener('keydown', event => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (['Space', 'Enter'].includes(event.code) && !(event.target instanceof HTMLButtonElement) && running()) {
      event.preventDefault();
      request();
    }
  });
  onPauseChange = sync;
  document.addEventListener('visibilitychange', sync);
  if (matchMedia('(pointer: coarse)').matches) hintText.textContent = 'Tap the board or Release car when a gap opens.';
  if (testTools) {
    Object.defineProperty(window, '__loopline', {
      configurable: true,
      value: {
        traffic, retry,
        collide() {
          if (traffic.state === 'playing') traffic.loop[1].distance = traffic.loop[0].distance + 0.95;
        },
      },
    });
  }

  class LooplineScene extends Phaser.Scene {
    create() {
      stage.render();
      platform.loading(1);
      platform.start();
      overlay.hidden = true;
      sync();
    }

    update(_time: number, delta: number) {
      if (running()) {
        const dt = Math.min(delta / 1000, 0.05);
        for (let i = 0; i < speed; i++) traffic.update(dt * Math.min(1, speed - i));
        if (autoplay && traffic.safe) traffic.request();
      }
      if (traffic.state === 'failed' && !hostPaused && !document.hidden) {
        crashElapsed += Math.min(delta / 1000, 0.05);
      }
      sync();
      stage.render(crashElapsed);
    }
  }

  const engine = new Phaser.Game({
    type: Phaser.HEADLESS,
    parent: 'clock',
    width: 1,
    height: 1,
    banner: false,
    audio: { noAudio: true },
    scene: LooplineScene,
  });
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    platform.gameplay(false);
    engine.destroy(true);
    stage.dispose();
  });
}

void boot().catch(error => {
  console.error(error);
  el('message').textContent = 'Traffic could not load';
  el('detail').textContent = 'Check WebGL support and reload the page.';
  action.textContent = 'Reload';
  action.hidden = false;
  action.addEventListener('click', () => location.reload(), { once: true });
});
