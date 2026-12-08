// SVG rigs: each character is a set of traced SVG parts (tools/rig/build_rig.py) that turn around
// their joints. A pose gives each part an angle, an offset and a scale; forward kinematics places
// the parts every frame, like a Spine skeleton built in code.
import Phaser from "phaser";
import RIG_META from "../../public/rig/rig.json";

export interface PartMeta { x: number; y: number; w: number; h: number; pivot: [number, number]; parent: string | null }
export interface RigMeta { height: number; src: [number, number]; order: string[]; parts: Record<string, PartMeta> }
export type RigName = "pip" | "rumble" | "watchman" | "watchmanAsleep";
export interface PartPose { r?: number; x?: number; y?: number; sx?: number; sy?: number }
export type Pose = Record<string, PartPose>;

/** Where each character stands (its feet) in source pixels, and a few points the game uses. */
export const RIG_POINTS = {
  pip: { feet: [520, 884], eyes: [[735, 488, 52, 64], [848, 455, 13, 24]], lid: 0x33c7c2 },
  rumble: { feet: [497, 962], eyes: [[547, 305, 30, 40], [636, 305, 27, 40]], lid: 0x2a1c1c },
  watchman: { feet: [445, 986], eyes: [[478, 322, 36, 30], [585, 318, 30, 26]], lid: 0xf0b48c, lens: [848, 566] },
  watchmanAsleep: { feet: [512, 978], eyes: [], lid: 0 },
} as const;

/** Texture resolution: about 3× the on-screen size, so zoomed phones stay sharp. */
const RES = 3;

export function preloadRigs(scene: Phaser.Scene) {
  // the 4 KB index is bundled: queueing the parts from a loader callback left the loader idle
  // for many seconds before it fetched them
  const meta = RIG_META as unknown as Record<RigName, RigMeta>;
  if (!scene.cache.json.exists("rig-meta")) scene.cache.json.add("rig-meta", meta);
  for (const name of Object.keys(meta) as RigName[]) {
    const m = meta[name];
    const k = (m.height / contentHeight(m)) * RES;
    for (const p of m.order) scene.load.svg(`rig-${name}-${p}`, `rig/${name}/${p}.svg`, { scale: k });
  }
}

export function hasRigs(scene: Phaser.Scene) {
  const meta = scene.cache.json.get("rig-meta") as Record<RigName, RigMeta> | undefined;
  if (!meta) return false;
  return (Object.keys(meta) as RigName[]).every((n) => meta[n].order.every((p) => scene.textures.exists(`rig-${n}-${p}`)));
}

function contentHeight(m: RigMeta) {
  let y0 = Infinity, y1 = -Infinity;
  for (const p of Object.values(m.parts)) { y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y + p.h); }
  return y1 - y0;
}

interface World2 { x: number; y: number; a: number; sx: number; sy: number }

export class Rig {
  readonly holder: Phaser.GameObjects.Container;
  private imgs: Record<string, Phaser.GameObjects.Image> = {};
  readonly meta: RigMeta;
  readonly k: number; // level px per source px
  private world: Record<string, World2> = {};
  private feet: readonly number[];
  private depthOrder: string[];
  face = 1;

  constructor(scene: Phaser.Scene, readonly name: RigName) {
    const all = scene.cache.json.get("rig-meta") as Record<RigName, RigMeta>;
    this.meta = all[name];
    this.k = this.meta.height / contentHeight(this.meta);
    this.feet = RIG_POINTS[name].feet;
    this.holder = scene.add.container(0, 0);
    this.depthOrder = this.meta.order;
    for (const p of this.meta.order) {
      const pm = this.meta.parts[p];
      const img = scene.add.image(0, 0, `rig-${name}-${p}`);
      // origin at the joint; texture size is the SVG size × scale, so use relative origin
      img.setOrigin((pm.pivot[0] - pm.x) / pm.w, (pm.pivot[1] - pm.y) / pm.h);
      img.setDisplaySize(pm.w, pm.h);
      (img as unknown as { baseSX: number; baseSY: number }).baseSX = img.scaleX;
      (img as unknown as { baseSX: number; baseSY: number }).baseSY = img.scaleY;
      this.imgs[p] = img;
      this.holder.add(img);
    }
    this.holder.setScale(this.k);
  }

  /** Puts the rig's feet at (x, y) in level pixels, facing 1 (right) or -1 (left); flip in 0..1 for turning. */
  place(x: number, y: number, face: number, flip = 1, alpha = 1) {
    this.face = face;
    this.holder.setPosition(x, y).setScale(this.k * face * flip, this.k).setAlpha(alpha);
  }

  /** Forward kinematics: parent before child, each part turns around its own joint. */
  apply(pose: Pose) {
    const parts = this.meta.parts;
    const done = new Set<string>();
    const solve = (p: string): World2 => {
      if (done.has(p)) return this.world[p];
      const pm = parts[p];
      const pp = pose[p] ?? {};
      const r = ((pp.r ?? 0) * Math.PI) / 180;
      let w: World2;
      if (!pm.parent) {
        w = { x: pm.pivot[0] - this.feet[0] + (pp.x ?? 0), y: pm.pivot[1] - this.feet[1] + (pp.y ?? 0), a: r, sx: pp.sx ?? 1, sy: pp.sy ?? 1 };
      } else {
        const par = solve(pm.parent);
        const ppm = parts[pm.parent];
        const lx = (pm.pivot[0] - ppm.pivot[0] + (pp.x ?? 0)) * par.sx;
        const ly = (pm.pivot[1] - ppm.pivot[1] + (pp.y ?? 0)) * par.sy;
        const c = Math.cos(par.a), s = Math.sin(par.a);
        w = { x: par.x + lx * c - ly * s, y: par.y + lx * s + ly * c, a: par.a + r, sx: par.sx * (pp.sx ?? 1), sy: par.sy * (pp.sy ?? 1) };
      }
      this.world[p] = w; done.add(p);
      return w;
    };
    for (const p of this.depthOrder) {
      const w = solve(p);
      const img = this.imgs[p] as Phaser.GameObjects.Image & { baseSX: number; baseSY: number };
      img.setPosition(w.x, w.y).setRotation(w.a).setScale(img.baseSX * w.sx, img.baseSY * w.sy);
    }
  }

  /** A point given in source pixels on a part, in level pixels (after the last apply). */
  point(part: string, sx: number, sy: number): [number, number] {
    const w = this.world[part], pm = this.meta.parts[part];
    if (!w) return [this.holder.x, this.holder.y];
    const lx = (sx - pm.pivot[0]) * w.sx, ly = (sy - pm.pivot[1]) * w.sy;
    const c = Math.cos(w.a), s = Math.sin(w.a);
    const rx = w.x + lx * c - ly * s, ry = w.y + lx * s + ly * c;
    return [this.holder.x + rx * this.holder.scaleX, this.holder.y + ry * this.holder.scaleY];
  }
  /** World angle of a part (radians, mirrored when facing left). */
  angle(part: string) { const a = this.world[part]?.a ?? 0; return this.holder.scaleX < 0 ? -a : a; }
  scaleOf(part: string) { return (this.world[part]?.sy ?? 1) * this.k; }
  setVisible(v: boolean) { this.holder.setVisible(v); }
  destroy() { this.holder.destroy(); }
}
