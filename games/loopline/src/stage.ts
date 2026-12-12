import { createExitSign, findExitSignPosition } from './exit-sign.ts';
import { exitColor } from './exit-colors.ts';
import { sampleCar } from './contact.ts';
import { CRASH_EFFECT_SECONDS, CRASH_REVEAL_SECONDS, createCrashEffect } from './crash.ts';
import * as T from 'three';
import { angleDelta, RADIUS, ROAD_WIDTH, ROAD_Y, type TrackPath } from './paths.ts';
import type { Model, Traffic } from './traffic.ts';
import type { loadAssets, Vehicle } from './vehicles.ts';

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
    [new T.MeshStandardMaterial({ color: 0x98d42c }), new T.MeshStandardMaterial({ color: 0x25751d })],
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
      const outer = flatCircle(RADIUS - .95, 0xabe64a, .13);
      const inner = flatCircle(3.38, 0x96d73b, .145);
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

    // A few low plantings mark the island while leaving all traffic unobstructed.
    if (isStarter) {
      const shrubs = new T.DodecahedronGeometry(1, 0);
      const shrubMaterials = [0x60b339, 0x85d440, 0x369037].map(color => new T.MeshStandardMaterial({ color, flatShading: true }));
      const plants = [[-2.67, 0.25, 0.41], [-2.2, 0.44, 0.53], [-1.93, 0, 0.30], [2.65, -0.52, 0.47],
        [2.83, -0.05, 0.34], [0.4, -2.88, 0.40], [-0.12, -2.92, 0.29], [-9.7, 5.37, 0.47], [-10.25, 5.42, 0.33]];
      plants.forEach(([x, z, s], i) => {
        const shrub = new T.Mesh(shrubs, shrubMaterials[i % shrubMaterials.length]);
        shrub.position.set(x, 0.13 + s * 0.47, z);
        shrub.scale.set(s, s * 0.73, s);
        shrub.rotation.y = i * 0.83;
        shrub.castShadow = true;
        world.add(shrub);
      });

      const islandMark = new T.Group();
      islandMark.position.y = 0.149;
      for (const offset of [-0.41, 0.41]) {
        const mark = new T.Mesh(
          new T.TorusGeometry(0.63, 0.06, 6, 36),
          new T.MeshStandardMaterial({ color: 0xd7e5ae }),
        );
        mark.rotation.x = -Math.PI / 2;
        mark.scale.z = 0.05;
        mark.position.x = offset;
        islandMark.add(mark);
      }
      world.add(islandMark);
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
    const seed = Number(sceneId.slice(2));
    const district = sceneId.charCodeAt(0) - 65;
    const type = traffic.level.shape;
    const family = ['Capsule','Rounded Hexagon'].includes(type) ? 2 :
      ['Wide Oval','Rounded Square','Rounded Diamond'].includes(type) ? 1 : 0;
    const palettes = [0xf0d6a9,0xf1cbad,0xd3dfbf];
    const paved = new T.MeshStandardMaterial({ color: palettes[district], roughness: .96 });
    const pad = new T.BoxGeometry(1, .025, 1);
    const candidates: T.Vector3[] = [];
    for (let z = cz - depth / 2 + 2.0; z < cz + depth / 2 - 1.6; z += 1.58) {
      for (let x = cx - width / 2 + 1.7; x < cx + width / 2 - 1.6; x += 1.63) {
        candidates.push(new T.Vector3(x + .13 * Math.sin(seed + z), .135, z));
      }
    }
    // Scene IDs vary the composition without changing the playable routes.
    const rank = (point: T.Vector3) => Math.sin(point.x * 47 + point.z * 29 + seed * 17);
    const land = candidates.filter(point => samples.every(sample => Math.hypot(point.x-sample.x,point.z-sample.z)>1.75));
    const occupied = [...terminals];
    if (exitSignPosition) {
      occupied.push(new T.Box3().setFromCenterAndSize(exitSignPosition, new T.Vector3(1.5, 0, 1.5)));
    }
    const clearance = (box: T.Box3, point: T.Vector3) => Math.hypot(
      Math.max(0, box.min.x - point.x, point.x - box.max.x),
      Math.max(0, box.min.z - point.z, point.z - box.max.z),
    );
    const fits = (box: T.Box3) => box.min.x > cx - width / 2 + .4 && box.max.x < cx + width / 2 - .4
      && box.min.z > cz - depth / 2 + .4 && box.max.z < cz + depth / 2 - .4
      && samples.every(sample => clearance(box, sample) > 1.55)
      && occupied.every(other => box.max.x + .45 < other.min.x || box.min.x - .45 > other.max.x
        || box.max.z + .45 < other.min.z || box.min.z - .45 > other.max.z);
    let buildings = 0;
    const districtModels = [...assets.buildings[family], ...assets.buildings[1], ...assets.buildings[0]];
    const lots = land.filter(point => point.z < cz + depth * .36 && samples.every(sample =>
      Math.hypot(point.x-sample.x,point.z-sample.z) > 2.65)).sort((a,b) => a.z * .05 + rank(a) - b.z * .05 - rank(b));
    for (const lot of lots) {
      const building = districtModels[(buildings + seed + district) % districtModels.length].clone(true);
      building.position.copy(lot);
      building.rotation.y = district === 1 ? Math.PI/2 : 0;
      const block = new T.Box3().setFromObject(building);
      const size = block.getSize(new T.Vector3());
      const footprint = block.clone().expandByVector(new T.Vector3(.31, 0, .31));
      if (!fits(footprint) || samples.some(sample =>
        sample.z < footprint.max.z && sample.z > footprint.min.z - 3 &&
        sample.x > footprint.min.x - .7 && sample.x < footprint.max.x + .7)) continue;
      const square = new T.Mesh(pad,paved);
      square.position.copy(lot);
      square.position.y -= .012;
      square.scale.set(size.x+.62,1,size.z+.58);
      square.receiveShadow = true;
      world.add(square, building);
      occupied.push(footprint);
      viewBounds.push(block);
      if (++buildings >= 8 + district) break;
    }
    const trackCenter = new T.Box3().setFromPoints(pathSamples.get(circle)!).getCenter(new T.Vector3());
    const theme = ({
      Circle: [0xddd4b5, 1.5, 1.15, 32], 'Wide Oval': [0xb0c794, 2.1, .66, 32],
      'Tall Oval': [0xc5d09d, .84, 1.8, 24], 'Rounded Square': [0xc3c3af, 1.5, 1.5, 4],
      Capsule: [0xa9ada1, 2.0, .90, 4], 'Figure Eight': [0xadd09b, .84, .72, 24],
      'Rounded Diamond': [0xd6c99e, 1.3, 1.3, 4], Keyhole: [0xd4c9ae, 1.65, 1.1, 12],
      'Rounded Triangle': [0xbcd19d, 1.4, 1.15, 3], 'Rounded Hexagon': [0xb0c4af, 1.5, 1.12, 6],
      Teardrop: [0x86b7bc, 1.7, 1.05, 32], 'Three-lobed Clover': [0xb3cc9d, 1.0, .84, 24],
    } as Record<string, number[]>)[type];
    if (theme) {
      const [color, sx, sz, corners] = theme;
      const radius = Math.max(sx, sz, 1.14);
      const focal = land.filter(site => occupied.every(box => clearance(box, site) > radius + .4)
        && samples.every(sample => Math.hypot(site.x-sample.x,site.z-sample.z)>radius+1.6))
        .sort((a,b)=>a.distanceTo(trackCenter)-b.distanceTo(trackCenter))[0];
      if (focal) {
        const border = flatCircle(1,0xdfd8b6,.144);
        const feature = new T.Mesh(new T.CircleGeometry(1,corners),new T.MeshStandardMaterial({color,roughness:.96}));
        feature.rotation.x = -Math.PI/2;
        feature.position.set(focal.x,.151,focal.z);
        feature.scale.set(sx,sz,1);
        border.position.set(focal.x,.145,focal.z);
        border.scale.set(sx+.18,sz+.18,1);
        if (corners >= 12 || type === 'Rounded Triangle') {
          border.geometry.dispose();
          border.material.dispose();
          feature.geometry.dispose();
          feature.material.dispose();
          const fountain = parkFountain();
          fountain.position.copy(focal);
          world.add(fountain);
          viewBounds.push(new T.Box3().setFromObject(fountain));
        } else world.add(border, feature);
        occupied.push(new T.Box3().setFromCenterAndSize(focal, new T.Vector3(2 * radius, 0, 2 * radius)));
        if (family === 2) {
          const stripe = new T.BoxGeometry(.06,.013,.47);
          const paint = new T.MeshStandardMaterial({color:0xe9ebd9});
          for (const side of [-1,0,1]) {
            const marker = new T.Mesh(stripe,paint);
            marker.position.set(focal.x+side*.40,.16,focal.z);
            world.add(marker);
          }
        }
      }
    }
    const lowProps = land.sort((a,b)=>rank(a)-rank(b));
    let props = 0;
    for (const spot of lowProps) {
      const kind = (props + seed) % 5;
      const prop = kind < 2 ? assets.scenery[kind].clone(true)
        : neighborhoodProp(kind === 2 ? 'children' : kind === 3 ? 'tree' : 'garden');
      prop.position.copy(spot);
      prop.rotation.y = rank(spot) * Math.PI;
      const block = new T.Box3().setFromObject(prop);
      const tall = block.max.y - block.min.y > 1;
      // Place trees behind or beside the course so they do not hide approaching cars.
      if (tall && samples.some(sample => sample.z < spot.z && spot.z - sample.z < 3.8
        && Math.abs(sample.x - spot.x) < 1.7)) { releaseResources(prop); continue; }
      if (!fits(block)) { releaseResources(prop); continue; }
      world.add(prop);
      occupied.push(block);
      viewBounds.push(block);
      if (++props >= 30 + district * 4) break;
    }
    if (!buildings) { pad.dispose(); paved.dispose(); }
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
          continue;
        }
        if (vehicle?.model !== car.model) {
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
