// App flow: boot, screens, layout (portrait / landscape), popups, diamonds, saving and DareHop hooks.
import { platform } from './platform.js';
import { audio } from './audio.js';
import { t, tm, setLanguage, applyI18n } from './i18n.js';
import { LEVELS } from './levels.js';
import { Renderer, loadImages, drawPreview, images, drawImg, viewBox } from './render.js';
import { Board } from './board.js';
import { Session, BOOSTERS, BOOSTER_NAMES } from './game.js';
import { COIN_AD_COINS, canWatchContinue, clock, coinAdState, createOffers, rewardAdWait } from './offers.js';
import { levelMode, limitOf, threeStarTarget, CONTINUE } from './modes.js';

const M = window.Matter;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const stage = $('#stage'), cv = $('#cv');
const renderer = new Renderer(cv);
const UI = 'assets/ui/';
const COUNT = LEVELS.length;

let save = null, session = null, screen = 'loading', landscape = false, scale = 1;
let modal = null;            // { onClose, back }
let hostPaused = false;
let curLevel = 1;
// Ads: while one is asked for or playing, no button of the game answers (keys: see the keydown handler).
const offers = createOffers(platform, () => lockUi(), () => save);
// The same while DareHop has the game paused.
function lockUi() { stage.inert = offers.busy || hostPaused; }

// ================================================================== layout
function layout() {
  const vw = innerWidth, vh = innerHeight;
  landscape = vw > vh * 1.05;
  const bw = landscape ? 900 : 440, bh = landscape ? 540 : 900;
  scale = Math.min(vw / bw, vh / bh);
  stage.style.width = vw / scale + 'px';
  stage.style.height = vh / scale + 'px';
  stage.style.transform = `scale(${scale})`;
  stage.classList.toggle('landscape', landscape);
  stage.classList.toggle('portrait', !landscape);
  placeBoard();
  if (screen === 'home') drawHome();
}
function placeBoard() {
  const r = $('#board-slot').getBoundingClientRect();
  const f = 0.05;
  const w = Math.max(10, Math.min(r.width / (1 + 2 * f), r.height / (1.2 + 2 * f)));
  const h = w * 1.2;
  renderer.resize({ x: r.left + (r.width - w) / 2, y: r.top + (r.height - h) / 2, w, h, pad: w * f }, Math.min(2.5, window.devicePixelRatio || 1));
  if (session) session.visibleBottom = renderer.toBoard(0, renderer.rect.y + renderer.rect.h + renderer.rect.pad)[1];
}
addEventListener('resize', () => { layout(); if (modal) fitModal(); });      // an open popup fits again after turning the phone

function show(name) {
  screen = name;
  for (const s of $$('.screen')) s.classList.toggle('show', s.id === 'scr-' + name);
  if (name !== 'game') renderer.clear();
  if (name === 'home') drawHome();
  if (name === 'levels') { buildLevels(); $('#dev-bar').classList.toggle('hidden', !devMode()); }
  if (name === 'game') placeBoard();
  updatePlaying();
}

// ================================================================== diamonds
// Big diamond counts are shortened so they fit the pill: 9999, 12.3K, 1.2M.
const shortNum = n => (n < 10000 ? String(n) : n < 1e6 ? (Math.floor(n / 100) / 10).toFixed(n < 1e5 ? 1 : 0) + 'K' : (Math.floor(n / 1e5) / 10).toFixed(1) + 'M');
function refreshDiamonds(bump) {
  const n = platform.coins();
  for (const el of $$('.dia-n')) el.textContent = shortNum(n);
  if (bump) for (const el of $$('.pill-dia')) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
}
function spend(n) { const ok = platform.addCoins(-n); refreshDiamonds(); return ok; }
function earn(n) { platform.addCoins(n); refreshDiamonds(true); audio.play('coin'); }

// ================================================================== text fitting
// Every label sits on one line inside its pill, plate or button: when a translation or a number is too
// wide, the box's font shrinks (down to 55%) until the content fits between its paddings.
const FIT = '.btn, .plate, .pill, .pill-dia, .cost, .ribbon, .banner, .reward, .pack .amt';
function fitBox(box) {
  if (!box.isConnected || !box.getClientRects().length) return;
  box.style.fontSize = '';
  const cs = getComputedStyle(box), base = parseFloat(cs.fontSize);
  const avail = () => box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const k = box.getBoundingClientRect().width / box.offsetWidth || 1;     // the UI is scaled with a transform
  // width the content takes in the row: each child's box plus its margins (icons often use negative ones)
  const used = () => {
    let w = 0, n = 0;
    for (const c of box.childNodes) {
      if (c.nodeType === 3) { if (!c.textContent.trim()) continue; const r = document.createRange(); r.selectNodeContents(c); w += r.getBoundingClientRect().width / k; n++; }
      else if (c.nodeType === 1 && c.getClientRects().length && getComputedStyle(c).position !== 'absolute') {
        const ccs = getComputedStyle(c); w += c.getBoundingClientRect().width / k + parseFloat(ccs.marginLeft) + parseFloat(ccs.marginRight); n++;
      }
    }
    return w + Math.max(0, n - 1) * (parseFloat(cs.columnGap) || 0);
  };
  let f = base;
  while (f > base * 0.55 && used() > avail() + 0.5) { f -= 1; box.style.fontSize = f + 'px'; }
}
function fitAll(root = document) { for (const b of root.querySelectorAll(FIT)) fitBox(b); }
let fitQueued = false;
const queueFit = () => { if (fitQueued) return; fitQueued = true; requestAnimationFrame(() => { fitQueued = false; fitAll(); }); };
new MutationObserver(muts => { if (muts.some(m => !(m.target.closest && m.target.closest('canvas')))) queueFit(); })
  .observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
addEventListener('resize', queueFit);

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

// ================================================================== home
const DEMO = {
  planks: [
    { type: 'line', pts: [[1, 8], [4, 5]], color: 'brown' },
    { type: 'line', pts: [[4, 8], [7, 5]], color: 'grey' },
    { type: 'line', pts: [[4, 4], [4, 7]], color: 'pink' },
    { type: 'line', pts: [[3, 9], [7, 9]], color: 'green' },
    { type: 'line', pts: [[2, 7], [6, 7]], color: 'yellow' },
    { type: 'line', pts: [[2, 3], [6, 3]], color: 'blue' },
  ],
  screws: [[1, 8, 0], [4, 5, 0], [7, 5, 1], [4, 8, 1], [4, 4, 2], [3, 9, 3], [7, 9, 3], [2, 7, 4], [6, 7, 4], [2, 3, 5], [6, 3, 5]],
  holes: [[4, 1], [1, 5], [7, 7]],
};
let demoBoard = null;
function drawHome() {
  if (!demoBoard) demoBoard = new Board(M, DEMO);
  const c = $('#home-cv');
  if (c.clientWidth) drawPreview(c, demoBoard, { w: 600, h: 640, y0: 40 });
}

// ================================================================== level select (REQ-PROG-4)
function buildLevels() {
  const g = $('#lv-grid');
  const max = Math.min(save.maxLevel, COUNT);
  if (!g.children.length) {
    for (let i = 1; i <= COUNT; i++) {
      const b = document.createElement('button');
      b.className = 'tile'; b.dataset.n = i;
      b.addEventListener('click', () => { if (+b.dataset.n <= Math.min(save.maxLevel, COUNT)) { click(); startLevel(+b.dataset.n); } });
      g.append(b);
    }
  }
  for (const b of g.children) {
    const n = +b.dataset.n, st = save.stars[n] || 0, mode = levelMode(n);
    b.className = `tile ${mode}` + (n === max && n >= save.maxLevel ? ' cur' : n > max ? ' lock' : '');
    if (n > max) b.innerHTML = `<span>${n}</span><img src="${UI}lock_grey.png" alt="">`;
    else if (n === max && n >= save.maxLevel) b.innerHTML = `<span>${n}</span><img class="play" src="${UI}ib_play.png" alt="">`;
    else b.innerHTML = `<span>${n}</span><span class="stars">${[1, 2, 3].map(k => `<img src="${UI}star_${k <= st ? 'gold' : 'silver'}.png" alt="">`).join('')}</span>`;
    b.insertAdjacentHTML('beforeend', `<img class="mode-tag" src="${UI}${mode === 'move' ? 'screw.png' : 'stopwatch.png'}" alt="">`);
  }
  requestAnimationFrame(() => {
    const cur = g.querySelector('.cur') || g.children[max - 1];
    const sc = $('#lv-scroll');
    if (cur) sc.scrollTop = cur.offsetTop - sc.clientHeight / 2 + cur.offsetHeight / 2;
  });
}

// ================================================================== the level
// The dead-end check runs in a background worker (src/solver-worker.js): when the board settles the
// session sends the position; only a proven dead end (the solver tried every reachable position) opens
// "No way out!". 'unknown' (out of time) does nothing: a solvable level never auto-fails.
let solver = null;
function askSolver(key, snap) {
  if (!solver) {
    try { solver = new Worker('src/solver-worker.js'); } catch { solver = false; }
    if (solver) solver.onmessage = e => { if (session && e.data.verdict === 'dead') session.solverSaysDead(e.data.key); };
  }
  if (solver) solver.postMessage({ key, level: LEVELS[curLevel - 1], snap });
}
const hooks = {
  timer: sec => setTimer(sec),
  timeUp: () => openOutOfTime(),
  win: (stars, used) => onWin(stars, used),
  settled: (key, snap) => askSolver(key, snap),
  deadEnd: () => openNoWayOut(),
  moves: (n, max) => { setMoves(n, max); updateBanner(); },        // a move or an undo: no longer stuck
  outOfMoves: () => openOutOfMoves(),
  ended: () => updatePlaying(),
  changed: () => updateBoosters(),
  mode: m => {
    updateBanner();
    for (const b of $$('.bst')) b.classList.toggle('armed', b.dataset.b === m);
    updateBoosters();
  },
  // a booster did its job: one comes off its counter
  consume: (name, used) => {
    if (used <= 2) toast(t('starLost'));                          // each booster costs a star (down to 1)
    save.boosters[name] = Math.max(0, (save.boosters[name] || 0) - 1);
    platform.save();
    platform.event('booster_use', { booster: name, level: curLevel });
    updateBoosters();
  },
  firstTouch: () => updatePlaying(),
};

// The banner under the top bar: what an armed booster wants tapped, or (after closing "No way out!")
// a reminder that only a booster or a restart helps now.
function updateBanner() {
  const m = session && session.mode, stuck = !!session && session.dead && !session.ended;
  $('#mode-banner').classList.toggle('hidden', !m && !stuck);
  $('#btn-mode-cancel').classList.toggle('hidden', !m);
  if (m) $('#mode-text').textContent = t({ unscrew: 'tapScrewRemove', hammer: 'tapPlankSmash', hole: 'tapSpotHole' }[m]);
  else if (stuck) $('#mode-text').textContent = t('noWayHint');
}

function setLevelLabel() { $('#hud-level').textContent = `${t('lv')} ${curLevel}`; }

// The top-bar pill: the timer on Time levels, "Moves 6 / 11" on Move levels.
function setMoves(n, max) {
  if (!session || session.kind !== 'move') return;
  $('#hud-timer').textContent = Math.max(0, max - n);           // moves left, counting down like the timer
  $('.pill.timer').classList.toggle('low', max - n <= 2);
}
function setTimer(sec) {
  if (session && session.kind === 'move') return;
  $('#hud-timer').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  $('.pill.timer').classList.toggle('low', sec <= 15);
  updateMusic();                                                 // into or out of the hurry loop
}

async function startLevel(n) {
  if (session) endSession(false);
  closeModal(true);
  $('#confetti').innerHTML = '';
  curLevel = n;
  if (save.level !== n) { save.level = n; platform.save({ minor: true }); }
  show('game');
  session = new Session(M, n, LEVELS[n - 1], hooks);
  updateBanner();
  renderer.setView(viewBox(session.board));
  session.visibleBottom = renderer.toBoard(0, renderer.rect.y + renderer.rect.h + renderer.rect.pad)[1];
  session.spotFilter = p => { const v = renderer.vb; return !v || (p.x > v.x + 20 && p.x < v.x + v.w - 20 && p.y > v.y + 20 && p.y < v.y + v.h - 20); };
  setLevelLabel();
  $('.pill.timer').classList.toggle('move', session.kind === 'move');
  $('.pill.timer img').src = UI + (session.kind === 'move' ? 'screw.png' : 'stopwatch.png');
  setTimer(session.timer);
  setMoves(0, session.maxMoves);
  $('#boosters').classList.toggle('hidden', n === 1);          // REQ-PROG-7: no boosters on level 1
  $('#mode-banner').classList.add('hidden');
  updateBoosters();
  platform.event('level_start', { level: n });
  if (n === 1 && !save.tutorialSeen) openHowTo(true);
  else if (n > 1) openIntro();
  updatePlaying();
}

function endSession(lost) {
  if (!session) return;
  if (session.mode) session.setMode(null);                     // an armed booster is put away, not used
  if (!session.ended) platform.event(lost ? 'level_fail' : 'level_quit', { level: curLevel });
  session = null;
  updateBanner();
  platform.playing(false);
}

function updateBoosters() {
  if (!session) return;
  for (const b of $$('.bst')) {
    const name = b.dataset.b, left = save.boosters[name] || 0;
    const badge = b.querySelector('.badge');
    badge.textContent = left > 0 ? left : '+';                 // none left: a green "+" (buy one)
    badge.classList.toggle('plus', left <= 0);
    b.classList.toggle('off', !session.canUse(name) && session.mode !== name);
  }
}

function onWin(stars, used = 0) {
  const n = curLevel;
  save.stars[n] = Math.max(save.stars[n] || 0, stars);
  save.level = Math.min(n + 1, COUNT + 1);
  save.maxLevel = Math.max(save.maxLevel, n + 1);                // REQ-PROG-5: never lowered
  platform.save();
  platform.event('level_complete', { level: n, stars, timeLeft: session ? session.timer : 0, moves: session ? session.moves : 0 });
  const res = !session ? '' : session.kind === 'move' ? `${t('moves')} ${session.moves} / ${session.maxMoves}` : `${fmtTime(session.timer)} ${t('left')}`;
  closeModal(true);
  updatePlaying();
  openWin(n, stars, used, res);
  earn(5);                                                       // REQ-END-1: +5 diamonds
  platform.commit();
}

function onFail(reason = 'time') {
  if (!session || session.ended) return;
  session.ended = true;
  updateBanner();
  audio.play('fail');
  platform.event('level_fail', { level: curLevel, reason });
  platform.commit();
  openFail(reason);
}

function nextLevel() {
  if (offers.busy) return;
  if (curLevel + 1 > COUNT) { closeModal(true); endSession(false); show('end'); return; }
  afterBreak(curLevel + 1);
}
// From the Win / Failed popup to a level: a natural pause, so DareHop may play a break ad first. Diamonds
// and progress are already saved.
function afterBreak(n) {
  const s = session;
  offers.nextLevel(s, () => { if (session === s) startLevel(n); });
}

function goHome() { closeModal(true); endSession(false); show('home'); }

// ================================================================== playing / pause signals
// Background music for the current screen: the menu loop outside a level; in a level the chapter's
// loop (odd chapters A, even chapters B), or the hurry loop in a Time level's last 20 s. Quieter under
// a popup, and almost silent once the level is won or lost, so the jingle is heard.
function updateMusic() {
  if (screen === 'game' && !session) return;                     // between two levels: keep what plays
  if (screen !== 'game') { audio.music('menu'); return; }
  const chapter = Math.ceil(curLevel / 10);
  const name = session.kind === 'time' && session.firstTouch && session.timer <= 20 && !session.ended ? 'hurry' : chapter % 2 ? 'play_a' : 'play_b';
  audio.music(name, session.ended ? 0.15 : modal ? 0.4 : 1);
}

function updatePlaying() {
  updateMusic();
  const on = screen === 'game' && !!session && session.firstTouch && !session.ended && !modal && !hostPaused;
  platform.playing(on);
  if (session) session.paused = !!modal || hostPaused;
}

// ================================================================== modal popups
function openModal(html, opts = {}) {
  closeModal(true);
  if (session) { session.dropLift(); }                           // REQ-LOOP-3 / REQ-BOOST-4
  const wrap = $('#pop-wrap');
  wrap.innerHTML = html;
  $('#modal').classList.remove('hidden');
  modal = { onClose: opts.onClose, back: opts.back };
  applyI18n(wrap);
  fitModal();
  const x = wrap.querySelector('.pop-close');
  if (x) x.addEventListener('click', () => { if (offers.busy) return; click(); closeModal(); });
  updatePlaying();
  return wrap;
}
// Shrink a popup that does not fit the screen (short landscape phones), counting titles and ribbons
// that stick out above it, and shift it down so they stay visible.
function fitModal() {
  const wrap = $('#pop-wrap'), pop = wrap.querySelector('.pop');
  wrap.style.zoom = 1; wrap.style.marginTop = '0px';
  if (!pop) return;
  wrap.style.animation = 'none';
  const pr = pop.getBoundingClientRect();
  let top = pr.top, bottom = pr.bottom;
  for (const el of wrap.querySelectorAll('*')) { const r = el.getBoundingClientRect(); if (r.height) { top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom); } }
  const over = (pr.top - top) / scale, need = (bottom - top) / scale + 24, avail = innerHeight / scale;
  const z = Math.min(1, avail / need);
  wrap.style.zoom = z;
  wrap.style.marginTop = over * z + 'px';
  wrap.style.animation = '';
}
// silent: replaced by another popup, no close action
function closeModal(silent) {
  if (!modal) return;
  const m = modal;
  modal = null;
  $('#modal').classList.add('hidden');
  $('#pop-wrap').innerHTML = '';
  updatePlaying();
  if (!silent) { if (m.onClose) m.onClose(); else if (m.back) m.back(); }
}
$('#modal .dim').addEventListener('click', () => { if (modal && modal.dimClose && !offers.busy) closeModal(); });

const corners = '<i class="cs"></i><i class="cs"></i><i class="cs"></i><i class="cs"></i>';
const title = key => `<div class="plate pop-title"><i class="nail"></i><span data-i18n="${key}"></span><i class="nail"></i></div>`;
const closeBtn = `<button class="ib pop-close"><img src="${UI}ib_close.png" alt="Close"></button>`;
const costPill = n => `<div class="cost ol"><img src="${UI}diamond.png" alt="">${n}</div>`;
const toggles = () => `<div class="toggles">
  <button class="tg" data-tg="sound"><img src="${UI}ib_sound.png" alt=""><span class="sw ${save.sound ? 'on' : ''}"></span></button>
  <button class="tg" data-tg="music"><img src="${UI}ib_music.png" alt=""><span class="sw ${save.music ? 'on' : ''}"></span></button></div>`;
function wireToggles(root) {
  for (const b of root.querySelectorAll('[data-tg]')) b.addEventListener('click', () => {
    const k = b.dataset.tg;
    save[k] = !save[k];
    b.querySelector('.sw').classList.toggle('on', save[k]);
    audio.set({ [k]: save[k] });
    platform.save({ minor: true });
    click();
  });
}
const on = (root, sel, fn) => { const el = root.querySelector(sel); if (el) el.addEventListener('click', () => { if (offers.busy) return; click(); fn(); }); };

// ---- pause (REQ-PROG-6)
function openPause() {
  if (!session || session.ended) return;
  const w = openModal(`<div class="pop">${corners}${title('pause')}
    <div class="col">
      <button class="btn green lg" data-k="resume"><img class="bi" src="${UI}ib_play.png" alt=""><span data-i18n="resume"></span></button>
      <button class="btn yellow lg" data-k="restart"><img class="bi" src="${UI}ib_restart.png" alt=""><span data-i18n="restart"></span></button>
      <button class="btn blue lg" data-k="home"><img class="bi" src="${UI}ib_home.png" alt=""><span data-i18n="home"></span></button>
      <button class="btn cream lg" data-k="help"><span class="q">?</span><span data-i18n="howToPlay"></span></button>
    </div>${toggles()}</div>`);
  modal.dimClose = true;
  wireToggles(w);
  on(w, '[data-k=resume]', () => closeModal());
  on(w, '[data-k=restart]', () => startLevel(curLevel));
  on(w, '[data-k=home]', goHome);
  on(w, '[data-k=help]', () => openHowTo(false));
}

// ---- boosters: the free counter first; with none left, buy one with diamonds
const BNAME = { undo: 'Undo', unscrew: 'Unscrew', hammer: 'Hammer', hole: 'Hole' };
function useBooster(name) {
  if (!session || !session.canUse(name)) return;
  if ((save.boosters[name] || 0) > 0) { session.start(name); return; }      // never charge while the counter > 0
  openBuy(name);
}
function openBuy(name) {
  if (!session || !session.canUse(name)) return;
  const B = BOOSTERS[name];
  const w = openModal(`<div class="pop">${corners}${title('b' + BNAME[name])}${closeBtn}
    <div class="icon-hero"><img src="${UI}bst_${name === 'hole' ? 'drill' : name}.png" alt=""><b class="badge plus">+</b></div>
    <p class="desc" data-i18n="desc${BNAME[name]}"></p>
    <p class="buy-line"><span data-i18n="buyOne"></span>&nbsp;<span data-i18n="b${BNAME[name]}"></span></p>
    ${costPill(B.cost)}
    <div class="row"><button class="btn cream md" data-k="cancel"><span data-i18n="cancel"></span></button><button class="btn green md" data-k="buy"><span data-i18n="buy"></span></button></div></div>`);
  platform.event('booster_popup', { booster: name, level: curLevel });
  on(w, '[data-k=cancel]', () => closeModal());
  on(w, '[data-k=buy]', () => {
    if (platform.coins() < B.cost) { openShop(() => openBuy(name)); return; }   // not enough: the Diamond Shop
    if (!spend(B.cost)) return;
    save.boosters[name] = (save.boosters[name] || 0) + 1;                       // pay, counter +1, use it
    platform.save();
    platform.event('booster_buy', { booster: name, level: curLevel, diamonds: B.cost });
    closeModal(true);
    session.start(name);
  });
}

// ---- diamond shop
// Diamonds are this game's DareHop Coins: packs are DareHop Coin packages, priced in DareHop Credits,
// and bought only through platform.js. Diamonds are added only after DareHop confirms the purchase.
function openShop(back) {
  const packs = platform.canBuy ? platform.packages : [];
  // A guest on DareHop: in place of the packs, "Log in to use diamonds" and a Log in button (the only Log in in
  // the game). It saves first, then opens DareHop's login window; DareHop then starts the game again signed in.
  const login = platform.canLogin;
  const why = platform.mode === 'sdk' ? platform.coinsMsg : 'pm.openDareHop';
  const w = openModal(`<div class="pop">${corners}${title('diamonds')}${closeBtn}
    <div class="icon-hero"><img src="${UI}diamond.png" alt=""></div>
    <div class="cost ol"><img src="${UI}diamond.png" alt=""><span class="dia-n">${shortNum(platform.coins())}</span></div>
    ${platform.adsEnabled ? `<div class="watch-offer"><button class="btn orange md" data-k="watch"></button><p class="note"></p></div>` : ''}
    ${login ? `<div class="watch-offer login-offer"><p class="note" data-pm="pm.logIn"></p><button class="btn cream md" data-k="login"><span data-i18n="logIn"></span></button><p class="note login-line"></p></div>` : packs.map(p => `<div class="pack"><span class="amt"><img src="${UI}diamond.png" alt="">${p.coins.toLocaleString()}</span><button class="btn green sm" data-pack="${p.id}">${p.credits}&nbsp;<span data-i18n="credits"></span></button></div>`).join('')}
    ${login || packs.length ? '' : `<p class="note" data-pm="${why}"></p>`}</div>`, { back });
  on(w, '[data-k=login]', async () => {
    const line = w.querySelector('.login-line');
    const msg = await offers.login();                            // '': cancelled, the message just stays
    if (msg === '') return;
    line.dataset.pm = msg === null ? 'pm.loginDone' : msg;
    line.textContent = tm(line.dataset.pm);
    if (line.isConnected) fitModal();
  });
  if (platform.adsEnabled) wireDiamondAd(w.querySelector('.watch-offer'));
  for (const b of w.querySelectorAll('[data-pack]')) b.addEventListener('click', async () => {
    if (offers.busy) return;
    click();
    for (const x of w.querySelectorAll('[data-pack]')) x.disabled = true;
    const msg = await platform.buyPackage(b.dataset.pack);
    for (const x of w.querySelectorAll('[data-pack]')) x.disabled = false;
    if (msg) toast(tm(msg));
    refreshDiamonds(msg && msg.startsWith('pm.bought'));
    const n = w.querySelector('.cost .dia-n'); if (n) n.textContent = shortNum(platform.coins());
  });
}

// The diamond ad: "Watch ad · +25" with "5 left today", then a live countdown to the next one, or "Come
// back tomorrow". Diamonds only for an ad watched to the end; limits in src/offers.js.
function wireDiamondAd(row) {
  const b = row.querySelector('button'), note = row.querySelector('.note');
  let shown = '', line = null;                                   // line: why the last ad gave nothing
  const show = () => {
    const st = coinAdState(save, new Date());
    b.disabled = !st.ready;
    const html = st.ready ? `<img class="bi" src="${UI}ib_play.png" alt=""><span>${t('watchAd')} · +${COIN_AD_COINS}</span><img class="bi" src="${UI}diamond.png" alt="">`
      : `<span>${st.left ? t('adNext').replace('{t}', clock(st.waitMs)) : t('adTomorrow')}</span>`;
    if (html !== shown) { shown = html; b.innerHTML = html; }
    const text = line ? t(line) : st.left ? t('adLeft').replace('{n}', st.left) : t('adUsedUp');
    if (note.textContent !== text) note.textContent = text;
  };
  show();
  const timer = setInterval(() => { if (!row.isConnected) clearInterval(timer); else if (b.disabled) show(); }, 500);
  b.addEventListener('click', async () => {
    if (offers.busy) return;
    click();
    const r = await offers.diamonds(() => save);
    if (!r) return;
    line = r.line;
    if (r.coins) { earn(r.coins); platform.commit(); toast(tm('pm.bought|' + r.coins)); }
    if (row.isConnected) { show(); fitModal(); }
  });
}

// ---- out of time (REQ-TIME-2)
const fmtTime = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

// ---- before play: "Time Challenge" / "Move Challenge" with the limit and the 3-star target
function openIntro() {
  const s = session, mode = s.kind, lim = s.limit, star3 = threeStarTarget(mode, lim);
  const w = openModal(`<div class="pop">${corners}${title(mode === 'move' ? 'moveChallenge' : 'timeChallenge')}
    <div class="icon-hero"><div class="mode-ico ${mode}"><img src="${UI}${mode === 'move' ? 'screw.png' : 'stopwatch.png'}" alt=""></div></div>
    <p class="desc">${t(mode === 'move' ? 'introMove' : 'introTime').replace('{x}', mode === 'move' ? lim : fmtTime(lim))}</p>
    <div class="star-note">★★★ ${t(mode === 'move' ? 'star3Move' : 'star3Time').replace('{x}', mode === 'move' ? star3 : fmtTime(star3))}</div>
    <div class="row"><button class="btn green md" data-k="go"><span data-i18n="play"></span></button></div></div>`);
  modal.dimClose = true;
  on(w, '[data-k=go]', () => closeModal(true));
}

// ---- out of time / out of moves: continue for diamonds, or once per attempt for a watched ad, or fail
function openContinue(kind) {
  if (!session || session.ended) return;
  const C = CONTINUE[kind], move = kind === 'move';
  // The ad continue (once per attempt) is given only by ad: while it is offered there is no diamond price here.
  const byAd = canWatchContinue(session, platform.adsEnabled);
  const w = openModal(`<div class="pop">${corners}${title(move ? 'outOfMoves' : 'outOfTime')}${closeBtn}
    <div class="icon-hero">${move ? `<div class="mode-ico move"><img src="${UI}screw.png" alt=""></div>` : `<img src="${UI}stopwatch.png" alt="" style="width:96px">`}</div>
    <p class="desc" data-i18n="${move ? 'addMoves' : 'addTime'}"></p>
    ${byAd ? `<div class="row"><button class="btn orange md" data-k="watch"></button></div>`
      : `${costPill(C.cost)}<div class="row"><button class="btn green md" data-k="buy"><span>${move ? '+5' : '+1:00'}</span></button></div>`}</div>`, { onClose: () => onFail(move ? 'moves' : 'time') });
  on(w, '[data-k=buy]', () => {
    if (platform.coins() < C.cost) { openShop(() => openContinue(kind)); return; }
    spend(C.cost);
    platform.event('booster_use', { booster: move ? 'moves' : 'time', level: curLevel });
    goOn();
  });
  const s = session, m = modal;
  const goOn = () => {
    if (move) s.addMoves(C.add); else s.addTime(C.add);
    closeModal(true);
    updatePlaying();
  };
  if (byAd) {
    // "Watch ad · +5", or greyed with "Next ad in m:ss" during the 2-minute wait after a watched ad.
    const b = w.querySelector('[data-k=watch]');
    let shown = '';
    const show = () => {
      const wait = rewardAdWait(save, new Date());
      b.disabled = wait > 0;
      const html = wait ? `<span>${t('adNext').replace('{t}', clock(wait))}</span>`
        : `<img class="bi" src="${UI}ib_play.png" alt=""><span>${t('watchAd')} · ${move ? '+5' : '+1:00'}</span>`;
      if (html !== shown) { shown = html; b.innerHTML = html; }
    };
    show();
    const timer = setInterval(() => { if (!b.isConnected) clearInterval(timer); else if (b.disabled) show(); }, 500);
  }
  on(w, '[data-k=watch]', async () => {
    if (rewardAdWait(save, new Date())) return;
    const line = await offers.continueLevel(s, goOn, () => session === s && modal === m);
    platform.save();                                             // keeps the 2-minute wait
    if (!line || modal !== m) return;
    const d = w.querySelector('.desc');                          // no ad, or closed early: the offer stays
    d.dataset.i18n = line; d.textContent = t(line);
    fitModal();
  });
}
function openOutOfTime() { openContinue('time'); }
function openOutOfMoves() { openContinue('move'); }

// ---- "No way out!": the solver proved no move sequence clears the board from here. Restart only.
function openNoWayOut() {
  if (!session || session.ended) return;
  const w = openModal(`<div class="pop">${corners}${title('noWayOut')}${closeBtn}
    <div class="icon-hero"><img src="${UI}screw.png" alt="" style="width:80px;filter:grayscale(.4)"></div>
    <p class="desc" data-i18n="noWayOutText"></p>
    <div class="row"><button class="btn yellow md" data-k="retry"><img class="bi" src="${UI}ib_restart.png" alt=""><span data-i18n="restart"></span></button></div></div>`,
    { onClose: updateBanner });                                    // X: back to the board, a booster may still save it
  on(w, '[data-k=retry]', () => startLevel(curLevel));
}

// ---- win / fail
function openWin(n, stars, used = 0, res = '') {
  const w = openModal(`<div class="pop wood win">${corners}
    <div class="win-head"><div class="plate"><span data-i18n="levelComplete"></span></div><div class="ribbon"><span data-i18n="victory"></span></div>
      <img class="laurel l" src="${UI}laurel_l.png" alt=""><img class="laurel r" src="${UI}laurel_r.png" alt=""></div>
    <div class="win-stars">${[1, 2, 3].map(() => `<div class="slot"><img src="${UI}star_brown.png" alt=""><img class="g" src="${UI}star_gold.png" alt=""></div>`).join('')}</div>
    <div class="star-note">${res}${used ? ` · ${t('winBoosters').replace('{n}', Math.min(used, 2))}` : ''}</div>
    <div class="reward ol"><img src="${UI}stopwatch.png" alt="">+5<img src="${UI}diamond.png" alt=""></div>
    <div class="row"><button class="btn blue md" data-k="home"><img class="bi" src="${UI}ib_home.png" alt=""><span data-i18n="home"></span></button>
      <button class="btn green md" data-k="next"><span data-i18n="next"></span><img class="bi" src="${UI}ib_next.png" alt="" style="height:34px;margin:-6px 0"></button></div></div>`);
  const gs = w.querySelectorAll('.win-stars img.g');
  for (let i = 0; i < stars; i++) setTimeout(() => { gs[i].classList.add('in'); audio.play('star'); }, 350 + i * 300);
  setTimeout(() => audio.play('victory'), 250);
  confetti();
  on(w, '[data-k=home]', goHome);
  on(w, '[data-k=next]', nextLevel);
  modal.next = nextLevel;
}
function openFail(reason = 'time') {
  const stuck = reason === 'noMoves';
  const w = openModal(`<div class="pop wood win">${corners}
    <div class="win-head"><div class="plate"><span data-i18n="lv"></span>&nbsp;<span>${curLevel}</span></div><div class="ribbon blue"><span data-i18n="failed"></span></div></div>
    <div class="icon-hero" style="margin-top:44px"><img src="${UI}${stuck ? 'screw.png' : 'stopwatch.png'}" alt="" style="width:90px;filter:grayscale(.5)"></div>
    <p class="desc" data-i18n="${stuck ? 'noWayOutText' : 'notCompleted'}"></p>
    <div class="row"><button class="btn blue md" data-k="home"><img class="bi" src="${UI}ib_home.png" alt=""><span data-i18n="home"></span></button>
      <button class="btn green md" data-k="retry"><img class="bi" src="${UI}ib_restart.png" alt=""><span data-i18n="retry"></span></button></div></div>`);
  on(w, '[data-k=home]', goHome);
  const retry = () => { if (!offers.busy) afterBreak(curLevel); };
  on(w, '[data-k=retry]', retry);                                 // REQ-END-3
  modal.next = retry;
}

// ---- settings (home gear)
function openSettings() {
  const w = openModal(`<div class="pop">${corners}${title('settings')}${closeBtn}
    ${toggles()}
    <button class="btn yellow md" data-k="htp" style="width:240px"><span data-i18n="howToPlay"></span></button>
    ${devMode() ? `<div class="dev-row"><span>DEV</span><button class="btn yellow sm" data-dev="unlock">Unlock all</button><button class="btn green sm" data-dev="dia">+100 💎</button></div>` : ''}</div>`);
  modal.dimClose = true;
  wireToggles(w);
  on(w, '[data-k=htp]', () => openHowTo(false));
  wireDev(w);
}

// ---- test tools: the dev bar (Unlock all, +100 diamonds) and the URL switches ?unlock and ?level=N.
// On everywhere except DareHop's player site (SDK environment "portal"): on in "preview" (developer
// console preview, the test portal), in "test" (localhost) and without the SDK.
function devMode() { return platform.environment !== 'portal'; }
function wireDev(root) {
  for (const b of root.querySelectorAll('[data-dev]')) b.addEventListener('click', () => {
    click();
    if (b.dataset.dev === 'unlock') {
      save.maxLevel = COUNT; save.level = COUNT;
      platform.save(); toast('Dev: all ' + COUNT + ' levels unlocked');
      if (screen === 'levels') buildLevels();
    } else { earn(100); toast('Dev: +100 diamonds'); }
  });
}

// ---- how to play (3 pages)
function openHowTo(first) {
  let page = 0;
  const pages = () => [
    `<div class="htp-ill"><canvas id="htp-cv"></canvas></div>
     <div class="steps"><div class="step"><b>1</b><span data-i18n="step1"></span></div><div class="step"><b>2</b><span data-i18n="step2"></span></div></div>`,
    `<div class="htp-ill"><canvas id="htp-cv"></canvas></div>
     <div class="steps"><div class="step"><span data-i18n="htp2a"></span></div><div class="step"><span data-i18n="htp2b"></span></div></div>`,
    helpPage('hT1', [['stopwatch.png', 'hTime'], ['screw.png', 'hMove']]),
    helpPage('hT2', [['star_gold.png', 'hStarsTime'], ['star_gold.png', 'hStarsMove'], ['star_silver.png', 'hStarsBooster']]),
    helpPage('hT3', [['bst_undo.png', 'descUndo', 'bUndo'], ['bst_unscrew.png', 'descUnscrew', 'bUnscrew'], ['bst_hammer.png', 'descHammer', 'bHammer'], ['bst_drill.png', 'descHole', 'bHole']]),
    helpPage('hT4', [['stopwatch.png', 'hOutTime'], ['screw.png', 'hOutMoves'], ['bulb', 'hGlow'], ['screw_grey.png', 'hNoWay']]),
  ];
  const N = pages().length;
  // The popup opens once; Next / Back / the dots only swap the page inside it (no reopening, no zoom).
  // It keeps the height of its tallest page, so nothing moves or resizes between pages.
  const w = openModal(`<div class="pop">${corners}${title('howToPlay')}${closeBtn}
    <div class="htp-body"></div>
    <div class="dots">${Array.from({ length: N }, (_, i) => `<i data-p="${i}"></i>`).join('')}</div>
    <div class="htp-nav"><button class="btn blue md" data-k="back"><span data-i18n="back"></span></button>
      <button class="btn green md" data-k="go"><span data-i18n="next"></span></button></div></div>`,
    { onClose: () => { if (first) { save.tutorialSeen = true; platform.save({ minor: true }); } } });
  modal.dimClose = true;
  const body = w.querySelector('.htp-body'), back = w.querySelector('[data-k=back]'), go = w.querySelector('[data-k=go] span');
  const show = () => {
    body.innerHTML = pages()[page];
    applyI18n(body);
    for (const d of w.querySelectorAll('[data-p]')) d.classList.toggle('on', +d.dataset.p === page);
    back.style.visibility = page ? 'visible' : 'hidden';
    go.dataset.i18n = page === N - 1 ? 'gotIt' : 'next'; go.textContent = t(go.dataset.i18n);
    const c = body.querySelector('#htp-cv'), p = page;
    if (c) requestAnimationFrame(() => { if (c.isConnected) drawHowTo(c, p); });   // skip pages swapped out meanwhile
  };
  // measure the tallest page once, then fix the height
  let tall = 0;
  for (page = 0; page < N; page++) { show(); tall = Math.max(tall, body.scrollHeight); }
  body.style.setProperty('--htp-h', tall + 'px');
  page = 0; show();
  fitModal();
  for (const d of w.querySelectorAll('[data-p]')) d.addEventListener('click', () => { click(); page = +d.dataset.p; show(); });
  back.addEventListener('click', () => { if (page > 0) { click(); page--; show(); } });
  w.querySelector('[data-k=go]').addEventListener('click', () => { click(); if (page === N - 1) closeModal(); else { page++; show(); } });
}
// one help page: a heading and rows of icon + text (an optional bold name before the text)
function helpPage(head, rows) {
  return `<div class="help"><h3 data-i18n="${head}"></h3>${rows.map(([ico, text, name]) => `<div class="hrow">${ico === 'bulb' ? `<i class="glow-ico"></i>` : `<img src="${UI}${ico}" alt="">`}
    <p>${name ? `<b data-i18n="${name}"></b> ` : ''}<span data-i18n="${text}"></span></p></div>`).join('')}</div>`;
}
function drawHowTo(c, page) {
  const lvl = page === 0
    ? { planks: [{ type: 'line', pts: [[1, 2], [5, 2]], color: 'yellow' }, { type: 'line', pts: [[2, 4], [6, 4]], color: 'blue' }], screws: [[1, 2, 0], [5, 2, 0], [2, 4, 1], [6, 4, 1]], holes: [[7, 2]] }
    : { planks: [{ type: 'line', pts: [[2, 1], [2, 4]], color: 'pink' }, { type: 'line', pts: [[5, 2], [7, 2]], color: 'green' }], screws: [[2, 1, 0], [7, 2, 1]], holes: [[2, 4], [5, 2]] };
  const b = new Board(M, lvl);
  if (page === 1) { b.planks[0].body.angle = 0; M.Body.setAngle(b.planks[0].body, -0.5); M.Body.setPosition(b.planks[0].body, { x: 120 + Math.sin(0.5) * 90, y: 120 + Math.cos(0.5) * 90 }); }
  drawPreview(c, b, { w: 520, h: 300, x0: 20, y0: 40, after: ctx => {
    if (page === 0) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.setLineDash([12, 10]); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(360, 160); ctx.quadraticCurveTo(450, 100, 470, 165); ctx.stroke(); ctx.setLineDash([]);
      drawImg(ctx, images.hand, 345, 225, 70, 86);
    }
  } });
}

function confetti() {
  const box = $('#confetti');
  const colors = ['#ffcf2e', '#2f8fd8', '#f46a86', '#6cc02a', '#ff7a2e', '#a35cff'];
  for (let i = 0; i < 70; i++) {
    const c = document.createElement('i');
    const fromLeft = i % 2 === 0;
    c.style.left = (fromLeft ? Math.random() * 30 : 70 + Math.random() * 30) + '%';
    c.style.background = colors[i % colors.length];
    c.style.setProperty('--dx', ((fromLeft ? 1 : -1) * (60 + Math.random() * 180)) + 'px');
    c.style.setProperty('--r', (Math.random() * 900 - 450) + 'deg');
    c.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
    c.style.animationDelay = (Math.random() * 0.5) + 's';
    box.append(c);
    setTimeout(() => c.remove(), 3800);
  }
}

// ================================================================== input
function click() { audio.play('button'); }
document.addEventListener('pointerdown', () => audio.unlock(), { capture: true });
cv.addEventListener('pointerdown', e => {
  if (screen !== 'game' || !session || modal || hostPaused) return;
  const [x, y] = renderer.toBoard(e.clientX, e.clientY);
  session.tap(x, y);
});
for (const b of $$('.bst')) b.addEventListener('click', () => {
  if (!session) return;
  const name = b.dataset.b;
  if (session.mode === name) { click(); session.setMode(null); return; }   // tap again to put it away
  if (!session.canUse(name)) return;
  click(); useBooster(name);
});
$('#btn-mode-cancel').addEventListener('click', () => { click(); if (session) session.setMode(null); });
$('#btn-pause').addEventListener('click', () => { click(); openPause(); });
$('#btn-help').addEventListener('click', () => { click(); if (session && !session.ended) openHowTo(false); });
$('#btn-settings').addEventListener('click', () => { click(); openSettings(); });
$('#btn-play').addEventListener('click', () => { click(); if (save.maxLevel > COUNT) show('end'); else startLevel(Math.min(save.maxLevel, COUNT)); });
$('#btn-levels').addEventListener('click', () => { click(); show('levels'); });
wireDev($('#dev-bar'));
$('#btn-levels-back').addEventListener('click', () => { click(); show('home'); });
$('#btn-end-home').addEventListener('click', () => { click(); show('home'); });
for (const b of $$('[data-shop]')) b.addEventListener('click', () => { click(); openShop(); });
addEventListener('keydown', e => {
  if (offers.busy || hostPaused) return;                         // an ad or the login window, or DareHop paused the game
  if (e.key === 'Escape') {
    if (modal) { if (modal.next) return; closeModal(); }       // Win / Fail can't be dismissed
    else if (screen === 'game') openPause();
  }
  if (e.key === ' ' && modal && modal.next) { e.preventDefault(); modal.next(); }
});

// ================================================================== main loop
let last = performance.now();
function frame(now) {
  const dt = (now - last) / 1000; last = now;
  if (screen === 'game' && session) {
    session.update(dt);
    renderer.shake = session.shakePx;
    const v = session.view();
    renderer.draw(session.board, v);
    const tip = $('#tut-tip');
    if (v.hand && !modal) {
      tip.textContent = t(v.hand.text);
      tip.classList.remove('hidden');
      const [sx, sy] = renderer.toScreen(v.hand.x, v.hand.y - 60);
      const half = tip.offsetWidth / 2 + 8, W = innerWidth / scale;
      tip.style.left = Math.max(half, Math.min(W - half, sx / scale)) + 'px';
      tip.style.top = sy / scale - 60 + 'px';
    } else tip.classList.add('hidden');
  }
  requestAnimationFrame(frame);
}

// ================================================================== boot (REQ-PROG-1)
async function boot() {
  const host = {
    mute: m => audio.set({ muted: m }),
    pause: p => { hostPaused = p; audio.set({ paused: p }); lockUi(); updatePlaying(); },
    merged: s => { save = s; refreshDiamonds(); },
    note: msg => toast(tm(msg)),
    language: code => { setLanguage(code); applyI18n(); setLevelLabel(); if (session) hooks.mode(session.mode); },
  };
  platform.listen(host);                                         // before the pictures load, so a pause meanwhile holds
  layout();
  const fill = $('#load-fill');
  const step = p => { fill.style.width = Math.round(p * 100) + '%'; platform.loading(p); };
  step(0.1);
  const all = ['btn_green', 'btn_blue', 'btn_yellow', 'btn_orange', 'btn_red', 'btn_grey', 'btn_cream', 'frame', 'panel_wood_wide', 'pill_brown', 'pill_diamond', 'panel_brown',
    'bst_undo', 'bst_unscrew', 'bst_hammer', 'bst_drill', 'ib_play', 'ib_pause', 'ib_home', 'ib_gear', 'ib_close', 'ib_restart', 'ib_next', 'ib_sound', 'ib_music',
    'diamond', 'stopwatch', 'star_gold', 'star_silver', 'star_brown', 'lock_grey', 'ribbon_red', 'ribbon_blue', 'laurel_l', 'laurel_r', 'screw_grey', 'trophy'];
  const t0 = performance.now();
  await Promise.all([
    loadImages(UI).then(() => step(0.4)),
    ...all.map(n => new Promise(r => { const im = new Image(); im.onload = im.onerror = r; im.src = UI + n + '.png'; })),
    document.fonts ? document.fonts.load('800 20px "Baloo 2"').catch(() => {}) : null,
  ]);
  step(0.6);
  save = await platform.init(host);
  step(0.85);
  setLanguage(platform.language || navigator.language);
  applyI18n();
  audio.set({ sound: save.sound !== false, music: save.music !== false });
  refreshDiamonds();
  const wait = 1000 - (performance.now() - t0);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  step(1);
  show('home');
  layout();
  requestAnimationFrame(frame);
  // test switches (not on DareHop's player site): ?unlock opens every level, ?level=N starts level N
  const qs = new URLSearchParams(location.search);
  if (devMode() && qs.has('unlock')) { save.maxLevel = COUNT; platform.save(); }
  if (devMode() && qs.get('level')) startLevel(Math.max(1, Math.min(COUNT, +qs.get('level') || 1)));
}
boot();

// test handle (used by the browser tests)
window.__nb = { get session() { return session; }, get save() { return save; }, audio, get hostPaused() { return hostPaused; }, renderer, startLevel, useBooster, openBuy, openShop, openPause, openSettings, openHowTo, openOutOfTime, show, platform, get modal() { return modal; } };
