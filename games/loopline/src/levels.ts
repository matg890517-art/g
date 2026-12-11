import { CatmullRomCurve3, Vector3 } from 'three';
import { makeCourse, ROAD_Y, sampledPath, starterCourse, widenCourse, type Course } from './paths.ts';

export type Model = 'sedan' | 'taxi' | 'suv' | 'hatchback-sports' | 'police';
export type Role = 'normal' | 'exit' | 'police';
export interface VehicleSpec { model: Model; role?: Role }
export interface Level {
  id: number;
  title: string;
  shape: string;
  speed: number;
  initial: number[];
  queue: VehicleSpec[];
  course: Course;
  hint?: string;
}

const sedan: VehicleSpec = { model: 'sedan' };
const taxi: VehicleSpec = { model: 'taxi' };
const suv: VehicleSpec = { model: 'suv' };
const hatch: VehicleSpec = { model: 'hatchback-sports' };
const green: VehicleSpec = { model: 'hatchback-sports', role: 'exit' };
const DEFAULT_APPROACH = 2.30;
const police: VehicleSpec = { model: 'police', role: 'police' };

const oval = (x: number, z: number, direction = 1) => sampledPath(t => {
  const a = direction * t * Math.PI * 2;
  return new Vector3(x * Math.sin(a), ROAD_Y, z * Math.cos(a));
}, true);

function capsule(straight: number, radius: number, reverse = false) {
  const length = 4 * straight + 2 * Math.PI * radius;
  return sampledPath(t => {
    const d = ((reverse ? 1 - t : t) * length) % length;
    const arc = Math.PI * radius;
    if (d < straight) return new Vector3(d, ROAD_Y, radius);
    if (d < straight + arc) {
      const a = (d - straight) / radius;
      return new Vector3(straight + radius * Math.sin(a), ROAD_Y, radius * Math.cos(a));
    }
    if (d < 3 * straight + arc) return new Vector3(2 * straight + arc - d, ROAD_Y, -radius);
    if (d < 3 * straight + 2 * arc) {
      const a = (d - 3 * straight - arc) / radius;
      return new Vector3(-straight - radius * Math.sin(a), ROAD_Y, -radius * Math.cos(a));
    }
    return new Vector3(d - length, ROAD_Y, radius);
  }, true);
}

const spline = (points: number[][]) => {
  const curve = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, ROAD_Y, z)), true);
  return sampledPath(t => curve.getPoint(t), true);
};

function figureEight(width: number, depth: number, reverse = false) {
  return sampledPath(t => {
    const a = (0.625 + (reverse ? -t : t)) * 2 * Math.PI;
    const bridgeCenter = Math.max(0, (-Math.cos(a) - Math.SQRT1_2) / (1 - Math.SQRT1_2));
    const lift = bridgeCenter ** 2 * 1.95;
    return new Vector3(width * Math.sin(a), ROAD_Y + lift, depth * Math.sin(2 * a));
  }, true);
}

type Definition = [string, string, number, number[], VehicleSpec[], Level['course']['loop']?, number?, number?, boolean?, string?];
const definitions: Definition[] = [
  ['First Lap', 'Circle', 0.85, [.17, .60], [sedan,taxi,sedan,taxi,sedan]],
  ['Keep the Rhythm', 'Large circle', 0.90, [.12,.44,.77], [taxi,sedan,suv,taxi,suv,sedan], oval(6.05,6.05)],
  ['The Long Oval', 'Horizontal oval', 0.95, [.16,.45,.89], [sedan,suv,taxi,sedan,taxi,suv,sedan], capsule(3,4.1)],
  ['Tall Loop', 'Reverse vertical oval', 0.95, [.11,.33,.56,.86], [suv,taxi,sedan,suv,sedan,taxi], oval(4.45,6.75,-1)],
  ['Rounded Square', 'Rounded square', 1, [.17,.31,.59,.79], [taxi,sedan,suv,taxi,sedan,suv,sedan],
    spline([[0,5.1],[3.6,5.1],[5.1,3.6],[5.1,-3.6],[3.6,-5.1],[-3.6,-5.1],[-5.1,-3.6],[-5.1,3.6],[-3.6,5.1]]), 2.60],
  ['Tight Circle', 'Compact circle', 1, [.18,.37,.57,.83], [green,sedan,suv,taxi,sedan,taxi], oval(4.6,4.6), DEFAULT_APPROACH, .48, false,
    'Green cars leave by the exit as soon as they reach it.'],
  ['Long Corners', 'Reverse long capsule', 1, [.12,.20,.47,.58,.79], [taxi,green,suv,sedan,green,taxi,suv], capsule(4.1,4,true), DEFAULT_APPROACH, .52],
  ['The Long Approach', 'Circle, long entry', 1.05, [.10,.30,.49,.65,.83], [suv,taxi,green,sedan,hatch,taxi,green,sedan],
    oval(5.55,5.55), 2.75, .52],
  ['Figure Eight', 'Elevated figure eight', 1, [.16,.34,.57,.76], [green,sedan,taxi,suv,sedan,taxi],
    figureEight(7.5,4.25), DEFAULT_APPROACH, .106, true],
  ['Diamond Circuit', 'Rounded diamond', 1.05, [.12,.31,.47,.64,.81], [police,sedan,suv,taxi,hatch,sedan,taxi],
    spline([[0,6],[2,4.5],[6.7,0],[2,-4.5],[0,-6],[-2,-4.5],[-6.7,0],[-2,4.5]]), DEFAULT_APPROACH, .50, false,
    'Police turns one nearby car ahead green, then takes the exit.'],
  ['Double Loop', 'Reverse elevated figure eight', 1.05, [.13,.29,.46,.61,.80], [sedan,police,taxi,green,suv,sedan,police,taxi],
    figureEight(8.9,4.8,true), DEFAULT_APPROACH, .399, true],
  ['Grand Circuit', 'Keyhole circuit', 1.10, [.11,.24,.40,.54,.69,.84], [police,hatch,green,taxi,suv,police,sedan,green],
    spline([[0,6.2],[4.6,5.8],[7.1,2.6],[6.9,-3],[4.5,-5.1],[3.2,-4.85],[2.0,-3.1],[0,-2.1],[-2.0,-3.1],[-3.2,-4.85],[-4.5,-5.1],[-6.9,-3],[-7.1,2.6],[-4.6,5.8]]),
    DEFAULT_APPROACH, .25],
];

export const levels: Level[] = definitions.map(([title, shape, speed, initial, queue, loop, run = DEFAULT_APPROACH, exit, bridge, hint], index) => ({
  id: index + 1, title, shape, speed, initial, queue, hint,
  course: widenCourse(loop ? makeCourse(loop, queue.length, run, exit === undefined ? undefined : loop.length * exit, bridge) : starterCourse),
}));
