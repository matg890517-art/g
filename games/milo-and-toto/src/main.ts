// Milo & Toto: screens, keyboard, the game loop and DareHop hookup.
import "@fontsource/fredoka/600.css";
import "@fontsource/fredoka/700.css";
import "./style.css";
import { platform } from "./shell/platform";
import { breakAd } from "./shell/break-ad";
import { readSwitches } from "./shell/switches";
import { LEVELS } from "./game/level";
import { World, DT, noInput, type Input } from "./game/sim";
import { View, loadArt, ENDING_TIME } from "./game/view";
import { runner, SOLVES, type Runner } from "./game/bot";
import { sfx, setMuted, isMuted, hold, unlock } from "./game/sound";
import starUrl from "./art/star.png";
import starOffUrl from "./art/star-off.png";
import resumeUrl from "./ui/btn-resume.png";
import nextUrl from "./ui/btn-next.png";
import againUrl from "./ui/btn-again.png";
import continueUrl from "./ui/btn-continue.png";
import pausedUrl from "./ui/paused.png";
import completeUrl from "./ui/complete.png";
import treasureUrl from "./ui/treasure.png";
import soundOnUrl from "./ui/sound-on.png";
import soundOffUrl from "./ui/sound-off.png";
import { STONES, mapUrl } from "./screens/map";
// the owner's celebration (8 frames: grin, fist, high five, jump, thumbs up) plays on the level-complete card
const CELEBRATE = Object.entries(import.meta.glob("./art/celebrate-*.png", { eager: true, import: "default" }) as Record<string, string>)
  .sort(([a], [b]) => Number(a.match(/(\d+)\.png$/)![1]) - Number(b.match(/(\d+)\.png$/)![1])).map(([, url]) => url);

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("stage");
const mapEl = $("map");
const titleEl = $("title"), cardEl = $("card"), pauseBtn = $<HTMLButtonElement>("pause-btn");
const playBtn = $<HTMLButtonElement>("play"), levelsBtn = $<HTMLButtonElement>("levels"), howEl = $("how-screen");
/** The big button on the card: which picture, and what a screen reader says. */
const MAIN = { resume: [resumeUrl, "Resume"], next: [nextUrl, "Next level"], again: [againUrl, "Play again"], continue: [continueUrl, "Continue"] };
const BANNER = { paused: [pausedUrl, "Paused"], complete: [completeUrl, "Level complete!"], treasure: [treasureUrl, "Treasure found!"] };
const starRow = (got: number) => [0, 1, 2].map((i) => { const im = new Image(); im.src = i < got ? starUrl : starOffUrl; im.alt = ""; return im; });
function showSound() {
  for (const b of document.querySelectorAll<HTMLButtonElement>(".sound-btn")) {
    const im = b.querySelector("img")!, off = isMuted();
    im.src = off ? soundOffUrl : soundOnUrl; im.alt = off ? "Sound is off" : "Sound is on"; b.title = off ? "Turn sound on" : "Turn sound off";
  }
}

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
type Mode = "title" | "map" | "play" | "paused" | "won";
let mode: Mode = "title";
let levelIndex = 0;
let world = new World(LEVELS[0]);
let view: View;
let bot: [Runner, Runner] | null = null;
let reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const switches = { autoplay: false, speed: 1, level: null as number | null, unlock: false };
/** A level is open once the one before it is finished (or with ?unlock). */
const isOpen = (i: number) => i === 0 || switches.unlock || save.best[LEVELS[i - 1].id] !== undefined;

/** The first level without a best yet, or the last one: where Start goes and where the heroes stand on the map. */
const currentLevel = () => LEVELS.reduce((c, l, i) => (save.best[l.id] !== undefined && i + 1 < LEVELS.length ? i + 1 : c), 0);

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
  const solve = SOLVES[LEVELS[levelIndex].id];
  bot = switches.autoplay && solve ? [runner(0, solve[0]), runner(1, solve[1])] : null;
  titleEl.hidden = true;
  mapEl.hidden = true;
  setMode("play");
}

function setMode(m: Mode) {
  mode = m;
  pauseBtn.hidden = m !== "play";
  view.showHud = m !== "title" && m !== "map";
  if (m === "play") { cardEl.hidden = true; platform.gameplayStart(); canvas.focus(); }
  else platform.gameplayStop();
  hold(m === "paused");
}

function showCard(o: { banner?: keyof typeof BANNER; title?: string; text: string; main: keyof typeof MAIN; stars?: number; restart?: boolean; duo?: boolean }) {
  const banner = $<HTMLImageElement>("card-banner");
  banner.hidden = !o.banner;
  if (o.banner) [banner.src, banner.alt] = BANNER[o.banner];
  banner.classList.toggle("round", o.banner === "paused");
  $("card-duo").hidden = !o.duo;
  celebrate(!!o.duo);
  $("card-title").textContent = o.title ?? "";
  $("card-title").hidden = !o.title;
  $("card-text").textContent = o.text;
  const main = $("card-main").querySelector("img")!;
  [main.src, main.alt] = MAIN[o.main];
  $("card-restart").hidden = o.restart === false;
  const st = $("card-stars");
  st.hidden = o.stars === undefined;
  st.replaceChildren(...starRow(o.stars ?? 0));
  showSound();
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
  showCard({ banner: "paused", title: `${levelIndex + 1}. ${world.level.name}`, text: `Hint: ${world.level.hint}`, main: "resume" });
}
function resume() { if (mode === "paused") setMode("play"); }

function restart() { startLevel(levelIndex); }

function toTitle() {
  if (mode === "play" || mode === "paused") void platform.roundEnd(null);
  setMode("title");
  cardEl.hidden = true;
  mapEl.hidden = true;
  titleEl.hidden = false;
  showBest();
  playBtn.focus();
}

/** The level map: one stone per level along the owner's golden path (stones past the last level are left off). */
function showMap() {
  if (mode === "play" || mode === "paused") void platform.roundEnd(null);
  setMode("map");
  cardEl.hidden = true; titleEl.hidden = true; mapEl.hidden = false;
  const box = $("map-stones");
  const current = currentLevel();
  box.replaceChildren(...STONES.slice(0, Math.max(LEVELS.length, 1)).map(([x, y], i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "stone-btn"; b.style.left = `${x}%`; b.style.top = `${y}%`;
    b.textContent = String(i + 1);
    const level = LEVELS[i];
    if (level && !isOpen(i)) {
      b.classList.add("locked"); b.disabled = true;
      b.setAttribute("aria-label", `Level ${i + 1}: finish level ${i} first`); b.title = `Finish level ${i} first`;
    } else if (level) {
      b.classList.add("open");
      b.setAttribute("aria-label", `Level ${i + 1}: ${level.name}`); b.title = level.name;
      const best = save.best[level.id];
      if (best !== undefined) {
        const st = document.createElement("span"); st.className = "stars";
        st.append(...starRow(best));
        b.append(st);
      }
      b.onclick = () => { unlock(); void platform.roundStart(); startLevel(i); };
    } else {
      b.classList.add("locked"); b.disabled = true;
      b.setAttribute("aria-label", `Level ${i + 1}: coming soon`); b.title = "Coming soon";
    }
    return b;
  }));
  const heroes = $("map-heroes"), [hx, hy] = STONES[current];
  heroes.style.left = `${hx}%`; heroes.style.top = `${hy - 1.5}%`;
  (box.children[current] as HTMLButtonElement).focus();
}

function showBest() {
  const done = LEVELS.filter((l) => save.best[l.id] !== undefined).length;
  const stars = LEVELS.reduce((n, l) => n + (save.best[l.id] ?? 0), 0);
  $("best").textContent = done === 0 ? "" : `${done} of ${LEVELS.length} levels · ${stars} of ${LEVELS.length * 3} ★`;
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
  const next = levelIndex + 1 < LEVELS.length;
  const more = next ? "" : " You found the lost treasure of the jungle temple!";
  showCard({ banner: next ? "complete" : "treasure", text: (stars === 3 ? "All three stars!" : "Can you find all three stars?") + more, main: next ? "next" : "again", stars, restart: next, duo: true });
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
  if (e.code === "Escape") { e.preventDefault(); if (!howEl.hidden) showHow(false); else if (mode === "play") pause(); else if (mode === "paused") resume(); else if (mode === "map") toTitle(); return; }
  if (e.code === "KeyR" && mode === "play") { restart(); return; }
  keys.add(e.code);
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => { keys.clear(); pause(); });

pauseBtn.onclick = () => pause();
playBtn.onclick = () => { unlock(); void platform.roundStart(); startLevel(currentLevel()); };
levelsBtn.onclick = () => { unlock(); showMap(); };
$("card-main").onclick = () => {
  if (mode === "paused") resume();
  else if (mode === "won") void afterBreak(levelIndex + 1 < LEVELS.length ? levelIndex + 1 : levelIndex);
  else restart();
};
$("card-restart").onclick = () => { if (mode === "won") void afterBreak(levelIndex); else restart(); };
/** From a finished level to the next one (or the same again): a natural pause, so DareHop may play a break ad first. */
async function afterBreak(next: number) {
  const at = world;
  if (!(await breakAd({ level: at.level.id, frames: at.s.frame, autoplay: switches.autoplay, lock: (on) => { cardEl.inert = on; } }))) return;
  if (mode !== "won" || world !== at) return;
  keys.clear();                                        // a key let go during the ad is not held down in the next level
  void platform.roundStart();
  startLevel(next);
  if (platform.paused) { hostPaused = true; pause(); } // still paused by DareHop: play starts when it resumes
}
$("card-menu").onclick = () => showMap();
$("map-back").onclick = () => toTitle();
$<HTMLImageElement>("map-bg").src = mapUrl;
for (const b of document.querySelectorAll<HTMLButtonElement>(".sound-btn")) b.onclick = () => { setMuted(!isMuted()); showSound(); };
const showHow = (on: boolean) => { howEl.hidden = !on; titleEl.hidden = on; $<HTMLButtonElement>(on ? "how-back" : "how").focus(); };
$("how").onclick = () => showHow(true);
$("how-back").onclick = () => showHow(false);
showSound();

// ---------- boot ----------
/** DareHop paused a level in play: it goes on by itself when DareHop resumes. */
let hostPaused = false;
async function boot() {
  platform.loading(0);
  await platform.init();
  setMuted(platform.muted);
  showSound();
  platform.onMute((m) => { setMuted(m); showSound(); });
  platform.onPause(() => { hold(true); if (mode === "play") { hostPaused = true; pause(); } });
  platform.onResume(() => { hold(false); if (hostPaused) { hostPaused = false; resume(); } });
  platform.onPlayer(() => {
    setMode(mode === "play" ? "paused" : mode);
    showCard({ title: "Signed in", text: "Continue to load your saved stars.", main: "continue", restart: false });
    $("card-main").onclick = () => location.reload();
  });

  const sw = readSwitches(platform.isPortal);
  switches.autoplay = sw.autoplay; switches.speed = sw.speed; switches.level = sw.level; switches.unlock = sw.unlock;

  const art = await loadArt((p) => platform.loading(0.2 + p * 0.7));
  view = new View(canvas, art);
  const loaded = await platform.load(SAVE_KEY);
  save = cleanSave(loaded.value); revision = loaded.revision;
  platform.loading(1);

  playBtn.disabled = levelsBtn.disabled = false;
  showBest();
  requestAnimationFrame((t) => { last = t; frame(t); });
  if (sw.level !== null || sw.autoplay) { void platform.roundStart(); startLevel((sw.level ?? 1) - 1); }
  else playBtn.focus();

  // console helper for testing
  (window as unknown as Record<string, unknown>).__milo = {
    goto: (n: number) => { void platform.roundStart(); startLevel(n - 1); },
    win: () => { if (mode === "play") { world.s.stars = world.s.stars.map(() => true); world.s.status = "won"; void won(); } },
    lose: () => "no way to lose in this game: press R to start the level again",
    unlockAll: () => { switches.unlock = true; if (mode === "map") showMap(); return `all ${LEVELS.length} levels open (this visit only)`; },
    setCoins: () => "no coins in this game",
    resetSave: async () => { save = { schema: 1, best: {} }; await platform.remove(SAVE_KEY); revision = 0; showBest(); },
    reduceMotion: (on: boolean) => { reduceMotion = on; },
    state: () => world.s,
    hold: (on: boolean) => { if (on && mode === "play") setMode("paused"); else if (!on && mode === "paused") setMode("play"); },
  };
}
void boot();
