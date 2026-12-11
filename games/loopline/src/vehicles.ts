import { Box3, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Model } from './traffic.ts';
import { paintTexture } from './vehicle-paint.ts';

const wheels = ['wheel-front-left', 'wheel-front-right', 'wheel-back-left', 'wheel-back-right'];
const axis = new Vector3(1, 0, 0);

import { models as modelIds } from './levels.ts';
import { bodyLength } from './contact.ts';

export type Vehicle = ReturnType<Awaited<ReturnType<typeof loadAssets>>['vehicle']>;

const sceneryAssets = [
  ['nature/tree_pineSmallA.glb', 2.75], ['suburban/tree-small.glb', 2.25], ['nature/rock_smallA.glb', .43],
] as const;
const buildingAssets = [
  ['suburban', ['building-type-a', 'building-type-b', 'building-type-c', 'building-type-h']],
  ['commercial', ['building-a', 'building-d', 'building-g']],
  ['industrial', ['building-a', 'building-d', 'building-g']],
] as const;

export async function loadAssets(onProgress?: (loaded: number, total: number) => void) {
  const loader = new GLTFLoader();
  const total = modelIds.length + 1 + sceneryAssets.length
    + buildingAssets.reduce((count, [, names]) => count + names.length, 0);
  let loaded = 0;
  const loadModel = async (path: string) => {
    const { scene } = await loader.loadAsync(import.meta.env.BASE_URL + 'kenney/' + path);
    onProgress?.(++loaded, total);
    return scene;
  };
  const models = await Promise.all((modelIds).map(async model => {
    const scene = await loadModel('cars/' + model + '.glb');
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
    const wheel = normalized.getObjectByName(wheels[0]) as Mesh;
    wheel.geometry.computeBoundingBox();
    const radius = wheel.geometry.boundingBox!.getSize(new Vector3()).y * scale / 2;
    return [model, { normalized, radius }] as const;
  }));
  const templates = new Map(models);
  const cone = await loadModel('roads/construction-cone.glb');

  const loadProp = async ([path, height]: readonly [string, number]) => {
    const scene = await loadModel(path);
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
  const scenery = await Promise.all(sceneryAssets.map(loadProp));
  const buildings = await Promise.all(buildingAssets.map(([pack, names]) => Promise.all(names.map((name, index) =>
    loadProp([`${pack}/${name}.glb`, (pack === 'suburban' ? 2.25 : 3.1) + index * .25])))));
  const shared = new Set<unknown>();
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
  const paintMaterials = new Map<string, MeshStandardMaterial>();
  return {
    cone, scenery, buildings, shared,
    vehicle(model: Model) {
      const { normalized, radius } = templates.get(model)!;
      const root = new Group();
      const mesh = normalized.clone(true);
      root.add(mesh);
      const animated = wheels.map(name => mesh.getObjectByName(name)!);
      const panels: { mesh: Mesh; original: MeshStandardMaterial }[] = [];
      mesh.traverse(node => {
        if (node instanceof Mesh && node.material instanceof MeshStandardMaterial && node.material.map
          && /^(body$|door|spoiler$|kart-)/.test(node.name)) {
          panels.push({ mesh: node, original: node.material });
        }
      });
      let currentPaint: number | null = null;
      return {
        root, model,
        paint(color: number | null) {
          if (color === currentPaint) return;
          currentPaint = color;
          for (const { mesh: panel, original } of panels) {
            if (color === null) {
              panel.material = original;
              continue;
            }
            const key = `${model}:${original.id}:${color}`;
            let painted = paintMaterials.get(key);
            if (!painted) {
              painted = original.clone();
              painted.map = paintTexture(original.map!, model, color);
              paintMaterials.set(key, painted);
              shared.add(painted);
              shared.add(painted.map);
            }
            panel.material = painted;
          }
        },
        roll(distance: number) {
          const radians = (distance / radius) % (2 * Math.PI);
          for (const wheel of animated) wheel.quaternion.setFromAxisAngle(axis, radians);
        },
      };
    },
  };
}
