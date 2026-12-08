// The drawn bat never goes through the table, and it leans with its side position.
import { describe, expect, it } from 'vitest';
import { Euler, Matrix4, Vector3 } from 'three';
import * as C from '../src/core/constants';
import { BatPose, batParts, poseBat } from '../src/render/stage';

/** Lowest point of the real bat mesh that is over the table, after posing (settled: the smoothing has caught up). */
function lowestOverTable(x: number, y: number, z: number, pitch: number, yaw: number, roll: number, openSign: number) {
  const rot = new Euler();
  const pose: BatPose = { roll: 0, open: 0 };
  let lift = 0;
  for (let i = 0; i < 2; i++) lift = poseBat(rot, pose, x, y, z, pitch, yaw, roll, openSign, 0.2); // a long step settles the smoothing
  const m = new Matrix4().makeRotationFromEuler(rot).setPosition(x, y + lift, z);
  const v = new Vector3();
  let low = Infinity;
  for (const g of Object.values(batParts())) {
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      if (Math.abs(v.x) <= C.HALF_W && Math.abs(v.z) <= C.HALF_L) low = Math.min(low, v.y);
    }
  }
  return { low, lift, open: Math.abs(rot.x - pitch), roll: rot.z };
}

describe('drawn bat and the table', () => {
  it('no part of either bat goes into the table, at any spot, height or lean', () => {
    for (let x = -1.3; x <= 1.3; x += 0.1) {
      for (let z = 0.55; z <= 1.6; z += 0.1) {
        for (const h of [-0.12, 0, 0.1, 0.25, 0.5]) {
          const roll = -Math.max(-1.05, Math.min(1.05, x * 0.9));
          const r = lowestOverTable(x, C.TABLE_Y + h, z, -0.25, 0, roll, -1);
          expect(r.low, `you x=${x.toFixed(1)} z=${z.toFixed(2)} h=${h}`).toBeGreaterThan(C.TABLE_Y - 1e-6);
          const c = lowestOverTable(x, C.TABLE_Y + h, -z, 0.25, Math.PI, -roll, 1);
          expect(c.low, `cpu x=${x.toFixed(1)} z=${(-z).toFixed(2)} h=${h}`).toBeGreaterThan(C.TABLE_Y - 1e-6);
        }
      }
    }
  }, 60_000);
  it('a bat off the table is left where the game puts it', () => {
    const r = lowestOverTable(0.3, C.TABLE_Y + 0.05, C.HALF_L + 0.45, -0.25, 0, -0.27, -1);
    expect(r.lift).toBe(0);
    expect(r.open).toBeLessThan(1e-6);
  });
  it('over the table, a low bat tilts open before it lifts', () => {
    const r = lowestOverTable(0, C.TABLE_Y + 0.1, 1.0, -0.25, 0, 0, -1);
    expect(r.open).toBeGreaterThan(0.3);
    expect(r.lift).toBeLessThan(0.08);
  });
  it('leans outward with its side position', () => {
    const rot = new Euler();
    const pose: BatPose = { roll: 0, open: 0 };
    for (let i = 0; i < 60; i++) poseBat(rot, pose, 0.6, C.TABLE_Y + 0.4, 1.8, -0.25, 0, -0.54, -1, 1 / 30);
    const top = new Vector3(0, 1, 0).applyEuler(rot);
    expect(top.x).toBeGreaterThan(0.4); // right of centre: the blade's top leans right
  });
});
