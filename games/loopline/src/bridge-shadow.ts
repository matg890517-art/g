import * as T from 'three';
import { bodyLength } from './contact.ts';
import type { Role } from './levels.ts';
import { ROAD_Y } from './paths.ts';

export const BRIDGE_SHADOW_MIN_RISE = .14;

export function usesBridgeContactShadow(roadY: number) {
  return roadY > ROAD_Y + BRIDGE_SHADOW_MIN_RISE;
}

// Road-height contact shading replaces the sun projection only on the raised deck.
export function createBridgeVehicleShadow() {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const radius = Math.hypot((2 * x + 1) / size - 1, (2 * y + 1) / size - 1);
      const coverage = 1 - T.MathUtils.smoothstep(radius, .38, .94);
      pixels[(y * size + x) * 4 + 3] = Math.round(coverage * 180);
    }
  }
  const map = new T.DataTexture(pixels, size, size);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const geometry = new T.PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);
  const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
  const resources = [geometry, material, map] as const;

  function attach(parent: T.Object3D, car: T.Object3D, role: Role) {
    const shadow = new T.Mesh(geometry, material);
    shadow.visible = false;
    shadow.scale.set(role === 'heavy' ? 1.02 : .96, 1, bodyLength(role) * 1.25);
    parent.add(shadow);
    const casters: T.Mesh[] = [];
    car.traverse(object => {
      if (object instanceof T.Mesh && object.castShadow) casters.push(object);
    });
    let wasRaised = false;
    return {
      update(position: T.Vector3, tangent: T.Vector3, heading: number, wrecked = false) {
        const raised = usesBridgeContactShadow(position.y);
        if (raised !== wasRaised) {
          for (const mesh of casters) mesh.castShadow = !raised;
          wasRaised = raised;
        }
        shadow.visible = raised && !wrecked;
        if (!shadow.visible) return;
        shadow.position.copy(position);
        // Match the deck tangent on climbs and descents; clear the road ribbon and its paint.
        shadow.position.y += .025;
        shadow.rotation.set(-Math.asin(tangent.y), heading, 0, 'YXZ');
      },
      hide() { shadow.visible = false; },
      remove() { shadow.removeFromParent(); },
    };
  }

  return { attach, resources };
}
