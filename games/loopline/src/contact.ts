import { sampleWreck } from './wreck.ts';
import { Matrix4, Vector3 } from 'three';
import { OBB } from 'three/addons/math/OBB.js';
import { CAR_LENGTH, QUEUE_SPACING, wrap, type Course } from './paths.ts';
import type { Role } from './levels.ts';
import type { Car } from './traffic.ts';

export function bodyLength(role: Role) { return CAR_LENGTH * (role === 'heavy' ? 1.5 : 1); }
export function queueTarget(stop: number, queue: Car[], index: number, skip = 0) {
  let target = stop;
  for (let i = skip; i < index; i++) {
    target -= (bodyLength(queue[i].role) + bodyLength(queue[i + 1].role)) / 2 + QUEUE_SPACING - CAR_LENGTH;
  }
  return target;
}
const QUEUE_RATE = .85;

export function queueAdvance(distance: number, target: number, travel: number) {
  return Math.min(Math.max(0, target - distance), travel * QUEUE_RATE);
}

// Use the same tangent and position for rendered cars and predicted contact.
export function sampleCar(course: Course, car: Car, position: Vector3, forward: Vector3,
  travel = 0, queuePosition: number | null = null, launching = false, wreckSeconds = 0) {
  const { loop, entry, exit } = course;
  if (car.wreck) {
    sampleWreck(car.wreck, wreckSeconds, position, forward);
    return true;
  }
  switch (launching ? 'entry' : car.phase) {
    case 'removed': return false;
    case 'queue': {
      const advance = queuePosition === null ? 0 : queueAdvance(car.distance, queuePosition, travel);
      if (car.distance + advance < 0) return false;
      entry.sample(car.distance + advance, position, forward);
      break;
    }
    case 'entry': {
      const distance = (launching ? car.distance - entry.length : car.distance) + travel;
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
  readonly normal = new Vector3();
  depth = 0;
  private axis = new Vector3();
  private column = new Vector3();
  private between = new Vector3();

  private extent(box: OBB) {
    const { x, y, z } = box.halfSize;
    return x * Math.abs(this.axis.dot(this.column.setFromMatrix3Column(box.rotation, 0)))
      + y * Math.abs(this.axis.dot(this.column.setFromMatrix3Column(box.rotation, 1)))
      + z * Math.abs(this.axis.dot(this.column.setFromMatrix3Column(box.rotation, 2)));
  }

  private contactNormal(a: OBB, b: OBB) {
    this.between.subVectors(b.center, a.center);
    this.depth = Infinity;
    // Road impacts are resolved in the board plane. The 3D boxes separately test vertical clearance.
    for (const box of [a, b]) {
      for (const column of [0, 2]) {
        this.axis.setFromMatrix3Column(box.rotation, column);
        this.axis.y = 0;
        this.axis.normalize();
        const distance = this.between.dot(this.axis);
        const overlap = this.extent(a) + this.extent(b) - Math.abs(distance);
        if (overlap >= this.depth) continue;
        this.depth = overlap;
        this.normal.copy(this.axis).multiplyScalar(distance < 0 ? -1 : 1);
      }
    }
  }

  check(course: Course, cars: Car[], queue: Car[], travel: number, launch?: Car, wreckSeconds = 0) {
    this.pair = null;
    this.active.length = 0;
    for (const car of cars) {
      const index = this.active.length;
      const box = this.boxes[index] ?? (this.boxes[index] = new OBB());
      const queueIndex = car.phase === 'queue' ? queue.indexOf(car) : -1;
      const target = queueIndex >= 0 ? queueTarget(course.stop, queue, queueIndex, Number(!!launch)) : null;
      if (!sampleCar(course, car, box.center, this.forward, travel, target, launch === car, wreckSeconds)) continue;
      const [width, height] = car.role === 'heavy' ? [.74,.82] : [.65,.59];
      // A tiny inset avoids treating corners of the bounding box as bodywork.
      box.halfSize.set(width / 2 - .015, height / 2, bodyLength(car.role) / 2 - .015);
      this.right.set(this.forward.z, 0, -this.forward.x).normalize();
      this.up.crossVectors(this.forward, this.right);
      box.center.addScaledVector(this.up, box.halfSize.y);
      box.rotation.setFromMatrix4(this.basis.makeBasis(this.right, this.up, this.forward));
      for (let j = 0; j < index; j++) {
        const otherCar = this.active[j];
        if (car.wreck && otherCar.wreck && !car.wreck.velocity.lengthSq() && !otherCar.wreck.velocity.lengthSq()) continue;
        const other = this.boxes[j];
        if (box.center.distanceToSquared(other.center) > 2 || !box.intersectsOBB(other, 1e-8)) continue;
        this.contactNormal(other, box);
        if (car.wreck && otherCar.wreck
          && otherCar.wreck.velocity.dot(this.normal) - car.wreck.velocity.dot(this.normal) <= .01) continue;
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
