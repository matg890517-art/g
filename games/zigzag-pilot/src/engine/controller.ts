/**
 * Pause handling around a Run: the Pause popup, Resume (waits for the next press, C9), and
 * DareHop's platform pause (freezes the run and opens Pause, or holds the wait-to-start).
 */
import type { PlayInput } from './input';
import type { Run, RunEvent } from './run';

export class RunController {
  paused = false;
  platformHold = false;

  constructor(public run: Run, public input: PlayInput) {}

  /** Advances one frame unless paused. */
  frame(dt: number): RunEvent[] {
    if (this.paused || this.platformHold) { this.input.takePressed(); return []; }
    return this.run.update(dt, this.input.held, this.input.takePressed());
  }

  /** Live flying right now (for gameplayStart / gameplayStop). */
  get flying() { return this.run.started && !this.run.waiting && !this.run.over && !this.paused && !this.platformHold; }

  /** Opens Pause. Returns false when there is nothing to pause (run over). */
  openPause(): boolean {
    if (this.run.over) return false;
    this.paused = true;
    this.input.reset();
    this.input.blocked = true;
    return true;
  }

  /** Resume: the popup closes and the ship waits for the next press (C9). */
  resume() {
    this.paused = false;
    this.input.blocked = false;
    this.input.reset();
    this.run.holdForPress();
  }

  /** DareHop pause event. Returns true if the Pause popup should open. */
  platformPause(): boolean {
    this.platformHold = true;
    this.input.reset();
    if (this.run.started && !this.run.waiting && !this.run.over && !this.paused) return this.openPause();
    return false;
  }

  /** DareHop resume event. An open Pause popup stays open until the player taps Resume. */
  platformResume() { this.platformHold = false; this.input.reset(); }
}
