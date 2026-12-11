import {
  BoxGeometry, DodecahedronGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3,
} from 'three';

export const CRASH_REVEAL_SECONDS = 0.7;

export function createCrashEffect() {
  const root = new Group();
  root.visible = false;
  const fragment = new BoxGeometry(0.18, 0.10, 0.13);
  const steel = new MeshStandardMaterial({ color: 0x303137, roughness: 0.95 });
  const fragments = Array.from({ length: 7 }, () => new Mesh(fragment, steel));
  const puff = new DodecahedronGeometry(1, 0);
  const smoke = Array.from({ length: 5 }, () => new Mesh(puff, new MeshBasicMaterial({
    color: 0x454149, transparent: true, depthWrite: false,
  })));
  const flash = new Mesh(puff, new MeshBasicMaterial({ color: 0xffa63f }));
  root.add(...fragments, ...smoke, flash);

  return {
    root,
    draw(first: Group, second: Group, elapsed: number, impact: Vector3) {
      root.visible = true;
      root.position.copy(impact);
      root.position.y -= .24;
      const skid = Math.min(elapsed / 0.22, 1);
      const force = 1 - (1 - skid) ** 2;
      for (const [i, car] of [first, second].entries()) {
        const side = i === 0 ? -1 : 1;
        const heading = car.rotation.y;
        const rear = (impact.x - car.position.x) * Math.sin(heading)
          + (impact.z - car.position.z) * Math.cos(heading) > 0;
        car.position.x += Math.cos(heading) * side * 0.33 * force;
        car.position.z -= Math.sin(heading) * side * 0.33 * force;
        car.position.y += 0.14 * force;
        car.rotation.set((rear ? 0.27 : -0.15) * force, heading + side * 0.54 * force, side * 0.42 * force, 'YXZ');
        car.scale.set(1 + 0.12 * force, 1 - 0.32 * force, 1 - 0.23 * force);
      }
      fragments.forEach((mesh, i) => {
        const angle = i * 2.4;
        const distance = (0.42 + i * 0.10) * force;
        mesh.position.set(Math.cos(angle) * distance, 0.055 + Math.sin(Math.PI * skid) * (0.22 + i * 0.04), Math.sin(angle) * distance);
        mesh.rotation.set(i * 0.62, angle + force * 2, force * i);
      });
      smoke.forEach((mesh, i) => {
        const phase = ((elapsed + i * 0.23) % 1.15) / 1.15;
        mesh.position.set(Math.sin(i * 2) * 0.22 + 0.32 * phase, 0.22 + phase * 1.25, Math.cos(i * 2) * 0.22);
        mesh.scale.setScalar(0.12 + phase * 0.26);
        mesh.rotation.y = i + phase;
        mesh.material.opacity = 0.58 * Math.sin(Math.PI * phase);
      });
      flash.visible = elapsed < 0.16;
      flash.position.y = 0.29;
      flash.scale.setScalar(Math.max(0, (1 - elapsed / 0.16) * 0.77));
    },
  };
}
