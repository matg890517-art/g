/*
 * File: games/tile-harbor/src/game.ts (DareHop first-party game "Tile Harbor").
 *
 * The game screen: drawing the board, tray, stash and effects on the #play canvas, drag and
 * drop, scoring and combos, and each mode's rules (milestones, timer, daily target, level goals,
 * Zen's no-game-over). The HUD around it is DOM over the background image. Popups that end a
 * run (game over, new best, level complete) are opened through TH.screens (screens.ts).
 */
import Phaser from "phaser";
import dockArtUrl from "./assets/bg-game.webp?url";
import { TH } from "./state";
import { hash, rng } from "./core";
import { BLOCKER, Board, MODES, SHAPES, daily, level, makeTray, type Cell, type ModeId, type Piece, type TrayKind } from "./engine";
import { setSheetImage, sheetUrls } from "./ui";
import { canWatchForReplace } from "./offers";

// ---------- Layout (design px on the 941×1672 game stage) ----------
var BX = 134, BY = 505, BW = 674, BH = 652;            // inner board area of bg-game.webp
var SLOTS = [[155, 1430], [368, 1430], [576, 1430]];    // tray slot centres
var SLOT_W = 196, SLOT_H = 176;
var STASH = [819, 1432], STASH_W = 170, STASH_H = 200;
var TRAY_CELL = 58;

let phaser: Phaser.Game;
let ctx: CanvasRenderingContext2D;
let bgcv: HTMLCanvasElement;
let bgctx: CanvasRenderingContext2D;
let dockArt: CanvasImageSource;
let dpr = 1, scale = 1;
interface Point { x: number; y: number }
interface Drag extends Point {
  piece: Piece;
  src: "tray" | "stash";
  idx: number;
  from: number[];
  t0: number;
  touch: boolean;
  id: number;
  spot: { r: number; c: number } | null;
  moved: boolean;
  down: Point;
}
interface Run {
  mode: ModeId;
  M: typeof MODES[ModeId];
  n: number;
  board: Board;
  rnd: () => number;
  score: number;
  shown: number;
  combo: number;
  gap: number;
  sets: number;
  placed: number;
  lines: number;
  bestCombo: number;
  milestone: number;
  revived: boolean;
  over: boolean;
  ended: boolean;
  won: boolean;
  replaces: number;
  /** Replaces given for a watched ad in this run. */
  adReplaces: number;
  /** Seconds of active play. */
  seconds: number;
  /** The player has picked up a piece or used Replace: DareHop's play time starts only then. */
  touched?: boolean;
  stash: Piece | null;
  drag: Drag | null;
  anims: { r: number; c: number; color: number; t0: number }[];
  parts: (Point & { vx: number; vy: number; t0: number; life: number; s: number; rot: number })[];
  placeFx: { cells: Cell[]; t0: number }[];
  blockers: number;
  tutorial?: number;
  level: ReturnType<typeof level> | null;
  daily: ReturnType<typeof daily> | null;
  dailyDone?: boolean;
  time: number;
  lastTick: number;
  usedBonus?: number;
  best: number;
  env: string;
  tray: (Piece | null)[];
  on: boolean;
  overAt?: number;
  back?: (Pick<Drag, "piece" | "src" | "idx" | "t0"> & Point & { to: number[] }) | null;
}

// Only the active flag is read before startGame initializes a run.
let G: Run;
let suspendedRun: Run | undefined;
TH.game = { on: false };

// ---------- Setup ----------
class HarborScene extends Phaser.Scene {
  preload() {
    this.load.on(Phaser.Loader.Events.PROGRESS, (progress: number) => {
      TH.sdk.reportLoading(0.5 * progress);
    });
    for (const [key, url] of Object.entries(sheetUrls)) this.load.image(key, url);
    this.load.image("dock-art", dockArtUrl);
  }

  create() {
    const renderer = this.renderer as Phaser.Renderer.Canvas.CanvasRenderer;
    ctx = renderer.gameContext;
    dockArt = this.textures.get("dock-art").getSourceImage() as CanvasImageSource;
    for (const key of Object.keys(sheetUrls)) {
      setSheetImage(key, this.textures.get(key).getSourceImage() as CanvasImageSource);
    }
    const draw = () => {
      if (G?.on) render(TH.clock());
    };
    renderer.on(Phaser.Renderer.Events.POST_RENDER, draw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      renderer.off(Phaser.Renderer.Events.POST_RENDER, draw);
    });
    this.game.events.emit("harbor-ready");
  }

  update(_time: number, delta: number) {
    loop(delta);
  }
}

TH.gameInit = function () {
  bgcv = document.querySelector<HTMLCanvasElement>("#boardBg")!;
  bgctx = bgcv.getContext("2d")!;
  const host = document.getElementById("game")!;
  host.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove, { passive: false });
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  phaser = new Phaser.Game({
    type: Phaser.CANVAS,
    parent: "play",
    width: 941,
    height: 1672,
    transparent: true,
    banner: false,
    input: false,
    audio: { noAudio: true },
    scene: HarborScene,
  });
  return new Promise<void>(resolve => phaser.events.once("harbor-ready", resolve));
};

TH.gameResize = function (s: number) {
  scale = s;
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = Math.max(1, Math.round(941 * s * dpr));
  const h = Math.max(1, Math.round(1672 * s * dpr));
  if (phaser.scale.width !== w || phaser.scale.height !== h) phaser.scale.resize(w, h);
  if (bgcv.width !== w || bgcv.height !== h) {
    bgcv.width = w;
    bgcv.height = h;
  }
  drawBoardBg();
};

function cellW() { return BW / G.n; }
function cellH() { return BH / G.n; }

// ---------- Starting a run ----------
/** Starts a run. opts: { level } for Adventure. */
TH.startGame = function (mode: ModeId, opts: { level?: number; tutorial?: boolean } = {}) {
  const M = MODES[mode], P = TH.profile;
  G = TH.game = {
    mode, M, n: M.n, board: new Board(M.n), score: 0, shown: 0, combo: 0,
    gap: 0, sets: 0, placed: 0, lines: 0, bestCombo: 0, milestone: 0,
    revived: false, over: false, ended: false, won: false, replaces: M.replaces,
    adReplaces: 0, seconds: 0,
    stash: null, drag: null, anims: [], parts: [], placeFx: [], blockers: 0,
    level: null, daily: null, time: M.time || 0, lastTick: 0,
    rnd: Math.random, best: P.best[mode] || 0, env: "", tray: [], on: false,
  };
  var seed = (Math.random() * 4294967296) >>> 0;
  if (mode === "daily") { G.daily = daily(TH.todayKey()); seed = G.daily.seed; G.dailyDone = P.daily.lastDone === G.daily.key; }
  if (mode === "adventure") {
    G.level = level(opts.level || 1);
    seed = hash("adventure-tray-" + G.level.id);
    G.level.pre.forEach(function (p) { G.board.c[p[0] * 8 + p[1]] = p[2]; });
    G.blockers = G.level.pre.filter(([, , color]) => color === BLOCKER).length;
    G.replaces = M.replaces + (P.adventure.bonusReplace || 0);
    G.usedBonus = P.adventure.bonusReplace || 0;
  }
  G.rnd = rng(seed);
  G.env = mode === "adventure" ? G.level.harbor.env : TH.currentEnv();
  TH.setEnv(G.env);
  if (opts.tutorial) {
    G.tutorial = 0;
    G.ended = true;
    G.best = 0;
    G.replaces = 1;
    G.board.c.fill(3, 3 * 8, 3 * 8 + 7);
    const dot = SHAPES.find(shape => shape.fam === "dot")!;
    G.tray = [{ shape: dot, color: 0 }, null, null];
    showLesson();
  } else {
    refill();
  }
  drawBoardBg();
  G.on = true;
  hud(true);
  if (opts.tutorial) return;
  TH.sdk.event("run_start", { mode: mode, level: G.level ? G.level.id : undefined });
  if (G.level) {
    const run = G;
    setTimeout(() => {
      if (G === run && G.on && !TH.popupOpen()) TH.toast("Fill lines to clear the blockers", 2200);
    }, 250);
  } else if (mode === "daily") {
    const run = G;
    setTimeout(function () { if (G === run && G.on && !TH.popupOpen()) TH.toast("Captain's Challenge<small>Reach " + TH.fmt(G.daily.target) + " points" + (G.dailyDone ? " · done today ✓" : "") + "</small>", 2200); }, 250);
  } else if (mode === "rush") {
    const run = G;
    setTimeout(function () { if (G === run && G.on && !TH.popupOpen()) TH.toast("120 seconds!<small>Combos add time</small>", 1600); }, 250);
  }
};
const lessons = [
  "Drag the yellow crate into the highlighted gap to clear the row.",
  "Drag a tray piece onto the stash bag to save it for later.",
  "Tap Replace to swap the pieces still in the tray.",
  "Tutorial complete. Clear another line within three moves to build a combo.",
];

function showLesson() {
  const guide = document.getElementById("tutorialGuide")!;
  guide.querySelector("p")!.textContent = lessons[G.tutorial];
  guide.querySelector("button")!.textContent = G.tutorial === 3 ? "Done" : "Skip";
}

TH.startTutorial = function () {
  suspendedRun = G?.on ? G : undefined;
  if (suspendedRun) suspendedRun.drag = null;
  TH.startGame("classic", { tutorial: true });
};

TH.stopTutorial = function () {
  G.on = false;
  G.tutorial = undefined;
  if (suspendedRun) {
    G = TH.game = suspendedRun;
    suspendedRun = undefined;
    TH.setEnv(G.env);
    hud(true);
    drawBoardBg();
  }
};

function trayKind(): TrayKind {
  if (G.M.zen) return "zen";
  if (G.level) return "smart";
  if (G.M.smartEvery && G.sets % G.M.smartEvery === G.M.smartEvery - 1) return "smart";
  return "random";
}
function refill() {
  G.tray = makeTray(G.board, G.rnd, G.M, trayKind());
  const opening = G.level?.openings.slice(G.sets * 3, G.sets * 3 + 3) ?? [];
  opening.forEach(({ piece }, i) => { G.tray[i] = { ...piece }; });
  if (opening.length) {
    for (let i = G.tray.length - 1; i > 0; i--) {
      const j = Math.floor(G.rnd() * (i + 1));
      [G.tray[i], G.tray[j]] = [G.tray[j], G.tray[i]];
    }
  }
  G.tray.forEach(function (p, i) { if (p) p.born = TH.clock() + i * 70; });
  G.sets++;
}

// Grout centers around the interior planks in the original 8×8 board artwork.
const plankX = [220, 303, 386, 469, 554, 637, 721];
const plankY = [585, 666, 746, 827, 907, 989, 1071];

function drawBoardBg() {
  if (!bgctx || !G?.n) return;
  bgctx.resetTransform();
  bgctx.clearRect(0, 0, bgcv.width, bgcv.height);
  if (G.n === 8 || !dockArt) return;

  const s = scale * dpr;
  const cw = cellW(), ch = cellH();
  bgctx.setTransform(s, 0, 0, s, 0, 0);
  bgctx.fillStyle = "#302016";
  bgctx.fillRect(BX, BY, BW, BH);
  for (let row = 0; row < G.n; row++) {
    for (let col = 0; col < G.n; col++) {
      // Mix rows and columns so the grain does not repeat along a single line.
      const sourceRow = (row + col * 5 + Math.floor(col / 3)) % 6;
      const sourceCol = (col + row * 5 + Math.floor(row / 3)) % 6;
      const x = plankX[sourceCol], y = plankY[sourceRow];
      bgctx.drawImage(dockArt, x, y, plankX[sourceCol + 1] - x, plankY[sourceRow + 1] - y,
        BX + col * cw, BY + row * ch, cw, ch);
    }
  }
}

// ---------- Pointer input ----------
function toStage(e: PointerEvent) {
  var r = document.getElementById("stage").getBoundingClientRect();
  return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
}
function hitSlot(p: Point) {
  for (var i = 0; i < 3; i++) if (Math.abs(p.x - SLOTS[i][0]) < SLOT_W / 2 + 6 && Math.abs(p.y - SLOTS[i][1]) < SLOT_H / 2 + 30) return i;
  return -1;
}
function hitStash(p: Point) { return Math.abs(p.x - STASH[0]) < STASH_W / 2 + 14 && Math.abs(p.y - STASH[1]) < STASH_H / 2 + 24; }

function onDown(e: PointerEvent) {
  if (!G?.on || G.drag || G.over || G.tutorial >= 2 || TH.popupOpen() || TH.paused) return;
  if (e.target instanceof Element && e.target.closest("button")) return;
  TH.audioUnlock();
  var p = toStage(e), piece: Piece | null = null, src: Drag["src"] | null = null, idx = -1;
  idx = hitSlot(p);
  if (idx >= 0 && G.tray[idx]) { piece = G.tray[idx]; src = "tray"; }
  else if (hitStash(p) && G.stash) { piece = G.stash; src = "stash"; }
  if (!piece) return;
  e.preventDefault();
  G.touched = true;
  var from = src === "tray" ? SLOTS[idx] : STASH;
  G.drag = { piece: piece, src: src, idx: idx, x: p.x, y: p.y, from: from, t0: TH.clock(), touch: e.pointerType !== "mouse", id: e.pointerId, spot: null, moved: false, down: p };
  TH.sfx.pick();
  TH.vibrate(8);
}
function onMove(e: PointerEvent) {
  var d = G?.drag;
  if (!d || e.pointerId !== d.id) return;
  e.preventDefault();
  var p = toStage(e);
  d.x = p.x; d.y = p.y;
  if (Math.abs(p.x - d.down.x) + Math.abs(p.y - d.down.y) > 12) d.moved = true;
  d.spot = snap(d);
}
function onUp(e: PointerEvent) {
  var d = G?.drag;
  if (!d || e.pointerId !== d.id) return;
  G.drag = null;
  if (e.type === "pointercancel" || TH.paused || TH.popupOpen()) return;
  var p = toStage(e);
  d.x = p.x; d.y = p.y;
  var spot = snap(d);
  if (spot && (G.tutorial == null || (G.tutorial === 0 && spot.r === 3 && spot.c === 7))) { place(d, spot.r, spot.c); return; }
  if (d.src === "tray" && hitStash(p) && d.moved && (G.tutorial == null || G.tutorial === 1)) { stashPiece(d.idx); return; }
  if (d.src === "tray" && !d.moved && G.stash == null) { return; }
  if (d.moved) TH.sfx.back();
  G.back = { piece: d.piece, x: d.x, y: d.y, to: d.from, t0: TH.clock(), src: d.src, idx: d.idx };
}
/** Where the dragged piece is drawn: its centre (design px) and cell size. */
function dragGeom(d: Drag) {
  var cw = cellW(), ch = cellH(), sh = d.piece.shape;
  var k = TH.clamp((TH.clock() - d.t0) / 120, 0, 1);
  var lift = d.touch ? sh.h * ch / 2 + 110 : sh.h * ch / 2 - 10;
  return { cx: d.x, cy: d.y - lift * k, cw: cw, ch: ch };
}
function snap(d: Drag) {
  var g = dragGeom(d), sh = d.piece.shape;
  var left = g.cx - (sh.w * g.cw) / 2, top = g.cy - (sh.h * g.ch) / 2;
  var c = Math.round((left - BX) / g.cw), r = Math.round((top - BY) / g.ch);
  if (G.board.fits(sh, r, c)) return { r: r, c: c };
  return null;
}

// ---------- Moves ----------
function stashPiece(idx: number) {
  var piece = G.tray[idx];
  G.tray[idx] = G.stash;
  if (G.tray[idx]) G.tray[idx].born = TH.clock();
  G.stash = piece; piece.born = TH.clock();
  if (G.tutorial === 1) {
    G.tutorial = 2;
    showLesson();
  }
  TH.sfx.pick(); TH.vibrate(10);
  afterMove();
}

function place(d: Drag, r: number, c: number) {
  var piece = d.piece, sh = piece.shape, cw = cellW(), ch = cellH();
  G.board.put(sh, r, c, piece.color);
  if (d.src === "tray") G.tray[d.idx] = null; else G.stash = null;
  G.placed++; if (G.tutorial == null) TH.profile.stats.pieces++;
  var now = TH.clock();
  G.placeFx.push({ cells: sh.cells.map(function (q) { return [r + q[0], c + q[1]]; }), t0: now });
  var pts = sh.n * TH.CELL_POINTS;
  var lines = G.board.fullLines(), L = lines.rows.length + lines.cols.length;
  var cx = BX + (c + sh.w / 2) * cw, cy = BY + (r + sh.h / 2) * ch;
  TH.sfx.place(); TH.vibrate(12);
  if (L > 0) {
    G.combo++; G.gap = 0;
    G.bestCombo = Math.max(G.bestCombo, G.combo);
    var gain = Math.round(TH.lineBase(L) * TH.comboMult(G.combo));
    pts += gain;
    G.lines += L;
    if (G.tutorial == null) TH.profile.stats.lines += L;
    var cleared = G.board.clearLines(lines);
    cleared.forEach(function (o, i) {
      G.anims.push({ r: o.r, c: o.c, color: o.color, t0: now + (Math.abs(o.r - r) + Math.abs(o.c - c)) * 18 });
      if (o.color === BLOCKER) G.blockers--;
      if (i % 2 === 0) burst(BX + (o.c + 0.5) * cw, BY + (o.r + 0.5) * ch, 2);
    });
    setTimeout(function () { TH.sfx.clear(L, G.combo); }, 40);
    TH.vibrate([20, 30, 20]);
    if (G.combo >= 2) {
      TH.sfx.combo(G.combo);
      TH.float("Combo x" + G.combo, 470, BY + BH / 2 - 60, "big gold");
    } else if (L >= 2) {
      TH.float(L >= 4 ? "Amazing!" : L === 3 ? "Excellent!" : "Great!", 470, BY + BH / 2 - 60, "big");
    }
    if (G.board.empty()) {
      pts += TH.BOARD_CLEAR;
      setTimeout(function () { TH.float("Harbor Clear!", 470, BY + BH / 2 + 40, "big green"); TH.sfx.win(); }, 350);
    }
    if (G.mode === "rush") {
      // Combos add a few seconds (2s for a x2 combo, up to 5s); big multi-line clears add 1s more.
      var add = (G.combo >= 2 ? 1 + Math.min(G.combo, 4) : 0) + (L >= 3 ? 1 : 0);
      if (add) { G.time = Math.min(G.time + add, 120); TH.float("+" + add + "s", 640, 372, "green"); }
    }
  } else {
    G.gap++;
    if (G.gap >= TH.COMBO_GAP) G.combo = 0;
  }
  if (G.tutorial == null) TH.profile.stats.bestCombo = Math.max(TH.profile.stats.bestCombo, G.bestCombo);
  G.score += pts;
  TH.float("+" + TH.fmt(pts), cx, cy - 20, L ? "gold" : "");
  if (!G.tray[0] && !G.tray[1] && !G.tray[2]) refill();
  if (G.tutorial === 0 && L > 0) { G.tutorial = 1; showLesson(); }
  afterMove();
}

/** After any move: milestones, goals, and whether any piece still fits. */
function afterMove() {
  if (G.tutorial == null) {
    checkGoals();
    if (!G.over) checkStuck();
  }
  hud();
}

function checkGoals() {
  var M = G.M;
  if (M.milestones) {
    while (G.score >= TH.milestone(G.milestone, M.milestones)) {
      G.milestone++;
      TH.sfx.milestone();
      var msg = "Milestone " + TH.fmt(TH.milestone(G.milestone - 1, M.milestones)) + "!";
      if (!M.zen && G.replaces < 5) { G.replaces++; msg += "<small>+1 Replace</small>"; }
      TH.toast(msg, 1600);
    }
  }
  if (G.mode === "daily" && !G.dailyDone && G.score >= G.daily.target) {
    G.dailyDone = true;
    var res = TH.completeDaily(G.daily.key);
    TH.sfx.win();
    TH.toast("Challenge complete!<small>Streak " + res.streak + " day" + (res.streak > 1 ? "s" : "") + " · +" + res.coins + " coins</small>", 2600);
  }
  if (G.level && !G.won && G.blockers === 0) {
    const completed = G;
    completed.won = true;
    completed.over = true;
    TH.later(() => { if (G === completed && completed.on) TH.screens.levelComplete(); }, 700);
  }
}

function anyMove() {
  var pieces = G.tray.filter(Boolean);
  if (G.stash) pieces.push(G.stash);
  return pieces.some(function (p) { return G.board.anyFit(p.shape); });
}
function checkStuck() {
  if (anyMove()) return;
  if (G.M.zen) {
    G.tray = makeTray(G.board, G.rnd, G.M, "zen");
    G.tray.forEach(function (p, i) { p.born = TH.clock() + i * 70; });
    TH.toast("Fresh cargo!", 1200);
    return;
  }
  if (G.mode === "rush") {
    G.tray = makeTray(G.board, G.rnd, G.M, "smart");
    G.tray.forEach(function (p, i) { p.born = TH.clock() + i * 70; });
    G.time = Math.max(0, G.time - 10);
    TH.toast("No room! −10s", 1200);
    if (G.time > 0) return;
  }
  gameOver(G.mode === "rush" && G.time <= 0 ? "Time's up!" : "No more room!");
}

function gameOver(why) {
  if (G.over) return;
  G.over = true; G.overAt = TH.clock();
  G.drag = null;
  TH.sfx.over(); TH.vibrate(80);
  TH.toast(why, 1100);
  const run = G;
  TH.later(() => { if (G === run && run.on) TH.screens.gameOver(why); }, 1200);
}

// ---------- Replace / revive ----------
TH.replacePieces = function () {
  if (!G?.on || G.over || (G.tutorial != null && G.tutorial !== 2)) return;
  if (canWatchForReplace(G)) { TH.screens.replaceOffer(); return; }
  if (G.replaces <= 0) { TH.sfx.bad(); TH.toast("No Replaces left", 1100); return; }
  if (!G.tray.some(Boolean)) return;
  G.touched = true;
  var fresh = makeTray(G.board, G.rnd, G.M, G.M.zen ? "zen" : "smart");
  for (var i = 0; i < 3; i++) if (G.tray[i]) { G.tray[i] = fresh[i]; G.tray[i].born = TH.clock() + i * 60; }
  if (G.M.replaces !== Infinity) {
    G.replaces--;
    if (G.level && G.usedBonus > 0 && G.replaces < G.usedBonus) {
      G.usedBonus--; TH.profile.adventure.bonusReplace = Math.max(0, (TH.profile.adventure.bonusReplace || 0) - 1); TH.save();
    }
  }
  TH.sfx.pick();
  if (G.tutorial === 2) { G.tutorial = 3; showLesson(); }
  afterMove();
};
/** Clears the middle rows and deals a playable tray; one revive per run. */
TH.revive = function () {
  var n = G.n, rows = n <= 6 ? [2, 3] : [n / 2 - 2, n / 2 - 1, n / 2, n / 2 + 1].filter(function (r) { return r >= 0 && r < n; });
  if (n === 8) rows = [2, 3, 4, 5];
  var now = TH.clock();
  rows.forEach(function (r) {
    for (var c = 0; c < n; c++) {
      var v = G.board.get(r, c);
      if (v >= 0 && v !== BLOCKER) { G.anims.push({ r: r, c: c, color: v, t0: now + c * 25 }); G.board.c[r * n + c] = -1; }
    }
  });
  G.revived = true; G.over = false;
  if (G.mode === "rush") G.time = Math.max(G.time, 30);
  G.tray = makeTray(G.board, G.rnd, G.M, "smart");
  G.tray.forEach(function (p, i) { p.born = now + i * 70; });
  TH.sfx.win();
  hud(true);
};

/** Records the run once in the game's own save: best, ranking, stats. Returns { best: true } when a new best. */
TH.endRun = function () {
  if (G.ended) return { best: false };
  G.ended = true;
  var P = TH.profile, newBest = false;
  P.stats.games++;
  P.stats.seconds += Math.round(G.seconds);
  if (G.mode !== "adventure" || true) {
    if (G.score > (P.best[G.mode] || 0)) { P.best[G.mode] = G.score; newBest = G.score > 0 && G.mode !== "adventure"; }
    var list = P.ranking[G.mode] || (P.ranking[G.mode] = []);
    list.push({ s: G.score, d: TH.todayKey(), l: G.level ? G.level.id : undefined });
    list.sort(function (a, b) { return b.s - a.s; });
    list.length = Math.min(list.length, 10);
  }
  if (G.mode === "daily") {
    var dd = P.daily;
    if (dd.day !== G.daily.key) { dd.day = G.daily.key; dd.dayBest = 0; }
    dd.dayBest = Math.max(dd.dayBest, G.score);
  }
  TH.save();
  TH.sdk.event("game_over", { mode: G.mode, score: G.score, lines: G.lines, level: G.level ? G.level.id : undefined });
  return { best: newBest };
};
TH.leaveGame = function () { if (G) { G.on = false; G.drag = null; } };

// ---------- HUD ----------
let hudCache: Record<string, string> = {};
function setText(id, html) { if (hudCache[id] !== html) { hudCache[id] = html; document.getElementById(id).innerHTML = html; } }
function hud(force = false) {
  if (force) hudCache = {};
  var M = G.M, el;
  const bestDigits = document.getElementById("gBest")!;
  const plaqueText = document.getElementById("gPlaqueText")!;
  const plaque = bestDigits.parentElement!;
  const caption = G.level ? "Round " + G.level.id : G.daily?.key;
  bestDigits.hidden = Boolean(caption);
  plaqueText.hidden = !caption;
  if (caption) {
    plaqueText.textContent = caption;
    plaqueText.classList.toggle("date", Boolean(G.daily));
    plaque.setAttribute("aria-label", G.daily ? "Daily challenge " + caption : caption);
  } else {
    const best = Math.max(G.best, G.score);
    TH.setDigits(bestDigits, best, 34, 100);
    plaque.setAttribute("aria-label", M.name + " best score " + TH.fmt(best));
  }
  var fill = 0, prog = "", cls = "";
  if (G.mode === "rush") {
    fill = G.time / 120;
    var t = Math.ceil(G.time);
    prog = "Time " + Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
    cls = t <= 10 ? "danger" : t <= 30 ? "warn" : "";
  } else if (G.mode === "daily") {
    fill = G.score / G.daily.target;
    prog = G.dailyDone ? "Target reached ✓" + (TH.profile.daily.streak ? " · Streak " + TH.profile.daily.streak : "") : TH.fmt(G.score) + " / " + TH.fmt(G.daily.target);
  } else if (G.level) {
    prog = '<span class="goal"><i class="blocker-mark" aria-hidden="true"></i>' +
      G.blockers + (G.blockers === 1 ? " blocker left" : " blockers left") + '</span>';
  }
  document.getElementById("gBar")!.hidden = G.mode !== "rush" && G.mode !== "daily";
  document.getElementById("tutorialGuide")!.hidden = G.tutorial == null;
  document.getElementById("game")!.classList.toggle("practice", G.tutorial != null);
  document.getElementById("gFill").style.width = TH.clamp(fill, 0, 1) * 100 + "%";
  el = document.getElementById("gProgress");
  el.hidden = !prog;
  if (hudCache.prog !== prog) { hudCache.prog = prog; el.innerHTML = prog; }
  el.className = "g-progress " + cls;
  var label = G.tutorial != null ? "How to Play" : G.level ? "Level " + G.level.id + " — " + G.level.harbor.name : M.name + " — " + M.sub;
  if (hudCache.label !== label) {
    hudCache.label = label;
    var lm = document.getElementById("gMode");
    lm.innerHTML = "<span></span>"; lm.firstChild.textContent = label; lm.style.fontSize = "30px";
    var fs = 30; while ((lm.firstElementChild as HTMLElement).offsetWidth > 330 && fs > 18) { fs--; lm.style.fontSize = fs + "px"; }
  }
  const adOffered = canWatchForReplace(G);
  setText("gReplaces", M.replaces === Infinity ? "∞" : adOffered ? "Ad" : String(G.replaces));
  document.querySelector(".g-replace").classList.toggle("off", G.replaces <= 0 && !adOffered);
  document.getElementById("gStashBag").classList.toggle("off", !!G.stash);
}
TH.gameHud = hud;

// ---------- Effects ----------
function burst(x, y, n) {
  for (var i = 0; i < n; i++) {
    var a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 260;
    G.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, t0: TH.clock(), life: 600 + Math.random() * 400, s: 22 + Math.random() * 22, rot: Math.random() * 6 });
  }
}

// ---------- Drawing ----------
function ease(t) { return 1 - Math.pow(1 - t, 3); }
function drawPiece(piece: Piece, cx: number, cy: number, cw: number, ch: number, alpha = 1) {
  var sh = piece.shape, x0 = cx - (sh.w * cw) / 2, y0 = cy - (sh.h * ch) / 2;
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  sh.cells.forEach(function (q) { TH.drawSprite(ctx, "crate-" + piece.color, x0 + q[1] * cw + 1, y0 + q[0] * ch + 1, cw - 2, ch - 2); });
  ctx.globalAlpha = 1;
}
function drawCargo(color: number, x: number, y: number, w: number, h: number) {
  TH.drawSprite(ctx, "crate-" + (color === BLOCKER ? 3 : color), x, y, w, h);
  if (color !== BLOCKER) return;
  ctx.save();
  ctx.fillStyle = "#142c46";
  ctx.fillRect(x + w * 0.24, y + h * 0.24, w * 0.52, h * 0.52);
  ctx.strokeStyle = "#f9ca61";
  ctx.lineWidth = w * 0.07;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.34, y + h * 0.34);
  ctx.lineTo(x + w * 0.66, y + h * 0.66);
  ctx.moveTo(x + w * 0.66, y + h * 0.34);
  ctx.lineTo(x + w * 0.34, y + h * 0.66);
  ctx.stroke();
  ctx.restore();
}

function trayCell(piece: Piece) { var sh = piece.shape; return Math.min(TRAY_CELL, 180 / Math.max(sh.w, sh.h)); }

function render(now: number) {
  var s = scale * dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.setTransform(s, 0, 0, s, 0, 0);
  var n = G.n, cw = cellW(), ch = cellH(), r, c;

  // Preview: which lines the dragged piece would complete.
  var d = G.drag, hl = null;
  if (d) { d.spot = snap(d); if (d.spot) { hl = G.board.wouldClear(d.piece.shape, d.spot.r, d.spot.c); } }
  var hlRow = {}, hlCol = {};
  if (hl) { hl.rows.forEach(function (x) { hlRow[x] = 1; }); hl.cols.forEach(function (x) { hlCol[x] = 1; }); }

  if (G.tutorial === 0) {
    ctx.fillStyle = "#ffe37a70";
    ctx.fillRect(BX + 7 * cw + 2, BY + 3 * ch + 2, cw - 4, ch - 4);
  }
  // Placed crates (with a small bounce for fresh ones).
  var bounce = {};
  G.placeFx = G.placeFx.filter(function (f) { var t = (now - f.t0) / 260; if (t >= 1) return false; f.cells.forEach(function (q) { bounce[q[0] * n + q[1]] = t; }); return true; });
  for (r = 0; r < n; r++) for (c = 0; c < n; c++) {
    var v = G.board.c[r * n + c];
    if (v < 0) continue;
    var x = BX + c * cw, y = BY + r * ch, k = 1;
    var bt = bounce[r * n + c];
    if (bt != null) k = 1 + Math.sin(bt * Math.PI) * 0.12;
    var col = v !== BLOCKER && (hlRow[r] || hlCol[c]) && d ? d.piece.color : v;
    var w = (cw - 2) * k, h = (ch - 2) * k;
    drawCargo(col, x + cw / 2 - w / 2, y + ch / 2 - h / 2, w, h);
    if (G.over && !G.won && G.overAt) {
      var gt = TH.clamp((now - G.overAt - (r * n + c) * 6) / 300, 0, 1);
      if (gt > 0) { ctx.fillStyle = "rgba(40,50,60," + 0.55 * gt + ")"; ctx.fillRect(x + 3, y + 3, cw - 6, ch - 6); }
    }
  }
  // Highlight glow on lines about to clear.
  if (hl && (hl.rows.length || hl.cols.length)) {
    var pulse = 0.25 + 0.15 * Math.sin(now / 90);
    ctx.fillStyle = "rgba(255,255,220," + pulse + ")";
    hl.rows.forEach(function (rr) { ctx.fillRect(BX, BY + rr * ch, BW, ch); });
    hl.cols.forEach(function (cc) { ctx.fillRect(BX + cc * cw, BY, cw, BH); });
  }
  // Ghost of the dragged piece where it would land.
  if (d && d.spot) {
    ctx.globalAlpha = 0.45;
    d.piece.shape.cells.forEach(function (q) {
      TH.drawSprite(ctx, "crate-" + d.piece.color, BX + (d.spot.c + q[1]) * cw + 1, BY + (d.spot.r + q[0]) * ch + 1, cw - 2, ch - 2);
    });
    ctx.globalAlpha = 1;
  }
  // Clearing crates: flash, shrink and spin away.
  G.anims = G.anims.filter(function (a) {
    var t = (now - a.t0) / 420;
    if (t < 0) { drawCargo(a.color, BX + a.c * cw + 1, BY + a.r * ch + 1, cw - 2, ch - 2); return true; }
    if (t >= 1) return false;
    var e = ease(t), sz = 1 - e, x = BX + (a.c + 0.5) * cw, y = BY + (a.r + 0.5) * ch;
    ctx.save(); ctx.translate(x, y); ctx.rotate(e * 0.8); ctx.globalAlpha = 1 - t * 0.6;
    drawCargo(a.color, (-cw / 2) * sz, (-ch / 2) * sz, cw * sz, ch * sz);
    if (t < 0.35) { ctx.globalAlpha = 0.7 * (1 - t / 0.35); ctx.fillStyle = "#fff"; ctx.fillRect((-cw / 2) * sz, (-ch / 2) * sz, cw * sz, ch * sz); }
    ctx.restore();
    return true;
  });
  ctx.globalAlpha = 1;
  // Sparkles.
  G.parts = G.parts.filter(function (p) {
    var t = (now - p.t0) / p.life;
    if (t >= 1) return false;
    var sec = (now - p.t0) / 1000;
    var x = p.x + p.vx * sec, y = p.y + p.vy * sec + 500 * sec * sec;
    ctx.globalAlpha = 1 - t;
    var sz = p.s * (1 - t * 0.5);
    ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot + sec * 4);
    TH.drawSprite(ctx, "fx-sparkle", -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
    return true;
  });
  ctx.globalAlpha = 1;

  // Tray and stash pieces.
  for (var i = 0; i < 3; i++) {
    var p = G.tray[i];
    if (!p || (d && d.src === "tray" && d.idx === i) || (G.back && G.back.src === "tray" && G.back.idx === i)) continue;
    var tc = trayCell(p), born = TH.clamp((now - (p.born || 0)) / 260, 0, 1), sc = born < 1 ? 0.4 + 0.6 * ease(born) : 1;
    if (born <= 0) continue;
    var fits = G.over || G.board.anyFit(p.shape);
    drawPiece(p, SLOTS[i][0], SLOTS[i][1], tc * sc, tc * sc, fits ? born : 0.35);
  }
  if (G.stash && !(d && d.src === "stash") && !(G.back && G.back.src === "stash")) {
    var st = Math.min(34, 135 / Math.max(G.stash.shape.w, G.stash.shape.h));
    drawPiece(G.stash, STASH[0], STASH[1], st, st, G.board.anyFit(G.stash.shape) ? 1 : 0.4);
  }
  // Piece flying back to where it came from.
  if (G.back) {
    var b = G.back, bt2 = TH.clamp((now - b.t0) / 160, 0, 1), be = ease(bt2);
    var cell = b.src === "tray" ? trayCell(b.piece) : 32;
    drawPiece(b.piece, b.x + (b.to[0] - b.x) * be, b.y + (b.to[1] - b.y) * be, cw + (cell - cw) * be, ch + (cell - ch) * be);
    if (bt2 >= 1) G.back = null;
  }
  // The dragged piece.
  if (d) {
    var g = dragGeom(d), gk = TH.clamp((now - d.t0) / 120, 0, 1), from = d.src === "tray" ? trayCell(d.piece) : 32;
    var dcw = from + (g.cw - from) * gk, dch = from + (g.ch - from) * gk;
    ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 10;
    drawPiece(d.piece, g.cx, g.cy, dcw, dch, 0.97);
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  }
}

// ---------- Loop ----------
let secAcc = 0;
/**
 * DareHop's play time, every frame: on while a run is played (after its first move), off on menus, popups, a pause,
 * a hidden tab, game over and in the tutorial. Returns whether the run's clock runs.
 */
TH.syncPlayTime = function (): boolean {
  if (!G?.on) { TH.sdk.gameplay(false); return false; }
  const running = !G.over && !TH.popupOpen() && !TH.paused && !document.hidden;
  TH.sdk.gameplay(running && G.tutorial == null && !!G.touched);
  return running;
};
function loop(delta: number) {
  const dt = Math.min(0.1, delta / 1000);
  if (!G?.on) { TH.sdk.gameplay(false); return; }
  var running = TH.syncPlayTime();
  if (TH.paused) return;
  if (running) G.seconds += dt;
  if (G.mode === "rush" && running) {
    G.time -= dt;
    if (Math.ceil(G.time) !== G.lastTick) { G.lastTick = Math.ceil(G.time); if (G.time <= 10 && G.time > 0) TH.sfx.tick(); }
    if (G.time <= 0) { G.time = 0; gameOver("Time's up!"); }
  }
  // Score counts up.
  if (G.shown !== G.score) {
    G.shown += Math.max(1, Math.ceil((G.score - G.shown) * Math.min(1, dt * 10)));
    if (G.shown > G.score) G.shown = G.score;
  }
  TH.setDigits(document.getElementById("gScore"), G.shown, 80);
  secAcc += dt;
  if (secAcc > 0.2 || G.mode === "rush") { secAcc = 0; hud(); }
}
