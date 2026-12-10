import { CubicBezierCurve3, CurvePath, LineCurve3, Vector3 } from 'three';

export const RADIUS = 5.55;
export const LOOP_LENGTH = 2 * Math.PI * RADIUS;
export const ROAD_WIDTH = 1.86;
export const CAR_LENGTH = 1.14;
export const QUEUE_SPACING = 1.32;
export const MERGE_RUN = 1.675;
export const ROAD_Y = 0.19;

export function wrap(distance: number, length = LOOP_LENGTH) {
  return ((distance % length) + length) % length;
}

export function gap(a: number, b: number) {
  const forward = wrap(a - b);
  return Math.min(forward, LOOP_LENGTH - forward);
}

export function angleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export interface TrackPath {
  length: number;
  sample(distance: number, position: Vector3, tangent: Vector3): void;
}

export const circle: TrackPath = {
  length: LOOP_LENGTH,
  sample(distance, position, tangent) {
    const angle = wrap(distance) / RADIUS;
    position.set(RADIUS * Math.sin(angle), ROAD_Y, RADIUS * Math.cos(angle));
    tangent.set(Math.cos(angle), 0, -Math.sin(angle));
  },
};

const start = new Vector3(-12.5, ROAD_Y, 8.1);
const bend = new Vector3(-5.8, ROAD_Y, 8.1);
const curve = new CubicBezierCurve3(
  bend, new Vector3(-3.9, ROAD_Y, 8.1),
  new Vector3(-1.25, ROAD_Y, RADIUS), new Vector3(0, ROAD_Y, RADIUS),
);
curve.arcLengthDivisions = 512;
const lane = new CurvePath<Vector3>();
lane.add(new LineCurve3(start, bend));
lane.add(curve);

export const entry: TrackPath = {
  length: lane.getLength(),
  sample(distance, position, tangent) {
    const progress = Math.max(0, Math.min(distance / this.length, 1));
    position.copy(lane.getPoint(progress));
    if (distance <= 0 || distance >= this.length) {
      tangent.set(1, 0, 0);
    } else {
      const next = lane.getPoint(Math.min(progress + 0.0001, 1));
      tangent.copy(next).sub(lane.getPoint(Math.max(progress - 0.0001, 0))).normalize();
    }
  },
};

export const STOP_LINE = entry.length - MERGE_RUN;
