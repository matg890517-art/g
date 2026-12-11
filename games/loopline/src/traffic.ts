import { levels, type Level, type Model, type Role, type VehicleSpec } from './levels.ts';
import { Vector3 } from 'three';
import { ContactDetector, queueAdvance, sampleCar } from './contact.ts';
import { bounce, stepWreck, type Wreck } from './wreck.ts';
import { QUEUE_SPACING, wrap } from './paths.ts';

export type { Model } from './levels.ts';
export const SPEED = 4.86;

export const BUFFER_LIMIT = 2;
const FIRST_GRACE = 0.15;
const CONTACT_STEP = .04;
const AUTOPLAY_CORNER_GAP = 1.75;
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
  wreckedAt: number | null;
  wreck: Wreck | null;
}

function makeCar(id: number, spec: VehicleSpec, phase: Phase, distance: number): Car {
  return { id, model: spec.model, role: spec.role ?? 'normal', phase, distance, travelled: 0, exitAfter: null, convertedAt: null, wreckedAt: null, wreck: null };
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
  entering: Car | null = null;
  state: 'playing' | 'failed' | 'complete' = 'playing';
  impacts: Impact[] = [];
  get crash() { return this.impacts[0]?.pair ?? null; }
  private contact = new ContactDetector();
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
    this.impacts.length = 0;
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

  // The local autoplay driver leaves extra room for the tightest corners.
  canMerge() {
    if (!this.ready) return false;
    const { course } = this.level;
    if (this.loop.some(car => {
      const at = wrap(car.distance + course.run, course.loop.length);
      return Math.min(at, course.loop.length - at) < AUTOPLAY_CORNER_GAP;
    })) return false;
    return this.approachClear();
  }

  private approachClear() {
    if (!this.ready) return false;
    const { course } = this.level;
    const horizon = course.run + 1.2;
    const samples = Math.ceil(horizon / CONTACT_STEP);
    for (let i = 0; i <= samples; i++) {
      if (this.contact.check(course, this.cars, this.queue, horizon * i / samples, this.queue[0])) return false;
    }
    return true;
  }

  request() {
    if (this.state !== 'playing' || !this.queue.length || this.grace > 0) return;
    const first = this.firstRequest;
    this.firstRequest = false;
    if (!this.ready || this.buffered > 0) {
      this.buffered = Math.min(BUFFER_LIMIT, this.buffered + 1);
      this.signal('buffered');
    } else if (first && !this.approachClear()) {
      this.grace = FIRST_GRACE;
    } else {
      this.launch();
    }
  }

  update(delta: number) {
    if (this.state === 'complete') return;
    const frame = Math.max(0, Math.min(delta, .05));
    if (this.state === 'failed' && !this.moving) {
      this.time += frame;
      return;
    }
    let remaining = frame * this.speed;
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
      this.buffered = 0;
      this.grace = 0;
      this.state = 'failed';
      remaining = Math.max(0, remaining - step);
    }

    if (this.state !== 'playing') return;
    if (!this.queue.length && !this.entering && !this.cars.some(car =>
      car.phase === 'exit' || (car.phase === 'loop' && car.exitAfter !== null))) {
      this.state = 'complete';
      return;
    }

    if (this.grace > 0) {
      this.grace = Math.max(0, this.grace - frame);
      if (this.grace <= 1e-9 || this.approachClear()) {
        this.grace = 0;
        this.launch();
      }
    } else if (this.buffered && this.ready) {
      this.buffered--;
      this.launch();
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

    const entrant = this.entering;
    this.advanceLoop(step);
    if (entrant && entrant.wreckedAt === null) {
      entrant.travelled += step;
      entrant.distance += step;
      if (entrant.distance >= 0) {
        entrant.phase = 'loop';
        this.loop.push(entrant);
        this.entering = null;
        if (allowSpecial && this.state === 'playing' && entrant.role !== 'normal' && exit) {
          // A queued special completes a full lap from the merge before taking the ramp.
          entrant.exitAfter = this.level.course.run + loop.length + exit.at;
          if (entrant.role === 'police') this.convertTarget(entrant);
        }
      }
    }

    if (this.state === 'playing') {
      this.queue.forEach((car, index) => {
        const advance = queueAdvance(car.distance, stop - index * QUEUE_SPACING, step);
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
    const queueTarget = this.level.course.stop - queueIndex * QUEUE_SPACING;
    const rate = car.phase !== 'queue' ? 1
      : this.state === 'playing' && car.distance < queueTarget - 1e-6 ? .85 : 0;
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

  private advanceLoop(step: number) {
    const { loop, exit } = this.level.course;
    for (const car of this.loop) {
      if (car.wreckedAt !== null) continue;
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
