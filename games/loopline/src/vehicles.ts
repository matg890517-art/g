import { Box3, Group, Mesh, MeshStandardMaterial, SRGBColorSpace, TextureLoader, Vector3 } from 'three';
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
  'hatchback-sports': { forward: 0, wheelNodes: wheels, radius: 0.30 },
  police: { forward: 0, wheelNodes: wheels, radius: 0.30 },
} satisfies Record<Model, { forward: number; wheelNodes: string[]; radius: number }>;

export type Vehicle = ReturnType<Awaited<ReturnType<typeof loadAssets>>['vehicle']>;

export async function loadAssets() {
  const loader = new GLTFLoader();
  const url = (path: string) => import.meta.env.BASE_URL + 'kenney/' + path;
  const exitTexture = await new TextureLoader().loadAsync(url('cars/Textures/exit-colormap.png'));
  exitTexture.flipY = false;
  exitTexture.colorSpace = SRGBColorSpace;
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
    const body = normalized.getObjectByName('body') as Mesh;
    const original = body.material as MeshStandardMaterial;
    const green = original.clone();
    green.map = exitTexture;
    return [model, { normalized, radius: setup.radius * scale, green }] as const;
  }));
  const templates = new Map(models);
  const cone = (await loader.loadAsync(url('roads/construction-cone.glb'))).scene;

  const scenery = await Promise.all([
    ['nature/tree_pineSmallA.glb', 1.30],
    ['suburban/tree-small.glb', 1.15],
    ['nature/rock_smallA.glb', 0.43],
  ].map(async ([path, height]) => {
    const { scene } = await loader.loadAsync(url(String(path)));
    const bounds = new Box3().setFromObject(scene);
    const size = bounds.getSize(new Vector3());
    const center = bounds.getCenter(new Vector3());
    scene.position.set(-center.x, -bounds.min.y, -center.z);
    const root = new Group();
    root.add(scene);
    root.scale.setScalar(Number(height) / size.y);
    root.traverse(node => { if (node instanceof Mesh) node.castShadow = true; });
    return root;
  }));
  const shared = new Set<unknown>([exitTexture]);
  for (const root of [cone, ...scenery, ...models.map(([, value]) => value.normalized)]) {
    root.traverse(node => {
      if (!(node instanceof Mesh)) return;
      shared.add(node.geometry);
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        shared.add(material);
        if (material.map) shared.add(material.map);
      }
    });
  }
  for (const [, { green }] of models) shared.add(green);
  return {
    cone, scenery, shared,
    vehicle(model: Model) {
      const { normalized, radius, green } = templates.get(model)!;
      const root = new Group();
      const mesh = normalized.clone(true);
      root.add(mesh);
      const body = mesh.getObjectByName('body') as Mesh;
      const original = body.material;
      const animated = config[model].wheelNodes.map(name => mesh.getObjectByName(name)!);
      return {
        root,
        colorExit(active: boolean) { body.material = active ? green : original; },
        roll(distance: number) {
          const radians = (distance / radius) % (2 * Math.PI);
          for (const wheel of animated) wheel.quaternion.setFromAxisAngle(axis, radians);
        },
      };
    },
  };
}
