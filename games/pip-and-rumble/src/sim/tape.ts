// Input tape: turns recorded solve events into per-frame inputs, and records live input back into events.
// Events with frame F are applied just before the step that moves the world from frame F to F+1.

import type { CharInput, LevelDef, SolveEvent, Who, Key, Status } from "./types";
import { World } from "./world";

export const emptyInput = (): CharInput => ({ L: false, R: false, J: false, K: false });

export class Player {
  private i = 0;
  readonly inputs: [CharInput, CharInput] = [emptyInput(), emptyInput()];
  constructor(private events: SolveEvent[]) {}
  /** Inputs for the step that starts at `frame`. */
  at(frame: number): [CharInput, CharInput] {
    while (this.i < this.events.length && this.events[this.i][0] <= frame) {
      const [, who, key, down] = this.events[this.i++];
      this.inputs[who][key] = down === 1;
    }
    return this.inputs;
  }
  get done() { return this.i >= this.events.length; }
  get lastFrame() { return this.events.length ? this.events[this.events.length - 1][0] : 0; }
}

export class Recorder {
  events: SolveEvent[] = [];
  private prev: [CharInput, CharInput] = [emptyInput(), emptyInput()];
  /** Call once per step, before world.step, with the inputs about to be used. */
  record(frame: number, inp: [CharInput, CharInput]) {
    for (const who of [0, 1] as Who[]) {
      for (const k of ["L", "R", "J", "K"] as Key[]) {
        if (inp[who][k] !== this.prev[who][k]) {
          this.events.push([frame, who, k, inp[who][k] ? 1 : 0]);
          this.prev[who][k] = inp[who][k];
        }
      }
    }
  }
}

export interface ReplayResult { status: Status; frame: number; stars: number; caughtBy?: number }

/** Plays a solve to the end (headless). `stepsPerTick` imitates ?speed=N: the same steps in bigger batches. */
export function replay(level: LevelDef, events: SolveEvent[], maxFrames = 60 * 240, stepsPerTick = 1): ReplayResult {
  const w = new World(level);
  const p = new Player(events);
  let guard = 0;
  while (w.s.status === "play" && w.s.frame < maxFrames) {
    for (let k = 0; k < stepsPerTick && w.s.status === "play"; k++) w.step(p.at(w.s.frame));
    if (++guard > maxFrames * 2) break;
  }
  return { status: w.s.status, frame: w.s.frame, stars: w.starCount(), caughtBy: w.s.caught?.guard };
}
