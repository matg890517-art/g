import { createCrashEffect } from './crash.ts';
import * as T from 'three';
import { angleDelta, circle, entry, RADIUS, ROAD_WIDTH, ROAD_Y, STOP_LINE, wrap, LOOP_LENGTH, type TrackPath } from './paths.ts';
import type { Traffic } from './traffic.ts';
import type { loadAssets, Vehicle } from './vehicles.ts';

const UP = new T.Vector3(0, 1, 0);
const center = new T.Vector3(-2.77, 0, 1.4);
const position = new T.Vector3();
const tangent = new T.Vector3();

function ribbon(path: TrackPath, width: number, color: number, y: number, start = 0, end = path.length,
  offset = 0, segments = 120) {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    path.sample(start + (end - start) * i / segments, position, tangent);
    for (const side of [-1, 1]) {
      const edge = offset + side * width / 2;
      vertices.push(position.x - tangent.z * edge, y, position.z + tangent.x * edge);
    }
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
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

// A low rounded plinth frames the miniature and its entry road.
function plinth(width: number, depth: number) {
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
    [new T.MeshStandardMaterial({ color: 0xa6c48b }), new T.MeshStandardMaterial({ color: 0x6c906d })],
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(-3.15, -0.52, 1.28);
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
  camera.position.copy(center).add(new T.Vector3(5, 17, 22));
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
  scene.add(ground, plinth(20.8, 17.6));

  scene.add(flatCircle(RADIUS - 0.95, 0xc0d797, 0.13));
  scene.add(flatCircle(3.38, 0xafc889, 0.145));
  scene.add(ribbon(circle, ROAD_WIDTH + 0.3, 0xe2d4a6, 0.166));
  scene.add(ribbon(entry, ROAD_WIDTH + 0.3, 0xe2d4a6, 0.167));
  scene.add(ribbon(circle, ROAD_WIDTH, 0x334651, ROAD_Y - 0.006));
  scene.add(ribbon(entry, ROAD_WIDTH, 0x334651, ROAD_Y - 0.004));
  for (const side of [-1, 1]) {
    const offset = side * (ROAD_WIDTH / 2 - 0.12);
    const circleStart = side === -1 ? 0 : 0.72;
    const circleEnd = side === -1 ? circle.length : circle.length - 3.8;
    scene.add(ribbon(circle, 0.045, 0xe4ead8, ROAD_Y + 0.004, circleStart, circleEnd, offset));
    scene.add(ribbon(entry, 0.045, 0xe4ead8, ROAD_Y + 0.006, 0, entry.length - (side === -1 ? 2.35 : 0.14), offset));
  }
  // The intermittent center marks are kept slim so vehicle spacing reads clearly.
  for (let i = 0; i < 30; i++) {
    const at = circle.length * (i + 0.5) / 30;
    if (at > 0.7 && at < circle.length - 2.65) {
      scene.add(ribbon(circle, 0.052, 0xe3c886, ROAD_Y + 0.004, at, at + 0.34, 0, 4));
    }
  }
  const stop = ribbon(entry, ROAD_WIDTH - 0.34, 0xffdb92, ROAD_Y + 0.008, STOP_LINE + 0.60, STOP_LINE + 0.73, 0, 3);
  scene.add(stop);
  for (const distance of [STOP_LINE - 0.96, STOP_LINE - 0.50]) {
    entry.sample(distance, position, tangent);
    const cone = assets.cone.clone(true);
    cone.scale.setScalar(3.45);
    cone.position.set(position.x - tangent.z * 1.08, ROAD_Y, position.z + tangent.x * 1.08);
    cone.traverse(node => { if (node instanceof T.Mesh) node.castShadow = true; });
    scene.add(cone);
  }

  // A few low plantings mark the island while leaving all traffic unobstructed.
  const shrubs = new T.DodecahedronGeometry(1, 0);
  const shrubMaterials = [0x548a57, 0x7ca260, 0x3f7854].map(color => new T.MeshStandardMaterial({ color, flatShading: true }));
  const plants = [[-2.67, 0.25, 0.41], [-2.2, 0.44, 0.53], [-1.93, 0, 0.30], [2.65, -0.52, 0.47],
    [2.83, -0.05, 0.34], [0.4, -2.88, 0.40], [-0.12, -2.92, 0.29], [-9.7, 5.37, 0.47], [-10.25, 5.42, 0.33]];
  plants.forEach(([x, z, s], i) => {
    const shrub = new T.Mesh(shrubs, shrubMaterials[i % shrubMaterials.length]);
    shrub.position.set(x, 0.13 + s * 0.47, z);
    shrub.scale.set(s, s * 0.73, s);
    shrub.rotation.y = i * 0.83;
    shrub.castShadow = true;
    scene.add(shrub);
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
  scene.add(islandMark);

  const crash = createCrashEffect();
  scene.add(crash.root);
  const vehicles = new Map<number, Vehicle>();
  const headings = new Map<number, number>();

  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    const aspect = width / height;
    const span = Math.max(13.5, 23.4 / aspect);
    camera.left = -span * aspect / 2;
    camera.right = span * aspect / 2;
    camera.top = span / 2;
    camera.bottom = -span / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    reset() {
      headings.clear();
    },
    render(crashElapsed = 0) {
      for (const car of traffic.cars) {
        let vehicle = vehicles.get(car.id);
        if (!vehicle) {
          vehicle = assets.vehicle(car.model);
          vehicles.set(car.id, vehicle);
          scene.add(vehicle.root);
        }
        if (car.phase === 'loop') circle.sample(car.distance, position, tangent);
        else entry.sample(car.phase === 'queue' ? car.distance : entry.length + car.distance, position, tangent);
        const desired = Math.atan2(tangent.x, tangent.z);
        const previous = headings.get(car.id) ?? desired;
        const heading = previous + angleDelta(previous, desired);
        headings.set(car.id, heading);
        vehicle.root.position.copy(position);
        vehicle.root.rotation.set(0, heading, 0);
        vehicle.root.scale.setScalar(1);
        vehicle.roll(car.travelled);
      }
      crash.root.visible = false;
      if (traffic.crash) {
        const [first, second] = traffic.crash;
        crash.draw(vehicles.get(first.id)!.root, vehicles.get(second.id)!.root, crashElapsed,
          wrap(second.distance - first.distance) < LOOP_LENGTH / 2);
      }
      renderer.render(scene, camera);
    },
    dispose() {
      observer.disconnect();
      const geometries = new Set<T.BufferGeometry>();
      const materials = new Set<T.Material>();
      const textures = new Set<T.Texture>();
      scene.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        geometries.add(node.geometry);
        for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
          materials.add(material);
          if (material.map) textures.add(material.map);
        }
      });
      for (const texture of textures) texture.dispose();
      for (const material of materials) material.dispose();
      for (const geometry of geometries) geometry.dispose();
      sun.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
