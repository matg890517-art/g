/** Pause, then Restart (or Levels and a level): the next try must run. Phaser's real clock; only the drawing is missing. */
import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ default: { Scene: class {}, GameObjects: { Container: class {}, Image: class {} } } }));

import { PlayScene } from "../src/game/play";

const require = createRequire(import.meta.url);
const clockFile = require.resolve("../node_modules/phaser/src/time/Clock.js");
const Clock = require(clockFile);
const EventEmitter = createRequire(clockFile)("eventemitter3"); // the one Phaser uses

describe("a new try after Restart from the pause popup", () => {
  it("the timer that unlocks the next shot runs", () => {
    const events = new EventEmitter();
    const sys = { events, game: { loop: { time: 0 } } };
    const clock = new Clock({ sys, systems: sys });
    events.emit("boot");
    events.emit("start");
    const scene: any = Object.create(PlayScene.prototype);
    scene.time = clock;

    clock.paused = true; // what openPause does
    events.emit("shutdown"); // Restart
    events.emit("start");
    scene.init({ level: 1 });

    let unlocked = false;
    clock.delayedCall(160, () => (unlocked = true)); // what afterResolve does when the shot has landed
    for (let t = 0; t < 400; t += 16) { events.emit("preupdate", t, 16); events.emit("update", t, 16); }
    expect(unlocked).toBe(true);
  });
});
