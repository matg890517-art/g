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
    draw(impact: Vector3, elapsed: number) {
      root.visible = elapsed < 2.2;
      if (!root.visible) return;
      root.position.copy(impact);
      root.position.y -= .24;
      const skid = Math.max(0, Math.min(elapsed / .22, 1));
      const force = 1 - (1 - skid) ** 2;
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
        mesh.material.opacity = 0.58 * Math.sin(Math.PI * phase) * Math.min(1, (2.2 - elapsed) / .6);
      });
      flash.visible = elapsed < 0.16;
      flash.position.y = 0.29;
      flash.scale.setScalar(Math.max(0, (1 - elapsed / 0.16) * 0.77));
    },
  };
}
