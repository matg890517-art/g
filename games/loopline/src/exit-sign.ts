import { Box3, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Vector3 } from 'three';
import { ROAD_WIDTH, type TrackPath } from './paths.ts';

export const EXIT_SIGN_RADIUS = .43;
export const EXIT_SIGN_CLEARANCE = ROAD_WIDTH / 2 + EXIT_SIGN_RADIUS + .53;

export function findExitSignPosition(path: TrackPath, samples: readonly Vector3[], roadBounds: Box3) {
  const at = new Vector3();
  const tangent = new Vector3();
  const side = new Vector3();
  for (let distance = 1.6; distance < path.length; distance += .40) {
    path.sample(distance, at, tangent);
    side.set(tangent.z, 0, -tangent.x).normalize();
    for (const offset of [2.05, -2.05, 2.40, -2.40, 2.75, -2.75]) {
      const spot = at.clone().addScaledVector(side, offset);
      // Keep inside the plinth margins and away from the loop, entry and exit.
      if (spot.x < roadBounds.min.x - 2.65 || spot.x > roadBounds.max.x + 2.65
        || spot.z < roadBounds.min.z - 2.5 || spot.z > roadBounds.max.z + 2.5) continue;
      if (samples.some(point => Math.hypot(point.x - spot.x, point.z - spot.z) < EXIT_SIGN_CLEARANCE)) continue;
      spot.y = .12;
      return spot;
    }
  }
  return null;
}

export function createExitSign(color: number) {
  const sign = new Group();
  const metal = new MeshStandardMaterial({ color: 0x40524b, roughness: .8 });
  const post = new Mesh(new CylinderGeometry(.056, .085, .94, 8), metal);
  post.position.y = .47;
  post.castShadow = true;
  sign.add(post);

  const backing = new Mesh(new CircleGeometry(EXIT_SIGN_RADIUS, 8, Math.PI / 8),
    new MeshBasicMaterial({ color: 0x203c33, side: DoubleSide }));
  backing.position.y = 1.10;
  const faceGeometry = new CircleGeometry(EXIT_SIGN_RADIUS - .055, 8, Math.PI / 8);
  const faceMaterial = new MeshBasicMaterial({ color, side: DoubleSide, toneMapped: false });
  for (const side of [-1, 1]) {
    const face = new Mesh(faceGeometry, faceMaterial);
    face.position.set(0, 1.10, side * .016);
    sign.add(face);
  }
  sign.add(backing);
  return sign;
}
