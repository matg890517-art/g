/*
 * Play time: gameplayStart at the first move, gameplayStop at every break, only on a change; DareHop's old
 * round calls (game.start / game.end, sessionStart / sessionEnd) are never used.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { playTimeOn, type PlayState } from "../src/playtime";

type Platform = typeof import("../src/platform")["platform"];

const base: PlayState = { screen: "game", roundOpen: true, moved: true, paused: false, modalOpen: false, canPlay: true };
const on = (p: Partial<PlayState>) => playTimeOn({ ...base, ...p });

describe("playTimeOn", () => {
  it("runs only while the player is in play", () => {
    expect(on({})).toBe(true);
    expect(on({ moved: false })).toBe(false); // board open, no move yet
    expect(on({ screen: "home" })).toBe(false); // menu
    expect(on({ paused: true })).toBe(false); // game's pause or DareHop's pause event
    expect(on({ modalOpen: true })).toBe(false); // popup
    expect(on({ canPlay: false })).toBe(false); // game over or the 2048 message
    expect(on({ roundOpen: false })).toBe(false); // game over, New game (before the break ad), Home
  });
});

describe("platform.gameplay", () => {
  let platform: Platform;
  const calls: string[] = [];
  beforeEach(async () => {
    vi.resetModules();
    calls.length = 0;
    ({ platform } = await import("../src/platform"));
    const log = (n: string) => () => { calls.push(n); };
    const dh = { game: { gameplayStart: log("start"), gameplayStop: log("stop"), start: log("game.start"), end: log("game.end"), sessionStart: log("sessionStart"), sessionEnd: log("sessionEnd") } };
    Object.assign(platform as unknown as Record<string, unknown>, { dh });
  });

  /** Plays the moments of a game through playTimeOn, as main.ts does. */
  function run(states: Partial<PlayState>[]) {
    for (const s of states) platform.gameplay(on(s));
  }

  it("starts at the first move, stops at pause, popups and game over, and starts again on resume", () => {
    run([
      { moved: false }, // board opens
      {}, // first move
      {}, // more moves: no repeated start
      { paused: true }, // DareHop pause
      {}, // resume
      { modalOpen: true }, // settings popup
      {}, // closed
      { canPlay: false, roundOpen: false }, // game over
      { roundOpen: true, moved: false }, // new game
      {}, // first move
      { screen: "home", roundOpen: false }, // Home
    ]);
    expect(calls).toEqual(["start", "stop", "start", "stop", "start", "stop", "start", "stop"]);
  });

  it("does not start when the game comes back from a pause before the first move", () => {
    run([{ moved: false }, { moved: false, paused: true }, { moved: false }]);
    expect(calls).toEqual([]);
  });

  it("has no round or score calls left", () => {
    expect("roundStart" in platform).toBe(false);
    expect("roundEnd" in platform).toBe(false);
    run([{}, { paused: true }]);
    expect(calls.some((c) => !["start", "stop"].includes(c))).toBe(false);
  });
});
