import { Box3, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CAR_LENGTH } from './paths.ts';
import type { Model } from './traffic.ts';

const wheels = ['wheel-front-left', 'wheel-front-right', 'wheel-back-left', 'wheel-back-right'];
const axis = new Vector3(1, 0, 0);

// GLB front wheel nodes sit on +Z. All four road wheels have an X axle
// and a 0.30-unit radius. The SUV's body-mounted spare is intentionally excluded.
const config = {
  sedan: { forward: 0, wheelNodes: wheels, radius: 0.30 },
  taxi: { forward: 0, wheelNodes: wheels, radius: 0.30 },
  suv: { forward: 0, wheelNodes: wheels, radius: 0.30 },
  police: { forward: 0, wheelNodes: wheels, radius: 0.30 },
} satisfies Record<Model, { forward: number; wheelNodes: string[]; radius: number }>;

export type Vehicle = ReturnType<Awaited<ReturnType<typeof loadAssets>>['vehicle']>;

export async function loadAssets() {
  const loader = new GLTFLoader();
  const url = (path: string) => import.meta.env.BASE_URL + 'kenney/' + path;
  const models = await Promise.all((Object.keys(config) as Model[]).map(async model => {
    const { scene } = await loader.loadAsync(url('cars/' + model + '.glb'));
    const setup = config[model];
    const correction = new Group();
    correction.rotation.y = setup.forward;
    correction.add(scene);
    const bounds = new Box3().setFromObject(correction);
    const size = bounds.getSize(new Vector3());
    const center = bounds.getCenter(new Vector3());
    const scale = CAR_LENGTH / size.z;
    const normalized = new Group();
    normalized.add(correction);
    normalized.scale.setScalar(scale);
    correction.position.set(-center.x, -bounds.min.y, -center.z);
    normalized.traverse(node => {
      if (node instanceof Mesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    for (const name of setup.wheelNodes) {
      if (!(normalized.getObjectByName(name) instanceof Mesh)) throw new Error(model + ' is missing ' + name);
    }
    return [model, { normalized, radius: setup.radius * scale }] as const;
  }));
  const templates = new Map(models);
  const cone = (await loader.loadAsync(url('roads/construction-cone.glb'))).scene;

  return {
    cone,
    vehicle(model: Model) {
      const { normalized, radius } = templates.get(model)!;
      const root = new Group();
      const mesh = normalized.clone(true);
      root.add(mesh);
      const animated = config[model].wheelNodes.map(name => mesh.getObjectByName(name)!);
      return {
        root,
        roll(distance: number) {
          const radians = (distance / radius) % (2 * Math.PI);
          for (const wheel of animated) wheel.quaternion.setFromAxisAngle(axis, radians);
        },
      };
    },
  };
}
