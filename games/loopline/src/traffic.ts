import { levels, type Level, type Model, type Role, type VehicleSpec } from './levels.ts';
import { CAR_LENGTH, QUEUE_SPACING, wrap } from './paths.ts';

export type { Model } from './levels.ts';
export const SPEED = 4.05;
export const CONTACT = CAR_LENGTH + 0.10;
export const BUFFER_LIMIT = 2;
const FIRST_GRACE = 0.15;
export type Phase = 'queue' | 'entry' | 'loop' | 'exit' | 'removed';
export type Feedback = 'accepted' | 'buffered' | 'converted';

export interface Car {
  readonly id: number;
  readonly model: Model;
  role: Role;
  phase: Phase;
  distance: number;
  travelled: number;
  exitAfter: number | null;
  convertedAt: number | null;
}

function makeCar(id: number, spec: VehicleSpec, phase: Phase, distance: number): Car {
  return { id, model: spec.model, role: spec.role ?? 'normal', phase, distance, travelled: 0, exitAfter: null, convertedAt: null };
}

export class Traffic {
  cars: Car[] = [];
  queue: Car[] = [];
  loop: Car[] = [];
  entering: Car | null = null;
  state: 'playing' | 'failed' | 'complete' = 'playing';
  crash: [Car, Car] | null = null;
  buffered = 0;
  time = 0;
  private firstRequest = true;
  private grace = 0;
  feedback: { kind: Feedback; remaining: number } | null = null;

  level: Level;

  constructor(level: Level = levels[0]) {
    this.level = level;
    this.reset();
  }

  reset(level = this.level) {
    this.level = level;
    const { initial, queue, course, id } = level;
    const models = (id === 1 ? ['sedan', 'taxi'] : ['sedan', 'suv', 'taxi']) as Model[];
    this.loop = initial.map((at, i) => makeCar(i, { model: models[i % models.length] }, 'loop', at * course.loop.length));
    this.queue = queue.map((spec, i) => makeCar(i + initial.length, spec, 'queue', course.stop - i * QUEUE_SPACING));
    this.cars = [...this.loop, ...this.queue];
    this.entering = null;
    this.state = 'playing';
    this.crash = null;
    this.firstRequest = true;
    this.grace = 0;
    this.buffered = 0;
    this.feedback = null;
    this.time = 0;
  }

  get speed() { return SPEED * this.level.speed; }

  get ready() {
    return this.state === 'playing' && !this.entering && this.queue.length > 0
      && this.queue[0].distance >= this.level.course.stop - 1e-6;
  }

  // Prediction is used only for the first-tap assist and the local test driver.
  canMerge() {
    if (!this.ready) return false;
    const { run, loop } = this.level.course;
    return this.loop.every(car => {
      const projected = wrap(car.distance + run, loop.length);
      return Math.min(projected, loop.length - projected) >= CONTACT;
    });
  }

  request() {
    if (this.state !== 'playing' || !this.queue.length || this.grace > 0) return;
    const first = this.firstRequest;
    this.firstRequest = false;
    if (!this.ready || this.buffered > 0) {
      this.buffered = Math.min(BUFFER_LIMIT, this.buffered + 1);
      this.signal('buffered');
    } else if (first && !this.canMerge()) {
      this.grace = FIRST_GRACE;
    } else {
      this.launch();
    }
  }

  update(delta: number) {
    if (this.state !== 'playing') return;
    const dt = Math.max(0, Math.min(delta, 0.05));
    const step = this.speed * dt;
    const { loop, stop, exit } = this.level.course;
    this.time += dt;
    if (this.feedback) {
      this.feedback.remaining -= dt;
      if (this.feedback.remaining <= 0) this.feedback = null;
    }

    if (exit) {
      for (const car of this.cars) {
        if (car.phase !== 'exit') continue;
        car.distance = Math.min(exit.path.length, car.distance + step);
        car.travelled += step;
        if (car.distance >= exit.path.length) car.phase = 'removed';
      }
    }

    const entrant = this.entering;
    const timeToMerge = entrant ? -entrant.distance : Infinity;
    if (entrant && step >= timeToMerge) {
      const blocker = this.loop.find(car => {
        const at = wrap(car.distance + timeToMerge, loop.length);
        const remaining = (car.exitAfter ?? Infinity) - car.travelled;
        return remaining >= timeToMerge && Math.min(at, loop.length - at) < CONTACT;
      });
      if (blocker) {
        this.advanceLoop(timeToMerge);
        entrant.distance = 0;
        entrant.travelled += timeToMerge;
        this.crash = [entrant, blocker];
        this.state = 'failed';
        return;
      }
    }

    this.advanceLoop(step);
    if (entrant) {
      entrant.travelled += step;
      entrant.distance += step;
      if (entrant.distance >= 0) {
        entrant.phase = 'loop';
        this.loop.push(entrant);
        this.entering = null;
        if (entrant.role !== 'normal' && exit) {
          // A queued special completes a full lap from the merge before taking the ramp.
          entrant.exitAfter = this.level.course.run + loop.length + exit.at;
          if (entrant.role === 'police') this.convertTarget(entrant);
        }
      }
    }

    this.queue.forEach((car, index) => {
      const advance = Math.min(Math.max(0, stop - index * QUEUE_SPACING - car.distance), step * 0.85);
      car.distance += advance;
      car.travelled += advance;
    });

    if (!this.queue.length && !this.entering && !this.cars.some(car =>
      car.phase === 'exit' || (car.phase === 'loop' && car.exitAfter !== null))) {
      this.state = 'complete';
      return;
    }

    if (this.grace > 0) {
      this.grace = Math.max(0, this.grace - dt);
      if (this.grace <= 1e-9 || this.canMerge()) {
        this.grace = 0;
        this.launch();
      }
    } else if (this.buffered && this.ready) {
      this.buffered--;
      this.launch();
    }
  }

  private advanceLoop(step: number) {
    const { loop, exit } = this.level.course;
    for (const car of this.loop) {
      car.distance = wrap(car.distance + step, loop.length);
      car.travelled += step;
      if (exit && car.exitAfter !== null && car.travelled >= car.exitAfter) {
        car.phase = 'exit';
        car.distance = car.travelled - car.exitAfter;
      }
    }
    if (exit) this.loop = this.loop.filter(car => car.phase === 'loop');
  }

  private convertTarget(police: Car) {
    const { loop, exit } = this.level.course;
    if (!exit) return;
    // On a closed circuit the forward half is ahead and the rear half is behind.
    let best = loop.length / 2;
    let target: Car | undefined;
    for (const car of this.loop) {
      const separation = wrap(car.distance - police.distance, loop.length);
      if (car.role === 'normal' && separation > 0 && separation < best) {
        best = separation;
        target = car;
      }
    }
    if (!target) return;
    target.role = 'exit';
    target.convertedAt = this.time;
    target.exitAfter = target.travelled + wrap(exit.at - target.distance, loop.length);
    this.signal('converted');
  }

  private signal(kind: Feedback) {
    this.feedback = { kind, remaining: 0.85 };
  }

  private launch() {
    const car = this.queue.shift()!;
    car.phase = 'entry';
    car.distance = -this.level.course.run;
    car.travelled = 0;
    this.entering = car;
    this.signal('accepted');
  }
}
