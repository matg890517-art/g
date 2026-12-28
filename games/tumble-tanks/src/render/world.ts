/**
 * Battle world art: sky, two parallax hill strips, and the textured ground.
 * The ground is baked once per level into 512-px canvas chunks (dirt pattern clipped to the
 * terrain, pebbles, grass strip laid along the surface); below the textured band a flat colour fills.
 */
import { dpr } from "../ui/dpr";
import Phaser from "phaser";
import { PPM } from "../shared/physics/world";
import type { Terrain } from "../shared/physics/terrain";
import { Rng } from "../shared/rng";
import { size, themed, themedColor, themeHaze } from "../art/art";
import type { Theme } from "../data/levels";

const DIRT_DEEP = 0x8a5226;
const NIGHT_SHADE = "rgba(24, 30, 86, 0.42)";

export interface Backdrop {
  root: Phaser.GameObjects.Container;
  /** Call each frame with the camera's scroll x (screen px). */
  update(camScrollX: number): void;
  /** Call after a resize. */
  layout(): void;
}

/** Sky + far + near hills, fixed to the camera (the caller undoes camera zoom on `root`). */
export function buildBackdrop(s: Phaser.Scene, night: boolean, flat: boolean, theme: Theme = "green"): Backdrop {
  const root = s.add.container(0, 0).setScrollFactor(0).setDepth(-100);
  const sky = s.add.image(0, 0, night ? "world/sky_night" : "world/sky_day").setOrigin(0.5, 0.5).setScrollFactor(0);
  const haze = themeHaze(theme, night);
  const hazeRect = s.add.rectangle(0, 0, 10, 10, haze?.[0] ?? 0, haze?.[1] ?? 0).setOrigin(0, 0).setScrollFactor(0).setVisible(!!haze);
  const farBase = night ? "world/far_hills_night" : "world/far_hills_day";
  const nearBase = night ? "world/near_hills_night" : "world/near_hills_day";
  const farKey = themed(farBase, theme);
  const nearKey = themed(nearBase, theme);
  const fs = size(farKey);
  const ns = size(nearKey);
  // side-by-side copies (edge-matched strips); no texture wrap, so no seam line at the top
  const strip = (key: string) => [0, 1, 2, 3].map(() => s.add.image(0, 0, key).setOrigin(0, 1).setScrollFactor(0));
  const far = strip(farKey);
  const near = strip(nearKey);
  const fill = s.add.graphics().setScrollFactor(0);
  root.add([sky, hazeRect, fill, ...far, ...near]);
  const farFill = themedColor(night ? 0x1a4c84 : 0x17b7a7, farBase, theme);
  const nearFill = themedColor(night ? 0x065c5c : 0x4fa30f, nearBase, theme);
  let fsc = 1;
  let nsc = 1;
  let farY = 0;
  let nearY = 0;
  let lastX = 0;
  const layout = () => {
    const W = s.scale.width;
    const H = s.scale.height;
    const sk = size(night ? "world/sky_night" : "world/sky_day");
    const k = Math.max(W / sk.w, H / sk.h);
    sky.setPosition(W / 2, H / 2).setScale(k);
    hazeRect.setSize(W, H);
    fsc = Math.max(1.4 * dpr(), H / 380);
    nsc = Math.max(1.6 * dpr(), H / 330);
    farY = H * 0.56;
    nearY = H * 0.7;
    far.forEach((o) => o.setScale(fsc));
    near.forEach((o) => o.setScale(nsc));
    fill.clear();
    fill.fillStyle(farFill, 1).fillRect(0, farY - 1, W, nearY - farY);
    fill.fillStyle(nearFill, 1).fillRect(0, nearY - 1, W, H - nearY + 2);
    const vis = !flat;
    [...far, ...near].forEach((o) => o.setVisible(vis));
    fill.setVisible(vis);
    place(lastX);
  };
  const place = (cx: number) => {
    lastX = cx;
    const put = (list: Phaser.GameObjects.Image[], w: number, speed: number, y: number) => {
      const off = -(((cx * speed) % w) + w) % w;
      list.forEach((o, i) => o.setPosition(Math.floor(off + i * w), y));
    };
    put(far, fs.w * fsc - 1, 0.12, farY + 1);
    put(near, ns.w * nsc - 1, 0.28, nearY + 1);
  };
  layout();
  return {
    root,
    layout,
    update(cx: number) {
      place(cx);
    },
  };
}

/** Bakes the ground of a level into images. Returns the objects (depth 0..2). */
export function buildGround(s: Phaser.Scene, t: Terrain, night: boolean, levelKey: string, seed: number, theme: Theme = "green"): Phaser.GameObjects.GameObject[] {
  const deepCol = themedColor(night ? 0x4a3550 : DIRT_DEEP, "world/dirt_fill", theme);
  const out: Phaser.GameObjects.GameObject[] = [];
  const pts = t.points.map((p) => ({ x: p.x * PPM, y: p.y * PPM }));
  const BAND = 7 * PPM; // textured depth under the surface
  const ABOVE = 26; // grass tufts above the surface
  const deepBottom = Math.max(...pts.map((p) => p.y)) + 40 * PPM;

  // flat deep dirt (behind the chunks)
  const deep = s.add.graphics().setDepth(0);
  const deepPts = [{ x: pts[0].x, y: deepBottom }, ...pts.map((p) => ({ x: p.x, y: p.y + BAND - 4 })), { x: pts[pts.length - 1].x, y: deepBottom }];
  deep.fillStyle(deepCol, 1).fillPoints(deepPts, true);
  out.push(deep);

  const dirt = s.textures.get(themed("world/dirt_fill", theme)).getSourceImage() as HTMLImageElement;
  const grass = s.textures.get(themed("world/grass_edge", theme)).getSourceImage() as HTMLImageElement;
  const pebbleKeys = ["world/pebble_flat", "world/pebble_medium", "world/pebble_small", "world/pebble_tiny"];
  const pebbles = pebbleKeys.map((k) => s.textures.get(k).getSourceImage() as HTMLImageElement);
  const rocky = s.textures.get("world/pebble_large").getSourceImage() as HTMLImageElement;
  const rng = new Rng(seed);
  const CW = 512;
  const x0 = pts[0].x;
  const x1 = pts[pts.length - 1].x;
  const GH = 1.15 * PPM; // grass strip height on screen
  const gScale = GH / grass.height;
  const surfaceOffset = GH * 0.42; // where the grass meets the dirt in the strip

  // arc length along the surface for the grass texture coordinate
  const arc: number[] = [0];
  for (let i = 1; i < pts.length; i++) arc.push(arc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));

  let n = 0;
  for (let cx = x0; cx < x1; cx += CW) {
    const cx1 = Math.min(x1, cx + CW);
    // surface points covering the chunk, plus one beyond each edge
    let i0 = pts.findIndex((p) => p.x >= cx);
    if (i0 < 0) i0 = pts.length - 1;
    let i1 = pts.length - 1;
    for (let i = i0; i < pts.length; i++)
      if (pts[i].x > cx1) {
        i1 = i;
        break;
      }
    const inChunk = pts.slice(Math.max(0, i0 - 1), Math.min(pts.length, i1 + 2));
    const minY = Math.min(...inChunk.map((p) => p.y));
    const maxY = Math.max(...inChunk.map((p) => p.y));
    const top = Math.floor(minY - ABOVE);
    const h = Math.ceil(maxY + BAND - top);
    const w = Math.ceil(cx1 - cx);
    const key = `ground-${levelKey}-${n++}`;
    if (s.textures.exists(key)) s.textures.remove(key);
    const ct = s.textures.createCanvas(key, w, h);
    if (!ct) continue;
    const ctx = ct.getContext();
    ctx.save();
    ctx.translate(-cx, -top);
    // dirt clipped to below the surface
    ctx.beginPath();
    ctx.moveTo(inChunk[0].x, inChunk[0].y + 2);
    for (const p of inChunk) ctx.lineTo(p.x, p.y + 2);
    ctx.lineTo(inChunk[inChunk.length - 1].x, top + h + 2);
    ctx.lineTo(inChunk[0].x, top + h + 2);
    ctx.closePath();
    ctx.save();
    ctx.clip();
    const pat = ctx.createPattern(dirt, "repeat");
    if (pat) {
      pat.setTransform?.(new DOMMatrix().scale(0.75));
      ctx.fillStyle = pat;
      ctx.fillRect(cx, top, w, h);
    }
    // pebbles in the dirt
    for (let i = 0; i < 3; i++) {
      const px = cx + rng.range(10, w - 10);
      const sy = t.yAt(px / PPM) * PPM;
      const py = sy + rng.range(1.6, BAND / PPM - 1.2) * PPM;
      const im = pebbles[rng.int(0, pebbles.length - 1)];
      const pw = rng.range(0.6, 1.1) * PPM;
      ctx.globalAlpha = 0.9;
      ctx.drawImage(im, px - pw / 2, py - (pw * im.height) / im.width / 2, pw, (pw * im.height) / im.width);
      ctx.globalAlpha = 1;
    }
    // fade the band into the deep colour
    const gy0 = maxY + BAND * 0.45;
    const grad = ctx.createLinearGradient(0, gy0, 0, maxY + BAND);
    const deepCss = `rgba(${(deepCol >> 16) & 255},${(deepCol >> 8) & 255},${deepCol & 255},`;
    grad.addColorStop(0, deepCss + "0)");
    grad.addColorStop(1, deepCss + "1)");
    ctx.fillStyle = grad;
    ctx.fillRect(cx, gy0, w, maxY + BAND - gy0 + 4);
    ctx.restore();
    // grass strip along the surface (each segment a rotated slice of the strip)
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (b.x < cx - 60 || a.x > cx1 + 60) continue;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const srcLen = len / gScale;
      let sx = (arc[i] / gScale) % grass.width;
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(ang);
      let done = 0;
      while (done < srcLen - 0.01) {
        const take = Math.min(srcLen - done, grass.width - sx);
        ctx.drawImage(grass, sx, 0, take + 0.8, grass.height, done * gScale - 0.5, -surfaceOffset, (take + 0.8) * gScale + 1, GH);
        done += take;
        sx = (sx + take) % grass.width;
      }
      ctx.restore();
    }
    // a few rocks sitting on the surface
    if (rng.chance(0.55)) {
      const px = cx + rng.range(30, w - 30);
      const py = t.yAt(px / PPM) * PPM;
      const rw = rng.range(0.9, 1.4) * PPM;
      const rh = (rw * rocky.height) / rocky.width;
      ctx.save();
      ctx.translate(px, py + rh * 0.18);
      ctx.rotate(t.slopeAt(px / PPM));
      ctx.drawImage(rocky, -rw / 2, -rh, rw, rh);
      ctx.restore();
    }
    ctx.restore();
    if (night) {
      // darken and cool only where something is drawn
      ctx.globalCompositeOperation = "source-atop";
      ctx.fillStyle = NIGHT_SHADE;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
    }
    ct.refresh();
    out.push(s.add.image(cx, top, key).setOrigin(0, 0).setDepth(1));
  }
  return out;
}
