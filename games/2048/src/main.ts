/*
 * main.ts: screens, input and game flow. Rules live in engine.ts, drawing in board.ts.
 */
import "./style.css";
import {
  SIZES, SIZE_LABEL, START_UNDOS, WIN_TILE, WIN_UNDO_BONUS, biggest, boardMaxTile, canBuyUndo, chanceTiles, canPlay, canUndo, fromSaved, move, newGame,
  secondChance, toSaved, undo,
  type Dir, type Game, type Size,
} from "./engine";
import { BoardView, textColor, tileUrl } from "./board";
import { fx } from "./fx";
import { keyAction, keyDir, swipeDir } from "./controls";
import { platform } from "./platform";
import { playTimeOn } from "./playtime";
import { sound } from "./audio";
import { Player, type Mood } from "./music";
import { SAVE_KEY, normalizeSave, recordScore, type SaveData, type Theme } from "./store";
import {
  RUSH_BONUS_MS, RUSH_BONUS_TILE, RUSH_MAX_MS, RUSH_START_MS, RUSH_WARN_MS, addRushTime, formatClock, rushBonusMs, type Mode,
} from "./modes";
import { ACHIEVEMENTS, newlyUnlocked } from "./achievements";
import { APPEAR_DELAY_MS, END_OVERLAY_DELAY_MS, TOAST_MS } from "./timing";
import logoUrl from "./assets/svg/logo.svg?url";
import num8Url from "./assets/svg/sheet/tile-8-numbered.svg?url";
import num2048Url from "./assets/svg/sheet/tile-2048-numbered.svg?url";
import coinUrl from "./assets/svg/coin.svg?url";
import coinStackUrl from "./assets/svg/coin-stack.svg?url";
import { UNDO_REWARDS_PER_GAME, breakDue, canWatchForChance, canWatchForUndo, chanceWay, nextAdText, noteRewardAd, packsView, rewardChance, rewardUndo, rewardWaitMs, undoWay } from "./rewards";
import { COIN_AD_COINS, COIN_AD_PER_DAY, coinAdState, coinAdText, mergeCoinAds, watchCoinAd } from "./coinAd";
import { BOARD_FACTOR, MILESTONE_MAX, boardNote, chancePrice, endBonus, milestoneFor, mergeCoins, milestonesReached, undoPrice } from "./coins";

/** A CSS url() that is safe inside a double-quoted HTML attribute (data URIs carry quotes). */
const cssUrl = (u: string) => `url(&quot;${u.replace(/"/g, "%22")}&quot;)`;

export const VERSION = "1.13.1";

// ---------- icons (inlined so they take the text colour) ----------
const iconFiles = import.meta.glob("./assets/svg/icons/*.svg", { eager: true, query: "?raw", import: "default" }) as Record<string, string>;
const ICON: Record<string, string> = {};
for (const [p, svg] of Object.entries(iconFiles)) ICON[p.match(/([\w-]+)\.svg$/)![1]] = svg;
const icon = (name: string) => ICON[name] ?? "";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const fmt = (n: number) => n.toLocaleString("en-US");

// ---------- state ----------
let save: SaveData;
let game: Game | null = null;
let size: Size = 4;
/** Mode of the game on screen (Classic or Rush). */
let mode: Mode = "classic";
let screen: "home" | "game" = "home";
let paused = false;
let modalOpen = false;
let roundOpen = false;
/** The player has moved since the round opened: DareHop's play time starts with the first move, not when the board opens. */
let moved = false;
let bestAtStart = 0;
let bestToastShown = false;
let endTimer = 0;
const board = new BoardView($("board"));

// ---------- boot ----------
async function boot() {
  document.querySelectorAll<HTMLElement>("[data-icon]").forEach((el) => (el.innerHTML = icon(el.dataset.icon!)));
  $<HTMLImageElement>("home-logo").src = logoUrl;
  $<HTMLImageElement>("game-logo").src = logoUrl;
  $("home-settings").innerHTML = icon("settings");
  $("btn-settings").innerHTML = icon("settings");
  $("home-stats").innerHTML = icon("trophy");
  $("home-help").innerHTML = icon("help");
  document.querySelectorAll<HTMLImageElement>("img.coin-ic").forEach((im) => (im.src = coinUrl));

  const info = await platform.init({
    pause: () => setPaused(true),
    resume: () => setPaused(false),
    settings: (s: { muted?: boolean }) => { sound.setHostMuted(!!s?.muted); refreshSound(); },
    player: (d: { reloadRecommended?: boolean; status?: string }) => { if (d?.reloadRecommended && !platform.loginOpen) askReload(d.status === "signed_in"); },
  });
  platform.onCoins = updateCoins;
  platform.onConflict = (stored) => mergeCoinAds(save, normalizeSave(stored));
  sound.setHostMuted(info.muted);
  exposeTestHook();
  save = normalizeSave(await platform.load(SAVE_KEY));
  applyTheme(save.theme);
  sound.setUserMuted(save.muted);
  size = save.lastSize;
  // Coins earned as a guest came along in the save: they become DareHop Coins once, with this save.
  if (platform.coinsOn && save.coins > 0) {
    platform.takeSavedCoins(save.coins);
    save.coins = 0;
    platform.save(SAVE_KEY, save);
  }
  try { await document.fonts.load("800 20px 'Baloo 2'"); } catch { /* ignore */ }

  bindUi();
  refreshSound();
  updateCoins();
  window.setInterval(rushTick, 100);
  sound.onReady = () => {
    const c = sound.context, out = sound.output, nz = sound.noiseBuffer;
    if (c && out && nz) music = new Player(c, out, nz);
    updateMusic();
  };
  showHome();
  platform.loaded();
}

// ---------- home ----------
// small decorative boards for the size cards: [cell index, value]
const MINI: Record<Size, [number, number][]> = {
  3: [[0, 8], [4, 2], [8, 64]],
  4: [[0, 2], [1, 4], [5, 16], [15, 2048]],
  5: [[0, 4], [6, 32], [12, 256], [24, 2]],
  6: [[0, 2], [7, 8], [14, 128], [21, 1024], [35, 4]],
};

const MODE_NOTE: Record<Mode, string> = {
  classic: "Endless play. Make 2048, then keep going.",
  rush: "Two minutes on the clock. Every merge into 128 or more adds 5 seconds.",
};

function showHome() {
  closeEnd();
  screen = "home";
  updateMusic();
  $("game").hidden = true;
  $("home").hidden = false;
  const tab = save.tab;
  document.querySelectorAll<HTMLElement>("#tabs [data-tab]").forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle("on", on);
    b.setAttribute("aria-selected", String(on));
    b.tabIndex = on ? 0 : -1;
  });
  // Both notes sit in the same grid cell (the other one hidden but still sized), so the note's
  // height is the longer one's and nothing on Home moves when the tab changes.
  const note = $("mode-note");
  if (!note.children.length) {
    note.innerHTML = (Object.keys(MODE_NOTE) as Mode[]).map((m) => `<span data-note="${m}">${MODE_NOTE[m]}</span>`).join("");
  }
  note.querySelectorAll<HTMLElement>("[data-note]").forEach((sp) => {
    const on = sp.dataset.note === tab;
    sp.classList.toggle("off", !on);
    sp.setAttribute("aria-hidden", String(!on));
  });
  const box = $("sizes");
  box.innerHTML = "";
  for (const n of SIZES) {
    const st = tab === "rush" ? save.rush[n] : save.stats[n];
    const cont = tab === "rush" ? !!save.rush[n].game : !!save.games[n];
    const card = document.createElement("button");
    card.className = "size-card" + (n === save.lastSize ? " last" : "");
    card.setAttribute("role", "listitem");
    const cells = Array.from({ length: n * n }, (_, i) => {
      const t = MINI[n].find(([at]) => at === i);
      return `<i${t ? ` style="background-image:${cssUrl(tileUrl(t[1]))}"` : ""}></i>`;
    }).join("");
    card.innerHTML =
      `<div class="mini" style="grid-template-columns:repeat(${n},1fr)">${cells}</div>` +
      `<span class="dim">${n}×${n}</span><span class="kind">${tab === "rush" ? "Rush" : SIZE_LABEL[n]}</span>` +
      `<span class="stat">${st.best ? `Best ${fmt(st.best)}` : "Not played yet"}</span>` +
      `<span class="go${cont ? " cont" : ""}"><span class="ic">${icon("play")}</span>${cont ? "Continue" : "Play"}</span>`;
    card.setAttribute("aria-label", `${n} by ${n}, ${SIZE_LABEL[n]}${st.best ? `, best ${st.best}` : ""}${cont ? ", continue" : ""}`);
    card.addEventListener("click", () => { sound.unlock(); sound.tap(); openGame(tab, n); });
    box.appendChild(card);
  }
  (box.querySelector(".size-card.last") as HTMLElement | null)?.focus({ preventScroll: true });
}

// ---------- game screen ----------
/** Saved game of a mode and size. */
function slotGet(m: Mode, n: Size) {
  return m === "rush" ? save.rush[n].game : save.games[n];
}

/** A fresh game for a mode. */
function freshGame(m: Mode, n: Size): Game {
  const g = newGame(n);
  if (m === "rush") g.timeLeft = RUSH_START_MS;
  save.totals.games += 1;
  if (m === "classic") save.stats[n].games += 1;
  return g;
}

/** Best score shown for a mode and size. */
function bestFor(m: Mode, n: Size): number {
  return m === "rush" ? save.rush[n].best : save.stats[n].best;
}

/** Records a score; true if it beat the best of that mode and size. */
function recordBest(m: Mode, n: Size, score: number, tile: number): boolean {
  if (m === "classic") return recordScore(save, n, score, tile);
  const r = save.rush[n];
  if (tile > r.bestTile) r.bestTile = tile;
  if (score > r.best) { r.best = score; return true; }
  return false;
}

function openGame(m: Mode, n: Size) {
  mode = m;
  size = n;
  save.lastSize = n;
  save.tab = m;
  const saved = slotGet(m, n) ? fromSaved(slotGet(m, n)) : null;
  game = saved ?? freshGame(m, n);
  if (m === "rush" && game.timeLeft === null) game.timeLeft = RUSH_START_MS;
  enterGame(!!saved);
}

/** Shows the game screen for the current mode, size and game. */
function enterGame(continued: boolean) {
  if (!game) return;
  const n = size;
  bestAtStart = bestFor(mode, n);
  bestToastShown = false;
  rushLast = 0;
  rushWarned = -1;
  rushArmed = false;
  screen = "game";
  updateMusic();
  $("home").hidden = true;
  $("game").hidden = false;
  $("game").dataset.mode = mode;
  $("size-label").textContent = `${n}×${n} ${mode === "rush" ? "Rush" : SIZE_LABEL[n]}`;
  fitVals();
  fitBoard();
  board.render(game, true);
  updateHud();
  persist();
  startRound();
  platform.event("game_start", { size: n, mode, continued });
  if (game.won && !game.keepPlaying) showWin(true);
  if (!save.seenHowTo) {
    save.seenHowTo = true;
    persist();
    showHowTo(true);
  }
}

function startRound() {
  if (roundOpen) return;
  roundOpen = true;
  moved = false;
  syncPlay();
}
function endRound() {
  if (!roundOpen) return;
  roundOpen = false;
  moved = false;
  syncPlay();
}
/** gameplayStart / gameplayStop to match the screen (platform.gameplay sends only changes). */
function syncPlay() {
  platform.gameplay(playTimeOn({ screen, roundOpen, moved, paused, modalOpen, canPlay: !!game && canPlay(game) }));
}

// ---------- game screen layout ----------
// Portrait: bar, scores, meta, board, actions stacked (the markup as written in index.html).
// Landscape: the board in the middle, a column on each side as tall as the board:
// left = logo, board name, moves … Boards, Settings + Sound; right = Score, Best, Coins … Undo, New game.
const portraitMQ = window.matchMedia("(orientation: portrait), (max-aspect-ratio: 1/1)");
const parts = {
  panel: document.querySelector<HTMLElement>("#game .panel")!, bar: document.querySelector<HTMLElement>("#game .bar")!,
  actions: document.querySelector<HTMLElement>("#game .actions")!, scores: document.querySelector<HTMLElement>("#game .scores")!,
  meta: document.querySelector<HTMLElement>("#game .meta")!,
  home: $("btn-home"), logo: $("game-logo"), settings: $("btn-settings"), undo: $("btn-undo"), newg: $("btn-new"), sound: $("btn-sound"),
  wrap: $("board-wrap"),
};
const div = (cls: string, ...kids: HTMLElement[]) => { const d = document.createElement("div"); d.className = cls; d.append(...kids); return d; };

/** Puts the game screen's parts where the current orientation wants them. */
function layoutGame() {
  const g = $("game");
  const want = portraitMQ.matches ? "port" : "land";
  if (g.dataset.layout === want) return;
  g.dataset.layout = want;
  const P = parts;
  if (want === "land") {
    g.replaceChildren(
      div("side left", P.logo, P.meta, div("grow"), P.home, div("tools", P.settings, P.sound)),
      P.wrap,
      div("side right", P.scores, div("grow"), div("acts", P.undo, P.newg)),
    );
  } else {
    P.bar.replaceChildren(P.home, P.logo, P.settings);
    P.actions.replaceChildren(P.undo, P.newg, P.sound);
    P.panel.replaceChildren(P.bar, P.scores, P.meta, P.actions);
    g.replaceChildren(P.panel, P.wrap);
  }
}

function fitBoard() {
  if (screen !== "game" || !game) return;
  layoutGame();
  const g = $("game");
  const wrap = $("board-wrap");
  let px: number;
  if (g.dataset.layout === "land") {
    const cs = getComputedStyle(g);
    const W = g.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const H = g.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    let side = Math.round(Math.min(300, Math.max(150, W * 0.2)));
    const gap = Math.round(Math.min(40, Math.max(14, W * 0.028)));
    px = Math.floor(Math.min(H, W - 2 * side - 2 * gap, 760));
    if (px < 300) { side = 140; px = Math.floor(Math.min(H, W - 2 * side - 2 * gap, 760)); }
    px = Math.max(200, px);
    // Side columns are designed at 220 px; wider ones scale up as a whole (zoom) so text grows too.
    const k = side >= 220 ? Math.min(1.35, side / 220) : 1;
    g.style.setProperty("--k", String(k));
    g.style.setProperty("--side", `${k > 1 ? 220 : side}px`);
    g.style.setProperty("--sgap", `${gap}px`);
    g.style.setProperty("--bpx", `${px}px`);
    g.classList.toggle("short", px < 420);
    wrap.style.width = wrap.style.height = `${px}px`;
  } else {
    wrap.style.width = wrap.style.height = "";
    g.classList.remove("short");
    const r = wrap.getBoundingClientRect();
    px = Math.max(200, Math.floor(Math.min(r.width, r.height, 640)));
  }
  board.layout(px, game.n);
  $("board").classList.toggle("compact", px < 440);
  $("board").classList.toggle("tiny", px < 370);
  fitVals();
}

function updateHud() {
  if (!game) return;
  $("score").textContent = fmt(game.score);
  $("best").textContent = fmt(Math.max(bestFor(mode, size), game.score));
  $("moves").textContent = `${fmt(game.moves)} ${game.moves === 1 ? "move" : "moves"}`;
  const badge = $("undo-count");
  if (game.undos > 0 || !buyUndoOk() || undoWay(platform.adsEnabled, game, mode) === "ad") {
    badge.className = "badge";
    badge.textContent = String(game.undos);
  } else {
    badge.className = "badge price";
    badge.innerHTML = `<img src="${coinUrl}" alt="">${undoPrice(game.undosBought)}`;
  }
  $<HTMLButtonElement>("btn-undo").disabled = mode === "rush" || (!canUndo(game) && !buyUndoOk());
  $("timer").hidden = mode !== "rush";
  if (mode === "rush") showClock();
  fitVals();
}

/** Shrinks a score figure that would overflow its box. */
function fitVals() {
  document.querySelectorAll<HTMLElement>(".score-box .val").forEach((el) => {
    el.style.fontSize = "";
    let px = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollWidth > el.clientWidth + 1 && px > 13) { px -= 1; el.style.fontSize = `${px}px`; }
  });
}

function scorePop(n: number) {
  const el = document.createElement("span");
  el.className = "score-pop";
  el.textContent = `+${fmt(n)}`;
  $("score-box").appendChild(el);
  setTimeout(() => el.remove(), 650);
}

let toastTimer = 0;
const toastQueue: string[] = []; // HTML built only from our own text and numbers
/** A short message over the board; `why` adds a coin line under it. */
function toast(text: string, why = "", coin = true) {
  toastQueue.push(why ? `<b>${text}</b><span class="why">${coin ? `<img src="${coinUrl}" alt="">` : ""}${why}</span>` : `<b>${text}</b>`);
  if (!toastTimer) nextToast();
}
function nextToast() {
  const t = toastQueue.shift();
  const el = $("toast");
  if (!t) { toastTimer = 0; el.classList.remove("show"); return; }
  el.innerHTML = t;
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
  toastTimer = window.setTimeout(nextToast, TOAST_MS);
}

function persist() {
  if (game) {
    const sv = game.over ? null : toSaved(game);
    if (mode === "rush") save.rush[game.n as Size].game = sv;
    else save.games[game.n as Size] = sv;
  }
  platform.save(SAVE_KEY, save);
}

/** Bought undos: Classic only (Rush has no undo). */
function buyUndoOk(): boolean { return !!game && mode === "classic" && canBuyUndo(game); }

// ---------- playing ----------
function blocked() { return screen !== "game" || !game || paused || modalOpen; }

function doMove(dir: Dir) {
  if (blocked() || !game || !canPlay(game)) return;
  const prevMax = game.maxTile;
  const res = move(game, dir);
  if (!res.moved) return;
  moved = true;
  syncPlay();
  sound.slide();
  board.animate(res);
  if (res.gained) {
    scorePop(res.gained);
    sound.merge(Math.max(...res.merges.map((m) => m.v)));
  }
  save.totals.moves += 1;
  if (mode === "rush" && !rushArmed) { rushArmed = true; showClock(); }
  save.totals.tiles2048 += res.merges.filter((m) => m.v === WIN_TILE).length;
  if (mode === "rush") {
    const bonus = rushBonusMs(res.merges.map((m) => m.v));
    if (bonus) { game.timeLeft = addRushTime(game.timeLeft ?? 0, bonus); clockPop(bonus); }
    if (res.wonNow) game.keepPlaying = true; // Rush never stops for the win message
  }
  const newBest = recordBest(mode, size, game.score, biggest(game));
  if (newBest && bestAtStart > 0 && !bestToastShown) {
    bestToastShown = true;
    toast("New best score!");
    sound.newBest();
  }
  celebrateMerges(res.merges, prevMax);
  const reached = milestonesReached(prevMax, game.maxTile, size);
  const earned = res.merges.reduce((a, m) => a + mergeCoins(m.v), 0) + reached.reduce((a, m) => a + m.coins, 0);
  if (earned > 0) {
    const top = res.merges.reduce((a, b) => (b.v > a.v ? b : a));
    addCoins(earned);
    window.setTimeout(() => coinFly(earned, board.tileRect(top.id)), APPEAR_DELAY_MS + 80);
  }
  // Each first-time tile says what it paid: 512 and 1024 in a toast, 2048 in the win message,
  // bigger tiles in their banner.
  for (const m of reached) {
    platform.event("milestone", { size, tile: m.v, coins: m.coins });
    if (m.v >= WIN_TILE) { milestonePaid.set(m.v, m.coins); continue; }
    toast(`${fmt(m.v)} tile!`, `+${fmt(m.coins)} coins for your first ${fmt(m.v)}${boardNote(size)}`);
    sound.milestone();
  }
  if (res.merges.some((m) => m.v === boardMaxTile(size))) {
    toast("Perfect board!", `${fmt(boardMaxTile(size))} is the biggest tile a ${size}×${size} board can hold.`, false);
    platform.event("perfect_board", { size, mode });
  }
  updateHud();
  if (res.wonNow) {
    platform.event("win", { size, mode, moves: game.moves, score: game.score });
    if (mode !== "rush") { syncPlay(); showWin(false); }
  }
  checkAch();
  if (res.overNow) endGame("moves");
  persist();
}

/** The game on screen has ended (no moves left, or Rush time is up). */
function endGame(why: "moves" | "time") {
  if (!game) return;
  game.over = true;
  endRound();
  platform.event("game_over", { size, mode, why, score: game.score, tile: biggest(game), moves: game.moves });
  updateMusic();
  music?.duck(3);
  if (mode === "rush") showRushEnd(why);
  else showOver();
  checkAch();
  persist();
}

function doUndo() {
  if (blocked() || !game) return;
  if (mode === "rush") return;
  if (!canUndo(game)) {
    if (!buyUndoOk()) return;
    // The extra undos an ad can give come only from the ad; Coins buy them after those (or where DareHop shows no ads).
    if (undoWay(platform.adsEnabled, game, mode) === "ad") { showUndoAd(); return; }
    const price = undoPrice(game.undosBought);
    if (!spend(price)) { showCoins(`An extra undo costs ${price} coins. You have ${fmt(coinBalance())}.`); return; }
    game.undosBought += 1;
    game.undos += 1;
    platform.event("coins_spent", { item: "undo", price, size });
  }
  const wasOver = game.over;
  undo(game);
  sound.undo();
  closeEnd();
  board.render(game);
  updateHud();
  persist();
  platform.event("undo", { size, left: game.undos });
  if (wasOver) startRound();
}

function askNewGame() {
  if (screen !== "game" || !game || paused) return;
  if (game.moves > 0 && !game.over) {
    modal(`<h2>Start a new game?</h2><p>This ${size}×${size} game ends with a score of ${fmt(game.score)}.</p>`, [
      { label: "Keep playing", kind: "sec" },
      { label: "New game", kind: "pri", action: startNewGame },
    ]);
  } else startNewGame();
}

/** Waiting for DareHop's answer to an ad request: no other ad request and no new game meanwhile. */
let adBusy = false;

function startNewGame() {
  if (!game || adBusy) return;
  clearCheer();
  endRound();
  platform.event("restart", { size, score: game.score });
  closeEnd();
  // A break ad between games (DareHop paces it and pauses the game while it plays).
  if (breakDue(game) && platform.adsEnabled) {
    adBusy = true;
    void platform.adBreak("game_end").then((r) => {
      adBusy = false;
      platform.event("ad_break", { placement: "game_end", status: r.status });
      if (screen === "game") beginNewGame();
    });
    return;
  }
  beginNewGame();
}

/** The new game itself, after any break ad. */
function beginNewGame() {
  if (!game) return;
  game = freshGame(mode, size);
  bestAtStart = bestFor(mode, size);
  bestToastShown = false;
  rushLast = 0;
  rushArmed = false;
  updateMusic();
  board.render(game, true);
  updateHud();
  persist();
  startRound();
}

function keepGoing() {
  if (!game) return;
  game.keepPlaying = true;
  closeEnd();
  updateHud();
  persist();
  syncPlay();
}

// ---------- celebrations for 2048 and up ----------
const CHEER_AT_MS = APPEAR_DELAY_MS + 60; // just after the merged tile pops in
let bannerTimer = 0;
/** Coins paid for 2048+ milestones in the last move, shown in the win message or banner. */
const milestonePaid = new Map<number, number>();

/** Every 2048+ merge sparkles; the first time a value is reached in this game gets confetti and a banner. */
function celebrateMerges(merges: { id: number; v: number }[], prevMax: number) {
  const big = merges.filter((m) => m.v >= WIN_TILE);
  if (!big.length) return;
  const top = big.reduce((a, b) => (b.v > a.v ? b : a));
  const record = top.v > prevMax;
  window.setTimeout(() => {
    if (screen !== "game") return;
    for (const m of big) {
      board.shine(m.id);
      const r = board.tileRect(m.id);
      if (r) fx.sparkle(r.left + r.width / 2, r.top + r.height / 2, r.width);
    }
    sound.celebrate(record);
    if (record) music?.duck(2.5);
    if (!record) return;
    const br = $("board").getBoundingClientRect();
    fx.confetti(br, top.v >= 4096 ? 1.25 : 1);
    $("board").classList.remove("cheer");
    void $("board").offsetWidth;
    $("board").classList.add("cheer");
    if (top.v > WIN_TILE || mode === "rush") showBanner(top.v);
  }, CHEER_AT_MS);
}

/** A big tile and its name over the board for about 2.4 s; play goes on underneath. */
function showBanner(v: number) {
  const b = $("banner");
  const times = v / WIN_TILE;
  b.innerHTML = `<div class="tile-in d${Math.min(String(v).length, 7)}" style="background-image:${cssUrl(tileUrl(v))}"><span style="color:${v >= 4096 ? "#FFE39A" : "#4A2E05"}">${v}</span></div>` +
    `<div class="b-text"><strong>${fmt(v)}!</strong><span>New highest tile, ${times}× the goal</span>` +
    (milestonePaid.get(v) ? `<span class="why"><img src="${coinUrl}" alt="">+${fmt(milestonePaid.get(v)!)} coins for your first ${fmt(v)}${boardNote(size)}</span>` : "") + `</div>`;
  milestonePaid.delete(v);
  b.hidden = false;
  b.classList.remove("show");
  void b.offsetWidth;
  b.classList.add("show");
  clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => { b.hidden = true; b.classList.remove("show"); }, 2500);
}

function clearCheer() {
  fx.clear();
  clearTimeout(bannerTimer);
  $("banner").hidden = true;
}

// ---------- Rush clock ----------
let rushLast = 0;     // performance.now() of the last tick while the clock ran (0 = stopped)
let rushWarned = -1;  // last whole second that ticked in the final 10 s
let rushSaveAt = 0;
/** Rush: the clock starts with the first move after the board opens (also after a reload). */
let rushArmed = false;

/** The clock runs only while a Rush game is really being played. */
function rushRunning(): boolean {
  return mode === "rush" && screen === "game" && !!game && !game.over && rushArmed && (game.timeLeft ?? 0) > 0 &&
    !paused && !modalOpen && !document.hidden;
}

function rushTick() {
  if (!rushRunning()) { rushLast = 0; return; }
  const now = performance.now();
  if (rushLast) {
    game!.timeLeft = Math.max(0, (game!.timeLeft ?? 0) - (now - rushLast));
    const sec = Math.ceil(game!.timeLeft / 1000);
    if (game!.timeLeft <= RUSH_WARN_MS && sec !== rushWarned && sec > 0) { rushWarned = sec; sound.tick(sec <= 3); }
    showClock();
    music?.setIntensity(game!.timeLeft <= 30_000 ? 1 : 0);
    if (now - rushSaveAt > 5000) { rushSaveAt = now; persist(); }
    if (game!.timeLeft <= 0) { rushLast = 0; sound.timeUp(); endGame("time"); return; }
  }
  rushLast = now;
}

function showClock() {
  if (!game) return;
  const left = game.timeLeft ?? 0;
  $("timer-t").textContent = formatClock(left);
  $("timer").classList.toggle("warn", left <= RUSH_WARN_MS);
  $("timer").classList.toggle("waiting", !rushArmed);
}

/** "+5 s" next to the clock. */
function clockPop(ms: number) {
  const el = document.createElement("span");
  el.className = "score-pop clock-pop";
  el.textContent = `+${Math.round(ms / 1000)} s`;
  $("timer").appendChild(el);
  setTimeout(() => el.remove(), 650);
}

function showRushEnd(why: "moves" | "time") {
  if (!game) return;
  const best = game.score > 0 && game.score >= bestFor("rush", size) && bestAtStart < game.score;
  const due = Math.max(0, endBonus(game.score, size) - game.endBonusPaid);
  if (due) { game.endBonusPaid += due; addCoins(due); }
  const coinImg = `<img src="${coinUrl}" alt="">`;
  platform.event("rush_end", { size, why, score: game.score, tile: biggest(game) });
  showEnd("over", `<h2>${why === "time" ? "Time's up" : "No moves left"}</h2><p class="final">Score <b>${fmt(game.score)}</b></p>` +
    `<div class="row tight">${best ? `<span class="chip">New best</span>` : `<span class="chip quiet">Best ${fmt(bestFor("rush", size))}</span>`}<span class="chip quiet">Best tile ${fmt(biggest(game))}</span></div>` +
    (due ? `<p class="coin-why">${coinImg}+${fmt(due)} coins: 1 for every 200 points${boardNote(size)}</p>` : "") +
    `<div class="row"><button class="btn sec" data-a="boards" aria-label="Boards"><span class="ic">${icon("grid")}</span><span class="t">Boards</span></button>` +
    `<button class="btn pri" data-a="new"><span class="ic">${icon("restart")}</span>Play again</button></div>`,
  why === "time", () => { sound.gameOver(); if (due) coinFly(due, $("end").querySelector(".coin-why img")?.getBoundingClientRect() ?? null); });
  if (why === "time" && due) window.setTimeout(() => coinFly(due, $("end").querySelector(".coin-why img")?.getBoundingClientRect() ?? null), 300);
}

// ---------- achievements and stats ----------
/** Unlocks every achievement reached now; each pays its coins once. */
function checkAch() {
  for (let pass = 0; pass < 3; pass++) {
    const got = newlyUnlocked(save.ach, {
      game, mode, size, totals: save.totals,
    });
    if (!got.length) return;
    for (const a of got) {
      save.ach[a.id] = Date.now();
      addCoins(a.coins);
      platform.event("achievement", { id: a.id, coins: a.coins });
    }
    if (screen === "game") {
      // one toast per move: several unlocks at once share it
      const sum = got.reduce((t, a) => t + a.coins, 0);
      if (got.length === 1) toast(`Achievement: ${got[0].name}`, `+${fmt(sum)} coins, ${got[0].text.toLowerCase()}`);
      else toast(`${got.length} achievements!`, `+${fmt(sum)} coins: ${got.map((a) => a.name).join(", ")}`);
      sound.milestone();
    }
    updateCoins();
  }
}

function showStats() {
  const t = save.totals;
  const tiles = [["Games", t.games], ["Moves", t.moves], ["2048 tiles", t.tiles2048], ["Coins earned", t.coinsEarned]]
    .map(([k, v]) => `<div><b>${fmt(v as number)}</b><span>${k}</span></div>`).join("");
  const rowC = SIZES.map((n) => `<tr><td>${n}×${n}</td><td>${fmt(save.stats[n].best)}</td><td>${save.stats[n].bestTile ? fmt(save.stats[n].bestTile) : "–"}</td><td>${fmt(save.stats[n].games)}</td></tr>`).join("");
  const rowR = SIZES.map((n) => `<tr><td>${n}×${n}</td><td>${fmt(save.rush[n].best)}</td><td>${save.rush[n].bestTile ? fmt(save.rush[n].bestTile) : "–"}</td></tr>`).join("");
  const ctx = { game: null, mode: "classic" as Mode, size: 4 as Size, totals: t };
  const got = ACHIEVEMENTS.filter((a) => save.ach[a.id]).length;
  const coinImg = `<img src="${coinUrl}" alt="">`;
  const ach = ACHIEVEMENTS.map((a) => {
    const done = !!save.ach[a.id];
    const pr = !done && a.progress ? a.progress(ctx) : null;
    return `<li class="${done ? "done" : ""}"><span class="badge-ic">${icon(done ? "check" : "star")}</span>` +
      `<span class="a-text"><b>${a.name}</b><span>${a.text}</span>` +
      (pr ? `<span class="bar"><i style="width:${Math.round((pr[0] / pr[1]) * 100)}%"></i></span><span class="pr">${fmt(pr[0])} / ${fmt(pr[1])}</span>` : "") +
      `</span><span class="a-coins">${coinImg}${a.coins}</span></li>`;
  }).join("");
  modal(`<h2>Stats</h2><div class="stat-tiles">${tiles}</div>` +
    `<h3>Classic</h3><table class="stat-table"><tr><th>Board</th><th>Best</th><th>Best tile</th><th>Games</th></tr>${rowC}</table>` +
    `<h3>Rush</h3><table class="stat-table"><tr><th>Board</th><th>Best</th><th>Best tile</th></tr>${rowR}</table>` +
    `<h3>Achievements <span class="count">${got} of ${ACHIEVEMENTS.length}</span></h3><ul class="ach-list">${ach}</ul>`,
  [{ label: "Done", kind: "pri" }]);
  document.querySelector(".modal")?.classList.add("wide");
}

// ---------- end messages on the board ----------
function closeEnd() {
  clearTimeout(endTimer);
  const end = $("end");
  end.hidden = true;
  end.className = "end";
  end.innerHTML = "";
}

function showEnd(cls: string, html: string, now: boolean, onShow?: () => void) {
  const end = $("end");
  end.className = `end ${cls}${now ? " now" : ""}`;
  end.innerHTML = html;
  end.hidden = false;
  void end.offsetWidth;
  end.classList.add("show");
  clearTimeout(endTimer);
  if (onShow) endTimer = window.setTimeout(onShow, now ? 0 : END_OVERLAY_DELAY_MS);
  // focus the main button once the message is visible
  window.setTimeout(() => (end.querySelector(".btn.pri") as HTMLElement | null)?.focus({ preventScroll: true }), now ? 0 : END_OVERLAY_DELAY_MS);
}

function showWin(now: boolean) {
  const big = `<div class="big-tile tile-in d4" style="background-image:${cssUrl(tileUrl(2048))};--cell:clamp(90px, calc(var(--board) * .26), 140px)"><span style="color:#4A2E05">2048</span></div>`;
  const paid = now ? 0 : milestonePaid.get(WIN_TILE) ?? 0;
  milestonePaid.delete(WIN_TILE);
  const why = paid ? `<p class="coin-why"><img src="${coinUrl}" alt="">+${fmt(paid)} coins for your first 2048${boardNote(size)}</p>` : "";
  showEnd("win", `${big}<h2>You made 2048!</h2><p>Keep going for a bigger tile. You get ${WIN_UNDO_BONUS} more undos.</p>${why}` +
    `<div class="row"><button class="btn sec" data-a="new">New game</button><button class="btn pri" data-a="keep">Keep going</button></div>`,
  now, () => { sound.win(); music?.duck(3.5); });
  if (now) { sound.win(); music?.duck(3.5); }
}

function showOver(now = false) {
  if (!game) return;
  const best = game.score >= bestFor(mode, size) && game.score > 0 && bestAtStart < game.score;
  // end-of-game coins: only the part not paid before (a second chance doesn't pay twice)
  const due = Math.max(0, endBonus(game.score, size) - game.endBonusPaid);
  if (due) { game.endBonusPaid += due; addCoins(due); }
  const cp = chancePrice(game.chances);
  const short = coinBalance() < cp ? " short" : "";
  const coinImg = `<img src="${coinUrl}" alt="">`;
  let undoBtn = "";
  if (canUndo(game)) undoBtn = `<button class="btn sec" data-a="undo"><span class="ic">${icon("undo")}</span>Undo</button>`;
  else if (buyUndoOk() && undoWay(platform.adsEnabled, game, mode) === "ad") undoBtn = `<button class="btn sec" data-a="undo"><span class="ic">${icon("undo")}</span>Undo</button>`;
  else if (buyUndoOk()) undoBtn = `<button class="btn sec" data-a="undo"><span class="ic">${icon("undo")}</span>Undo<span class="price">${coinImg}${undoPrice(game.undosBought)}</span></button>`;
  // The second chance comes from an ad while that one is on offer (once per game), else for Coins: never both at once.
  const chanceAd = chanceWay(platform.adsEnabled, game, mode) === "ad";
  showEnd("over", `<h2>No moves left</h2><p class="final">Score <b>${fmt(game.score)}</b></p>` +
    (best ? `<div class="row tight"><span class="chip">New best</span></div>` : "") +
    (due ? `<p class="coin-why">${coinImg}+${fmt(due)} coins: 1 for every 200 points${game.chances && game.endBonusPaid > due ? " since your second chance" : ""}${boardNote(size)}</p>` : "") +
    (chanceAd
      ? `<button class="btn pri wide watch-chance" data-a="watch-chance"><span class="ic">${icon("play")}</span><span class="t">${CHANCE_AD}</span></button>`
      : `<button class="btn pri wide${short}" data-a="chance"><span class="ic">${icon("chance")}</span>Second chance<span class="price">${coinImg}${fmt(cp)}</span></button>`) +
    `<p class="hint">Clears the ${game.n <= 3 ? "2" : "3"} smallest tiles so you can keep going.</p>` +
    (chanceAd ? `<p class="reward-note" hidden></p>` : "") +
    `<div class="row">${undoBtn}<button class="btn sec" data-a="boards" aria-label="Boards"><span class="ic">${icon("grid")}</span><span class="t">Boards</span></button><button class="btn sec" data-a="new">Try again</button></div>`,
  now, now ? undefined : () => { sound.gameOver(); if (due) coinFly(due, $("end").querySelector(".coin-why img")?.getBoundingClientRect() ?? null); });
  if (!due) updateCoins();
  if (chanceAd) adButton($("end").querySelector<HTMLButtonElement>(".watch-chance"), CHANCE_AD);
}

const CHANCE_AD = "Watch an ad: free second chance";
const UNDO_AD = "Watch an ad: +1 undo";

/**
 * A reward ad button. All reward ads share one wait (rewards.ts): 2 minutes after an ad watched to the end. Meanwhile
 * the button is greyed and reads "Next ad in m:ss"; the timer ends with the button.
 */
function adButton(btn: HTMLButtonElement | null, label: string) {
  if (!btn) return;
  const show = () => {
    const ms = rewardWaitMs(save, Date.now());
    btn.querySelector(".t")!.textContent = ms ? nextAdText(ms) : label;
    btn.querySelector<HTMLElement>(".ic")!.hidden = ms > 0;
    btn.disabled = ms > 0;
  };
  show();
  const timer = window.setInterval(() => {
    if (!btn.isConnected) clearInterval(timer);
    else if (!adBusy) show();
  }, 500);
}

/** Second chance: pay, clear the smallest tiles, keep playing (a new round). */
function doChance() {
  if (!game || !game.over || paused || modalOpen) return;
  const price = chancePrice(game.chances);
  if (!spend(price)) { showCoins(`A second chance costs ${fmt(price)} coins. You have ${fmt(coinBalance())}.`); return; }
  platform.event("coins_spent", { item: "second_chance", price, size });
  playOn(secondChance(game));
}

/** "Watch an ad: free second chance": the same clearing as the paid one when the ad was watched to the end. */
async function watchForChance(btn: HTMLButtonElement | null) {
  if (!game || !game.over || adBusy || paused || modalOpen || !canWatchForChance(game, mode)) return;
  if (rewardWaitMs(save, Date.now()) > 0) return;
  adBusy = true;
  if (btn) btn.disabled = true;
  const r = await platform.adRewarded("second_chance");
  adBusy = false;
  noteRewardAd(save, r, Date.now());
  persist();
  platform.event("ad_reward", { item: "second_chance", status: r.status, size });
  if (!game || !game.over) return;
  if (!r.rewarded) {
    if (btn) btn.disabled = false;
    const note = $("end").querySelector<HTMLElement>(".reward-note");
    if (note) { note.textContent = rewardMiss(r, "second chance"); note.hidden = false; }
    return;
  }
  playOn(rewardChance(game));
}

/** After a second chance (paid or watched): show the cleared board and start a new round. */
function playOn(cleared: number[]) {
  if (!game) return;
  closeEnd();
  board.render(game);
  for (const i of cleared) {
    const r = board.cellRect(i);
    if (r) fx.sparkle(r.left + r.width / 2, r.top + r.height / 2, r.width * 0.8);
  }
  updateHud();
  persist();
  startRound();
}

$("end").addEventListener("click", (e) => {
  const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
  if (!a || !$("end").classList.contains("show")) return;
  sound.tap();
  if (a === "keep") keepGoing();
  if (a === "new") startNewGame();
  if (a === "undo") doUndo();
  if (a === "boards") goHome();
  if (a === "chance") doChance();
  if (a === "watch-chance") void watchForChance((e.target as HTMLElement).closest("button"));
});

/** "Out of undos": the extra undo an ad gives, without a Coin price next to it. Opened by Undo when the free ones are used. */
function showUndoAd() {
  if (!game) return;
  modal(`<h2>Out of undos</h2><p>Watch a short ad for one more undo.</p>` +
    `<button class="btn pri wide watch-undo" id="watch-undo"><span class="ic">${icon("play")}</span><span class="t">${UNDO_AD}</span></button>` +
    `<p class="reward-note" id="watch-undo-note" hidden></p>`,
  [{ label: "Not now", kind: "sec" }]);
  const wb = document.getElementById("watch-undo") as HTMLButtonElement;
  wb.onclick = () => { sound.tap(); void watchForUndo(wb); };
  adButton(wb, UNDO_AD);
}

/** "Watch an ad: +1 undo": a free undo, used at once, when the ad was watched to the end. */
async function watchForUndo(btn: HTMLButtonElement) {
  if (!game || adBusy || !canWatchForUndo(game, mode)) return;
  if (rewardWaitMs(save, Date.now()) > 0) return;
  popupAdBusy(true);
  btn.disabled = true;
  const r = await platform.adRewarded("undo");
  popupAdBusy(false);
  noteRewardAd(save, r, Date.now());
  persist();
  platform.event("ad_reward", { item: "undo", status: r.status, size });
  if (!game) return;
  if (!r.rewarded) {
    btn.disabled = false;
    const note = document.getElementById("watch-undo-note");
    if (note) { note.textContent = rewardMiss(r, "undo"); note.hidden = false; }
    return;
  }
  rewardUndo(game);
  modalClose?.();
  doUndo();
}
/** An ad asked for in a popup: until the answer, the popup takes no taps and stays open. */
function popupAdBusy(on: boolean) {
  adBusy = on;
  $("modal-root").inert = on;
}
const popupAdGate = { get busy() { return adBusy; }, set busy(on: boolean) { popupAdBusy(on); } };

/** Shows the coin ad button's state: ready, counting down to the next one, or used up for today. */
function showCoinAd(btn: HTMLButtonElement) {
  const st = coinAdState(save, new Date());
  const { label, note } = coinAdText(st);
  btn.disabled = !st.ready;
  btn.querySelector<HTMLElement>(".ic")!.hidden = !st.ready;
  btn.querySelector(".t")!.textContent = label;
  const el = document.getElementById("watch-coins-note");
  if (el) el.textContent = note;
}

/** "Watch an ad: +15 coins" in the coins popup: coins only when the ad was watched to the end. */
async function watchForCoins(btn: HTMLButtonElement) {
  const asked = watchCoinAd(save, popupAdGate, () => platform.adRewarded("coins"));
  if (adBusy) btn.disabled = true;
  const r = await asked;
  if (!r) return;
  platform.event("ad_reward", { item: "coins", status: r.answer.status });
  showCoinAd(btn);
  if (!r.answer.rewarded) {
    const el = document.getElementById("watch-coins-note");
    if (el) el.textContent = rewardMiss(r.answer, "coins");
    return;
  }
  if (!r.coins) return;
  addCoins(r.coins);
  persist();
  updateCoins();
  sound.coin();
  const wallet = document.getElementById("wallet-n");
  if (wallet) wallet.textContent = fmt(coinBalance());
  const note = document.getElementById("coin-note");
  if (note) { note.textContent = `+${r.coins} coins! You have ${fmt(coinBalance())} now.`; note.hidden = false; }
  refreshChance();
}

/** Coins arrived while a game's end card is behind the popup: its second chance may be affordable now. Rush's card has none. */
function refreshChance() {
  if (game) $("end").querySelector("[data-a=chance]")?.classList.toggle("short", coinBalance() < chancePrice(game.chances));
}

/** The note under a "Watch an ad" button when no reward came. */
function rewardMiss(r: { shown: boolean }, what: string): string {
  return r.shown ? `The ad was closed early, so no ${what}.` : "No ad right now. Try again later.";
}


// ---------- coins ----------
/** Coins the player has now: DareHop's balance when signed in with Coins, else the save's. */
function coinBalance(): number { return platform.coinsOn ? platform.coins : save.coins; }

/** Adds coins (the counter updates when the flying coins land, see coinFly). */
function addCoins(n: number) {
  if (n <= 0) return;
  save.totals.coinsEarned += n;
  if (platform.coinsOn) platform.changeCoins(n); else save.coins += n;
}

/** Takes coins if there are enough. */
function spend(price: number): boolean {
  if (coinBalance() < price) return false;
  if (platform.coinsOn) platform.changeCoins(-price); else save.coins -= price;
  sound.spend();
  updateCoins();
  persist();
  return true;
}

function updateCoins() {
  const v = fmt(coinBalance());
  $("coins").textContent = v;
  $("home-coins").querySelector(".n")!.textContent = v;
  if (game && screen === "game") updateHud();
}

/** A few coins fly from a point to the coin counter, then the counter shows the new balance. */
function coinFly(n: number, from: DOMRect | null) {
  const target = (screen === "game" ? $("coin-box") : $("home-coins")).querySelector("img")!.getBoundingClientRect();
  if (!from || fx.reduced) { updateCoins(); coinPop(n); return; }
  const count = Math.min(8, Math.max(3, Math.ceil(Math.log2(n + 1)) + 1));
  const sx = from.left + from.width / 2, sy = from.top + from.height / 2;
  const tx = target.left + target.width / 2, ty = target.top + target.height / 2;
  let landed = 0;
  for (let i = 0; i < count; i++) {
    const c = document.createElement("img");
    c.src = coinUrl;
    c.className = "coin-fly";
    c.alt = "";
    document.body.appendChild(c);
    const mx = sx + (Math.random() - 0.5) * 120, my = Math.min(sy, ty) - 40 - Math.random() * 60;
    const anim = c.animate([
      { transform: `translate(${sx - 14}px, ${sy - 14}px) scale(.4)`, opacity: 0 },
      { transform: `translate(${mx - 14}px, ${my - 14}px) scale(1.1)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${tx - 14}px, ${ty - 14}px) scale(.8)`, opacity: 1 },
    ], { duration: 650 + i * 40, delay: i * 55, easing: "cubic-bezier(.5,0,.6,1)", fill: "both" });
    anim.onfinish = () => {
      c.remove();
      sound.coin();
      if (++landed === 1) { updateCoins(); coinPop(n); }
      const box = screen === "game" ? $("coin-box") : $("home-coins");
      box.classList.remove("bump"); void box.offsetWidth; box.classList.add("bump");
    };
  }
}

function coinPop(n: number) {
  if (screen !== "game") return;
  const el = document.createElement("span");
  el.className = "score-pop coin-pop";
  el.textContent = `+${fmt(n)}`;
  $("coin-box").appendChild(el);
  setTimeout(() => el.remove(), 650);
}

/** Where the coins are kept, shown in the Coins popup (platform.coinSource). */
const COIN_SOURCE: Record<typeof platform.coinSource, string> = {
  darehop: "These are your DareHop Coins for 2048, kept in your DareHop account.",
  guest: "You're playing as a guest, so coins are kept in this browser.",
  not_granted: "DareHop Coins aren't turned on for 2048 yet, so for now your coins are kept in this browser.",
  error: "Your DareHop Coins couldn't be loaded, so for now coins are kept in this browser. Reload the game to try again.",
  outside: "This copy of 2048 isn't running on DareHop, so coins are kept in this browser.",
};

/** Why coin packs can't be bought here, shown in the packs spot of the Coins popup. */
function packsUnavailable(): string {
  switch (platform.coinSource) {
    case "darehop": return "No coin packs are on sale for 2048 yet.";
    case "guest": return "Sign in to DareHop to buy coin packs.";
    case "not_granted": return "Coin packs aren't on sale for 2048 yet.";
    case "error": return "Coin packs couldn't be loaded. Reload the game to try again.";
    default: return "Coin packs are sold when you play 2048 on DareHop.";
  }
}

/** Index of the coins page in the rules guide (How to play). */
const coinRulesPage = () => Math.max(0, RULE_PAGES.findIndex((p) => p.id === "help"));

/** The Coins popup: balance, where coins are kept, coin packs, and a link to how coins work. */
function showCoins(note = "") {
  // A guest on DareHop gets "Log in to use Coins" in place of the packs (owner's rule, 2026-12-19); there is no other Log in.
  const view = packsView(platform);
  modal(`<h2>Coins</h2>` +
    `<div class="wallet"><img src="${coinUrl}" alt=""><b id="wallet-n">${fmt(coinBalance())}</b></div>` +
    `<p class="coin-source" data-source="${platform.coinSource}">${COIN_SOURCE[platform.coinSource]}</p>` +
    (note ? `<p class="note" id="coin-note">${note}</p>` : `<p class="note" id="coin-note" hidden></p>`) +
    `<h3>Get coins</h3>` +
    (platform.adsEnabled ? `<button class="btn sec wide watch-coins" id="watch-coins"><span class="ic">${icon("play")}</span><span class="t"></span></button><p class="reward-note" id="watch-coins-note"></p>` : "") +
    `<div class="packs" id="packs">${view === "login"
      ? `<p class="packs-empty">${LOGIN_TEXT}</p><button class="btn pri wide login" id="login">Log in</button><p class="reward-note" id="login-note" hidden></p>`
      : view === "packs" ? `<p class="packs-empty">Loading coin packs…</p>` : `<p class="packs-empty">${packsUnavailable()}</p>`}</div>` +
    `<button class="link-btn" id="coin-rules">How to earn and spend coins</button>`,
  [{ label: "Done", kind: "pri" }]);
  document.getElementById("coin-rules")!.onclick = () => { sound.tap(); showHowTo(false, coinRulesPage()); };
  const lb = document.getElementById("login") as HTMLButtonElement | null;
  if (lb) lb.onclick = () => { sound.tap(); void logIn(lb); };
  const cb = document.getElementById("watch-coins") as HTMLButtonElement | null;
  if (cb) {
    cb.onclick = () => { sound.tap(); void watchForCoins(cb); };
    showCoinAd(cb);
    // Only the countdown needs the timer; it ends with the popup.
    const timer = window.setInterval(() => {
      if (!cb.isConnected) clearInterval(timer);
      else if (cb.disabled && !adBusy) showCoinAd(cb);
    }, 500);
  }
  if (view === "packs") void fillPacks();
}

const LOGIN_TEXT = "Log in to use Coins";

/** The Log in button of the Coins popup. After a login DareHop starts the game again, signed in. */
async function logIn(btn: HTMLButtonElement) {
  if (adBusy) return;
  btn.disabled = true;
  persist();
  const msg = await platform.login(SAVE_KEY);
  platform.event("login", { from: "coins", status: msg === null ? "done" : msg ? "error" : "cancelled" });
  const note = document.getElementById("login-note");
  if (msg === null) { if (note) { note.textContent = "Loading your account…"; note.hidden = false; } return; }
  btn.disabled = false;
  // Closed: the message just stays as it was. Failed: say so.
  if (note) { note.textContent = msg; note.hidden = !msg; }
}

async function fillPacks() {
  const packs = await platform.packages();
  const box = document.getElementById("packs");
  if (!box) return;
  if (!packs.length) { box.innerHTML = `<p class="packs-empty">${packsUnavailable()}</p>`; return; }
  box.innerHTML = `<div class="pack-grid">` + packs.map((p) =>
    `<div class="pack"><img src="${coinStackUrl}" alt=""><b>${fmt(p.coins)} coins</b><button class="btn sec" data-pack="${encodeURIComponent(p.id)}">${fmt(p.credits)} Credits</button></div>`).join("") + `</div>`;
  box.onclick = async (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-pack]");
    if (!b) return;
    sound.tap();
    box.querySelectorAll("button").forEach((x) => (x.disabled = true));
    const msg = await platform.buy(decodeURIComponent(b.dataset.pack!));
    box.querySelectorAll("button").forEach((x) => (x.disabled = false));
    const note = document.getElementById("coin-note");
    if (msg === null) { sound.spend(); updateCoins(); const w = document.getElementById("wallet-n"); if (w) w.textContent = fmt(coinBalance()); refreshChance(); }
    if (note && msg) { note.textContent = msg; note.hidden = false; }
  };
}

function askReload(signedIn: boolean) {
  modal(`<h2>${signedIn ? "You're signed in" : "You signed out"}</h2><p>Reload the game to load ${signedIn ? "your account's coins and progress" : "this browser's saves"}.</p>`,
    [{ label: "Later", kind: "sec" }, { label: "Reload", kind: "pri", action: () => location.reload() }]);
}

// ---------- modals ----------
interface ModalButton { label: string; kind: "pri" | "sec"; action?: () => void }
let modalClose: (() => void) | null = null;

function modal(html: string, buttons: ModalButton[], closable = true, onClose?: () => void) {
  const root = $("modal-root");
  root.innerHTML = "";
  const box = document.createElement("div");
  box.className = "modal";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.innerHTML = html;
  const close = () => {
    root.hidden = true;
    root.innerHTML = "";
    modalOpen = false;
    modalClose = null;
    onClose?.();
    syncPlay();
  };
  if (closable) {
    const x = document.createElement("button");
    x.className = "icon-btn close";
    x.setAttribute("aria-label", "Close");
    x.innerHTML = icon("close");
    x.onclick = () => { sound.tap(); close(); };
    box.appendChild(x);
  }
  if (buttons.length) {
    const row = document.createElement("div");
    row.className = "row";
    for (const b of buttons) {
      const btn = document.createElement("button");
      btn.className = `btn ${b.kind}`;
      btn.textContent = b.label;
      btn.onclick = () => { sound.tap(); close(); b.action?.(); };
      row.appendChild(btn);
    }
    box.appendChild(row);
  }
  root.appendChild(box);
  root.hidden = false;
  root.onclick = (e) => { if (e.target === root && closable) close(); };
  modalOpen = true;
  modalClose = closable ? close : null;
  syncPlay();
  ((box.querySelector(".btn.pri") ?? box.querySelector("button")) as HTMLElement | null)?.focus({ preventScroll: true });
}

// ---------- How to play: the full rules, in sections ----------
// Every number here comes from the rules code (engine, coins, modes), so the guide can't drift.

/** A row of small tiles (0 = empty cell) for the rule pictures. */
function exRow(vals: number[]): string {
  return `<span class="ex-row">${vals.map((v) => v
    ? `<i style="background-image:${cssUrl(tileUrl(v))}"><b style="color:${textColor(v)}">${v}</b></i>`
    : `<i class="e"></i>`).join("")}</span>`;
}

/** Before → after picture with the move's arrow and a line of text. */
function example(before: number[], arrow: string, after: number[], text: string): string {
  return `<div class="ex"><div class="ex-pic">${exRow(before)}<span class="ex-arrow" aria-hidden="true">${arrow}</span>${exRow(after)}</div><p>${text}</p></div>`;
}

const sec = (sec_ms: number) => `${Math.round(sec_ms / 1000)} s`;

const RULE_PAGES: { id: string; title: string; html: () => string }[] = [
  {
    id: "basics", title: "Basics",
    html: () =>
      `<p class="lead">Slide the tiles. When two tiles with the same number touch, they merge into one with double the number. Make a <b>2048</b> tile to win.</p>` +
      `<ul class="rules">` +
      `<li><b>One move moves every tile.</b> Swipe (or press an arrow key) up, down, left or right; all tiles slide as far as they can that way.</li>` +
      `<li><b>A new tile appears after every move</b> that changed the board: a 2 (9 times in 10) or a 4 (1 time in 10), in a random empty cell.</li>` +
      `<li><b>The game starts</b> with two tiles on an empty board.</li>` +
      `<li><b>Four boards:</b> 3×3 (hard), 4×4 (classic), 5×5 and 6×6 (relaxed: more room, easier). Each keeps its own game and best score.</li>` +
      `</ul>` +
      example([2, 2, 0, 0], "←", [4, 0, 0, 0], "Two 2s touch and become one 4."),
  },
  {
    id: "merging", title: "Merging",
    html: () =>
      `<p class="lead">The exact merge rules, row by row (columns work the same way up and down).</p>` +
      example([2, 0, 2, 0], "←", [4, 0, 0, 0], "Empty cells don't matter: tiles slide together first, then merge.") +
      example([2, 2, 2, 2], "←", [4, 4, 0, 0], "<b>A tile merges only once per move.</b> Four 2s make two 4s, not one 8.") +
      example([2, 2, 2, 0], "→", [0, 0, 2, 4], "<b>Tiles nearest the wall merge first.</b> Moving right, the two right-hand 2s merge.") +
      example([4, 4, 8, 0], "←", [8, 8, 0, 0], "<b>A new tile can't merge again in the same move.</b> The new 8 waits for the next move.") +
      example([2, 4, 8, 16], "←", [2, 4, 8, 16], "<b>A move that changes nothing doesn't count:</b> no new tile appears and no move is used."),
  },
  {
    id: "score", title: "Score & end",
    html: () =>
      `<ul class="rules">` +
      `<li><b>Score:</b> every merge adds the new tile's number. 2 + 2 → 4 scores 4; two 1024s → 2048 scores 2,048.</li>` +
      `<li><b>Best:</b> your highest score on each board, kept forever. The game is saved after every move.</li>` +
      `<li><b>Win:</b> your first ${WIN_TILE} tile in a game shows "You made 2048!". Tap <b>Keep going</b> to play on for bigger tiles (4096, 8192 …); new highest tiles get a celebration.</li>` +
      `<li><b>Game over:</b> when the board is full and no two touching tiles match, no move is left.</li>` +
      `<li><b>Biggest tile possible</b> (a full board, perfect play): ${SIZES.map((n) => `${n}×${n} ${fmt(boardMaxTile(n))}`).join(", ")}. ` +
      `3×3 can't reach 2048, so there it's a game for your best score.</li>` +
      `</ul>`,
  },
  {
    id: "help", title: "Undo & coins",
    html: () => {
      const f = BOARD_FACTOR;
      return `<ul class="rules">` +
        `<li><b>Undo</b> takes back your last move: the board, score and moves go back, and the same move will bring the same new tile. ` +
        `You get ${START_UNDOS} free undo per game and ${WIN_UNDO_BONUS} more for your first 2048. With enough undos you can go back up to 3 moves in a row.</li>` +
        `</ul>` +
        `<h3>Spending coins</h3><table class="rule-table">` +
        `<tr><td>Extra undo (Classic), when your free ones are used</td><td>${undoPrice(0)}, then ${undoPrice(1)}, ${undoPrice(2)} … in the same game</td></tr>` +
        `<tr><td>Second chance (Classic) at "No moves left": clears the ${chanceTiles(4)} smallest tiles (${chanceTiles(3)} on 3×3) so you can play on</td><td>${chancePrice(0)}, then ${chancePrice(1)}, ${chancePrice(2)} … in the same game</td></tr>` +
        `</table>` +
        (platform.adsEnabled ? `<p class="small">Here the first ${UNDO_REWARDS_PER_GAME} extra undos and the first second chance of a game come from a short ad instead, free; coins pay for the ones after that. One ad every 2 minutes at most.</p>` : "") +
        `<h3>Earning coins</h3><table class="rule-table">` +
        `<tr><td>Merge into 128, 256, 512 …</td><td>${mergeCoins(128)}, ${mergeCoins(256)}, ${mergeCoins(512)} … (+1 per doubling)</td></tr>` +
        `<tr><td>First 512, 1024, 2048, 4096 in a game</td><td>${[512, 1024, 2048, 4096].map((v) => milestoneFor(v, 4)).join(", ")}, then ×2 up to ${fmt(MILESTONE_MAX)}</td></tr>` +
        `<tr><td>End of a game</td><td>1 for every 200 points</td></tr>` +
        `<tr><td>Achievements (Stats)</td><td>${ACHIEVEMENTS.length} to unlock, each pays once</td></tr>` +
        (platform.adsEnabled ? `<tr><td>Watch an ad in the Coins window</td><td>${COIN_AD_COINS}, up to ${COIN_AD_PER_DAY} a day</td></tr>` : "") +
        `</table>` +
        `<p class="small">Boards pay differently for first tiles and the end of a game: 3×3 ×${f[3]}, 4×4 ×${f[4]}, 5×5 ×${f[5]}, 6×6 ×${f[6]}. Merge coins are the same everywhere.</p>` +
        `<p class="small">You can also buy coin packs with DareHop Credits in the Coins window (tap your coins) when you play on DareHop signed in.</p>`;
    },
  },
  {
    id: "rush", title: "Rush",
    html: () =>
      `<p class="lead">The same rules against the clock. Score as much as you can before time runs out.</p>` +
      `<ul class="rules">` +
      `<li><b>Clock:</b> ${formatClock(RUSH_START_MS)} to start. It starts with your first move and stops while a popup is open or the game is paused.</li>` +
      `<li><b>More time:</b> every merge into ${RUSH_BONUS_TILE} or more adds ${sec(RUSH_BONUS_MS)} (two in one move add ${sec(RUSH_BONUS_MS * 2)}). The clock never goes above ${formatClock(RUSH_MAX_MS)}.</li>` +
      `<li><b>Last ${sec(RUSH_WARN_MS)}:</b> the clock turns red and ticks.</li>` +
      `<li><b>No undo, no second chance.</b> Making 2048 never stops the clock.</li>` +
      `<li><b>The game ends</b> when time is up or no move is left. Each board keeps its own Rush best.</li>` +
      `</ul>`,
  },
  {
    id: "controls", title: "Controls",
    html: () =>
      `<table class="rule-table">` +
      `<tr><td>Move</td><td>Swipe on the board, drag with the mouse, arrow keys, W A S D or H J K L</td></tr>` +
      `<tr><td>Undo</td><td>Undo button, U, Z or Ctrl+Z</td></tr>` +
      `<tr><td>New game</td><td>New game button or R (asks first if a game is going)</td></tr>` +
      `<tr><td>Back to the boards</td><td>Boards button or Esc</td></tr>` +
      `</table>` +
      `<ul class="rules">` +
      `<li><b>Saving:</b> every move is saved; leave and come back to the same board with Continue.</li>` +
      `<li><b>Settings</b> (gear): all sound, music, Light or Dark look.</li>` +
      `<li><b>Stats</b> (trophy): best scores per board and your achievements.</li>` +
      `</ul>`,
  },
];

/** The rules guide; `first` = shown before the very first game (ends with "Play"). */
function showHowTo(first = false, page = 0) {
  const last = RULE_PAGES.length - 1;
  const render = (i: number) => {
    page = i;
    document.querySelectorAll<HTMLElement>(".rule-tabs button").forEach((b, k) => {
      b.setAttribute("aria-selected", String(k === i));
      b.tabIndex = k === i ? 0 : -1;
      if (k === i) b.scrollIntoView({ inline: "nearest", block: "nearest" });
    });
    const body = document.getElementById("rule-page");
    if (body) { body.innerHTML = RULE_PAGES[i].html(); body.scrollTop = 0; }
    const back = document.getElementById("rule-back") as HTMLButtonElement | null;
    const next = document.getElementById("rule-next");
    if (back) back.disabled = i === 0;
    if (next) next.textContent = i === last ? (first ? "Play" : "Done") : "Next";
  };
  modal(`<h2>How to play</h2>` +
    `<div class="rule-tabs" role="tablist" aria-label="Rules">${RULE_PAGES.map((p, i) => `<button role="tab" data-i="${i}">${p.title}</button>`).join("")}</div>` +
    `<div class="rule-page" id="rule-page" role="tabpanel"></div>` +
    `<div class="row rule-nav"><button class="btn sec" id="rule-back">Back</button>` +
    (first ? `<button class="btn sec" id="rule-skip">Skip</button>` : "") +
    `<button class="btn pri" id="rule-next">Next</button></div>`, []);
  document.querySelector(".modal")?.classList.add("wide", "rules-modal");
  const tabs = document.querySelector<HTMLElement>(".rule-tabs")!;
  tabs.onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
    if (b) { sound.tap(); render(Number(b.dataset.i)); }
  };
  tabs.onkeydown = (e) => {
    const k = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!k) return;
    e.preventDefault();
    render((page + k + RULE_PAGES.length) % RULE_PAGES.length);
    (tabs.children[page] as HTMLElement).focus();
  };
  $("rule-back").onclick = () => { sound.tap(); if (page > 0) render(page - 1); };
  $("rule-next").onclick = () => { sound.tap(); if (page < last) render(page + 1); else modalClose?.(); };
  document.getElementById("rule-skip")?.addEventListener("click", () => { sound.tap(); modalClose?.(); });
  render(page);
  $("rule-next").focus({ preventScroll: true });
}

function showSettings() {
  modal(`<h2>Settings</h2>` +
    `<div class="setting"><span>All sound</span><button class="switch" id="sw-sound" role="switch" aria-checked="${!save.muted}" aria-label="All sound"></button></div>` +
    `<div class="setting"><span>Music</span><button class="switch" id="sw-music" role="switch" aria-checked="${save.music}" aria-label="Music"></button></div>` +
    `<div class="setting"><span>Look</span><div class="seg" id="seg-theme" role="radiogroup" aria-label="Look">` +
    `<button role="radio" data-theme-pick="light" aria-checked="${save.theme === "light"}"><span class="ic">${icon("sun")}</span>Light</button>` +
    `<button role="radio" data-theme-pick="dark" aria-checked="${save.theme === "dark"}"><span class="ic">${icon("moon")}</span>Dark</button></div></div>` +
    `<div class="setting"><span>Controls</span><span style="color:var(--ink-soft);font-size:15px;text-align:right">Swipe or arrows, WASD, HJKL<br>R new game, U undo, Esc boards</span></div>` +
    `<p class="credits">Version ${VERSION}. Art and sounds made for this game. Font: Baloo 2 (SIL Open Font License). Game idea: 2048 by Gabriele Cirulli.</p>`,
  [{ label: "How to play", kind: "sec", action: () => showHowTo() },
    ...(screen === "game" ? [{ label: "Change board", kind: "sec" as const, action: goHome }] : []),
    { label: "Done", kind: "pri" as const }]);
  $("sw-sound").onclick = () => {
    toggleSound();
    $("sw-sound").setAttribute("aria-checked", String(!save.muted));
  };
  $("sw-music").onclick = () => {
    toggleMusic();
    sound.tap();
    $("sw-music").setAttribute("aria-checked", String(save.music));
  };
  const seg = $("seg-theme");
  seg.onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-theme-pick]");
    if (!b) return;
    sound.tap();
    setTheme(b.dataset.themePick as Theme);
    seg.querySelectorAll("[data-theme-pick]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
  };
  seg.onkeydown = (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next = save.theme === "light" ? "dark" : "light";
    (seg.querySelector(`[data-theme-pick="${next}"]`) as HTMLElement).click();
    (seg.querySelector(`[data-theme-pick="${next}"]`) as HTMLElement).focus();
  };
}

// ---------- background music ----------
let music: Player | null = null;

/** Calm music on Home and in Classic, the driving loop while a Rush game runs; none when switched off. */
function wantedMood(): Mood | null {
  if (!save?.music) return null;
  if (screen === "game" && mode === "rush" && game && !game.over) return "rush";
  return "calm";
}

function updateMusic() {
  if (!music) return;
  const m = wantedMood();
  if (m) music.play(m); else music.stop();
}

function toggleMusic() {
  sound.unlock();
  save.music = !save.music;
  updateMusic();
  persist();
}

// ---------- look (light / dark) ----------
const THEME_KEY = "2048:theme";
const THEME_COLOR: Record<Theme, string> = { light: "#E6F2EF", dark: "#123B4A" };

/** Switches the look. The choice is kept in the save (all devices) and mirrored in this
 *  browser so the next visit opens in the right look before the save has loaded. */
function applyTheme(t: Theme) {
  if (t === "dark") document.documentElement.dataset.theme = "dark";
  else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[t]);
  try { localStorage.setItem(THEME_KEY, t); } catch { /* storage blocked: look still applies now */ }
}

function setTheme(t: Theme) {
  if (save.theme === t) return;
  save.theme = t;
  applyTheme(t);
  persist();
  platform.event("theme", { theme: t });
}

// ---------- sound / pause ----------
function toggleSound() {
  sound.unlock();
  save.muted = !save.muted;
  sound.setUserMuted(save.muted);
  refreshSound();
  sound.tap();
  persist();
}
function refreshSound() {
  const on = !sound.muted;
  for (const id of ["btn-sound", "home-sound"]) {
    const b = $(id);
    b.innerHTML = icon(on ? "sound-on" : "sound-off");
    b.setAttribute("aria-label", on ? "Sound on" : "Sound off");
    b.setAttribute("aria-pressed", String(on));
  }
}
function setPaused(p: boolean) {
  if (paused === p) return;
  paused = p;
  sound.setPaused(p);
  $("paused").hidden = !p;
  syncPlay();
  if (!p) fitBoard();
}

/** Back to the board picker; the game in progress stays saved (Continue). */
function goHome() {
  if (screen !== "game") return;
  clearCheer();
  endRound();
  persist();
  showHome();
}

// ---------- input ----------
function bindUi() {
  $("home-sound").onclick = toggleSound;
  $("btn-sound").onclick = toggleSound;
  $("home-settings").onclick = () => { sound.unlock(); sound.tap(); showSettings(); };
  $("btn-settings").onclick = () => { sound.tap(); showSettings(); };
  $("btn-undo").onclick = doUndo;
  $("coin-box").onclick = () => { sound.tap(); showCoins(); };
  $("home-coins").onclick = () => { sound.unlock(); sound.tap(); showCoins(); };
  $("btn-new").onclick = () => { sound.tap(); askNewGame(); };
  $("btn-home").onclick = () => { sound.tap(); goHome(); };
  $("home-stats").onclick = () => { sound.unlock(); sound.tap(); showStats(); };
  $("home-help").onclick = () => { sound.unlock(); sound.tap(); showHowTo(); };
  const tabs = [...document.querySelectorAll<HTMLElement>("#tabs [data-tab]")];
  tabs.forEach((b, i) => {
    b.onclick = () => { sound.unlock(); sound.tap(); save.tab = b.dataset.tab as Mode; persist(); showHome(); };
    b.onkeydown = (e) => {
      const k = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!k) return;
      e.preventDefault();
      const nb = tabs[(i + k + tabs.length) % tabs.length];
      nb.click();
      nb.focus();
    };
  });

  window.addEventListener("keydown", (e) => {
    sound.unlock();
    if (paused) return;
    if (modalOpen) {
      if (e.code === "Escape" && modalClose && !$("modal-root").inert) { e.preventDefault(); modalClose(); }
      return;
    }
    if (screen !== "game") return;
    const end = $("end");
    if (!end.hidden && end.classList.contains("show") && game && !canPlay(game) && (e.code === "Enter" || e.code === "Space")) return; // buttons handle these
    const d = keyDir(e);
    if (d !== null) { e.preventDefault(); doMove(d); return; }
    const a = keyAction(e);
    if (a === "restart") { e.preventDefault(); askNewGame(); }
    if (a === "undo") { e.preventDefault(); doUndo(); }
    if (e.code === "Escape" || e.code === "Backspace") { e.preventDefault(); goHome(); }
  });

  // Swipe anywhere on the game screen, except on buttons.
  let sx = 0, sy = 0, fingers = 0, tracking = false;
  const gameEl = $("game");
  gameEl.addEventListener("touchstart", (e) => {
    sound.unlock();
    if (e.touches.length > 1) { fingers = Math.max(fingers, e.touches.length); return; }
    tracking = !(e.target as HTMLElement).closest("button");
    fingers = 1;
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
  }, { passive: true });
  gameEl.addEventListener("touchmove", (e) => {
    fingers = Math.max(fingers, e.touches.length);
    if (tracking) e.preventDefault();
  }, { passive: false });
  gameEl.addEventListener("touchend", (e) => {
    if (!tracking || e.touches.length > 0) return;
    tracking = false;
    const t = e.changedTouches[0];
    const d = swipeDir(t.clientX - sx, t.clientY - sy, fingers);
    fingers = 0;
    if (d !== null) doMove(d);
  });
  // Mouse drag works like a swipe on desktop too.
  let mx = 0, my = 0, mdown = false;
  gameEl.addEventListener("mousedown", (e) => {
    sound.unlock();
    mdown = !(e.target as HTMLElement).closest("button") && e.button === 0;
    mx = e.clientX; my = e.clientY;
  });
  window.addEventListener("mouseup", (e) => {
    if (!mdown) return;
    mdown = false;
    const d = swipeDir(e.clientX - mx, e.clientY - my);
    if (d !== null) doMove(d);
  });

  window.addEventListener("resize", () => requestAnimationFrame(fitBoard));
  // Only when a board was open: an empty save in an account would keep guest progress from moving there after a login.
  window.addEventListener("pagehide", () => { if (game) persist(); });
}

/** Test helper `window.__g2048`: on everywhere except DareHop's player site (SDK environment "portal"). */
function exposeTestHook(): void {
  if (platform.environment === "portal") return;
  (window as unknown as { __g2048: unknown }).__g2048 = { get game() { return game; }, get save() { return save; }, move: doMove, board, celebrate: celebrateMerges, showOver, get mode() { return mode; }, showHowTo, get music() { return music?.playing ?? null; }, setTheme, showSettings, endGame, checkAch, showStats, showHome, render: () => game && board.render(game), updateHud };
}

boot().catch((e) => {
  console.error(e);
  const f = $("fatal");
  f.textContent = "The game could not start. Please reload the page.";
  f.hidden = false;
  platform.loaded();
});
