// Play time (1.8): DareHop keeps no rounds or scores, only the time between gameplayStart and gameplayStop.
// The real platform and scenes; only Phaser's drawing and the SDK are fakes.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ default: { Scene: class {} } }));

let platform: (typeof import("../src/game/platform"))["platform"];
let sent: string[];
let on: Record<string, (d?: unknown) => void>;

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  sent = [];
  on = {};
  const log = (n: string) => vi.fn(() => { sent.push(n); });
  const sdk = {
    mode: "host", on: (n: string, f: (d?: unknown) => void) => { on[n] = f; },
    init: async () => ({ environment: "portal", capabilities: [], player: { status: "guest" }, settings: { muted: false } }),
    player: {},
    // the old round calls are here only to catch them
    game: { gameplayStart: log("start"), gameplayStop: log("stop"), start: log("game.start"), end: log("game.end"), sessionStart: log("sessionStart"), sessionEnd: log("sessionEnd"), loading: vi.fn() },
    analytics: { event: vi.fn() },
    storage: { get: async () => ({ value: null, revision: 0 }), set: async () => ({ revision: 1 }) },
  };
  vi.stubGlobal("window", { DareHop: sdk });
  ({ platform } = await import("../src/game/platform"));
  await platform.init();
});

/** A running stage and its HUD, joined to DareHop's events as in the game. */
async function stage() {
  const { HudScene } = await import("../src/game/scenes/HudScene");
  const { PlayScene } = await import("../src/game/scenes/PlayScene");
  const sim = { status: "play", runCoins: 3, kills: 2, level: 1, time: 30, revive: vi.fn(), giveUp: vi.fn() };
  const play = Object.assign(Object.create(PlayScene.prototype), {
    sim, paused: false, hostPaused: false, ended: null, lastStatus: "play", stageIndex: 0, bot: false, events: { emit: vi.fn() },
  });
  const hud = Object.assign(Object.create(HudScene.prototype), { play, popupKind: "none", popup: null });
  platform.onPause.push(() => hud.hostPause(true));
  platform.onResume.push(() => hud.hostPause(false));
  platform.gameplayStart(); // PlayScene.create: the fight starts at once
  return { play, sim };
}

describe("play time", () => {
  it("starts with the stage, stops at pauses and level-up cards, and goes on after them", async () => {
    const { play, sim } = await stage();
    platform.gameplayStart(); // no repeated start
    on.pause({ reason: "ad" });
    on.resume();
    play.setPaused(true); // the game's pause menu
    on.pause({ reason: "hidden" });
    on.resume(); // still in the pause menu: no start
    play.setPaused(false);
    sim.status = "cards"; // level up: pick a card
    play.handleStatus(0);
    sim.status = "play";
    play.handleStatus(0);
    expect(sent).toEqual(["start", "stop", "start", "stop", "start", "stop", "start"]);
  });

  it("stops when the hero is down and at the end of a stage", async () => {
    const { play, sim } = await stage();
    sim.status = "dead";
    play.handleStatus(0);
    sim.status = "play";
    play.handleStatus(0);
    sim.status = "lost";
    play.handleStatus(0);
    expect(play.ended).toMatchObject({ won: false });
    expect(sent).toEqual(["start", "stop", "start", "stop"]);
  });

  it("stops when the player leaves the stage for the menu", async () => {
    const { play } = await stage();
    play.leaveRun();
    on.pause();
    on.resume(); // the stage has ended: no start
    expect(sent).toEqual(["start", "stop"]);
  });

  it("never sends DareHop's old round or score calls", async () => {
    const { play, sim } = await stage();
    sim.status = "lost";
    play.handleStatus(0);
    expect(sent.filter((c) => c !== "start" && c !== "stop")).toEqual([]);
    expect("roundStart" in platform || "roundEnd" in platform).toBe(false);
  });
});
