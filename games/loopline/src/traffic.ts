import { exitColor } from './exit-colors.ts';
import { exitAfterLaps, levels, type Level, type Model, type Role, type Skins, type VehicleSpec } from './levels.ts';
import { Vector3 } from 'three';
import { bodyLength, ContactDetector, queueAdvance, queueTarget, sampleCar } from './contact.ts';
import { bounce, stepWreck, type Wreck } from './wreck.ts';
import { wrap } from './paths.ts';

export type { Model } from './levels.ts';
export const SPEED = 4.86;

const CONTACT_STEP = .04;
const AUTOPLAY_CORNER_GAP = 1.75;
export type Phase = 'queue' | 'entry' | 'loop' | 'exit' | 'removed';
export type Feedback = 'accepted' | 'converted';

export interface Car {
  readonly id: number;
  model: Model;
  role: Role;
  phase: Phase;
  distance: number;
  travelled: number;
  exitAfter: number | null;
  exitColor: number | null;
  convertedAt: number | null;
  wreckedAt: number | null;
  wreck: Wreck | null;
}

function initialModel(level: number, index: number): Model {
  return level === 1 || index % 2 === 0 ? 'sedan' : 'suv';
}

function makeCar(id: number, spec: VehicleSpec, phase: Phase, distance: number): Car {
  return { id, model: spec.model, role: spec.role ?? 'normal', phase, distance, travelled: 0, exitAfter: null, exitColor: null, convertedAt: null, wreckedAt: null, wreck: null };
}

export interface Impact {
  pair: [Car, Car];
  point: Vector3;
  time: number;
}

export class Traffic {
  cars: Car[] = [];
  queue: Car[] = [];
  loop: Car[] = [];
  entering: Car[] = [];
  state: 'playing' | 'failed' | 'complete' = 'playing';
  impacts: Impact[] = [];
  get crash() { return this.impacts[0]?.pair ?? null; }
  private contact = new ContactDetector();
  time = 0;
  feedback: { kind: Feedback; remaining: number } | null = null;

  level: Level;

  constructor(level: Level = levels[0]) {
    this.level = level;
    this.reset();
  }

  reset(level = this.level, skins: Skins = {}) {
    this.level = level;
    const { initial, queue, course, id } = level;
    const variant = (spec: VehicleSpec): VehicleSpec => {
      const model = skins[spec.role ?? 'normal'];
      return model ? { ...spec, model } : spec;
    };
    this.loop = initial.map((at, i) => makeCar(i, variant({ model: initialModel(id, i) }), 'loop', at * course.loop.length));
    this.queue = queue.map((spec, i) => makeCar(i + initial.length, variant(spec), 'queue', 0));
    this.queue.forEach((car, i) => {
      car.distance = queueTarget(course.stop, this.queue, i);
      if (course.exit && car.role === 'exit') car.exitColor = exitColor(id).hex;
    });
    this.cars = [...this.loop, ...this.queue];
    this.entering = [];
    this.state = 'playing';
    this.impacts.length = 0;
    this.feedback = null;
    this.time = 0;
  }

  applyNormalSkin(model?: Model) {
    const initial = this.level.initial.length;
    for (const car of this.cars) {
      if (car.role !== 'normal') continue;
      car.model = model ?? (car.id < initial
        ? initialModel(this.level.id, car.id)
        : this.level.queue[car.id - initial].model);
    }
  }

  get speed() { return SPEED * this.level.speed; }

  get ready() {
    // One active merge at a time. Ineligible presses are discarded, not buffered.
    return this.state === 'playing' && this.entering.length === 0 && this.queue.length > 0 && this.queue[0].distance >= 0;
  }

  // Autoplay deliberately leaves room at the merge. Player input never uses this check.
  canMerge() {
    if (!this.ready) return false;
    const { course } = this.level;
    const next = this.queue[0];
    // The legal replay driver waits for a clearance cycle before trying another release.
    if (this.cars.some(car => car.phase === 'exit' || (car.phase === 'loop' && car.exitAfter !== null))) return false;
    if (next.distance < course.stop - 1e-6) return false;
    const run = course.entry.length - next.distance;
    if (this.loop.some(car => {
      const at = wrap(car.distance + run, course.loop.length);
      const clearance = AUTOPLAY_CORNER_GAP + (bodyLength(car.role) + bodyLength(next.role) - 2.28) / 2;
      return Math.min(at, course.loop.length - at) < clearance;
    })) return false;
    const horizon = run + 1.2;
    const samples = Math.ceil(horizon / CONTACT_STEP);
    for (let i = 0; i <= samples; i++) {
      if (this.contact.check(course, this.cars, this.queue, horizon * i / samples, next)) return false;
    }
    return true;
  }

  request() {
    if (!this.ready) return;
    const car = this.queue.shift()!;
    car.phase = 'entry';
    car.distance -= this.level.course.entry.length;
    car.travelled = 0;
    this.entering.push(car);
    this.signal('accepted');
  }

  update(delta: number) {
    if (this.state === 'complete') return;
    const frame = Math.max(0, Math.min(delta, .05));
    if (this.state === 'failed' && !this.moving) {
      this.time += frame;
      return;
    }
    let remaining = frame * this.speed;
    if (this.state === 'playing' && !this.queue.length && this.entering.length) {
      // Resolve collisions through the last merge, then end at that finish point.
      const lastMerge = Math.max(...this.entering.map(car => -car.distance));
      remaining = Math.min(remaining, lastMerge);
    }
    this.reserveExits(remaining);
    // Bound the work when several cars are compressed into the same space.
    for (let contacts = 0; contacts < 24 && (this.state === 'playing' || this.moving); contacts++) {
      const hit = this.findContact(remaining);
      const pair = hit === null ? null : this.contact.pair;
      const point = pair ? this.contact.point.clone() : null;
      const step = hit ?? remaining;
      this.advance(step, !pair);
      if (!pair || !point) break;

      const a = this.makeWreck(pair[0]);
      const b = this.makeWreck(pair[1]);
      bounce(a, b, this.contact.normal, point, this.contact.depth);
      this.impacts.push({ pair, point, time: this.time });
      this.state = 'failed';
        remaining = Math.max(0, remaining - step);
    }

    if (this.state !== 'playing') return;
    if (!this.queue.length && !this.entering.length) {
      this.state = 'complete';
    }
  }

  get moving() {
    // Waiting cars remain queued when a round ends. Exiting cars may still clear the board.
    return this.cars.some(car => car.wreck
      ? car.wreck.velocity.lengthSq() > 0 || car.wreck.spin !== 0
      : car.phase !== 'queue' && car.phase !== 'removed');
  }

  private advance(step: number, allowSpecial: boolean) {
    const dt = step / this.speed;
    const { loop, stop, exit } = this.level.course;
    this.time += dt;
    for (const car of this.cars) {
      if (car.wreck) stepWreck(car.wreck, dt);
    }
    if (this.feedback) {
      this.feedback.remaining -= dt;
      if (this.feedback.remaining <= 0) this.feedback = null;
    }

    if (exit) {
      for (const car of this.cars) {
        if (car.phase !== 'exit' || car.wreckedAt !== null) continue;
        car.distance = Math.min(exit.path.length, car.distance + step);
        car.travelled += step;
        if (car.distance >= exit.path.length) car.phase = 'removed';
      }
    }

    this.advanceLoop(step);
    for (const entrant of this.entering) {
      if (entrant.wreckedAt !== null) continue;
      entrant.travelled += step;
      entrant.distance += step;
      if (entrant.distance >= 0) {
        entrant.phase = 'loop';
        this.loop.push(entrant);
        const laps = exitAfterLaps[entrant.role];
        if (laps !== undefined && allowSpecial && this.state === 'playing' && exit && this.canUseExit(entrant)) {
          entrant.exitAfter = entrant.travelled - entrant.distance + laps * loop.length + exit.at;
          if (entrant.role === 'police' || entrant.role === 'fire' || entrant.role === 'garbage') this.convertTargets(entrant);
        }
      }
    }

    this.entering = this.entering.filter(car => car.phase === 'entry');

    if (this.state === 'playing') {
      this.queue.forEach((car, index) => {
        const advance = queueAdvance(car.distance, queueTarget(stop, this.queue, index), step);
        car.distance += advance;
        car.travelled += advance;
      });
    }
  }

  private makeWreck(car: Car) {
    if (car.wreck) return car.wreck;
    const position = new Vector3();
    const forward = new Vector3();
    sampleCar(this.level.course, car, position, forward);
    const queueIndex = this.queue.indexOf(car);
    const target = queueTarget(this.level.course.stop, this.queue, queueIndex);
    const rate = car.phase !== 'queue' ? 1
      : this.state === 'playing' && car.distance < target - 1e-6 ? .85 : 0;
    const yaw = Math.atan2(forward.x, forward.z);
    const pitch = Math.asin(forward.y);
    const velocity = forward.multiplyScalar(this.speed * rate);
    velocity.y = 0;
    car.wreckedAt = this.time;
    car.wreck = { position, velocity, yaw, pitch, spin: 0 };
    return car.wreck;
  }

  private findContact(travel: number): number | null {
    const { course } = this.level;
    const collides = (at: number) => this.contact.check(course, this.cars, this.state === 'playing' ? this.queue : [], at, undefined, at / this.speed);
    if (collides(0)) return 0;
    const samples = Math.ceil(travel / CONTACT_STEP);
    for (let i = 1; i <= samples; i++) {
      let end = travel * i / samples;
      if (!collides(end)) continue;
      let start = travel * (i - 1) / samples;
      // Rewind to first contact instead of showing a full frame of overlap.
      for (let j = 0; j < 7; j++) {
        const mid = (start + end) / 2;
        if (collides(mid)) end = mid;
        else start = mid;
      }
      collides(end);
      return end;
    }
    return null;
  }

  private canUseExit(car: Car) {
    const autonomous = car.role !== 'exit' && exitAfterLaps[car.role] !== undefined;
    return autonomous || car.exitColor === exitColor(this.level.id).hex;
  }

  private advanceLoop(step: number) {
    const { loop, exit } = this.level.course;
    for (const car of this.loop) {
      if (car.wreckedAt !== null) continue;
      car.distance = wrap(car.distance + step, loop.length);
      car.travelled += step;
      if (exit && this.canUseExit(car) && car.exitAfter !== null && car.travelled >= car.exitAfter) {
        car.phase = 'exit';
        car.distance = car.travelled - car.exitAfter;
      }
    }
    if (exit) this.loop = this.loop.filter(car => car.phase === 'loop');
  }

  private reserveExits(travel: number) {
    const { loop, exit } = this.level.course;
    if (!exit) return;
    const approaching = this.loop.filter(car => car.wreck === null && car.exitAfter !== null &&
      car.exitAfter - car.travelled <= travel)
      .sort((a,b) => (a.exitAfter! - a.travelled) - (b.exitAfter! - b.travelled));
    for (const car of approaching) {
      const at = Math.max(0,car.exitAfter! - car.travelled);
      const blocked = this.cars.some(other => {
        if (other === car || other.wreck) return false;
        const gap = (bodyLength(car.role) + bodyLength(other.role)) / 2 + .10;
        if (other.phase === 'exit') return other.distance + at < gap;
        if (other.phase !== 'loop' || other.exitAfter === null) return false;
        const departure = other.exitAfter - other.travelled;
        return departure <= at && at - departure < gap;
      });
      if (blocked) car.exitAfter! += loop.length;
    }
  }

  private convertTargets(special: Car) {
    const { loop, exit } = this.level.course;
    if (!exit) return;
    const direction = special.role === 'garbage' ? -1 : 1;
    const distance = (car: Car) => wrap((car.distance - special.distance) * direction, loop.length);
    const targets = this.loop.filter(car => car.role === 'normal' && car.exitColor === null &&
      car.exitAfter === null && !car.wreck && distance(car) > 0);
    targets.sort((a,b) => distance(a) - distance(b) || a.id - b.id);
    for (const target of targets.slice(0, special.role === 'fire' ? 2 : 1)) {
      target.convertedAt = this.time;
      target.exitColor = exitColor(this.level.id).hex;
      target.exitAfter = target.travelled + wrap(exit.at - target.distance, loop.length);
      this.signal('converted');
    }
  }

  private signal(kind: Feedback) {
    this.feedback = { kind, remaining: 0.85 };
  }

}
