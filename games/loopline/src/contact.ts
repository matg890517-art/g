import { Matrix4, Vector3 } from 'three';
import { OBB } from 'three/addons/math/OBB.js';
import { CAR_LENGTH, QUEUE_SPACING, wrap, type Course } from './paths.ts';
import type { Model } from './levels.ts';
import type { Car } from './traffic.ts';

// Width and height of each Kenney model after normalizing length to CAR_LENGTH.
const dimensions: Record<Model, readonly [width: number, height: number]> = {
  sedan: [.671, .581],
  taxi: [.622, .622],
  suv: [.633, .549],
  'hatchback-sports': [.520, .440],
  police: [.552, .478],
};
const QUEUE_RATE = .85;

export function queueAdvance(distance: number, target: number, travel: number) {
  return Math.min(Math.max(0, target - distance), travel * QUEUE_RATE);
}

// Use the same tangent and position for rendered cars and predicted contact.
export function sampleCar(course: Course, car: Car, position: Vector3, forward: Vector3,
  travel = 0, queueIndex = -1, launching = false) {
  const { loop, entry, exit, stop, run } = course;
  if (car.wreckedAt !== null) travel = 0;
  switch (launching ? 'entry' : car.phase) {
    case 'removed': return false;
    case 'queue': {
      const advance = queueIndex < 0 ? 0 : queueAdvance(car.distance, stop - queueIndex * QUEUE_SPACING, travel);
      entry.sample(car.distance + advance, position, forward);
      break;
    }
    case 'entry': {
      const distance = (launching ? -run : car.distance) + travel;
      if (distance < 0) entry.sample(entry.length + distance, position, forward);
      else loop.sample(distance, position, forward);
      break;
    }
    case 'loop': {
      const remaining = (car.exitAfter ?? Infinity) - car.travelled;
      if (exit && travel >= remaining) {
        if (travel - remaining >= exit.path.length) return false;
        exit.path.sample(travel - remaining, position, forward);
      } else {
        loop.sample(wrap(car.distance + travel, loop.length), position, forward);
      }
      break;
    }
    case 'exit': {
      if (!exit || car.distance + travel >= exit.path.length) return false;
      exit.path.sample(car.distance + travel, position, forward);
      break;
    }
  }
  return true;
}

export class ContactDetector {
  private boxes: OBB[] = [];
  private active: Car[] = [];
  private forward = new Vector3();
  private right = new Vector3();
  private up = new Vector3();
  private basis = new Matrix4();
  private pointA = new Vector3();
  private pointB = new Vector3();

  pair: [Car, Car] | null = null;
  readonly point = new Vector3();

  check(course: Course, cars: Car[], queue: Car[], travel: number, launch?: Car) {
    this.pair = null;
    this.active.length = 0;
    for (const car of cars) {
      const index = this.active.length;
      const box = this.boxes[index] ?? (this.boxes[index] = new OBB());
      const queueIndex = car.phase === 'queue' ? queue.indexOf(car) - Number(!!launch) : -1;
      if (!sampleCar(course, car, box.center, this.forward, travel, queueIndex, launch === car)) continue;
      const [width, height] = dimensions[car.model];
      // A tiny inset avoids treating corners of the bounding box as bodywork.
      box.halfSize.set(width / 2 - .015, height / 2, CAR_LENGTH / 2 - .015);
      this.right.set(this.forward.z, 0, -this.forward.x).normalize();
      this.up.crossVectors(this.forward, this.right);
      box.center.addScaledVector(this.up, box.halfSize.y);
      box.rotation.setFromMatrix4(this.basis.makeBasis(this.right, this.up, this.forward));
      for (let j = 0; j < index; j++) {
        const otherCar = this.active[j];
        if (car.wreckedAt !== null && otherCar.wreckedAt !== null) continue;
        const other = this.boxes[j];
        if (box.center.distanceToSquared(other.center) > 2 || !box.intersectsOBB(other, 1e-8)) continue;
        this.pair = [otherCar, car];
        other.clampPoint(box.center, this.pointA);
        box.clampPoint(other.center, this.pointB);
        this.point.copy(this.pointA).lerp(this.pointB, .5);
        return true;
      }
      this.active.push(car);
    }
    return false;
  }
}
