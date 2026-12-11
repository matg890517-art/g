import { CubicBezierCurve3, CurvePath, LineCurve3, Vector3 } from 'three';

export const RADIUS = 5.55;
export const LOOP_LENGTH = 2 * Math.PI * RADIUS;
export const ROAD_WIDTH = 1.86;
export const CAR_LENGTH = 1.14;
export const QUEUE_SPACING = 1.32;
export const MERGE_RUN = 2.0;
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

const start = new Vector3(-12.5, ROAD_Y, 8.3);
const bend = new Vector3(-5.8, ROAD_Y, 8.3);
const curve = new CubicBezierCurve3(
  bend, new Vector3(-3.9, ROAD_Y, 8.3),
  new Vector3(-1.05, ROAD_Y, RADIUS), new Vector3(0, ROAD_Y, RADIUS),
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

// Table distances are measured in 3D, including the bridge ramps.
export function sampledPath(point: (t: number) => Vector3, closed = false, steps = 1024) {
  const points = Array.from({ length: steps + 1 }, (_, i) => point(i / steps));
  const distances = [0];
  for (let i = 1; i <= steps; i++) distances.push(distances[i - 1] + points[i].distanceTo(points[i - 1]));
  const length = distances[steps];
  const tangents = points.map((_, i) => points[i === steps ? (closed ? 1 : steps) : i + 1].clone()
    .sub(points[i === 0 ? (closed ? steps - 1 : 0) : i - 1]).normalize());
  return {
    length,
    distanceAt(progress: number) {
      const scaled = Math.max(0, Math.min(progress, 1)) * steps;
      const lo = Math.min(steps - 1, Math.floor(scaled));
      return distances[lo] + (distances[lo + 1] - distances[lo]) * (scaled - lo);
    },
    sample(distance: number, position: Vector3, tangent: Vector3) {
      const at = closed ? wrap(distance, length) : Math.min(length, Math.max(0, distance));
      let lo = 0;
      let hi = steps;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (distances[mid] <= at) lo = mid;
        else hi = mid;
      }
      const ratio = (at - distances[lo]) / (distances[hi] - distances[lo]);
      position.copy(points[lo]).lerp(points[hi], ratio);
      tangent.copy(tangents[lo]).lerp(tangents[hi], ratio).normalize();
    },
  };
}

export interface Course {
  loop: TrackPath;
  entry: TrackPath;
  stop: number;
  run: number;
  exit?: { path: TrackPath; at: number };
  bridge?: boolean;
}

export const starterCourse: Course = { loop: circle, entry, stop: STOP_LINE, run: MERGE_RUN };

export function makeCourse(loop: TrackPath, queueCount: number, run: number, exitAt?: number, bridge = false): Course {
  const join = new Vector3();
  const heading = new Vector3();
  loop.sample(0, join, heading);
  const approachHeading = new Vector3(heading.x, 0, heading.z).normalize();
  const outside = new Vector3(-approachHeading.z, 0, approachHeading.x);
  if (outside.dot(join) < 0) outside.negate();
  const bend = join.clone().addScaledVector(approachHeading, -5.8).addScaledVector(outside, 2.65);
  const start = bend.clone().addScaledVector(approachHeading, -Math.max(6.7, queueCount * QUEUE_SPACING + run - 4.6));
  const approach = new CurvePath<Vector3>();
  approach.add(new LineCurve3(start, bend));
  approach.add(new CubicBezierCurve3(bend, bend.clone().addScaledVector(approachHeading, 1.9),
    join.clone().addScaledVector(heading, -1.25), join));
  const entryPath = sampledPath(t => approach.getPoint(t), false, 512);
  const course: Course = { loop, entry: entryPath, stop: entryPath.length - run, run, bridge };
  if (exitAt !== undefined) {
    const from = new Vector3();
    const direction = new Vector3();
    loop.sample(exitAt, from, direction);
    const normal = new Vector3(-direction.z, 0, direction.x);
    if (normal.dot(from) < 0) normal.negate();
    const end = from.clone().addScaledVector(direction, 5.5).addScaledVector(normal, 4.5);
    const offRamp = new CubicBezierCurve3(from, from.clone().addScaledVector(direction, 2.5),
      end.clone().addScaledVector(normal, -2), end);
    course.exit = { at: exitAt, path: sampledPath(t => offRamp.getPoint(t), false, 512) };
  }
  return course;
}

// Extend only the straight tips, leaving the merge, loop and ramp curvature intact.
function extendPath(path: TrackPath, before: number, after: number): TrackPath {
  return {
    length: before + path.length + after,
    sample(distance, position, tangent) {
      const at = Math.max(0, Math.min(distance, before + path.length + after)) - before;
      const original = Math.max(0, Math.min(at, path.length));
      path.sample(original, position, tangent);
      position.addScaledVector(tangent, at - original);
    },
  };
}

export function widenCourse(course: Course): Course {
  const position = new Vector3();
  const tangent = new Vector3();
  const stretch = (path: TrackPath, closed = false) => sampledPath(t => {
    path.sample(t * path.length, position, tangent);
    return new Vector3(position.x * 1.14, position.y, position.z);
  }, closed);

  const loop = stretch(course.loop, true);
  const entry = stretch(course.entry);
  const stop = entry.distanceAt(course.stop / course.entry.length);
  const approachExtension = 4;
  return {
    ...course, loop, entry: extendPath(entry, approachExtension, 0),
    stop: stop + approachExtension, run: entry.length - stop,
    exit: course.exit && {
      at: loop.distanceAt(course.exit.at / course.loop.length),
      path: extendPath(stretch(course.exit.path), 0, 4),
    },
  };
}
