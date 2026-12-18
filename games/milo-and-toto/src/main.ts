// Milo & Toto: screens, keyboard, the game loop and DareHop hookup.
import "@fontsource/fredoka/600.css";
import "@fontsource/fredoka/700.css";
import "./style.css";
import { platform } from "./shell/platform";
import { breakAd } from "./shell/break-ad";
import { progress } from "./shell/progress";
import { readSwitches } from "./shell/switches";
import { LEVELS } from "./game/level";
import { World, DT, noInput, type Input } from "./game/sim";
import { View, loadArt, ENDING_TIME } from "./game/view";
import { runner, SOLVES, type Runner } from "./game/bot";
import { sfx, setMuted, setPortalMuted, isMuted, hold, unlock, soundState } from "./game/sound";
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
    im.src = off ? soundOffUrl : soundOnUrl; im.alt = off ? "Sound is off" : "Sound is on"; b.title = platform.muted ? "Sound is off in DareHop" : off ? "Turn sound on" : "Turn sound off";
    b.disabled = platform.muted;
  }
}

// ---------- game state ----------
type Mode = "title" | "map" | "play" | "paused" | "won";
let mode: Mode = "title";
let levelIndex = 0;
let world = new World(LEVELS[0]);
let view: View;
let bot: [Runner, Runner] | null = null;
/** The player pressed a game key in this level (or autoplay runs it): DareHop's play time may run. */
let played = false;
let reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const switches = { autoplay: false, speed: 1, level: null as number | null, unlock: false };
/** A level is open once the one before it is finished (or with ?unlock). */
const isOpen = (i: number) => i === 0 || switches.unlock || progress.best[LEVELS[i - 1].id] !== undefined;

/** The first level without a best yet, or the last one: where Start goes and where the heroes stand on the map. */
const currentLevel = () => LEVELS.reduce((c, l, i) => (progress.best[l.id] !== undefined && i + 1 < LEVELS.length ? i + 1 : c), 0);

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
  played = !!bot;                                      // autoplay plays at once; a player from the first key
  titleEl.hidden = true;
  mapEl.hidden = true;
  setMode("play");
  if (platform.paused) { hostPaused = true; pause(); }   // paused by DareHop: play starts when it resumes
}

function setMode(m: Mode) {
  mode = m;
  pauseBtn.hidden = m !== "play";
  view.showHud = m !== "title" && m !== "map";
  // Play time: from the player's first key in a level, and again after a pause; stopped at every break.
  if (m === "play") { cardEl.hidden = true; if (played) platform.gameplayStart(); canvas.focus(); }
  else platform.gameplayStop();
  hold(m === "paused" || platform.paused);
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
    if (platform.paused) return;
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
function resume() { if (mode === "paused" && !platform.paused) setMode("play"); }

function restart() { startLevel(levelIndex); }

function toTitle() {
  setMode("title");
  cardEl.hidden = true;
  mapEl.hidden = true;
  titleEl.hidden = false;
  showBest();
  playBtn.focus();
}

/** The level map: one stone per level along the owner's golden path (stones past the last level are left off). */
function showMap() {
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
      const best = progress.best[level.id];
      if (best !== undefined) {
        const st = document.createElement("span"); st.className = "stars";
        st.append(...starRow(best));
        b.append(st);
      }
      b.onclick = () => { unlock(); startLevel(i); };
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
  const done = LEVELS.filter((l) => progress.best[l.id] !== undefined).length;
  const stars = LEVELS.reduce((n, l) => n + (progress.best[l.id] ?? 0), 0);
  $("best").textContent = done === 0 ? "" : `${done} of ${LEVELS.length} levels · ${stars} of ${LEVELS.length * 3} ★`;
}

/** The level-complete card waits until the treasure chest has opened: seconds left, and its stars. */
let cardIn = 0, cardStars = 0;
async function won() {
  setMode("won");
  const stars = world.starCount;
  const id = world.level.id;
  cardStars = stars; cardIn = (reduceMotion ? 0.8 : ENDING_TIME) / switches.speed;
  const stored = progress.win(id, stars);
  platform.event("level_complete", { level: id, stars });
  await stored;
}
function cardFor(stars: number) {
  const next = levelIndex + 1 < LEVELS.length;
  const more = next ? "" : " You found the lost treasure of the jungle temple!";
  showCard({ banner: next ? "complete" : "treasure", text: (stars === 3 ? "All three stars!" : "Can you find all three stars?") + more, main: next ? "next" : "again", stars, restart: next, duo: true });
}

// ---------- loop ----------
let last = performance.now(), acc = 0;
function frame(now: number) {
  const dt = platform.paused ? 0 : Math.min(0.1, (now - last) / 1000);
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
  if (mode === "won" && cardIn > 0 && (cardIn -= dt) <= 0) cardFor(cardStars);
  view.draw(world, mode === "paused" ? 0 : dt, reduceMotion);
  requestAnimationFrame(frame);
}

// ---------- input ----------
const GAME_KEYS = new Set(["KeyA", "KeyD", "KeyW", "KeyS", "KeyE", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "Enter", "NumpadEnter", "Slash"]);
addEventListener("keydown", (e) => {
  unlock();
  if (GAME_KEYS.has(e.code) && mode === "play") {
    e.preventDefault();
    if (!played) { played = true; platform.gameplayStart(); }   // the first key of the level
  }
  if (e.code === "Escape") { e.preventDefault(); if (!howEl.hidden) showHow(false); else if (mode === "play") pause(); else if (mode === "paused") resume(); else if (mode === "map") toTitle(); return; }
  if (e.code === "KeyR" && mode === "play") { restart(); return; }
  keys.add(e.code);
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => { keys.clear(); pause(); });

pauseBtn.onclick = () => pause();
playBtn.onclick = () => { unlock(); startLevel(currentLevel()); };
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
  startLevel(next);
}
$("card-menu").onclick = () => showMap();
$("map-back").onclick = () => toTitle();
$<HTMLImageElement>("map-bg").src = mapUrl;
for (const b of document.querySelectorAll<HTMLButtonElement>(".sound-btn")) b.onclick = () => { setMuted(!isMuted()); showSound(); };
const showHow = (on: boolean) => { howEl.hidden = !on; titleEl.hidden = on; $<HTMLButtonElement>(on ? "how-back" : "how").focus(); };
$("how").onclick = () => showHow(true);
$("how-back").onclick = () => showHow(false);

// ---------- login ----------
const LOGIN_NOTE = "Your stars go with you. If your account already has a Milo & Toto save, that one is used.";
/** Guests only, and only where DareHop can do it. */
function showLogin() { $("login").hidden = $("login-note").hidden = !platform.canLogin; $("login-note").textContent = LOGIN_NOTE; }
$("login").onclick = async () => {
  titleEl.inert = true;
  $("login-note").textContent = "Saving your stars…";
  const r = await progress.login();
  platform.event("login", { from: "title", status: r });
  $("login-note").textContent = { done: "Loading your account…", cancelled: LOGIN_NOTE, not_saved: "Your stars could not be saved. Please try again.", error: "The login did not work. Please try again." }[r];
  if (r === "done") return;                            // DareHop starts the game again
  titleEl.inert = false;
  $("login").focus();
};
for (const when of ["pagehide", "visibilitychange"]) addEventListener(when, () => { void progress.flush(); }, true);
showSound();

// ---------- boot ----------
/** DareHop paused a level in play: it goes on by itself when DareHop resumes. */
let hostPaused = false;
async function boot() {
  platform.loading(0);
  platform.onMute((m) => { setPortalMuted(m); showSound(); });
  platform.onPause(() => { hold(true); keys.clear(); if (mode === "play") { hostPaused = true; pause(); } });
  platform.onResume(() => { if (hostPaused) { hostPaused = false; resume(); } hold(mode === "paused"); });
  platform.onPlayer((signedIn) => {
    if (progress.loginOpen) return;                    // the game's own login: DareHop starts the game again
    hostPaused = false;
    setMode(mode === "play" ? "paused" : mode);
    showCard({ title: signedIn ? "Signed in" : "Signed out", text: "Continue to load your saved stars.", main: "continue", restart: false });
    $("card-main").onclick = () => location.reload();
  });
  await platform.init();
  setPortalMuted(platform.muted);
  showSound();

  const sw = readSwitches(platform.isPortal);
  switches.autoplay = sw.autoplay; switches.speed = sw.speed; switches.level = sw.level; switches.unlock = sw.unlock;

  const art = await loadArt((p) => platform.loading(0.2 + p * 0.7));
  view = new View(canvas, art);
  await progress.load();
  platform.loading(1);

  playBtn.disabled = levelsBtn.disabled = false;
  showBest();
  showLogin();
  requestAnimationFrame((t) => { last = t; frame(t); });
  if (sw.level !== null || sw.autoplay) startLevel((sw.level ?? 1) - 1);
  else playBtn.focus();

  // console helper for testing
  (window as unknown as Record<string, unknown>).__milo = {
    goto: (n: number) => startLevel(n - 1),
    win: () => { if (mode === "play") { world.s.stars = world.s.stars.map(() => true); world.s.status = "won"; void won(); } },
    lose: () => "no way to lose in this game: press R to start the level again",
    unlockAll: () => { switches.unlock = true; if (mode === "map") showMap(); return `all ${LEVELS.length} levels open (this visit only)`; },
    setCoins: () => "no coins in this game",
    resetSave: async () => { await progress.reset(); showBest(); },
    reduceMotion: (on: boolean) => { reduceMotion = on; },
    state: () => world.s,
    /** DareHop's pause, mute and login as the game sees them; `sound` is what can be heard */
    darehop: () => ({ mode, paused: platform.paused, muted: platform.muted, signedIn: platform.signedIn, canLogin: platform.canLogin, loginOpen: progress.loginOpen, sound: soundState() }),
    hold: (on: boolean) => { if (on && mode === "play") setMode("paused"); else if (!on && mode === "paused") setMode("play"); },
  };
}
void boot();
