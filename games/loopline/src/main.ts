import { exitColor } from './exit-colors.ts';
import { deliveryHelp, helpPages, taxiHelp } from './help.ts';
import { renderHelpCard } from './help-deck.ts';
import { renderSkinList } from './skin-list.ts';
import { createImpactAudio } from './audio.ts';
import Phaser from 'phaser';
import { CRASH_REVEAL_SECONDS } from './crash.ts';
import { createStage, type ViewAction } from './stage.ts';
import { loadAssets } from './vehicles.ts';
import { connect } from './platform.ts';
import { createLevelBreak } from './level-break.ts';
import { Traffic } from './traffic.ts';
import { levels, rewards, type Model } from './levels.ts';
import { highestUnlocked, markComplete, readProgress } from './progress.ts';
import './style.css';
import './map-polish.css';
import './game-nav.css';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id)! as T;
const button = (id: string) => el<HTMLButtonElement>(id);
const board = el('board');
const launch = button('launch');
const pause = button('pause');
const mapToggle = button('map-toggle');
const gameNav = el('game-nav');
const mapBack = button('map-back');
const viewToggle = button('view-toggle');
const cameraControls = el('camera-controls');
const levelMap = el('level-map');
const playNext = button('play-next');
const overlay = el('overlay');
const action = button('action');
const restart = button('restart');
const count = el('queue-count');
const progressKey = 'darehop.loopline.progress';
const traffic = new Traffic();
const motion = matchMedia('(prefers-reduced-motion: reduce)');

const vehicleIntroductions: Record<number, readonly [string, string]> = {
  1:['Sedan','Tap to merge. Avoid crashes.'],
  2:['SUV','Uses the same merge rules as the sedan.'],
  6:taxiHelp,
  10:['Police','Sends the nearest unmarked normal car ahead to the exit, then takes its own exit.'],15:['Ambulance','Takes the first available exit.'],
  20:['Fire truck','Sends up to two unmarked normal cars ahead to the exit.'],
  21:['Exit-sign car','Cars painted to match the exit sign leave at the first available exit.'],25:deliveryHelp,
  30:['Garbage truck','Sends the nearest unmarked normal car behind to the exit.'],35:['Heavy truck','Needs a bigger gap.'],
};

async function boot() {
  let hostPaused = false;
  let userPaused = false;
  let onPauseChange = () => {};
  const audio = createImpactAudio();
  let hostMuted = false;
  let soundOff = false;
  let onMap = true;
  const lesson = el<HTMLDialogElement>('lesson-dialog');
  const garage = el<HTMLDialogElement>('garage-dialog');
  let hitStop = 0;
  let playedImpacts = 0;
  function syncSound() { audio.mute(hostMuted || hostPaused || userPaused || soundOff || onMap || lesson.open || garage.open || document.hidden); }
  const platform = await connect(paused => {
    hostPaused = paused;
    syncSound();
    onPauseChange();
  }, muted => { hostMuted = muted; syncSound(); });
  platform.loading(0.2);
  let stage: ReturnType<typeof createStage>;
  const levelBreak = createLevelBreak(() => platform.adBreak('level_end'), () => onPauseChange());
  levelBreak.hostPause(hostPaused);
  const params = new URLSearchParams(location.search);
  const testTools = platform.environment !== 'portal';
  const testUnlock = testTools && params.has('unlock');
  const selectedTestLevel = testTools ? levels.find(level => level.id === Number(params.get('level'))) : undefined;
  const autoplay = testTools && params.has('autoplay');
  let autoReleases = autoplay;
  const practice = testUnlock || !!selectedTestLevel || autoplay;
  const speed = testTools ? Math.max(1, Math.min(8, Number(params.get('speed')) || 1)) : 1;
  let saved: string | null = null;
  try { saved = localStorage.getItem(progressKey); } catch { /* storage disabled */ }
  const progress = readProgress(saved);
  const game = document.querySelector<HTMLElement>('.game')!;
  const skinPicker = el('skin-picker');
  const skinPrevious = button('skin-prev');
  const skinNext = button('skin-next');
  const levelChip = el('level-chip');
  const splash = button('splash');
  const splashBrand = el('splash-brand');
  const tapStart = el('tap-start');
  const identity = el('identity');
  const mapScroll = el('map-scroll');
  const route = el('route');
  let introPending = false;
  let transition = 0;
  let pinnedLevel: number | undefined;
  const garageButton = button('garage');
  const vehicleHelp = button('vehicle-help');
  let tutorialLevel: number | undefined;
  let roundOpen = false;
  let playedSeconds = 0;
  let lastScreen = '';
  let lastQueue = -1;
  const running = () => !introPending && !onMap && !hostPaused && !userPaused && !lesson.open && !garage.open && !document.hidden && traffic.state === 'playing';
  const nextLevel = () => practice ? Math.min(traffic.level.id + 1, levels.length) : highestUnlocked(progress);

  function save() {
    if (practice) return;
    try { localStorage.setItem(progressKey, JSON.stringify(progress)); } catch { /* storage disabled */ }
  }

  function normalSkins(): Model[] {
    const available: Model[] = ['sedan'];
    if (highestUnlocked(progress) >= 2) available.push('suv');
    for (const [at, model, role] of rewards) {
      if (role === 'normal' && progress.completed.includes(at)) available.push(model);
    }
    return available;
  }

  function showSkinPicker() {
    const options = normalSkins();
    const current = progress.skins.normal ?? 'sedan';
    skinPicker.hidden = options.length < 2;
    if (skinPicker.hidden) return;
    const image = el<HTMLImageElement>('quick-skin-preview');
    image.src = stage.preview(current);
    const reward = rewards.find(([, model]) => model === current);
    const label = (reward ? levels[reward[0] - 1].reward : null)
      ?? (current === 'suv' ? 'SUV' : 'Sedan');
    image.alt = label;
    el('skin-pagination').textContent = `${options.indexOf(current) + 1} / ${options.length}`;
  }

  function cycleSkin(step: number) {
    if (!running() || traffic.queue.length < traffic.level.queue.length) return;
    const options = normalSkins();
    if (options.length < 2) return;
    const index = options.indexOf(progress.skins.normal ?? 'sedan');
    const model = options[(index + step + options.length) % options.length];
    if (model === 'sedan') delete progress.skins.normal;
    else progress.skins.normal = model;
    save();
    traffic.applyNormalSkin(progress.skins.normal);
    showSkinPicker();
    stage.render(motion.matches);
  }

  function closeRound(score?: number) {
    if (!roundOpen) return;
    roundOpen = false;
    platform.gameplay(false);
    platform.finish(score);
  }

  function sync() {
    const playable = running();
    platform.gameplay(playable);
    splash.disabled = hostPaused || introPending;
    syncSound();
    if (onMap) { mapBack.disabled = hostPaused; playNext.disabled = hostPaused; return; }
    const firstImpact = traffic.impacts[0];
    const revealingCrash = firstImpact && !motion.matches && traffic.time - firstImpact.time < CRASH_REVEAL_SECONDS;
    const screen = revealingCrash ? '' : traffic.state !== 'playing' ? traffic.state : (hostPaused || userPaused ? 'paused' : '');
    const isPaused = screen === 'paused';
    const remotePause = isPaused && hostPaused;
    game.toggleAttribute('data-paused', isPaused);
    const screenChanged = screen !== lastScreen;
    if (screenChanged) {
      lastScreen = screen;
      overlay.hidden = !screen;
      overlay.dataset.screen = screen;
      el('reward-preview').hidden = true;
      if (screen) {
        const earned = screen === 'complete' && !progress.completed.includes(traffic.level.id)
          ? rewards.find(([id]) => id === traffic.level.id) : undefined;
        if (earned) {
          const preview = el<HTMLImageElement>('reward-preview');
          preview.src = stage.preview(earned[1]);
          preview.alt = traffic.level.reward ?? '';
          preview.hidden = false;
        }
        const finale = traffic.level.id === levels.length;
        const [icon, title, detail, label] = screen === 'complete'
          ? ['✓', finale ? 'LOOPLINE complete' : 'Loop complete',
            finale ? '120 levels cleared.' : traffic.level.reward && !progress.completed.includes(traffic.level.id) ? `New skin unlocked · ${traffic.level.reward}` : `${traffic.level.title} cleared.`, finale ? 'Replay level' : 'You did it!\nTap for the next round.']
          : screen === 'failed' ? ['!', 'Collision', 'Traffic keeps moving until it reaches the wreck.', 'Tap to restart']
            : ['Ⅱ', 'Paused', '', 'Tap to continue'];
        el('result-icon').textContent = icon;
        el('message').textContent = title;
        el('detail').textContent = detail;
        action.textContent = label;
      }
    }
    if (screen) {
      action.hidden = remotePause;
      el('result-icon').hidden = isPaused;
      el('detail').hidden = isPaused && !remotePause;
      if (isPaused) el('detail').textContent = remotePause ? 'Resume in DareHop to continue.' : '';
      if (screenChanged && !action.hidden) action.focus({ preventScroll: true });
    }
    action.disabled = levelBreak.busy;
    const navEnabled = !levelBreak.busy && !introPending && !hostPaused && !userPaused && !lesson.open && !garage.open;
    for (const control of [mapToggle, garageButton, restart, vehicleHelp, button('sound')]) control.disabled = !navEnabled;
    launch.disabled = !playable || !traffic.ready;
    skinPrevious.disabled = skinNext.disabled = !playable || traffic.queue.length < traffic.level.queue.length;
    pause.disabled = !playable;
    viewToggle.disabled = !playable;
    if (!playable && !cameraControls.hidden) showCameraControls(false);
    board.dataset.playing = String(playable);
    if (lastQueue !== traffic.queue.length) {
      lastQueue = traffic.queue.length;
      count.textContent = String(lastQueue);
    }

    if (traffic.state === 'complete' && roundOpen) {
      markComplete(progress, traffic.level.id);
      save();
    }
    if (traffic.state !== 'playing') {
      if (roundOpen) playedSeconds = traffic.time;
      closeRound(traffic.level.queue.length - traffic.queue.length - traffic.entering.length);
    }
  }

  async function flyTo(from: HTMLElement, target: HTMLElement, duration: number) {
    if (motion.matches) return;
    const start = from.getBoundingClientRect();
    const end = target.getBoundingClientRect();
    const dx = end.x + end.width / 2 - start.x - start.width / 2;
    const dy = end.y + end.height / 2 - start.y - start.height / 2;
    await from.animate(
      [{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px) scale(${end.width / start.width}, ${end.height / start.height})` }],
      { duration, easing: 'cubic-bezier(.29,.06,.24,1)', fill: 'forwards' },
    ).finished.catch(() => {});
  }

  async function startLevel(id: number, fromSplash = false) {
    const level = levels[id - 1];
    if (!level || hostPaused || (!practice && id > highestUnlocked(progress))) return;
    const sequence = ++transition;
    levelChip.getAnimations().forEach(animation => animation.cancel());
    if (!fromSplash) {
      splash.hidden = true;
      identity.style.visibility = '';
    }
    const showTitle = !autoplay && pinnedLevel !== id && (id !== 1 || pinnedLevel !== undefined);
    introPending = fromSplash || showTitle;
    closeRound();
    onMap = false;
    userPaused = false;
    lastScreen = 'loading';
    lastQueue = -1;
    progress.selected = id;
    save();
    game.dataset.screen = 'playing';
    levelChip.hidden = false;
    levelChip.style.visibility = fromSplash && showTitle ? 'hidden' : '';
    levelMap.hidden = true;
    board.hidden = false;
    el('controls').hidden = false;
    gameNav.hidden = false;
    showCameraControls(false);
    if (pinnedLevel !== id) {
      const number = el('level-number');
      number.textContent = String(id);
      number.title = level.title;
    }
    const exitBadge = el('exit-badge');
    exitBadge.hidden = !level.course.exit;
    const routeColor = exitColor(id);
    exitBadge.textContent = `${routeColor.name} exit`;
    exitBadge.style.setProperty('--exit-color', '#' + routeColor.hex.toString(16).padStart(6, '0'));
    board.setAttribute('aria-label', `Level ${id}, ${level.title}`);
    traffic.reset(level, progress.skins);
    playedImpacts = 0;
    hitStop = 0;
    stage.reset();
    showSkinPicker();
    overlay.hidden = true;
    sync();
    stage.render(motion.matches);
    if (fromSplash) {
      tapStart.hidden = true;
      await flyTo(splashBrand, identity, 520);
      if (sequence !== transition) return;
      splash.hidden = true;
      identity.style.visibility = '';
    }
    levelChip.style.visibility = '';
    if (showTitle && !motion.matches) {
      const badge = levelChip.getBoundingClientRect();
      const dx = (innerWidth - badge.width) / 2 - badge.x;
      const dy = (innerHeight - badge.height) / 2 - badge.y;
      const centered = `translate(${dx}px, ${dy}px) scale(2.5)`;
      await levelChip.animate([
        { transform: centered, offset: 0 },
        { transform: centered, offset: 700 / 1040, easing: 'cubic-bezier(.29,.06,.24,1)' },
        { transform: 'none', offset: 1 },
      ], { duration: 1040 }).finished.catch(() => {});
      if (sequence !== transition) return;
    }
    pinnedLevel = id;
    introPending = false;
    platform.start();
    roundOpen = true;
    const card = id > 2 ? vehicleIntroductions[id] : undefined;
    if (!practice && !autoplay && card && !progress.tutorials.includes(id)) {
      const vehicle = id === 21 ? level.queue.find(car => car.role === 'exit')! : level.queue[0];
      tutorialLevel = id;
      el('lesson-pages').hidden = true;
      delete lesson.dataset.helpDeck;
      el('lesson-close').textContent = 'Play level';
      showVehicleCard(card, vehicle.model);
      lesson.showModal();
    }
    sync();
    stage.render();
    if (!lesson.open) launch.focus({ preventScroll: true });
  }

  function showSplash() {
    game.dataset.screen = 'splash';
    levelChip.hidden = true;
    el('controls').hidden = true;
    gameNav.hidden = true;
    overlay.hidden = true;
    splash.hidden = false;
    tapStart.hidden = false;
    identity.style.visibility = 'hidden';
    splash.focus({ preventScroll: true });
    sync();
  }

  function showMap() {
    if (hostPaused && !onMap) return;
    const fromGame = !onMap && game.dataset.screen === 'playing';
    onMap = true;
    platform.gameplay(false);
    syncSound();
    mapBack.hidden = !fromGame;
    ++transition;
    introPending = false;
    game.dataset.screen = 'map';
    levelChip.getAnimations().forEach(animation => animation.cancel());
    splash.hidden = true;
    identity.style.visibility = '';
    levelChip.hidden = true;
    levelMap.hidden = false;
    board.hidden = true;
    el('controls').hidden = true;
    gameNav.hidden = true;
    showCameraControls(false);
    const next = highestUnlocked(progress);
    const finished = progress.completed.length === levels.length;
    el('map-progress').textContent = `${progress.completed.length} / ${levels.length} completed`;
    playNext.textContent = finished ? 'Replay Grand Circuit' : 'Play next';
    route.replaceChildren(...levels.map(level => {
      const item = document.createElement('li');
      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'level-node';
      node.dataset.level = String(level.id);
      const completed = progress.completed.includes(level.id);
      node.disabled = !testUnlock && level.id > next;
      node.dataset.state = completed ? 'completed' : node.disabled ? 'locked' : level.id === next ? 'next' : 'available';
      if (level.id === progress.selected) node.classList.add('last-played');
      const badge = document.createElement('strong');
      badge.textContent = String(level.id);
      const milestones = [];
      const vehicle = vehicleIntroductions[level.id];
      if (vehicle) milestones.push(`New vehicle: ${vehicle[0]}`);
      if (level.reward) milestones.push(`Skin unlock: ${level.reward}`);
      const indicator = document.createElement('small');
      indicator.textContent = completed ? '✓' : node.disabled ? 'Locked' : level.id === next ? 'Next' : '';
      const stateLabel = completed ? 'Completed' : node.disabled ? 'Locked' : level.id === next ? 'Next' : 'Available';
      node.setAttribute('aria-label', [`Level ${level.id}`, stateLabel, ...milestones].join(', '));
      node.append(badge);
      for (const milestone of milestones) {
        const label = document.createElement('span');
        label.className = 'level-milestone';
        label.textContent = milestone;
        node.append(label);
      }
      node.append(indicator);
      item.append(node);
      return item;
    }));
    const selected = route.querySelector<HTMLElement>(`[data-level="${progress.selected}"]`);
    if (selected) mapScroll.scrollLeft = selected.offsetLeft - (mapScroll.clientWidth - selected.offsetWidth) / 2;
    sync();
    (fromGame ? mapBack : playNext).focus({ preventScroll: true });
  }

  function backToGame() {
    if (!onMap || mapBack.hidden || hostPaused) return;
    onMap = false;
    game.dataset.screen = 'playing';
    levelMap.hidden = true;
    board.hidden = false;
    levelChip.hidden = false;
    el('controls').hidden = false;
    gameNav.hidden = false;
    sync();
    stage.render(motion.matches);
    mapToggle.focus({ preventScroll: true });
  }

  let drag: { id: number; x: number; scroll: number; moved: boolean } | undefined;
  mapScroll.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, scroll: mapScroll.scrollLeft, moved: false };
  });
  mapScroll.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const delta = event.clientX - drag.x;
    if (!drag.moved && Math.abs(delta) < 6) return;
    if (!drag.moved) mapScroll.setPointerCapture(event.pointerId);
    drag.moved = true;
    mapScroll.classList.add('dragging');
    mapScroll.scrollLeft = drag.scroll - delta;
  });
  function endDrag() {
    drag = undefined;
    mapScroll.classList.remove('dragging');
  }
  window.addEventListener('pointerup', endDrag);
  mapScroll.addEventListener('pointercancel', endDrag);

  function showVehicleCard([title, copy]: readonly [string, string], model: Model) {
    el('lesson-title').textContent = title;
    el('lesson-copy').textContent = copy;
    const preview = el<HTMLImageElement>('lesson-preview');
    preview.src = stage.preview(model);
    preview.alt = title;
    preview.hidden = false;
  }

  let helpPageIndex = 0;
  const helpPrevious = button('help-prev');
  const helpNext = button('help-next');

  function showHelpPage(index: number) {
    const page = helpPages[index];
    if (!page) return;
    helpPageIndex = index;
    helpPrevious.disabled = index === 0;
    helpNext.disabled = index === helpPages.length - 1;
    el('lesson-title').textContent = page.title;
    el('lesson-preview').hidden = true;
    el('help-page-count').textContent = `${index + 1} / ${helpPages.length}`;
    renderHelpCard(el('help-card'), page);
    if (helpPrevious.disabled && document.activeElement === helpPrevious) helpNext.focus();
    if (helpNext.disabled && document.activeElement === helpNext) helpPrevious.focus();
  }

  vehicleHelp.addEventListener('click', () => {
    lesson.dataset.helpDeck = '';
    el('lesson-pages').hidden = false;
    el('lesson-close').textContent = 'Close';
    showHelpPage(0);
    lesson.showModal();
    sync();
  });
  helpPrevious.addEventListener('click', () => showHelpPage(helpPageIndex - 1));
  helpNext.addEventListener('click', () => showHelpPage(helpPageIndex + 1));
  // Embedded game hosts may disallow form submissions, even for method=dialog.
  button('lesson-close').addEventListener('click', () => lesson.close());
  lesson.addEventListener('close', () => {
    if (tutorialLevel !== undefined) {
      progress.tutorials.push(tutorialLevel);
      tutorialLevel = undefined;
      save();
      sync();
      launch.focus();
    } else {
      sync();
      vehicleHelp.focus({ preventScroll: true });
    }
  });
  garageButton.addEventListener('click', () => {
    renderSkinList(el('skin-options'), progress, model => stage.preview(model), () => {
      save();
      if (traffic.queue.length === traffic.level.queue.length) traffic.applyNormalSkin(progress.skins.normal);
      showSkinPicker();
    });
    garage.showModal();
    sync();
  });
  button('garage-close').addEventListener('click', () => garage.close());
  garage.addEventListener('close', () => {
    sync();
    garageButton.focus({ preventScroll: true });
  });

  const request = () => {
    if (!running()) return;
    // Taking over a practice replay stops its automatic releases for this session.
    autoReleases = false;
    audio.unlock();
    traffic.request();
    sync();
  };

  const pointers = new Map<number, { x: number; y: number; mode: 'pan' | 'zoom' | 'orbit' }>();
  let tapOrigin: { x: number; y: number; lead: (typeof traffic.queue)[number] | undefined } | undefined;
  let gesture = false;
  let twoFingerMode: 'pan' | 'zoom' | 'rotate' | undefined;
  let pinchTravel = 0;
  let twistTravel = 0;
  let panTravelX = 0;
  let panTravelY = 0;
  const dragThreshold = 7;

  board.addEventListener('pointerdown', event => {
    if (!running() || overlay.contains(event.target as Node) || ![0,1,2].includes(event.button)) return;
    if (!pointers.size) {
      tapOrigin = { x: event.clientX, y: event.clientY, lead: traffic.ready ? traffic.queue[0] : undefined };
      gesture = event.button !== 0 || event.shiftKey || event.altKey;
    } else {
      gesture = true;
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY,
      mode: event.button === 1 || event.altKey ? 'pan'
        : event.button === 2 || event.shiftKey ? 'zoom' : 'orbit' });
    if (pointers.size === 2) {
      twoFingerMode = undefined;
      pinchTravel = twistTravel = panTravelX = panTravelY = 0;
    }
    if (event.button === 1) event.preventDefault();
    board.setPointerCapture(event.pointerId);
  });
  board.addEventListener('pointermove', event => {
    const from = pointers.get(event.pointerId);
    if (!from || !running()) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (pointers.size > 1) {
      const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
      if (other && pointers.size === 2) {
        const before = Math.hypot(from.x - other.x, from.y - other.y);
        const after = Math.hypot(event.clientX - other.x, event.clientY - other.y);
        if (before > 4 && after > 4) {
          const oldAngle = Math.atan2(from.y - other.y, from.x - other.x);
          const angle = Math.atan2(event.clientY - other.y, event.clientX - other.x);
          const turn = oldAngle - angle;
          const twist = Math.atan2(Math.sin(turn), Math.cos(turn));
          const scale = after / before;
          if (!twoFingerMode) {
            // Classify the gesture from its accumulated motion, then keep the mode until lift.
            // Touch positions arrive one finger at a time, briefly changing both angle and span.
            pinchTravel += Math.log(scale);
            twistTravel += twist;
            panTravelX += dx / 2;
            panTravelY += dy / 2;
            const pinch = Math.abs(pinchTravel);
            const rotate = Math.abs(twistTravel);
            if (Math.max(pinch, rotate) >= .08) {
              twoFingerMode = rotate >= pinch ? 'rotate' : 'zoom';
            } else if (Math.hypot(panTravelX, panTravelY) > dragThreshold) {
              twoFingerMode = 'pan';
            }
          }
          if (twoFingerMode === 'rotate') stage.adjustView({ twist });
          else if (twoFingerMode === 'zoom') stage.adjustView({
            scale,
            anchor: { x: (event.clientX + other.x) / 2, y: (event.clientY + other.y) / 2 },
          });
          else if (twoFingerMode === 'pan') stage.adjustView({ moveX: dx / 2, moveY: dy / 2 });
        }
      }
    } else if (gesture) {
      if (from.mode === 'pan') stage.adjustView({ moveX: dx, moveY: dy });
      else if (from.mode === 'zoom') stage.adjustView({ scale: Math.exp(-dy * .009) });
      else stage.adjustView({ orbitX: dx, orbitY: dy });
    } else if (tapOrigin) {
      const totalX = event.clientX - tapOrigin.x;
      const totalY = event.clientY - tapOrigin.y;
      if (Math.hypot(totalX, totalY) > dragThreshold) {
        gesture = true;
        stage.adjustView({ orbitX: totalX, orbitY: totalY });
      }
    }
    from.x = event.clientX;
    from.y = event.clientY;
  });
  board.addEventListener('pointerup', event => {
    if (!pointers.has(event.pointerId)) return;
    const bounds = board.getBoundingClientRect();
    const inside = event.clientX >= bounds.left && event.clientX <= bounds.right &&
      event.clientY >= bounds.top && event.clientY <= bounds.bottom;
    const press = tapOrigin;
    pointers.delete(event.pointerId);
    if (!gesture && press && inside && event.button === 0 && !pointers.size &&
      Math.hypot(event.clientX - press.x, event.clientY - press.y) <= dragThreshold) {
      autoReleases = false;
      // A missed press must not release a car that became ready while it was held.
      if (press.lead && press.lead === traffic.queue[0]) request();
    }
  });
  const cancelGesture = (event: PointerEvent) => {
    if (pointers.delete(event.pointerId)) gesture = true;
  };
  board.addEventListener('pointercancel', cancelGesture);
  board.addEventListener('lostpointercapture', cancelGesture);
  board.addEventListener('wheel', event => {
    if (!running()) return;
    event.preventDefault();
    const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? board.clientHeight : 1;
    const delta = Math.max(-320, Math.min(320, event.deltaY * multiplier));
    stage.adjustView({ scale: Math.exp(-delta * .0025), anchor: { x: event.clientX, y: event.clientY } });
  }, { passive: false });
  board.addEventListener('contextmenu', event => event.preventDefault());
  launch.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) request();
  });
  launch.addEventListener('click', event => {
    // Pointer input already released the car on press. Keep non-pointer activation available.
    if (event.detail === 0 && !('pointerType' in event && event.pointerType)) request();
  });
  skinPrevious.addEventListener('click', () => cycleSkin(-1));
  skinNext.addEventListener('click', () => cycleSkin(1));
  pause.addEventListener('click', () => {
    userPaused = true;
    sync();
  });
  action.addEventListener('click', () => {
    if (hostPaused || levelBreak.busy) return;
    if (traffic.state === 'playing') {
      userPaused = false;
      sync();
      launch.focus({ preventScroll: true });
    } else {
      const level = traffic.level.id;
      const next = traffic.state === 'complete' && level < levels.length ? level + 1 : level;
      const round = transition;
      void levelBreak.next(autoplay ? 0 : playedSeconds, () => {
        if (round === transition) void startLevel(next);
      });
    }
  });
  overlay.addEventListener('click', event => {
    if (['complete', 'failed', 'paused'].includes(overlay.dataset.screen ?? '')
      && event.target instanceof Element && !event.target.closest('button')) action.click();
  });
  function toggleSound() {
    soundOff = !soundOff;
    button('sound').setAttribute('aria-pressed', String(soundOff));
    button('sound').setAttribute('aria-label', soundOff ? 'Unmute sound' : 'Mute sound');
    button('sound').title = soundOff ? 'Unmute sound' : 'Mute sound';
    syncSound();
  }
  button('sound').addEventListener('click', toggleSound);
  splash.addEventListener('click', () => {
    audio.unlock();
    void startLevel(nextLevel(), true);
  });
  restart.addEventListener('click', () => startLevel(traffic.level.id));
  function showCameraControls(open: boolean) {
    cameraControls.hidden = !open;
    viewToggle.setAttribute('aria-expanded', String(open));
  }
  viewToggle.addEventListener('click', () => showCameraControls(cameraControls.hidden === true));
  mapToggle.addEventListener('click', showMap);
  mapBack.addEventListener('click', backToGame);
  playNext.addEventListener('click', () => startLevel(nextLevel()));
  el('route').addEventListener('click', event => {
    const node = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-level]');
    if (node && !node.disabled) startLevel(Number(node.dataset.level));
  });
  const cameraKeys: Record<string, Parameters<typeof stage.adjustView>[0]> = {
    ArrowLeft: { orbitX: -18 }, ArrowRight: { orbitX: 18 },
    ArrowUp: { orbitY: -18 }, ArrowDown: { orbitY: 18 },
    KeyA: { moveX: 24 }, KeyD: { moveX: -24 }, KeyW: { moveY: 24 }, KeyS: { moveY: -24 },
    KeyQ: { twist: .10 }, KeyE: { twist: -.10 },
    Equal: { scale: 1.15 }, Minus: { scale: 1 / 1.15 }, NumpadAdd: { scale: 1.15 }, NumpadSubtract: { scale: 1 / 1.15 },
  };
  cameraControls.addEventListener('click', event => {
    const control = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-view], [data-camera-key]');
    if (!control || !running()) return;
    if (control.dataset.cameraKey) stage.adjustView(cameraKeys[control.dataset.cameraKey]);
    else stage.changeView(control.dataset.view as ViewAction);
  });
  window.addEventListener('keydown', event => {
    if (lesson.open || garage.open || event.altKey || event.ctrlKey || event.metaKey) return;
    if (running() && (cameraKeys[event.code] || event.code === 'Digit0' || event.code === 'Numpad0')) {
      event.preventDefault();
      if (cameraKeys[event.code]) stage.adjustView(cameraKeys[event.code]);
      else stage.changeView('reset');
      return;
    }
    if (['Space', 'Enter'].includes(event.code) && (!(event.target instanceof HTMLButtonElement) || event.target === launch) && running()) {
      // Suppress native button activation even for held-key repeat events.
      event.preventDefault();
      if (!event.repeat) request();
    }
  });
  onPauseChange = () => {
    levelBreak.hostPause(hostPaused);
    sync();
  };
  document.addEventListener('visibilitychange', sync);
  if (testTools) {
    Object.defineProperty(window, '__loopline', {
      configurable: true,
      value: { traffic, startLevel, showMap, retry: () => startLevel(traffic.level.id) },
    });
  }

  try {
    const progressBar = el<HTMLProgressElement>('loading-progress');
    const assets = await loadAssets((loaded, total) => {
      progressBar.value = 95 * loaded / total;
      platform.loading(.2 + .75 * loaded / total);
    });
    stage = createStage(el('canvas'), assets, traffic);
  } catch (error) {
    platform.loading(1);
    throw error;
  }

  class LooplineScene extends Phaser.Scene {
    create() {
      el<HTMLProgressElement>('loading-progress').value = 100;
      el('loading-screen').hidden = true;
      platform.loading(1);
      if (!hostPaused && (selectedTestLevel || autoplay)) startLevel(selectedTestLevel?.id ?? 1);
      else if (testUnlock) showMap();
      else showSplash();
    }

    update(_time: number, delta: number) {
      if (onMap || introPending) return;
      if (running()) {
        const dt = Math.min(delta / 1000, 0.05);
        for (let i = 0; i < speed; i++) {
          if (autoReleases && traffic.canMerge()) traffic.request();
          traffic.update(dt * Math.min(1, speed - i));
        }
      } else if (traffic.state === 'failed' && !hostPaused && !lesson.open && !garage.open && !document.hidden) {
        if (hitStop > 0) hitStop -= Math.min(delta / 1000, .05);
        else traffic.update(delta / 1000);
      }
      if (playedImpacts < traffic.impacts.length) {
        if (playedImpacts === 0 && !motion.matches) hitStop = .08;
        audio.impact();
        playedImpacts = traffic.impacts.length;
      }
      sync();
      stage.render(motion.matches);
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
    audio.dispose();
  });
}

void boot().catch(error => {
  console.error(error);
  el('loading-screen').hidden = true;
  el('splash').hidden = true;
  overlay.hidden = false;
  el('message').textContent = 'Traffic could not load';
  el('detail').textContent = 'Check WebGL support and reload the page.';
  action.textContent = 'Reload';
  action.hidden = false;
  action.addEventListener('click', () => location.reload(), { once: true });
});
