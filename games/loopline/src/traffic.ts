import { CAR_LENGTH, LOOP_LENGTH, MERGE_RUN, QUEUE_SPACING, STOP_LINE, gap, wrap } from './paths.ts';

export const SPEED = 4.05;
export const CONTACT = CAR_LENGTH + 0.10;
export const SAFE_GAP = CAR_LENGTH + 0.69;
export const BUFFER_LIMIT = 2;
export const QUEUE_MODELS = ['taxi', 'sedan', 'suv', 'police', 'taxi', 'suv', 'sedan'] as const;
export type Model = typeof QUEUE_MODELS[number];
export type Phase = 'queue' | 'entry' | 'loop';
export type Feedback = 'accepted' | 'wait' | 'buffered';

export interface Car {
  readonly id: number;
  readonly model: Model;
  phase: Phase;
  distance: number;
  travelled: number;
}

function makeCar(id: number, model: Model, phase: Phase, distance: number): Car {
  return { id, model, phase, distance, travelled: 0 };
}

export class Traffic {
  cars: Car[] = [];
  queue: Car[] = [];
  loop: Car[] = [];
  entering: Car | null = null;
  state: 'playing' | 'failed' | 'complete' = 'playing';
  crash: [Car, Car] | null = null;
  buffered = 0;
  private firstRequest = true;
  private grace = 0;
  feedback: { kind: Feedback; remaining: number } | null = null;

  constructor() {
    this.reset();
  }

  reset() {
    this.loop = [
      makeCar(0, 'sedan', 'loop', 4.3),
      makeCar(1, 'suv', 'loop', 14.5),
      makeCar(2, 'police', 'loop', 23),
    ];
    this.queue = QUEUE_MODELS.map((model, i) => makeCar(i + 3, model, 'queue', STOP_LINE - i * QUEUE_SPACING));
    this.cars = [...this.loop, ...this.queue];
    this.entering = null;
    this.state = 'playing';
    this.crash = null;
    this.firstRequest = true;
    this.grace = 0;
    this.buffered = 0;
    this.feedback = null;
  }

  get ready() {
    return this.state === 'playing' && !this.entering && this.queue.length > 0
      && this.queue[0].distance >= STOP_LINE - 1e-6;
  }

  get safe() {
    // Every loop car and the released car use SPEED. Predict each loop car's
    // position at arrival, then measure clearance on both sides of the seam.
    return this.ready && this.loop.every(car => gap(car.distance + MERGE_RUN, 0) >= SAFE_GAP);
  }

  request() {
    if (this.state !== 'playing' || !this.queue.length || this.grace > 0) return;
    const first = this.firstRequest;
    this.firstRequest = false;
    if (!this.ready || this.buffered > 0) {
      this.buffered = Math.min(BUFFER_LIMIT, this.buffered + 1);
      this.signal('buffered');
    } else if (this.safe) {
      this.launch();
    } else {
      if (first) this.grace = 0.15;
      this.signal('wait');
    }
  }

  update(delta: number) {
    if (this.state !== 'playing') return;
    const dt = Math.max(0, Math.min(delta, 0.05));
    const step = SPEED * dt;
    if (this.feedback) {
      this.feedback.remaining -= dt;
      if (this.feedback.remaining <= 0) this.feedback = null;
    }

    for (const car of this.loop) {
      car.distance = wrap(car.distance + step);
      car.travelled += step;
    }

    if (this.entering) {
      const car = this.entering;
      car.travelled += step;
      car.distance += step;
      if (car.distance >= 0) {
        car.phase = 'loop';
        this.loop.push(car);
        this.entering = null;
      }
    }

    this.queue.forEach((car, index) => {
      const advance = Math.min(Math.max(0, STOP_LINE - index * QUEUE_SPACING - car.distance), step * 0.85);
      car.distance += advance;
      car.travelled += advance;
    });

    // The final approach shares the merge corridor with the loop. Until
    // arrival, its signed distance projects naturally across the loop seam.
    const entering = this.entering;
    const count = this.loop.length + Number(entering !== null && entering.distance >= -1.35);
    for (let a = 0; a < this.loop.length; a++) {
      for (let b = a + 1; b < count; b++) {
        const first = this.loop[a];
        const second = this.loop[b] ?? entering!;
        if (gap(first.distance, second.distance) < CONTACT) {
          this.crash = [first, second];
          this.state = 'failed';
          return;
        }
      }
    }

    if (!this.queue.length && !this.entering) {
      this.state = 'complete';
      return;
    }

    if (this.grace > 0) {
      const remaining = this.grace;
      this.grace = Math.max(0, this.grace - dt);
      if (dt <= remaining + 1e-9 && this.safe) {
        this.grace = 0;
        this.launch();
      }
    } else if (this.buffered && this.ready) {
      this.buffered--;
      if (this.safe) this.launch();
      else this.signal('wait');
    }
  }

  private signal(kind: Feedback) {
    this.feedback = { kind, remaining: 0.85 };
  }

  private launch() {
    const car = this.queue.shift()!;
    car.phase = 'entry';
    car.distance = -MERGE_RUN;
    this.entering = car;
    this.signal('accepted');
  }
}
