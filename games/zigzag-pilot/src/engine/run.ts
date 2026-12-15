/**
 * One run in Classic, Practice or Endless: wait for the first press, fixed-step flying,
 * crash / finish, and Practice checkpoints and attempts (C5). No Phaser here.
 */
import { HIT_R, METRES_PER_UNIT, PRACTICE_ATTEMPTS, SUBSTEP, warpDelay } from './constants';
import { type CrashCause, type Ship, newShip, progressPct, stepShip } from './ship';
import { type Ring, Tile, type World, hitHazard } from './world';

export type Mode = 'classic' | 'practice' | 'endless';

export type RunEvent =
  | { type: 'start' }                        // first press of the run (round starts)
  | { type: 'fly' }                          // flying again after a wait (resume, respawn)
  | { type: 'crash'; cause: CrashCause; practiceOver: boolean }
  | { type: 'finish' }
  | { type: 'ring'; ring: Ring }              // 1.0.7: flew through a ring (any kind)
  | { type: 'warpOut'; ring: Ring }           // 1.0.9: the warp pause is over, the ship is at the exit
  | { type: 'effectEnd'; kind: 'reverse' | 'boost' | 'steep' };  // 1.1: a timed ring effect ran out

/** Where a run can come back to, with the ring state it had there. */
export interface Spot { x: number; y: number; rev?: boolean; spd?: number; steep?: boolean; used?: number[]; revEnd?: number; boostEnd?: number; steepEnd?: number }
const snap = (s: Ship, x = s.x, y = s.y): Spot =>
  ({ x, y, rev: s.rev, spd: s.spd, steep: s.steep, used: [...s.used], revEnd: s.revEnd, boostEnd: s.boostEnd, steepEnd: s.steepEnd });

export class Run {
  ship: Ship;
  /** Waiting for a press before moving (start, after Retry, respawn, Resume — C9). */
  waiting = true;
  /** The first press has happened (the DareHop round is open). */
  started = false;
  attempts = PRACTICE_ATTEMPTS;
  checkpoint: Spot | null = null;
  /** 1.0.9 Classic checkpoint ring: one free continue from there (null after it is used). */
  ringCp: Spot | null = null;
  cpUsed = false;
  /** 1.0.9 warp: seconds of pause left, the exit ring, and the x a revive may not go behind. */
  warpT = 0;
  private warpTo: Ring | null = null;
  minX = -Infinity;
  /** 1.0.6: revives used in this run (each costs more, rules.reviveCost). */
  revives = 0;
  /** 1.3: revives from a watched ad, counted apart so an ad never raises the Coin price. */
  adRevives = 0;
  /** 1.3: seconds really flown in this run, all its lives together (a break ad never follows a very short run). */
  flown = 0;
  /**
   * 1.0.7 (owner): the game launches itself after a 3-2-1 countdown, so presses do not start it;
   * the scene calls launch(). Off by default (the doc's press-to-start rules and tests).
   */
  autoLaunch = false;
  private acc = 0;
  /** Local test autoplay only: input decided per physics step from the ship's x. */
  heldAt: ((x: number) => boolean) | null = null;

  constructor(public readonly mode: Mode, public readonly world: World, public readonly level = 0) {
    this.ship = newShip(world.startX, world.startY);
  }

  get over() { return !!this.ship.crashed || this.ship.finished; }
  /** Classic / Practice progress in whole %. */
  progress() { return progressPct(this.ship.x, this.world.startX, this.world.finishX); }
  /** Endless distance in whole metres (C6). */
  distance() { return Math.max(0, Math.floor((this.ship.x - this.world.startX) * METRES_PER_UNIT + 1e-9)); }

  /**
   * One frame. `held` is the play input now; `pressed` is true if a new press began this frame.
   * Returns what happened.
   */
  update(dt: number, held: boolean, pressed: boolean): RunEvent[] {
    const ev: RunEvent[] = [];
    if (this.over) return ev;
    if (this.warpT > 0) {
      this.warpT -= Math.min(dt, 0.1);
      if (this.warpT > 0) return ev;
      this.warpT = 0;
      this.acc = 0;
      ev.push({ type: 'warpOut', ring: this.warpTo! });
      return ev;
    }
    if (this.waiting) {
      if (!pressed || this.autoLaunch) return ev;
      this.waiting = false;
      this.acc = 0;
      ev.push(this.started ? { type: 'fly' } : { type: 'start' });
      this.started = true;
      held = true; // the starting press counts as holding
    }
    this.flown += Math.min(dt, 0.1);
    this.acc += Math.min(dt, 0.1) * this.ship.spd; // 1.0.7 boost ring
    while (this.acc >= SUBSTEP - 1e-9) {
      this.acc -= SUBSTEP;
      stepShip(this.world, this.ship, this.heldAt ? this.heldAt(this.ship.x) : held);
      if (this.ship.ended) { ev.push({ type: 'effectEnd', kind: this.ship.ended }); this.ship.ended = null; }
      const g = this.ship.ringHit;
      if (g) {
        ev.push({ type: 'ring', ring: g });
        this.ship.ringHit = null;
        if (g.kind === 'checkpoint') {
          const at = snap(this.ship, g.x, g.y);
          if (this.mode === 'classic' && !this.cpUsed) this.ringCp = at;
          if (this.mode === 'practice') this.checkpoint = at;
        }
        if (g.kind === 'warpIn' && g.to) {
          this.warpTo = g.to;
          this.warpT = warpDelay(g.to.x - g.x);
          this.minX = g.to.x;
          this.acc = 0;
          break;
        }
      }
      if (this.ship.crashed) {
        let practiceOver = false;
        if (this.mode === 'practice') { this.attempts -= 1; practiceOver = this.attempts <= 0; }
        ev.push({ type: 'crash', cause: this.ship.crashed, practiceOver });
        break;
      }
      if (this.ship.finished) { ev.push({ type: 'finish' }); break; }
    }
    return ev;
  }

  /** 1.0.7: ends the wait (the countdown reached GO). Returns the start / fly event. */
  launch(): RunEvent[] {
    if (!this.waiting || this.over) return [];
    this.waiting = false;
    this.acc = 0;
    const e: RunEvent = this.started ? { type: 'fly' } : { type: 'start' };
    this.started = true;
    return [e];
  }

  /** Freezes the run until the next press (Pause → Resume, C9). */
  holdForPress() { if (!this.over) { this.waiting = true; this.acc = 0; } }

  /** Practice: places the checkpoint at the ship. Refused near a hazard or after a crash. */
  placeCheckpoint(): boolean {
    if (this.mode !== 'practice' || this.over) return false;
    if (hitHazard(this.world, this.ship.x, this.ship.y, HIT_R + 0.2)) return false;
    // 1.0.7: the ring state goes with it (controls and speed as they were here).
    this.checkpoint = snap(this.ship);
    return true;
  }

  /** Practice: back to the checkpoint (or the start) without a crash; costs no attempt. */
  returnToCheckpoint(): boolean {
    if (this.mode !== 'practice' || this.over) return false;
    this.placeShip();
    return true;
  }

  /** Practice: after a crash with attempts left, the ship comes back at the checkpoint or start. */
  respawn(): boolean {
    if (this.mode !== 'practice' || !this.ship.crashed || this.attempts <= 0) return false;
    this.placeShip();
    return true;
  }

  /**
   * 1.0.6: after a crash in Classic or Endless (paid for by the caller, or 1.3 by a watched ad), the ship comes back at a
   * safe point a little behind the crash and waits for a press.
   */
  revive(byAd = false): boolean {
    if (this.mode === 'practice' || !this.ship.crashed) return false;
    let p = revivePoint(this.world, this.ship.x, this.ship.y, this.minX);
    // 1.0.9: nothing safe between the warp exit and the crash: come back at the exit ring itself.
    if (this.warpTo && p.x < this.minX) p = { x: this.warpTo.x, y: this.warpTo.y };
    // 1.0.7: rings already flown through stay used and their effect stays (reversed controls, speed).
    this.put(snap(this.ship, p.x, p.y));
    if (byAd) this.adRevives += 1; else this.revives += 1;
    return true;
  }

  /** 1.0.9: a free continue is waiting (Classic, the checkpoint ring was passed, not used yet). */
  get canCheckpoint() { return this.mode === 'classic' && !!this.ringCp && !this.cpUsed && !!this.ship.crashed; }

  /** 1.0.9: after a crash, back at the checkpoint ring, free, once per run. */
  continueFromCheckpoint(): boolean {
    if (!this.canCheckpoint) return false;
    const c = this.ringCp!;
    const safe = spotIsSafe(this.world, c.x, c.y) ? c : { ...c, ...revivePoint(this.world, c.x + 2, c.y, this.minX) };
    this.put(safe);
    this.cpUsed = true;
    this.ringCp = null;
    return true;
  }

  private put(c: Spot) {
    this.ship = newShip(c.x, c.y);
    if (c.used) {
      Object.assign(this.ship, { rev: !!c.rev, spd: c.spd ?? 1, steep: !!c.steep, used: [...c.used], revEnd: c.revEnd ?? 0, boostEnd: c.boostEnd ?? 0, steepEnd: c.steepEnd ?? 0 });
    }
    this.warpT = 0;
    this.waiting = true;
    this.acc = 0;
  }

  private placeShip() {
    this.put(this.checkpoint ?? { x: this.world.startX, y: this.world.startY });
  }
}

/**
 * A safe place to come back after a crash at (x, y): 1.5-6 units behind it, inside an open run of
 * cells at least 2 tall (nearest to y first), clear of hazards, and tested in the real physics: one
 * unit of flight going up and going down must both stay clear. Else the start.
 */
export function revivePoint(w: World, x: number, y: number, minX = -Infinity): { x: number; y: number } {
  const clear = (px: number, py: number) => spotIsSafe(w, px, py);
  for (const back of [2, 2.5, 1.5, 3, 3.5, 4, 5, 6]) {
    const cx = Math.floor(x - back) + 0.5;
    if (cx <= w.startX) break;
    if (cx < minX) continue; // 1.0.9: never inside the stretch a warp skipped
    const i = Math.floor(cx);
    const cands: { cy: number; d: number }[] = [];
    for (let j = 0; j < w.height; j++) {
      if (w.tile(i, j) !== Tile.Empty || (j > 0 && w.tile(i, j - 1) === Tile.Empty)) continue;
      let k = j; while (k + 1 < w.height && w.tile(i, k + 1) === Tile.Empty) k++;
      if (k - j + 1 < 2) continue;
      // Heights inside the run: its middle, then a natural flying height above its floor.
      for (const cy of new Set([(j + k + 1) / 2, Math.min((j + k + 1) / 2, j + 1.5), j + 1])) cands.push({ cy, d: Math.abs(cy - y) });
    }
    cands.sort((a, b) => a.d - b.d);
    for (const c of cands) if (clear(cx, c.cy)) return { x: cx, y: c.cy };
  }
  return { x: w.startX, y: w.startY };
}

/** Clear of hazards, and one unit of flight going up and going down both stay clear. */
export function spotIsSafe(w: World, px: number, py: number): boolean {
  if (hitHazard(w, px, py, HIT_R + 0.7) || hitHazard(w, px + 1, py, HIT_R + 0.7)) return false;
  for (const up of [true, false]) {
    const s = newShip(px, py);
    for (let i = 0; i < 48 && !s.crashed; i++) stepShip(w, s, up);
    if (s.crashed) return false;
  }
  return true;
}
