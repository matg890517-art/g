import { CatmullRomCurve3, Vector3 } from 'three';
import { makeCourse, ROAD_Y, sampledPath, widenCourse, wrap, type Course } from './paths.ts';

import { levelData } from './level-data.ts';

export const models = ['sedan','suv','taxi','police','ambulance','firetruck','delivery','garbage-truck','truck',
  'sedan-sports','suv-luxury','hatchback-sports','race','delivery-flat','truck-flat','race-future',
  'kart-oobi','kart-oodi','kart-ooli','kart-oopi','kart-oozi'] as const;
export type Model = typeof models[number];
export type Role = 'normal' | 'taxi' | 'police' | 'ambulance' | 'fire' | 'delivery' | 'garbage' | 'heavy' | 'exit';
export const exitAfterLaps: Partial<Record<Role, number>> = {
  exit: 0, ambulance: 0, police: 0, fire: 0, garbage: 0, taxi: 1, delivery: 2,
};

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
  scene?: string;
  reward?: string | null;
}

export const chapterNames = ['First Circuit','Emergency Routes','Delivery & Clearance','Heavy Traffic','Mixed Traffic',
  'Timing Mastery','Traffic Waves','Advanced Circuits','Precision Routes','Grand Circuit'];
export const rewards = [
  [5,'sedan-sports','normal'],[12,'suv-luxury','normal'],[18,'hatchback-sports','normal'],[24,'race','normal'],
  [30,'delivery-flat','delivery'],[36,'truck-flat','heavy'],[42,'race-future','normal'],[50,'kart-oobi','normal'],
  [60,'kart-oodi','normal'],[75,'kart-ooli','normal'],[90,'kart-oopi','normal'],[110,'kart-oozi','normal'],
] as const;
export type Skins = Partial<Record<Role, Model>>;
const roles: Record<string, VehicleSpec> = {
  T:{model:'taxi',role:'taxi'}, P:{model:'police',role:'police'}, A:{model:'ambulance',role:'ambulance'},
  F:{model:'firetruck',role:'fire'}, D:{model:'delivery',role:'delivery'},
  G:{model:'garbage-truck',role:'garbage'}, H:{model:'truck',role:'heavy'},
};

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

const shapeNames = ['Circle','Wide Oval','Tall Oval','Rounded Square','Capsule','Figure Eight',
  'Rounded Diamond','Keyhole','Rounded Triangle','Rounded Hexagon','Teardrop','Three-lobed Clover'];

function shape(family: number) {
  switch (family) {
    case 1: return oval(5.55,5.55);
    case 2: return oval(7.1,4.2);
    case 3: return oval(4.55,7.5);
    case 4: return spline([[0,5.1],[3.6,5.1],[5.1,3.6],[5.1,-3.6],[3.6,-5.1],[-3.6,-5.1],[-5.1,-3.6],[-5.1,3.6],[-3.6,5.1]]);
    case 5: return capsule(4.1,4);
    case 6: return figureEight(7.5,4.25);
    case 7: return spline([[0,6],[2,4.5],[6.7,0],[2,-4.5],[0,-6],[-2,-4.5],[-6.7,0],[-2,4.5]]);
    case 8: return spline([[0,6.2],[4.6,5.8],[7.1,2.6],[6.9,-3],[4.5,-5.1],[3.2,-4.85],[2,-3.1],[0,-2.1],[-2,-3.1],[-3.2,-4.85],[-4.5,-5.1],[-6.9,-3],[-7.1,2.6],[-4.6,5.8]]);
    case 9: return spline([[0,5],[3.5,5],[6,4],[5,1],[1.7,-5],[0,-6.2],[-1.7,-5],[-5,1],[-6,4],[-3.5,5]]);
    case 10: return spline([[0,5.5],[3.2,5.5],[5.6,3.15],[6.7,0],[5.6,-3.15],[3.2,-5.5],[-3.2,-5.5],[-5.6,-3.15],[-6.7,0],[-5.6,3.15],[-3.2,5.5]]);
    case 11: return spline([[0,6],[3.9,4.9],[5.4,2],[3.5,-2],[1.4,-5.5],[0,-6.3],[-1.4,-5.5],[-3.5,-2],[-5.4,2],[-3.9,4.9]]);
    default: return sampledPath(t => {
      const a=t * Math.PI * 2;
      const r=6.8 * (1 + .18 * Math.cos(3 * a));
      return new Vector3(r * Math.sin(a), ROAD_Y, r * Math.cos(a));
    },true);
  }
}

// Count the merge before crediting any departure. This is a sizing floor
// for settled traffic waves; the continuous replay still checks usable gaps.
export function requiredHeadway(initial: number, queue: readonly VehicleSpec[]) {
  let normal = initial;
  let heavy = 0;
  let peak = initial;
  for (const car of queue) {
    const footprint = car.role === 'heavy' ? 2 : 1;
    peak = Math.max(peak, normal + heavy + footprint);
    switch (car.role) {
      case 'heavy': heavy += footprint; break;
      case 'police':
      case 'garbage': normal = Math.max(0, normal - 1); break;
      case 'fire': normal = Math.max(0, normal - 2); break;
      case 'exit':
      case 'ambulance':
      case 'taxi':
      case 'delivery':
        break;
      default: normal++;
    }
  }
  return peak;
}

// Preserve the approved loop sizes where the restored departures lower the
// settled traffic estimate below the previously verified layout.
const layoutHeadwayFloor: Partial<Record<number, number>> = {
  7: 16, 9: 16, 12: 14, 24: 15, 26: 19, 27: 15, 29: 17, 42: 17, 46: 24,
  51: 19, 62: 23, 63: 21, 68: 21, 73: 23, 77: 30, 80: 26, 82: 30, 83: 26,
  88: 24, 98: 30, 100: 27, 102: 31, 105: 28, 106: 32, 108: 32, 109: 26,
  110: 32, 113: 33, 115: 32, 117: 31, 118: 28,
};
const bases = shapeNames.map((_,i) => shape(i+1));
export const levels: Level[] = levelData.map(([id,map,direction,capacity,slots,queue,scene,speed,title,focus,reward]) => {
  const family = Number(map.slice(1,3));
  const variant = map.at(-1);
  const base = bases[family-1];
  const vehicles: VehicleSpec[] = [...queue].map((code,index) => roles[code] ?? {
    model: id === 1 || index % 2 === 0 ? 'sedan' : 'suv',
    role: code === 'X' ? 'exit' : 'normal',
  });
  const variantScale = variant === 'L' ? 1.18 : variant === 'C' ? .93 : id === 2 ? 1.1 : 1;
  // Sized by usable headway, with room for the swept width at corners.
  const headway = Math.max(capacity, requiredHeadway(slots.length, vehicles), layoutHeadwayFloor[id] ?? 0);
  const scale = Math.max(variantScale, headway * 1.85 / base.length) * ([54,80,82,83,106,108,118].includes(id) ? 1.35 : 1);
  const position = new Vector3();
  const tangent = new Vector3();
  const loop = sampledPath(t => {
    base.sample(base.length * (direction === 'R' ? 1-t : t),position,tangent);
    return new Vector3(position.x * scale, position.y, position.z * scale);
  },true);
  const exitAt = vehicles.some(car => exitAfterLaps[car.role ?? 'normal'] !== undefined) ? loop.length * (family === 6 ? (direction === 'R' ? .399 : .106) : family === 8 ? .25 : .50) : undefined;
  // Figure Eight's original feeder met the loop against the descending flyover.
  // Shift only its merge to the flat outer side; preserve the physical exit and loop.
  const entryShift = id === 9 ? loop.length * .548 : 0;
  const mergeLoop = entryShift === 0 ? loop : {
    length: loop.length,
    sample(distance: number, point: Vector3, heading: Vector3) {
      loop.sample(distance + entryShift, point, heading);
    },
  };
  const course = widenCourse(makeCourse(mergeLoop, Math.min(queue.length,8), (variant === 'A' ? 4.1 : variant === 'C' ? 2.5 : 3.0),
    exitAt === undefined || !entryShift ? exitAt : wrap(exitAt - entryShift, loop.length), family === 6));
  return {
    id,title,shape:shapeNames[family-1],speed,initial:slots.map(slot=>slot/capacity),
    queue: vehicles,
    course,scene,reward,
    hint: /^(1|6|10|15|20|25|30|35)$/.test(String(id)) ? focus : undefined,
  };
});
