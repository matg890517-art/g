import {
  Color, DodecahedronGeometry, Group, IcosahedronGeometry, InstancedMesh, Mesh,
  MeshBasicMaterial, Object3D, Vector3,
} from 'three';

export const CRASH_REVEAL_SECONDS = .7;
export const CRASH_EFFECT_SECONDS = 2.2;
const SPARK_COUNT = 56;
const FLAME_COUNT = 12;

export function createCrashEffect() {
  const root = new Group();
  root.visible = false;
  const shape = new DodecahedronGeometry(1, 0);
  const sparks = new InstancedMesh(new IcosahedronGeometry(1, 0), new MeshBasicMaterial(), SPARK_COUNT);
  const flames = new InstancedMesh(shape, new MeshBasicMaterial(), FLAME_COUNT);
  sparks.frustumCulled = flames.frustumCulled = false;
  const smoke = Array.from({ length: 6 }, () => new Mesh(shape, new MeshBasicMaterial({
    color: 0x4c4341, transparent: true, depthWrite: false,
  })));
  const flash = new Mesh(shape, new MeshBasicMaterial({ color: 0xffdd82 }));
  root.add(sparks, flames, ...smoke, flash);
  const dummy = new Object3D();
  const tint = new Color();
  const cooled = new Color(0x853423);
  const embers = Array.from({ length: SPARK_COUNT }, (_, i) => {
    // Distribute the burst evenly around the impact, with several heights and speeds.
    const angle = i * Math.PI * (3 - Math.sqrt(5));
    const speed = 1.45 + (i % 9) * .31;
    return { angle, speed, lift: 1.45 + (i % 7) * .33, life: .52 + (i % 6) * .115 };
  });

  return {
    root,
    draw(impact: Vector3, elapsed: number) {
      root.visible = elapsed < CRASH_EFFECT_SECONDS;
      if (!root.visible) return;
      root.position.copy(impact);
      root.position.y -= .19;
      embers.forEach(({ angle, speed, lift, life }, i) => {
        const t = Math.min(elapsed, life);
        const size = (.033 + (i % 3) * .018) * Math.max(0, 1 - t / life);
        dummy.position.set(Math.cos(angle) * speed * t, Math.max(.025, .12 + lift * t - 3.8 * t * t),
          Math.sin(angle) * speed * t);
        dummy.rotation.set(angle + t * 7, t * 8, angle);
        dummy.scale.set(size, size * (i % 4 ? 2.1 : 1), size);
        dummy.updateMatrix();
        sparks.setMatrixAt(i, dummy.matrix);
        tint.set(i % 3 === 0 ? 0xffdc64 : 0xff8c25).lerp(cooled, t / life);
        sparks.setColorAt(i, tint);
      });
      const heat = Math.max(0, 1 - elapsed / .72);
      flames.visible = heat > 0;
      if (flames.visible) {
        for (let i = 0; i < FLAME_COUNT; i++) {
          const angle = i * 2.4;
          const spread = (.10 + elapsed * .55) * (1 + i % 3 * .22);
          const size = (.17 + (i % 4) * .055) * Math.sqrt(heat) * (1 + .14 * Math.sin(elapsed * 33 + i));
          dummy.position.set(Math.cos(angle) * spread, .15 + (i % 4) * .105 + elapsed * .55, Math.sin(angle) * spread);
          dummy.rotation.set(.25 * Math.sin(angle), angle + elapsed * 2, .32 * Math.cos(angle));
          dummy.scale.set(size, size * 1.85, size);
          dummy.updateMatrix();
          flames.setMatrixAt(i, dummy.matrix);
          flames.setColorAt(i, tint.set(i % 3 === 0 ? 0xffd85b : i % 3 === 1 ? 0xff7826 : 0xe94712));
        }
        flames.instanceMatrix.needsUpdate = true;
        if (flames.instanceColor) flames.instanceColor.needsUpdate = true;
      }
      sparks.instanceMatrix.needsUpdate = true;
      if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
      smoke.forEach((mesh, i) => {
        const phase = Math.max(0, (elapsed - i * .075) / CRASH_EFFECT_SECONDS);
        mesh.position.set(Math.sin(i * 2) * .28 + .48 * phase, .26 + phase * 1.45, Math.cos(i * 2) * .27);
        mesh.scale.setScalar(.15 + phase * .36);
        mesh.rotation.y = i + phase;
        mesh.material.opacity = .52 * Math.sin(Math.PI * phase) * Math.min(1, (CRASH_EFFECT_SECONDS - elapsed) / .55);
      });
      flash.visible = elapsed < .14;
      flash.position.y = .25;
      flash.scale.setScalar(Math.max(0, (1 - elapsed / .14) * .75));
    },
  };
}
