import { Box3, Group, Mesh, MeshStandardMaterial, SRGBColorSpace, TextureLoader, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Model } from './traffic.ts';

const wheels = ['wheel-front-left', 'wheel-front-right', 'wheel-back-left', 'wheel-back-right'];
const axis = new Vector3(1, 0, 0);

function vehicleBody(root: Group, model: Model) {
  let body: Mesh | undefined;
  root.traverse(node => {
    if (node instanceof Mesh && (node.name === 'body' || node.name.startsWith(model))) body ??= node;
  });
  if (!body) throw new Error(`Missing body mesh for ${model}`);
  return body;
}

import { models as modelIds } from './levels.ts';
import { bodyLength } from './contact.ts';

export type Vehicle = ReturnType<Awaited<ReturnType<typeof loadAssets>>['vehicle']>;

export async function loadAssets() {
  const loader = new GLTFLoader();
  const url = (path: string) => import.meta.env.BASE_URL + 'kenney/' + path;
  const exitTexture = await new TextureLoader().loadAsync(url('cars/Textures/exit-colormap.png'));
  exitTexture.flipY = false;
  exitTexture.colorSpace = SRGBColorSpace;
  const models = await Promise.all((modelIds).map(async model => {
    const { scene } = await loader.loadAsync(url('cars/' + model + '.glb'));
    const heavy = model === 'truck' || model === 'truck-flat';
    const correction = new Group();
    correction.add(scene);
    const bounds = new Box3().setFromObject(correction);
    const size = bounds.getSize(new Vector3());
    const center = bounds.getCenter(new Vector3());
    const scale = bodyLength(heavy ? 'heavy' : 'normal') / size.z;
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
    for (const name of wheels) {
      if (!(normalized.getObjectByName(name) instanceof Mesh)) throw new Error(model + ' is missing ' + name);
    }
    const body = vehicleBody(normalized, model);
    const original = body.material as MeshStandardMaterial;
    const green = original.clone();
    green.map = exitTexture;
    const wheel = normalized.getObjectByName(wheels[0]) as Mesh;
    wheel.geometry.computeBoundingBox();
    const radius = wheel.geometry.boundingBox!.getSize(new Vector3()).y * scale / 2;
    return [model, { normalized, radius, green }] as const;
  }));
  const templates = new Map(models);
  const cone = (await loader.loadAsync(url('roads/construction-cone.glb'))).scene;

  const loadProp = async ([path, height]: readonly [string, number]) => {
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
  };
  const scenery = await Promise.all([
    ['nature/tree_pineSmallA.glb', 1.30], ['suburban/tree-small.glb', 1.15], ['nature/rock_smallA.glb', .43],
  ].map(([path,height])=>loadProp([String(path),Number(height) as number])));
  const buildings = await Promise.all([
    ['suburban', ['building-type-a','building-type-b','building-type-c','building-type-h']],
    ['commercial',['building-a','building-d','building-g']],
    ['industrial',['building-a','building-d','building-g']],
  ].map(([pack, names]) => Promise.all((names as string[]).map((name,index) =>
    loadProp([`${pack}/${name}.glb`, 1.16 + index * .16])))));
  const shared = new Set<unknown>([exitTexture]);
  for (const root of [cone, ...scenery, ...buildings.flat(), ...models.map(([, value]) => value.normalized)]) {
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
    cone, scenery, buildings, shared,
    vehicle(model: Model) {
      const { normalized, radius, green } = templates.get(model)!;
      const root = new Group();
      const mesh = normalized.clone(true);
      root.add(mesh);
      const body = vehicleBody(mesh, model);
      const original = body.material;
      const animated = wheels.map(name => mesh.getObjectByName(name)!);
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
