import { createExitSign, findExitSignPosition } from './exit-sign.ts';
import { exitColor } from './exit-colors.ts';
import { sampleCar } from './contact.ts';
import { CRASH_EFFECT_SECONDS, CRASH_REVEAL_SECONDS, createCrashEffect } from './crash.ts';
import * as T from 'three';
import { angleDelta, RADIUS, ROAD_WIDTH, ROAD_Y, type TrackPath } from './paths.ts';
import type { Model, Traffic } from './traffic.ts';
import type { loadAssets, Vehicle } from './vehicles.ts';
import { createBridgeVehicleShadow } from './bridge-shadow.ts';

export type ViewAction = 'left' | 'right' | 'out' | 'in' | 'reset';

const DEFAULT_OFFSET = new T.Vector3(3, 22, 18);
const DEFAULT_ORBIT = new T.Spherical().setFromVector3(DEFAULT_OFFSET);
const MIN_ZOOM = .33;
const MAX_ZOOM = 4;

const UP = new T.Vector3(0, 1, 0);
const center = new T.Vector3(-2.77, 0, 1.4);
const position = new T.Vector3();
const tangent = new T.Vector3();

function ribbon(path: TrackPath, width: number, color: number, y: number, start = 0, end = path.length,
  offset = 0, segments = 120, thickness = 0, flare = 0) {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    path.sample(start + (end - start) * i / segments, position, tangent);
    const horizontal = Math.hypot(tangent.x, tangent.z) || 1;
    const widening = flare > 0 ? flare * Math.sin(Math.PI * i / segments) : 0;
    for (const side of [-1, 1]) {
      const edge = (offset + side * (width / 2 + widening)) / horizontal;
      vertices.push(position.x - tangent.z * edge, position.y + y - ROAD_Y, position.z + tangent.x * edge);
    }
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  if (thickness > 0) {
    const top = vertices.length / 3;
    for (let i = 0; i < top; i++) {
      vertices.push(vertices[i * 3], vertices[i * 3 + 1] - thickness, vertices[i * 3 + 2]);
    }
    for (let i = 0; i < segments; i++) {
      const a = i * 2;
      for (const side of [0, 1]) {
        const edge = a + side;
        indices.push(edge, edge + 2, edge + top, edge + 2, edge + top + 2, edge + top);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness: 0.93, side: T.DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
}

function flatCircle(radius: number, color: number, y: number) {
  const mesh = new T.Mesh(new T.CircleGeometry(radius, 96), new T.MeshStandardMaterial({ color }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

function parkFountain() {
  const fountain = new T.Group();
  const stone = new T.MeshStandardMaterial({ color: 0xf1dfbd, roughness: .62 });
  const water = new T.MeshStandardMaterial({ color: 0x10b9ec, roughness: .27 });
  const jet = new T.MeshStandardMaterial({ color: 0x8defff, roughness: .25 });
  const basin = new T.Mesh(new T.CylinderGeometry(1.14, 1.04, .27, 32), stone);
  basin.position.y = .135;
  basin.receiveShadow = true;
  basin.castShadow = true;
  const pool = new T.Mesh(new T.CylinderGeometry(.99, .99, .025, 32), water);
  pool.position.y = .277;
  const rim = new T.Mesh(new T.TorusGeometry(1.04, .08, 10, 36), stone);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = .29;
  const spout = new T.Mesh(new T.CylinderGeometry(.15, .22, .30, 14), stone);
  spout.position.y = .40;
  fountain.add(basin, pool, rim, spout);
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5;
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    const stream = new T.QuadraticBezierCurve3(new T.Vector3(0,.55,0),
      new T.Vector3(x * .42,1.25,z * .42), new T.Vector3(x * .83,.29,z * .83));
    fountain.add(new T.Mesh(new T.TubeGeometry(stream, 12, .039, 6, false), jet));
  }
  return fountain;
}

function neighborhoodProp(kind: 'garden' | 'children' | 'lamps' | 'tree') {
  const group = new T.Group();
  const sphere = new T.SphereGeometry(1, 10, 8);
  const box = new T.BoxGeometry(1, 1, 1);
  const materials = new Map<number, T.MeshStandardMaterial>();
  function piece(geometry: T.BufferGeometry, color: number, x: number, y: number, z: number,
    sx: number, sy: number, sz: number) {
    let material = materials.get(color);
    if (!material) materials.set(color, material = new T.MeshStandardMaterial({ color }));
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = sy > .14;
    group.add(mesh);
  }
  if (kind === 'garden') {
    for (const [x, z, color] of [[-.35, .12, 0xffaccd], [.32, -.16, 0xffda4a], [.13, .33, 0xfffaf0]]) {
      piece(sphere, 0x61aa2e, x, .23, z, .34, .29, .32);
      for (let petal = 0; petal < 5; petal++) {
        const angle = petal * Math.PI * 2 / 5;
        piece(sphere, color, x + .10 * Math.cos(angle), .49, z + .10 * Math.sin(angle), .078, .05, .078);
      }
      piece(sphere, 0xffbb27, x, .52, z, .06, .04, .06);
    }
  } else if (kind === 'tree') {
    piece(box, 0x99542a, 0, .42, 0, .23, .84, .23);
    piece(sphere, 0x73bc24, 0, 1.22, 0, .64, .72, .61);
    piece(sphere, 0x8ed82c, -.42, 1.04, .12, .40, .46, .41);
    piece(sphere, 0x9fde33, .37, 1.37, .18, .39, .46, .39);
  } else if (kind === 'children') {
    for (const [x, z, shirt, skin, hair] of [[-.28, -.07, 0xff6c80, 0x9a5435, 0x3d252b], [.25, .13, 0x35a8f3, 0xf0af78, 0x93532c]]) {
      for (const side of [-1, 1]) piece(box, 0x344778, x + side * .063, .125, z, .091, .25, .105);
      piece(sphere, shirt, x, .34, z, .145, .17, .105);
      piece(sphere, skin, x, .56, z, .144, .14, .135);
      piece(sphere, hair, x, .64, z - .025, .147, .09, .125);
    }
  } else {
    for (const x of [-1, 1]) {
      piece(box, 0x33477a, x, .46, 0, .07, .92, .07);
      piece(sphere, 0xffe89a, x, .94, 0, .14, .18, .14);
      piece(sphere, 0x33477a, x, 1.08, 0, .16, .06, .16);
    }
  }
  if (kind === 'garden') box.dispose();
  return group;
}

// A low rounded plinth frames the miniature and its entry road.
function plinth(width: number, depth: number, xCenter: number, zCenter: number) {
  const x = width / 2 - 0.4;
  const y = depth / 2 - 0.4;
  const r = 1.3;
  const shape = new T.Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r);
  shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y);
  shape.quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r);
  shape.quadraticCurveTo(-x, -y, -x + r, -y);
  const mesh = new T.Mesh(
    new T.ExtrudeGeometry(shape, { depth: 0.48, bevelSize: 0.4, bevelThickness: 0.15, bevelSegments: 3, curveSegments: 10 }),
    [new T.MeshStandardMaterial({ color: 0x83be48 }), new T.MeshStandardMaterial({ color: 0x3e7e2a })],
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(xCenter, -0.52, zCenter);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

export function createStage(container: HTMLElement, assets: Awaited<ReturnType<typeof loadAssets>>, traffic: Traffic) {
  const scene = new T.Scene();
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.32;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.prepend(renderer.domElement);

  const camera = new T.OrthographicCamera();
  camera.position.copy(center).add(DEFAULT_OFFSET);
  camera.up.copy(UP);
  camera.lookAt(center);
  camera.near = 0.1;
  camera.far = 90;
  camera.updateMatrixWorld();

  scene.add(new T.HemisphereLight(0xfff8df, 0x758c80, 2.1));
  const sun = new T.DirectionalLight(0xfff2d4, 2.35);
  sun.position.set(-7, 16, -6);
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 0.5, far: 40 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.045;
  sun.shadow.bias = -0.00025;
  sun.shadow.radius = 2;
  scene.add(sun, sun.target);

  const ground = new T.Mesh(new T.PlaneGeometry(90, 90), new T.ShadowMaterial({ opacity: 0.20 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.78;
  ground.receiveShadow = true;
  scene.add(ground);
  const world = new T.Group();
  scene.add(world);
  const effects: ReturnType<typeof createCrashEffect>[] = [];
  const vehicles = new Map<number, Vehicle>();
  const bridgeShadow = createBridgeVehicleShadow();
  const vehicleShadows = new WeakMap<Vehicle, ReturnType<typeof bridgeShadow.attach>>();
  for (const resource of bridgeShadow.resources) assets.shared.add(resource);
  const headings = new Map<number, number>();
  const focus = center.clone();
  const viewBounds: T.Box3[] = [];
  const framingView = new T.Matrix4().extractRotation(camera.matrixWorldInverse);
  const corner = new T.Vector3();
  let framingWidth = 0, framingHeight = 0;
  let framingCenterX = 0, framingCenterY = 0;
  let yaw = 0;
  let pitch = DEFAULT_ORBIT.phi;
  let zoom = 1;
  let roll = 0;
  let panX = 0;
  let panY = 0;
  let unitsPerPixel = 1;
  const pulse = new T.Mesh(new T.RingGeometry(.62, .70, 24),
    new T.MeshBasicMaterial({ color: 0x80f65d, transparent: true, depthWrite: false, side: T.DoubleSide }));
  pulse.rotation.x = -Math.PI / 2;
  pulse.visible = false;
  scene.add(pulse);
  let displayedLevel = 0;

  function releaseResources(root: T.Object3D) {
    const resources = new Set<T.BufferGeometry | T.Material | T.Texture>();
    root.traverse(node => {
      if (!(node instanceof T.Mesh)) return;
      resources.add(node.geometry);
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        resources.add(material);
        if (material.map) resources.add(material.map);
      }
    });
    for (const resource of resources) {
      if (!assets.shared.has(resource)) resource.dispose();
    }
  }

  function buildCourse() {
    releaseResources(world);
    world.clear();
    vehicles.clear();
    headings.clear();
    displayedLevel = traffic.level.id;
    const { loop: circle, entry, stop: STOP_LINE, exit, bridge } = traffic.level.course;
    const isStarter = traffic.level.id === 1;
    const bounds = new T.Box3();
    const samples: T.Vector3[] = [];
    const pathSamples = new Map<TrackPath, T.Vector3[]>();
    for (const path of [circle, entry, ...(exit ? [exit.path] : [])]) {
      const routeSamples: T.Vector3[] = [];
      pathSamples.set(path, routeSamples);
      for (let i = 0; i <= 120; i++) {
        path.sample(path.length * i / 120, position, tangent);
        const point = position.clone();
        routeSamples.push(point);
        samples.push(point);
        bounds.expandByPoint(position);
      }
    }
    const width = bounds.max.x - bounds.min.x + 13.0;
    const depth = bounds.max.z - bounds.min.z + 9.8;
    const midpoint = bounds.getCenter(new T.Vector3());
    const cx = midpoint.x;
    const cz = midpoint.z;
    world.add(plinth(width, depth, cx, cz));
    focus.set(cx, .6, cz);
    viewBounds.length = 0;
    viewBounds.push(new T.Box3(
      new T.Vector3(cx - width / 2, -.7, cz - depth / 2),
      new T.Vector3(cx + width / 2, Math.max(.15, bounds.max.y + .75), cz + depth / 2),
    ));
    sun.target.position.copy(focus);
    const shadowSpan = Math.hypot(width, depth) / 2 + 2;
    Object.assign(sun.shadow.camera, { left: -shadowSpan, right: shadowSpan, top: shadowSpan, bottom: -shadowSpan });
    sun.shadow.camera.updateProjectionMatrix();

    let exitSignPosition: T.Vector3 | null = null;
    if (isStarter) {
      const outer = flatCircle(RADIUS - .95, 0xa6cd62, .13);
      const inner = flatCircle(3.38, 0x98c953, .145);
      outer.scale.x = inner.scale.x = 1.14;
      world.add(outer, inner);
    }
    world.add(ribbon(circle, ROAD_WIDTH + 0.3, 0xf1d6ad, 0.166));
    world.add(ribbon(entry, ROAD_WIDTH + 0.3, 0xf1d6ad, 0.167));
    world.add(ribbon(circle, ROAD_WIDTH, 0x2e3545, ROAD_Y - 0.006));
    world.add(ribbon(entry, ROAD_WIDTH, 0x2e3545, ROAD_Y - 0.004));
    // Fill the narrow wedges where the curved routes share pavement.
    world.add(ribbon(entry, ROAD_WIDTH + .28, 0xf1d6ad, .169, entry.length - 2.3, entry.length, 0, 32, 0, .22));
    world.add(ribbon(entry, ROAD_WIDTH, 0x2e3545, ROAD_Y - .002, entry.length - 2.3, entry.length, 0, 32, 0, .25));
    if (exit) {
      world.add(ribbon(exit.path, ROAD_WIDTH + 0.3, 0xf1d6ad, 0.168, 0, exit.path.length));
      world.add(ribbon(exit.path, ROAD_WIDTH, 0x2e3545, ROAD_Y - 0.003, 0, exit.path.length));
      world.add(ribbon(exit.path, ROAD_WIDTH + .3, 0xf1d6ad, .169, 0, 2.4, 0, 32, 0, .22));
      world.add(ribbon(exit.path, ROAD_WIDTH, 0x2e3545, ROAD_Y - .002, 0, 2.4, 0, 32, 0, .25));
      const color = exitColor(traffic.level.id).hex;
      for (const edge of [-.74,.74]) {
        world.add(ribbon(exit.path, .09, color, ROAD_Y + .013, 1.5, exit.path.length, edge, 60));
      }
      exitSignPosition = findExitSignPosition(exit.path, samples, bounds);
      if (exitSignPosition) {
        const sign = createExitSign(color);
        sign.position.copy(exitSignPosition);
        sign.rotation.y = DEFAULT_ORBIT.theta;
        world.add(sign);
      }
      const arrowStart = exit.path.length - 2.4;
      world.add(ribbon(exit.path, .09, color, ROAD_Y + .012, arrowStart, arrowStart + .75, 0, 8));
      for (const side of [-1, 1]) {
        const wing = new T.Mesh(new T.BoxGeometry(.36, .014, .075), new T.MeshStandardMaterial({ color: color }));
        exit.path.sample(arrowStart + .55, position, tangent);
        wing.position.copy(position);
        wing.position.addScaledVector(new T.Vector3(-tangent.z, 0, tangent.x), side * .10);
        wing.position.y += .015;
        wing.rotation.y = Math.atan2(-tangent.z, tangent.x) + side * .58;
        world.add(wing);
      }
    }
    if (bridge) {
      let start = 0;
      let end = 0;
      for (let i = 1; i < 240; i++) {
        const at = circle.length * i / 240;
        circle.sample(at, position, tangent);
        if (position.y < ROAD_Y + .16) continue;
        if (!start) start = at;
        end = at;
      }
      if (end > start) {
        const pierGeometry = new T.CylinderGeometry(.20, .28, 1, 8);
        const pierMaterial = new T.MeshStandardMaterial({ color: 0x8c9992, roughness: .94 });
        for (const fraction of [.14, .31, .69, .86]) {
          circle.sample(start + (end - start) * fraction, position, tangent);
          for (const side of [-1, 1]) {
            const x = position.x - tangent.z * side * .78;
            const z = position.z + tangent.x * side * .78;
            if (samples.some(sample => sample.y < ROAD_Y + .22 && Math.hypot(sample.x - x, sample.z - z) < 1.32)) continue;
            const bottom = .12;
            const height = position.y - .16 - bottom;
            if (height < .10) continue;
            const pier = new T.Mesh(pierGeometry, pierMaterial);
            pier.position.set(x, bottom + height / 2, z);
            pier.scale.y = height;
            pier.castShadow = pier.receiveShadow = true;
            world.add(pier);
          }
        }
        world.add(ribbon(circle, ROAD_WIDTH + .23, 0x748384, ROAD_Y - .045, start, end, 0, 90, .20));
        for (const side of [-1, 1]) {
          world.add(ribbon(circle, .10, 0xb8ccbe, ROAD_Y + .12, start, end, side * .97, 90));
        }
      }
    }
    const paintEdge = (path: TrackPath, offset: number) => {
      const steps = Math.ceil(path.length / .14);
      const otherRoads = [...pathSamples].filter(([other]) => other !== path).flatMap(([, points]) => points);
      let start: number | undefined;
      for (let i = 0; i <= steps + 1; i++) {
        const at = Math.min(path.length, path.length * i / steps);
        path.sample(at, position, tangent);
        const horizontal = Math.hypot(tangent.x, tangent.z) || 1;
        position.x -= tangent.z * offset / horizontal;
        position.z += tangent.x * offset / horizontal;
        const joined = i > steps || otherRoads.some(point => Math.abs(point.y - position.y) < .28
          && Math.hypot(point.x - position.x, point.z - position.z) < ROAD_WIDTH * .51);
        if (joined) {
          if (start !== undefined && at > start + .08) {
            world.add(ribbon(path, .045, 0xe4ead8, ROAD_Y + .006, start, at, offset, Math.ceil((at - start) / .13)));
          }
          start = undefined;
        } else {
          start ??= at;
        }
      }
    };
    for (const side of [-1, 1]) {
      const offset = side * (ROAD_WIDTH / 2 - .12);
      paintEdge(circle, offset);
      paintEdge(entry, offset);
      if (exit) paintEdge(exit.path, offset);
    }
    // The intermittent center marks are kept slim so vehicle spacing reads clearly.
    for (let i = 0; i < 30; i++) {
      const at = circle.length * (i + 0.5) / 30;
      if (at > 0.7 && at < circle.length - 2.65) {
        world.add(ribbon(circle, 0.052, 0xfff4d9, ROAD_Y + 0.004, at, at + 0.34, 0, 4));
      }
    }
    const stop = ribbon(entry, ROAD_WIDTH - 0.34, 0xffdb92, ROAD_Y + 0.008, STOP_LINE + 0.60, STOP_LINE + 0.73, 0, 3);
    world.add(stop);
    for (const distance of [STOP_LINE - 0.96, STOP_LINE - 0.50]) {
      entry.sample(distance, position, tangent);
      const cone = assets.cone.clone(true);
      cone.scale.setScalar(3.45);
      cone.position.set(position.x - tangent.z * 1.08, ROAD_Y, position.z + tangent.x * 1.08);
      cone.traverse(node => { if (node instanceof T.Mesh) node.castShadow = true; });
      world.add(cone);
    }

    const terminals: T.Box3[] = [];
    for (const [path, at, direction, color] of [
      [entry, 0, -1, 0xffd660],
      ...(exit ? [[exit.path, exit.path.length, 1, exitColor(traffic.level.id).hex] as const] : []),
    ] as const) {
      path.sample(at, position, tangent);
      const terminal = new T.Group();
      terminal.position.set(position.x, 0, position.z);
      terminal.rotation.y = Math.atan2(tangent.x, tangent.z);
      // Continue the paved road into a neighborhood gateway while keeping the driveable path intact.
      const apron = new T.Mesh(new T.BoxGeometry(ROAD_WIDTH + .30, .055, 2.6),
        new T.MeshStandardMaterial({ color: 0xf1d6ad }));
      apron.position.set(0, .142, direction * 1.29);
      const pavement = new T.Mesh(new T.BoxGeometry(ROAD_WIDTH, .026, 2.55),
        new T.MeshStandardMaterial({ color: 0x2e3545 }));
      pavement.position.set(0, ROAD_Y - .021, direction * 1.26);
      const stripe = new T.Mesh(new T.BoxGeometry(.12, .01, .76), new T.MeshStandardMaterial({ color }));
      stripe.position.set(0, ROAD_Y + .008, direction * 1.43);
      const lamps = neighborhoodProp('lamps');
      lamps.scale.x = ROAD_WIDTH / 2 + .27;
      lamps.position.set(0, .135, direction * 2.12);
      terminal.add(apron, pavement, stripe, lamps);
      world.add(terminal);
      const footprint = new T.Box3().setFromObject(terminal);
      terminals.push(footprint);
      viewBounds.push(footprint);
    }

    const sceneId = traffic.level.scene ?? 'A-001';
    const seed = Number(sceneId.slice(2)) || 1;
    const district = Math.max(0,Math.min(2,sceneId.charCodeAt(0)-65));
    const type = traffic.level.shape;
    const family = ['Capsule','Rounded Hexagon'].includes(type) ? 2 :
      ['Wide Oval','Rounded Square','Rounded Diamond'].includes(type) ? 1 : 0;
    const palettes = [
      { walk:0xe5d0b7, curb:0xf4e7cc, paving:0xc9a68c, green:0x77bc53, trim:0xe8d484 },
      { walk:0xd4c9c5, curb:0xf1e1c8, paving:0xb59f9e, green:0x6cae59, trim:0xf3bc80 },
      { walk:0xd8d5bb, curb:0xf1e6c8, paving:0xa9b092, green:0x80bd62, trim:0xf3d19c },
    ];
    const palette = palettes[district];
    const occupied = [...terminals];
    if (exitSignPosition) occupied.push(new T.Box3().setFromCenterAndSize(exitSignPosition,new T.Vector3(1.5,0,1.5)));
    const clearance = (box: T.Box3, at: T.Vector3) => Math.hypot(
      Math.max(0,box.min.x-at.x,at.x-box.max.x), Math.max(0,box.min.z-at.z,at.z-box.max.z),
    );
    const inside = (box: T.Box3) => box.min.x>cx-width/2+.48 && box.max.x<cx+width/2-.48
      && box.min.z>cz-depth/2+.48 && box.max.z<cz+depth/2-.48;
    const roadClear = (box: T.Box3, gap=1.55) => inside(box) && samples.every(sample=>clearance(box,sample)>gap);
    const free = (box: T.Box3, gap=.24) => occupied.every(other=>box.max.x+gap<other.min.x || box.min.x-gap>other.max.x
      || box.max.z+gap<other.min.z || box.min.z-gap>other.max.z);
    const rect = (x:number,z:number,w:number,d:number) =>
      new T.Box3(new T.Vector3(x-w/2,0,z-d/2),new T.Vector3(x+w/2,0,z+d/2));
    const materials = new Map<number,T.MeshStandardMaterial>();
    function tile(x:number,z:number,w:number,d:number,color:number,height=.033,surface=.151) {
      let mat=materials.get(color);
      if (!mat) {mat=new T.MeshStandardMaterial({color,roughness:.94});materials.set(color,mat);}
      const mesh=new T.Mesh(new T.BoxGeometry(w,height,d),mat);
      mesh.position.set(x,surface-height/2,z);
      mesh.receiveShadow=true;
      world.add(mesh);
      return mesh;
    }
    function sidewalk(points: readonly T.Vector3[], along:'x'|'z', offset:number) {
      if (!points.length) return;
      const at=(p:T.Vector3)=>along==='x'?p.x:p.z;
      const low=Math.min(...points.map(at))-.95, high=Math.max(...points.map(at))+.95;
      const fixed=(along==='x'?points[0].z:points[0].x)+offset;
      const pos=(mid:number)=>along==='x'?[mid,fixed] as const:[fixed,mid] as const;
      const dim=(length:number,thickness:number)=>along==='x'?[length,thickness] as const:[thickness,length] as const;
      // Build joined paving only over a continuous run of clear ground.
      const segments:number[]=[];
      for(let i=low+.3;i<=high;i+=.6) if(roadClear(rect(...pos(i),...dim(.62,.79)),1.51)) segments.push(i);
      for(let i=0;i<segments.length;){
        let j=i+1;
        while(j<segments.length && segments[j]-segments[j-1]<.65) j++;
        const length=segments[j-1]-segments[i]+.60;
        const mid=(segments[i]+segments[j-1])/2;
        tile(...pos(mid),...dim(length,.79),palette.curb,.041,.159);
        for(let k=i;k<j;k++) tile(...pos(segments[k]),...dim(.563,.64),palette.walk,.012,.171);
        if(length>3.05){
          const lamps=neighborhoodProp('lamps');
          const [x,z]=pos(mid);
          lamps.position.set(x,.169,z);
          lamps.scale.set(Math.min(1.46,length*.34),.64,.64);
          const silhouette=new T.Box3().setFromObject(lamps);
          if(roadClear(silhouette)) world.add(lamps); else releaseResources(lamps);
        }
        i=j;
      }
    }
    const trackCenter = new T.Box3().setFromPoints(pathSamples.get(circle)!).getCenter(new T.Vector3());
    const candidates:T.Vector3[]=[];
    for(let z=cz-depth/2+1.35;z<cz+depth/2-1.15;z+=1.05)
      for(let x=cx-width/2+1.35;x<cx+width/2-1.15;x+=1.05)
        if(samples.every(p=>Math.hypot(x-p.x,z-p.z)>2.05)) candidates.push(new T.Vector3(x,.148,z));
    const byCenter=(a:T.Vector3,b:T.Vector3)=>a.distanceToSquared(trackCenter)-b.distanceToSquared(trackCenter);
    const plazaChoices=[new T.Vector3(trackCenter.x,.148,trackCenter.z),...candidates.filter(p=>p.z<cz+1.9).sort(byCenter)];
    const plaza=plazaChoices.map(p=>[p,[[4.8,3.65],[3.35,2.65]].find(([w,d])=>{
      const b=rect(p.x,p.z,w,d);return roadClear(b)&&free(b,.3);
    })] as const).find(([,size])=>size);
    if(plaza?.[1]) {
      const [{x,z},[w,d]]=plaza;
      tile(x,z,w,d,palette.curb,.045,.168);
      tile(x,z,w-.2,d-.2,family===2?0xb5b8a7:palette.walk,.015,.179);
      // Joint lines make the open space read as one square rather than a platform.
      for(const dx of [-1,-.5,0,.5,1])tile(x+dx,z,.028,d-.29,palette.paving,.004,.182);
      for(const dz of [-.8,-.4,.4,.8])tile(x,z+dz,w-.29,.024,palette.paving,.004,.183);
      if(family!==2){
        const fountain=parkFountain();
        fountain.position.set(x,.181,z);
        const featureScale=w>4?.91:.72;
        fountain.scale.set(featureScale,.78,featureScale);
        world.add(fountain);
        viewBounds.push(new T.Box3().setFromObject(fountain));
        for(const side of [-1,1]) {
          tile(x+side*(w/2-.42),z,.49,d-.75,palette.paving,.065,.224);
          const flowers=neighborhoodProp('garden');
          flowers.position.set(x+side*(w/2-.42),.224,z);
          flowers.rotation.y=Math.PI/2;
          flowers.scale.set(.65,.52,.54);
          world.add(flowers);
        }
      }else{
        // Faded parking marks on a paved depot court, not another driving lane.
        for(const dx of [-1,-.45,.45,1])tile(x+dx,z,.053,1.02,palette.trim,.007,.191);
        tile(x,z-.52,2.22,.053,palette.trim,.007,.192);
        for(const dx of [-1.08,1.08])tile(x+dx,z+.66,.57,.27,palette.green,.08,.233);
      }
      occupied.push(rect(x,z,w,d));
    }

    const kit=family===0?[...assets.buildings[0],...assets.buildings[1]]:
      family===1?[...assets.buildings[1],...assets.buildings[0]]:[...assets.buildings[2],...assets.buildings[1]];
    let structures=0;
    function frontBlock(x:number,z:number,row:number) {
      const model=kit[(structures+seed+row*2+district)%kit.length].clone(true);
      const natural=new T.Box3().setFromObject(model).getSize(new T.Vector3());
      model.scale.multiplyScalar(Math.min(1,1.81/natural.x,1.45/natural.z));
      model.position.set(x,.162,z);
      const b=new T.Box3().setFromObject(model);
      const foot=b.clone().expandByVector(new T.Vector3(.16,0,.16));
      if(!roadClear(foot,1.73)||!free(foot))return false;
      const d=b.getSize(new T.Vector3());
      tile(x,z,d.x+.40,d.z+.42,palette.paving,.046,.162);
      world.add(model);viewBounds.push(b);occupied.push(foot);
      if (family!==2 && (structures+seed)%3!==0) {
        const zFront=b.max.z+.09;
        const stripe=Math.min(.17,d.x*.13);
        const awning=[0xe18360,0x5bb694,0xe3ab51][(row+district)%3];
        if (roadClear(rect(x,zFront,stripe*5,.41))) {
          for(let i=-2;i<=2;i++) {
            const panel=tile(x+i*stripe,zFront,stripe-.007,.39,i%2===0?awning:0xffe8c4,.075,.47);
            panel.rotation.x=.09;
          }
        }
      }
      structures++;
      return true;
    }
    function streetSpans() {
      const spans:T.Vector3[][]=[];
      const leftX=cx-width/2+1.76,rightX=cx+width/2-1.45;
      const topZ=cz-depth/2+1.60,lastZ=Math.min(cz+depth*.14,cz+depth/2-3.8);
      for(let z=topZ;z<=lastZ;z+=2.75){
        let run:T.Vector3[]=[];
        for(let x=leftX;x<=rightX;x+=2.05){
          const building=rect(x,z,2.08,1.76);
          const frontage=rect(x,z+1.20,1.99,.78);
          if(roadClear(building,1.72)&&free(building,.23)&&roadClear(frontage,1.54)&&free(frontage,.06)) {
            run.push(new T.Vector3(x,.152,z));
          } else if(run.length) {
            spans.push(run);run=[];
          }
        }
        if(run.length)spans.push(run);
      }
      return spans;
    }
    for(let row=0;row<3&&structures<11;row++){
      const rowZ=row===0?cz-depth*.44:row===1?cz-depth*.06:cz-depth*.23;
      const rank=(span:T.Vector3[])=>Math.min(5,span.length)*2-.83*Math.abs(span[0].z-rowZ);
      const spans=streetSpans().sort((a,b)=>rank(b)-rank(a)||a[0].z-b[0].z);
      const chosen=spans.find(span=>span.length>=2);
      if(!chosen)break;
      const n=Math.min(row===0?5:4,11-structures,chosen.length);
      const first=Math.floor((chosen.length-n)/2);
      const built=chosen.slice(first,first+n).filter(p=>frontBlock(p.x,p.z,row));
      sidewalk(built,'x',1.20);
      if(built.length){
        const start=built[0],end=built[built.length-1];
        // Reserve the pedestrian strip so later rows or trees cannot cover it.
        occupied.push(rect((start.x+end.x)/2,start.z+1.20,end.x-start.x+1.85,.82));
      }
    }
    // Tight courses can safely support a kiosk even when there is no room for a row.
    if(structures===0){
      const site=streetSpans()[0]?.[0];
      if(site&&frontBlock(site.x,site.z,0))sidewalk([site],'x',1.20);
    }

    // Small pocket parks occupy the open land that is not suitable for a building row.
    for(const anchor of [new T.Vector3(cx-width*.22,.17,cz+depth*.16),new T.Vector3(cx+width*.29,.17,cz+depth*.17)]) {
      const park=candidates.slice().sort((a,b)=>a.distanceToSquared(anchor)-b.distanceToSquared(anchor))
        .find(p=>p.distanceToSquared(anchor)<38&&roadClear(rect(p.x,p.z,3.7,2.35))&&free(rect(p.x,p.z,3.7,2.35),.42));
      if(!park)continue;
      const {x,z}=park;
      tile(x,z,3.7,2.35,palette.curb,.036,.162);
      tile(x,z,3.53,2.17,palette.green,.026,.179);
      tile(x,z,3.47,.34,palette.walk,.014,.19);
      tile(x+.24,z,.32,2.11,palette.walk,.013,.191);
      for(const [dx,dz,i] of [[-1.18,-.56,0],[1.12,.58,1],[-.45,.61,2]]) {
        const plant=z<cz-1&&i!==2?assets.scenery[0].clone(true):neighborhoodProp('garden');
        plant.position.set(x+dx,.19,z+dz);
        plant.scale.multiplyScalar(i===2?.56:.68);
        plant.rotation.y=.5*(seed+i);
        world.add(plant);
      }
      occupied.push(rect(x,z,3.7,2.35));
    }

    // Plantings belong to deliberate beds at street corners and low foreground pockets.
    const anchors=[
      new T.Vector3(cx-width/2+2.1,.148,cz-depth/2+2.05),
      new T.Vector3(cx+width/2-2.1,.148,cz-depth/2+2.05),
      new T.Vector3(cx-width/2+2.1,.148,cz+depth/2-2.05),
      new T.Vector3(cx+width/2-2.1,.148,cz+depth/2-2.05),
      ...candidates.filter(p=>p.z<cz-2.0).sort(byCenter).slice(0,3),
    ];
    let beds=0;
    for(const p of anchors){
      const bed=rect(p.x,p.z,1.8,1.22);
      if(!roadClear(bed)||!free(bed,.30))continue;
      const near=p.z>cz;
      tile(p.x,p.z,1.8,1.22,palette.curb,.04,.158);
      tile(p.x,p.z,1.65,1.07,palette.green,.029,.190);
      for(const [i,dx] of [-.5,.0,.5].entries()){
        const obj=near||i===1?neighborhoodProp('garden'):assets.scenery[0].clone(true);
        obj.position.set(p.x+dx,.183,p.z+(i===1?.13:-.09));
        obj.rotation.y=(seed+i)*.72;
        obj.scale.multiplyScalar(near?.58:i===1?.63:.73);
        const b=new T.Box3().setFromObject(obj);
        if(!roadClear(b)) {releaseResources(obj);continue;}
        world.add(obj);
        if(!near)viewBounds.push(b);
      }
      occupied.push(bed);
      if(++beds>=5)break;
    }
    // Scatter only a few low accents on safe land to keep the car silhouettes clean.
    const accentPoints=candidates.filter((_,i)=>((i*17+seed)%13)===0);
    let accents=0;
    for(const p of accentPoints){
      const prop=(accents%3===0?assets.scenery[1].clone(true):neighborhoodProp('garden'));
      prop.position.copy(p);
      prop.scale.multiplyScalar(.55);
      prop.rotation.y=(seed+accents)*.81;
      const b=new T.Box3().setFromObject(prop);
      if(!roadClear(b)||!free(b,.42)){releaseResources(prop);continue;}
      world.add(prop);occupied.push(b);
      if(++accents>=8)break;
    }
    measureFraming();
    updateView();
    resize();

  }

  function updateView() {
    camera.position.setFromSphericalCoords(DEFAULT_ORBIT.radius, pitch, DEFAULT_ORBIT.theta + yaw).add(focus);
    camera.lookAt(focus);
    camera.rotateZ(roll);
    camera.updateMatrixWorld();
  }

  const renderSize = new T.Vector2();

  function measureFraming() {
    // Fit the course from the default angle so orbiting never changes the zoom or screen pivot.
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
    for (const bounds of viewBounds) {
      for (const x of [bounds.min.x, bounds.max.x]) {
        for (const y of [bounds.min.y, bounds.max.y]) {
          for (const z of [bounds.min.z, bounds.max.z]) {
            corner.set(x, y, z).sub(focus).applyMatrix4(framingView);
            left = Math.min(left, corner.x);
            right = Math.max(right, corner.x);
            bottom = Math.min(bottom, corner.y);
            top = Math.max(top, corner.y);
          }
        }
      }
    }
    framingWidth = right - left;
    framingHeight = top - bottom;
    framingCenterX = (left + right) / 2;
    framingCenterY = (bottom + top) / 2;
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    const aspect = width / height;
    const span = (framingWidth ? Math.max(framingHeight / .91, framingWidth / (.96 * aspect)) : 16) / zoom;
    unitsPerPixel = span / height;
    camera.left = framingCenterX - span * aspect / 2 - panX;
    camera.right = framingCenterX + span * aspect / 2 - panX;
    camera.top = framingCenterY + span / 2 - panY;
    camera.bottom = framingCenterY - span / 2 - panY;
    camera.updateProjectionMatrix();
    const size = renderer.getSize(renderSize);
    if (size.x !== width || size.y !== height) renderer.setSize(width, height, false);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  const previews = new Map<Model,string>();
  function adjustView({ orbitX = 0, orbitY = 0, moveX = 0, moveY = 0, scale = 1, twist = 0,
    anchor }: {
      orbitX?: number; orbitY?: number; moveX?: number; moveY?: number; scale?: number; twist?: number;
      anchor?: { x: number; y: number };
    }) {
    yaw = (yaw - orbitX * .009) % (2 * Math.PI);
    pitch = T.MathUtils.clamp(pitch - orbitY * .006, .03, Math.PI - .03);
    roll = (roll + twist) % (2 * Math.PI);
    const nextZoom = T.MathUtils.clamp(zoom * scale, MIN_ZOOM, MAX_ZOOM);
    if (anchor && nextZoom !== zoom) {
      const bounds = container.getBoundingClientRect();
      const delta = unitsPerPixel * (zoom / nextZoom - 1);
      panX += (anchor.x - bounds.left - bounds.width / 2) * delta;
      panY -= (anchor.y - bounds.top - bounds.height / 2) * delta;
    }
    zoom = nextZoom;
    panX += moveX * unitsPerPixel;
    panY -= moveY * unitsPerPixel;
    updateView();
    resize();
  }

  return {
    adjustView,
    preview(model: Model) {
      const cached = previews.get(model);
      if (cached) return cached;
      const size = renderer.getSize(new T.Vector2());
      const display = new T.Scene();
      const camera = new T.OrthographicCamera(-1.15,1.15,.72,-.72,.1,20);
      camera.position.set(2,1.5,2.8);
      camera.lookAt(0,.30,0);
      const light = new T.DirectionalLight(0xfff2d4,2.35);
      light.position.set(2,4,2);
      display.add(assets.vehicle(model).root, light, new T.HemisphereLight(0xfff8df,0x758c80,2.1));
      renderer.setSize(160,100,false);
      renderer.render(display,camera);
      const image = renderer.domElement.toDataURL();
      renderer.setSize(size.x,size.y,false);
      previews.set(model,image);
      return image;
    },
    changeView(action: ViewAction) {
      switch (action) {
        case 'left': yaw -= Math.PI / 6; break;
        case 'right': yaw += Math.PI / 6; break;
        case 'out': zoom = Math.max(MIN_ZOOM, zoom / 1.2); break;
        case 'in': zoom = Math.min(MAX_ZOOM, zoom * 1.2); break;
        case 'reset': yaw = roll = panX = panY = 0; pitch = DEFAULT_ORBIT.phi; zoom = 1; break;
      }
      updateView();
      resize();
    },
    reset() {
      headings.clear();
      if (displayedLevel !== traffic.level.id) buildCourse();
    },
    render(reducedMotion = false) {
      if (displayedLevel !== traffic.level.id) buildCourse();

      pulse.visible = false;
      for (const car of traffic.cars) {
        let vehicle = vehicles.get(car.id);
        const visible = sampleCar(traffic.level.course, car, position, tangent);
        if (!visible) {
          if (vehicle) vehicle.root.visible = false;
          vehicle && vehicleShadows.get(vehicle)?.hide();
          continue;
        }
        if (vehicle?.model !== car.model) {
          if (vehicle) vehicleShadows.get(vehicle)?.remove();
          vehicle?.root.removeFromParent();
          vehicle = assets.vehicle(car.model);
          vehicles.set(car.id, vehicle);
          world.add(vehicle.root);
        }
        vehicle.root.visible = true;
        vehicle.paint(car.exitColor);
        const desired = Math.atan2(tangent.x, tangent.z);
        const previous = headings.get(car.id) ?? desired;
        const heading = previous + angleDelta(previous, desired);
        headings.set(car.id, heading);
        vehicle.root.position.copy(position);
        vehicle.root.rotation.set(-Math.asin(tangent.y), heading, 0, 'YXZ');
        if (traffic.level.course.bridge) {
          let shadow = vehicleShadows.get(vehicle);
          if (!shadow) {
            shadow = bridgeShadow.attach(world, vehicle.root, car.role);
            vehicleShadows.set(vehicle, shadow);
          }
          shadow.update(position, tangent, heading, car.wreckedAt !== null);
        }
        if (car.convertedAt !== null && traffic.time - car.convertedAt < .65) {
          const age = (traffic.time - car.convertedAt) / .65;
          pulse.visible = true;
          pulse.position.copy(position);
          pulse.position.y += .04;
          pulse.scale.setScalar(1 + age * .4);
          pulse.material.color.setHex(car.exitColor ?? 0x80f65d);
          pulse.material.opacity = .85 * (1 - age);
        }
        if (car.wreckedAt !== null) {
          const elapsed = reducedMotion ? CRASH_REVEAL_SECONDS : traffic.time - car.wreckedAt;
          const force = 1 - (1 - Math.min(elapsed / .22, 1)) ** 2;
          const side = car.id % 2 ? 1 : -1;
          vehicle.root.rotation.x += .10 * force;
          vehicle.root.rotation.z = side * .16 * force;
          vehicle.root.scale.set(1, 1 - .13 * force, 1);
        } else {
          vehicle.root.scale.setScalar(1);
        }
        vehicle.roll(car.travelled);
      }
      for (const effect of effects) effect.root.visible = false;
      if (!reducedMotion) {
        traffic.impacts.forEach(({ point, time }, i) => {
          const elapsed = traffic.time - time;
          if (elapsed >= CRASH_EFFECT_SECONDS) return;
          let effect = effects[i];
          if (!effect) {
            effect = effects[i] = createCrashEffect();
            scene.add(effect.root);
          }
          effect.draw(point, elapsed);
        });
      }
      renderer.render(scene, camera);
    },
    dispose() {
      observer.disconnect();
      releaseResources(scene);
      for (const resource of assets.shared) {
        (resource as T.Material | T.Texture | T.BufferGeometry).dispose();
      }
      sun.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
