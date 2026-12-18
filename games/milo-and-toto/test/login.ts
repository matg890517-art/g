// The login and the save before it, and DareHop's pause and mute, through a fake DareHop that fires the events.
import { readFileSync } from "node:fs";
import { platform } from "../src/shell/platform";
import { Progress } from "../src/shell/progress";
import { hold, setMuted, setPortalMuted, sfx, soundState, unlock } from "../src/game/sound";

type Check = (name: string, ok: boolean, info?: string) => void;
const later = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const err = (code: string, details?: object) => Object.assign(new Error(code), { code, details });

/** An audio context whose `state` changes a moment after suspend() and resume(), in order, as in browsers. */
class SlowContext {
  state = "running"; currentTime = 0; sampleRate = 8; destination = {}; sounds = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private to(s: string) { return (this.queue = this.queue.then(() => later(2)).then(() => { this.state = s; })); }
  suspend() { return this.to("suspended"); }
  resume() { return this.to("running"); }
  private node() { const p = { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }; return { gain: p, frequency: p, connect: (n: unknown) => n, start() {}, stop() {} }; }
  createGain() { return this.node(); }
  createOscillator() { this.sounds++; return this.node(); }
}

export async function loginTests(check: Check) {
  const g = globalThis as unknown as Record<string, unknown>;
  interface Opts { status?: string; value?: unknown; login?: () => Promise<unknown>; muted?: boolean; duringInit?: (emit: (n: string, d: unknown) => void) => void }
  const connect = async (o: Opts = {}) => {
    const on: Record<string, (d: unknown) => void> = {};
    const f = {
      value: (o.value ?? null) as { best: Record<string, number> } | null, revision: o.value ? 1 : 0, calls: [] as string[],
      before: null as null | (() => void), next: [] as string[],
      emit: (n: string, d: unknown = {}) => on[n]?.(d),
    };
    g.window = { DareHop: {
      mode: "host",
      on: (n: string, h: (d: unknown) => void) => { on[n] = h; },
      init: async () => { o.duringInit?.(f.emit); return { environment: "portal", player: { status: o.status ?? "guest" }, capabilities: [], settings: { muted: !!o.muted } }; },
      player: o.login ? { login: () => { f.calls.push("login"); return o.login!(); } } : {},
      game: {
        gameplayStart: () => f.calls.push("play"), gameplayStop: () => f.calls.push("stop"),
        // Gone from DareHop (no rounds or scores): here only to catch a call.
        start: () => f.calls.push("game.start"), end: () => f.calls.push("game.end"),
      },
      sessionStart: () => f.calls.push("sessionStart"), sessionEnd: () => f.calls.push("sessionEnd"),
      storage: {
        get: async () => ({ value: structuredClone(f.value), revision: f.revision }),
        set: async (_k: string, v: typeof f.value, w: { expectedRevision: number }) => {
          f.before?.(); f.before = null;
          const how = f.next.shift();
          if (how === "offline") throw err("network_error");
          if (w.expectedRevision !== f.revision) throw err("save_conflict");
          f.value = structuredClone(v); f.revision++; f.calls.push("set");
          if (how === "lost") throw err("network_error");
          return { revision: f.revision };
        },
      },
    } };
    if (platform.paused) throw new Error("the test before left the game paused");
    await platform.init();
    const progress = new Progress();
    await progress.load();
    return { f, progress };
  };
  const saved = { schema: 1, best: { 1: 2 } };

  {
    const { f, progress } = await connect();
    await progress.flush();
    check("opening and closing the game writes no save", f.calls.length === 0);
  }
  {
    const login = async () => ({});
    const offered = [];
    for (const o of [{ login }, {}, { login, status: "signed_in" }]) { await connect(o); offered.push(platform.canLogin); }
    check("login is offered to guests only, and only when DareHop can do it", offered.join() === "true,false,false");
  }
  {
    const { f, progress } = await connect({ value: saved, login: () => new Promise(() => {}) });
    void progress.win("2", 3);
    void progress.login(); await later();
    check("login: the stars are saved first", f.calls.join() === "set,login" && f.value!.best[2] === 3);
    void progress.win("3", 1); await progress.flush(); await later();
    check("and this page saves nothing after it", f.calls.join() === "set,login" && progress.loginOpen);
  }
  for (const [code, result] of [["cancelled", "cancelled"], ["server_error", "error"]]) {
    let act = () => {};
    const { f, progress } = await connect({ value: saved, login: async () => { act(); await later(); throw err(code); } });
    act = () => void progress.win("2", 3);
    const r = await progress.login(); await later();
    check(`login ${code}: what waited is saved, and the game goes on`, r === result && !progress.loginOpen && f.calls.join() === "login,set" && f.value!.best[2] === 3);
  }
  {
    const { f, progress } = await connect({ value: saved, login: async () => ({}) });
    f.next = ["offline", "offline"];
    await progress.win("2", 3);
    const r = await progress.login();
    check("no login when the stars can't be saved", r === "not_saved" && f.calls.length === 0);
    check("and they are saved with the next try", (await progress.flush()) && f.value!.best[2] === 3);
  }
  {
    const { f, progress } = await connect({ value: saved });
    f.before = () => { f.value = { best: { 1: 3, 4: 1 } }; f.revision++; };
    await progress.win("2", 2);
    check("another tab saved first: the best of both is stored and shown", JSON.stringify(f.value!.best) === JSON.stringify({ 1: 3, 2: 2, 4: 1 }) && progress.best[4] === 1);
    f.next = ["lost"];
    await progress.win("5", 1);
    check("a lost answer: the next save still works", (await progress.flush()) && (await progress.win("6", 2)) && f.value!.best[5] === 1 && f.value!.best[6] === 2);
  }
  {
    const { f } = await connect();
    platform.gameplayStop(); f.calls.length = 0;
    platform.gameplayStart(); platform.gameplayStart();            // the first key of a level, then more keys
    platform.gameplayStop(); platform.gameplayStart();             // the game's own pause, then Resume
    f.emit("pause", { reason: "hidden" }); platform.gameplayStart(); // DareHop's pause stops it; no start meanwhile
    f.emit("resume"); platform.gameplayStart();                    // play goes on after DareHop's resume
    platform.gameplayStop();                                       // level complete
    check("play time: start, pause, resume, DareHop's pause and resume, level end; sent only on a change", f.calls.join() === "play,stop,play,stop,play,stop", f.calls.join());
    const src = ["../src/main.ts", "../src/shell/platform.ts"].map((p) => readFileSync(new URL(p, import.meta.url), "utf8")).join("\n");
    check("no rounds or scores: game.start, game.end, sessionStart and sessionEnd are never called",
      !f.calls.some((c) => c.startsWith("game.") || c.startsWith("session")) && !/game\.(start|end)\(|session(Start|End)|round(Start|End)/.test(src));
  }

  // ---------- pause and mute, wired as in main.ts ----------
  let ctx!: SlowContext;
  g.AudioContext = class extends SlowContext { constructor() { super(); ctx = this; } };
  let pauses = 0, resumes = 0;
  platform.onPause(() => { pauses++; hold(true); });
  platform.onResume(() => { resumes++; hold(false); });
  platform.onMute(setPortalMuted);
  {
    const { f } = await connect({ muted: true });
    setPortalMuted(platform.muted); unlock();
    check("muted from the start: silent before the first sound", soundState().level === 0);
    f.emit("settings", { muted: false }); sfx.jump();
    const loud = soundState().level === 1 && ctx.sounds === 1;
    for (const muted of [true, false, true]) f.emit("settings", { muted });
    check("mute is silent at once, also for sounds already playing", loud && soundState().level === 0);
    f.emit("pause"); f.emit("resume"); sfx.jump();
    check("and stays after a pause", soundState().level === 0 && ctx.sounds === 1);
    setMuted(true); f.emit("settings", { muted: false });
    check("DareHop's unmute respects the game's own sound button", soundState().level === 0);
    setMuted(false);
  }
  {
    const { f } = await connect();
    pauses = resumes = 0;
    f.emit("resume"); f.emit("pause", { reason: "ad" }); f.emit("pause", { reason: "hidden" });
    unlock(); const before = ctx.sounds; sfx.jump();   // a key during the pause
    await later(200);
    check("pause stops all sound; a second pause or a stray resume does nothing", ctx.state === "suspended" && ctx.sounds === before && pauses === 1 && resumes === 0);
    for (const e of ["resume", "pause", "resume"]) f.emit(e);
    await later(200);
    check("quick resume, pause, resume: the last one counts", ctx.state === "running" && !platform.paused);
  }
  {
    pauses = 0;
    const { f } = await connect({ duringInit: (emit) => { emit("pause", {}); emit("settings", { muted: true }); } });
    check("a pause and a mute while the game loads hold", pauses === 1 && platform.paused && platform.muted && soundState().level === 0);
    check("no gameplay while DareHop pauses", (platform.gameplayStart(), !f.calls.includes("play")));
    f.emit("resume");
  }
}
