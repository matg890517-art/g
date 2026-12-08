/*
 * main.ts — boots Tipsy Tower: shell (SDK, save, switches) → 3D world → UI → frame loop →
 * console helper __blox. With ?edit it opens the level editor (loaded only then).
 */
import "./ui/style.css";
import { bootShell, installConsoleHelper, Sfx } from "./darehop";
import { FrameLoop } from "./darehop/three-bridge";
import { LEVELS, LEVEL_TEXTS } from "./core/levels";
import { solve } from "./core/solver";
import type { Dir } from "./core/rules";
import { World } from "./render/world";
import { Game, type Progress } from "./game";

function webglOk() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}

function clouds() {
  const box = document.createElement("div");
  box.className = "clouds";
  for (let i = 0; i < 6; i++) {
    const c = document.createElement("div");
    c.className = "cloud";
    const w = 90 + ((i * 53) % 120);
    c.style.cssText = `width:${w}px;height:${w * 0.32}px;top:${8 + ((i * 37) % 70)}%;animation-duration:${60 + i * 17}s;animation-delay:-${i * 19}s;opacity:${0.45 + (i % 3) * 0.15}`;
    box.appendChild(c);
  }
  document.body.prepend(box);
}

async function main() {
  const shell = await bootShell<Progress>({
    gameId: "tipsy-tower",
    save: {
      key: "tipsy-tower:progress",
      version: 1,
      defaults: () => ({ unlocked: 1, stars: {}, best: {}, fails: {}, sound: true }),
      merge: (r, l) => {
        const ids = (a: object, b: object) => [...new Set([...Object.keys(a), ...Object.keys(b)])];
        return {
          unlocked: Math.max(r.unlocked, l.unlocked),
          stars: Object.fromEntries(ids(r.stars, l.stars).map((k) => [k, Math.max(r.stars[k] ?? 0, l.stars[k] ?? 0)])),
          best: Object.fromEntries(ids(r.best, l.best).map((k) => [k, Math.min(r.best[k] ?? Infinity, l.best[k] ?? Infinity)])),
          fails: { ...r.fails, ...l.fails },
          sound: l.sound,
        };
      },
    },
  });
  const flat = shell.switches.flatBg;
  if (flat) document.body.classList.add("flat"); else clouds();
  const container = document.getElementById("game")!;
  if (!webglOk()) {
    container.innerHTML = `<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font:600 22px Fredoka,system-ui,sans-serif;color:#2b2440">Tipsy Tower needs WebGL. Please turn on hardware acceleration or try another browser.</div>`;
    shell.ready();
    return;
  }
  shell.platform.setSoundOn(shell.save.data.sound);
  // Saves from 0.9 (15 levels) stopped "unlocked" at 15: open the level after the highest one cleared.
  const cleared = Math.max(0, ...Object.keys(shell.save.data.stars).filter((k) => shell.save.data.stars[k] > 0).map(Number));
  if (cleared >= shell.save.data.unlocked && cleared < LEVELS.length) shell.save.update((d) => (d.unlocked = cleared + 1));
  shell.progress(0.3);
  const sfx = new Sfx(shell.platform);
  const world = new World(container, flat);
  const game = new Game(shell, world, sfx);
  shell.platform.onState((s) => document.body.classList.toggle("paused", s.paused));

  const loop = new FrameLoop(shell.platform, shell.switches.speed, (dt) => {
    if (!loop.gameplayFrozen) { world.update(dt); game.tick(dt); }
    world.render();
  });
  loop.start();

  const sw = shell.switches;
  let editor: { open(): void } | null = null;
  const openEditor = async () => {
    if (!editor) { const { Editor } = await import("./editor/editor"); editor = new Editor(game, LEVEL_TEXTS); }
    editor.open();
  };
  if (sw.edit) await openEditor();
  else if (sw.level) game.startLevel(Math.min(LEVELS.length, sw.level), true);
  else if (sw.autoplay) game.startLevel(1, true);
  else game.showTitle();
  shell.ready();

  installConsoleHelper("blox", { platform: shell.platform, save: shell.save, switches: sw, app: game }, {
    unlockAll: () => { shell.save.update((d) => (d.unlocked = LEVELS.length)); if (game.screen === "levels") game.openLevels(); },
    goto: (n: number) => game.startLevel(Math.max(1, Math.min(LEVELS.length, Math.floor(n))), true),
    level: (n: number) => game.startLevel(Math.max(1, Math.min(LEVELS.length, Math.floor(n))), true),
    win: () => game.forceWin(),
    lose: () => game.forceFall(),
    move: (d: Dir, cube?: 0 | 1) => game.input({ d, cube }),
    swap: () => game.swapCube(),
    solve: () => solve(game.level, game.state)?.map((m) => (m.cube === undefined ? m.d : `${m.d}${m.cube}`)).join(" ") ?? "no route",
    state: () => ({ screen: game.screen, level: game.levelNo, name: game.level.name, piece: game.state.p, bridges: game.state.bridges, moves: game.state.moves, best: game.level.best, won: game.won, coins: shell.save.coins, save: shell.save.data, play: shell.platform.state }),
    editor: () => void openEditor(),
    memory: () => ({ ...world.renderer.info.memory, calls: world.renderer.info.render.calls }),
  });
}

void main();
