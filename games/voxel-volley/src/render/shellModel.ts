/**
 * Flying shots in blocks: a shell (brass case, copper band, stepped steel nose with a red tip, a
 * glowing tracer at the base) and a rocket (white body with a red band, stepped red nose, four fins,
 * a nozzle and a flickering flame). Both point along +z (the view turns them to face their flight)
 * and roll as they fly.
 */
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, type Material } from "three";
import { blockTexture } from "./voxelMesh";

export interface ShotView {
  root: Group;
  /** Rolls around the flight line. */
  spin: Group;
  /** Rocket flame (null for shells): scaled each frame for a flicker. */
  flame: Mesh | null;
}

export class ShotKit {
  private box = new BoxGeometry(1, 1, 1);
  private mats = new Map<number, Material>();

  private mat(color: number, glow = false): Material {
    const key = color + (glow ? 0x1000000 : 0);
    let m = this.mats.get(key);
    if (!m) {
      m = glow ? new MeshBasicMaterial({ color, toneMapped: false }) : new MeshLambertMaterial({ color, map: blockTexture(0.7) });
      this.mats.set(key, m);
    }
    return m;
  }

  private part(into: Group, color: number, sx: number, sy: number, sz: number, z: number, glow = false, x = 0, y = 0) {
    const m = new Mesh(this.box, this.mat(color, glow));
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = !glow;
    into.add(m);
    return m;
  }

  shell(): ShotView {
    const root = new Group();
    const spin = new Group();
    root.add(spin);
    this.part(spin, 0xe0a83c, 0.3, 0.3, 0.42, -0.08); // brass case
    this.part(spin, 0xc8902e, 0.32, 0.32, 0.06, -0.26); // case rim
    this.part(spin, 0xb8642a, 0.34, 0.34, 0.07, 0.16); // copper driving band
    this.part(spin, 0x6a6a78, 0.26, 0.26, 0.14, 0.26); // steel nose, three steps
    this.part(spin, 0x6a6a78, 0.18, 0.18, 0.12, 0.38);
    this.part(spin, 0xe8402e, 0.1, 0.1, 0.09, 0.48); // red tip
    this.part(spin, 0xffc65a, 0.2, 0.2, 0.06, -0.31, true); // tracer
    return { root, spin, flame: null };
  }

  rocket(): ShotView {
    const root = new Group();
    const spin = new Group();
    root.add(spin);
    this.part(spin, 0xf2f2f6, 0.3, 0.3, 0.72, 0); // body
    this.part(spin, 0xe8402e, 0.32, 0.32, 0.1, 0.18); // red band
    this.part(spin, 0xe8402e, 0.24, 0.24, 0.14, 0.43); // stepped red nose
    this.part(spin, 0xe8402e, 0.15, 0.15, 0.12, 0.56);
    this.part(spin, 0xffd24a, 0.08, 0.08, 0.07, 0.65);
    // Four fins at the tail.
    this.part(spin, 0xe8402e, 0.66, 0.05, 0.24, -0.26);
    this.part(spin, 0xe8402e, 0.05, 0.66, 0.24, -0.26);
    this.part(spin, 0x3a3a44, 0.2, 0.2, 0.1, -0.41); // nozzle
    const flame = this.part(spin, 0xffa030, 0.18, 0.18, 0.3, -0.6, true);
    this.part(spin, 0xfff0b0, 0.1, 0.1, 0.18, -0.52, true); // white-hot core
    return { root, spin, flame };
  }

  dispose() {
    this.box.dispose();
    for (const m of this.mats.values()) m.dispose();
    this.mats.clear();
  }
}
