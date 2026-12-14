// Milo & Toto: screens, keyboard, the game loop and DareHop hookup.
import "@fontsource/fredoka/600.css";
import "@fontsource/fredoka/700.css";
import "./style.css";
import { platform } from "./shell/platform";
import { readSwitches } from "./shell/switches";
import { LEVELS } from "./game/level";
import { World, DT, noInput, type Input } from "./game/sim";
import { View, loadArt, ENDING_TIME } from "./game/view";
import { runner, SOLVE1, type Runner } from "./game/bot";
import { sfx, setMuted, isMuted, hold, unlock } from "./game/sound";
import starUrl from "./art/star.png";
// the owner's celebration (8 frames: grin, fist, high five, jump, thumbs up) plays on the level-complete card
const CELEBRATE = Object.entries(import.meta.glob("./art/celebrate-*.png", { eager: true, import: "default" }) as Record<string, string>)
  .sort(([a], [b]) => Number(a.match(/(\d+)\.png$/)![1]) - Number(b.match(/(\d+)\.png$/)![1])).map(([, url]) => url);

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("stage");
const titleEl = $("title"), cardEl = $("card"), pauseBtn = $<HTMLButtonElement>("pause-btn");
const playBtn = $<HTMLButtonElement>("play");

// ---------- save ----------
const SAVE_KEY = "milo-toto.v1";
interface Save { schema: 1; best: Record<string, number> }
let save: Save = { schema: 1, best: {} };
let revision = 0;
const cleanSave = (v: unknown): Save => {
  const out: Save = { schema: 1, best: {} };
  const b = (v as Save | null)?.best;
  if (b && typeof b === "object") for (const [k, n] of Object.entries(b)) if (typeof n === "number") out.best[k] = Math.max(0, Math.min(3, Math.round(n)));
  return out;
};
const mergeSave = (a: unknown, b: unknown): Save => {
  const x = cleanSave(a), y = cleanSave(b);
  for (const [k, n] of Object.entries(y.best)) x.best[k] = Math.max(x.best[k] ?? 0, n);
  return x;
};
async function store() {
  const r = await platform.save(SAVE_KEY, save, revision, 0, (stored) => mergeSave(stored, save));
  if (r) revision = r.revision;
}

// ---------- game state ----------
type Mode = "title" | "play" | "paused" | "won";
let mode: Mode = "title";
let levelIndex = 0;
let world = new World(LEVELS[0]);
let view: View;
let bot: [Runner, Runner] | null = null;
let reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const switches = { autoplay: false, speed: 1, level: null as number | null };

const keys = new Set<string>();
const inputFor = (who: 0 | 1): Input => {
  const i = noInput();
  if (who === 0) { i.left = keys.has("KeyA"); i.right = keys.has("KeyD"); i.up = keys.has("KeyW"); i.down = keys.has("KeyS"); i.act = keys.has("KeyE") || keys.has("Space"); }
  else { i.left = keys.has("ArrowLeft"); i.right = keys.has("ArrowRight"); i.up = keys.has("ArrowUp"); i.down = keys.has("ArrowDown"); i.act = keys.has("Enter") || keys.has("NumpadEnter") || keys.has("Slash"); }
  return i;
};

function startLevel(i: number) {
  levelIndex = Math.max(0, Math.min(LEVELS.length - 1, i));
  world = new World(LEVELS[levelIndex]);
  view.reset();
  bot = switches.autoplay ? [runner(0, SOLVE1[0]), runner(1, SOLVE1[1])] : null;
  titleEl.hidden = true;
  setMode("play");
}

function setMode(m: Mode) {
  mode = m;
  pauseBtn.hidden = m !== "play";
  if (m === "play") { cardEl.hidden = true; platform.gameplayStart(); canvas.focus(); }
  else platform.gameplayStop();
  hold(m === "paused");
}

function showCard(o: { title: string; text: string; main: string; stars?: number; restart?: boolean; duo?: boolean }) {
  $("card-duo").hidden = !o.duo;
  celebrate(!!o.duo);
  $("card-title").textContent = o.title;
  $("card-text").textContent = o.text;
  $("card-main").textContent = o.main;
  $("card-restart").hidden = o.restart === false;
  const st = $("card-stars");
  st.hidden = o.stars === undefined;
  st.replaceChildren(...[0, 1, 2].map((i) => { const im = new Image(); im.src = starUrl; im.alt = ""; if (i >= (o.stars ?? 0)) im.className = "off"; return im; }));
  $("card-sound").textContent = `Sound: ${isMuted() ? "off" : "on"}`;
  cardEl.hidden = false;
  $<HTMLButtonElement>("card-main").focus();
}

let celebrateTimer = 0;
function celebrate(on: boolean) {
  clearInterval(celebrateTimer);
  const img = $<HTMLImageElement>("card-duo");
  if (!on) return;
  if (reduceMotion) { img.src = CELEBRATE[7]; return; }
  let i = 0;
  img.src = CELEBRATE[0];
  celebrateTimer = window.setInterval(() => {
    if (cardEl.hidden || img.hidden) { clearInterval(celebrateTimer); return; }
    i = (i + 1) % (CELEBRATE.length + 3);              // the last frame (thumbs up) stays a little longer
    img.src = CELEBRATE[Math.min(i, CELEBRATE.length - 1)];
  }, 190);
}

function pause() {
  if (mode !== "play") return;
  setMode("paused");
  showCard({ title: "Paused", text: `Hint: ${world.level.hint}`, main: "Resume" });
}
function resume() { if (mode === "paused") setMode("play"); }

function restart() { startLevel(levelIndex); }

function toTitle() {
  if (mode !== "title") void platform.roundEnd(null);
  setMode("title");
  cardEl.hidden = true;
  titleEl.hidden = false;
  showBest();
  playBtn.focus();
}

function showBest() {
  const b = save.best[LEVELS[0].id];
  $("best").textContent = b === undefined ? "" : `Best: ${"★".repeat(b)}${"☆".repeat(3 - b)} · More levels coming soon`;
}

async function won() {
  setMode("won");
  const stars = world.starCount;
  const id = world.level.id, at = world;
  save.best[id] = Math.max(save.best[id] ?? 0, stars);
  setTimeout(() => { if (mode === "won" && world === at) cardFor(stars); }, (reduceMotion ? 0.8 : ENDING_TIME) * 1000 / switches.speed);   // first the treasure chest opens
  platform.event("level_complete", { level: id, stars });
  await platform.roundEnd(100 + 25 * stars);
  await store();
}
function cardFor(stars: number) {
  showCard({ title: "Level complete!", text: stars === 3 ? "All three stars! More levels are on the way." : "Can you find all three stars? More levels are on the way.", main: "Play again", stars, restart: false, duo: true });
}

// ---------- loop ----------
let last = performance.now(), acc = 0;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (mode === "play") {
    acc += dt * switches.speed;
    while (acc >= DT && mode === "play") {
      acc -= DT;
      const inp: [Input, Input] = bot ? [bot[0].next(world), bot[1].next(world)] : [inputFor(0), inputFor(1)];
      world.step(inp);
      for (const e of world.events) sfx[e]?.();
      if (world.s.status === "won") void won();
    }
  } else acc = 0;
  view.draw(world, mode === "paused" ? 0 : dt, reduceMotion);
  requestAnimationFrame(frame);
}

// ---------- input ----------
const GAME_KEYS = new Set(["KeyA", "KeyD", "KeyW", "KeyS", "KeyE", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "Enter", "NumpadEnter", "Slash"]);
addEventListener("keydown", (e) => {
  unlock();
  if (GAME_KEYS.has(e.code) && mode === "play") e.preventDefault();
  if (e.code === "Escape") { e.preventDefault(); if (mode === "play") pause(); else if (mode === "paused") resume(); return; }
  if (e.code === "KeyR" && mode === "play") { restart(); return; }
  keys.add(e.code);
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => { keys.clear(); pause(); });

pauseBtn.onclick = () => pause();
playBtn.onclick = () => { unlock(); void platform.roundStart(); startLevel(0); };
$("card-main").onclick = () => {
  if (mode === "paused") resume();
  else { if (mode === "won") void platform.roundStart(); restart(); }
};
$("card-restart").onclick = () => restart();
$("card-menu").onclick = () => toTitle();
$("card-sound").onclick = () => { setMuted(!isMuted()); $("card-sound").textContent = `Sound: ${isMuted() ? "off" : "on"}`; };

// ---------- boot ----------
async function boot() {
  platform.loading(0);
  await platform.init();
  setMuted(platform.muted);
  platform.onMute((m) => setMuted(m));
  let hostPaused = false;
  platform.onPause(() => { hold(true); if (mode === "play") { hostPaused = true; pause(); } });
  platform.onResume(() => { hold(false); if (hostPaused) { hostPaused = false; resume(); } });
  platform.onPlayer(() => {
    setMode(mode === "play" ? "paused" : mode);
    showCard({ title: "Signed in", text: "Reload to play with your saved stars.", main: "Reload", restart: false });
    $("card-main").onclick = () => location.reload();
  });

  const sw = readSwitches(platform.isPortal);
  switches.autoplay = sw.autoplay; switches.speed = sw.speed; switches.level = sw.level;

  const art = await loadArt((p) => platform.loading(0.2 + p * 0.7));
  view = new View(canvas, art);
  const loaded = await platform.load(SAVE_KEY);
  save = cleanSave(loaded.value); revision = loaded.revision;
  platform.loading(1);

  playBtn.disabled = false;
  playBtn.textContent = "Play";
  showBest();
  requestAnimationFrame((t) => { last = t; frame(t); });
  if (sw.level !== null || sw.autoplay) { void platform.roundStart(); startLevel((sw.level ?? 1) - 1); }
  else playBtn.focus();

  // console helper for testing
  (window as unknown as Record<string, unknown>).__milo = {
    goto: (n: number) => { void platform.roundStart(); startLevel(n - 1); },
    win: () => { if (mode === "play") { world.s.stars = world.s.stars.map(() => true); world.s.status = "won"; void won(); } },
    lose: () => "no way to lose in this game: press R to start the level again",
    unlockAll: () => "only one level so far",
    setCoins: () => "no coins in this game",
    resetSave: async () => { save = { schema: 1, best: {} }; await platform.remove(SAVE_KEY); revision = 0; showBest(); },
    reduceMotion: (on: boolean) => { reduceMotion = on; },
    state: () => world.s,
    hold: (on: boolean) => { if (on && mode === "play") setMode("paused"); else if (!on && mode === "paused") setMode("play"); },
  };
}
void boot();
