/**
 * Game art: the production kit (ChatGPT, 7 Dec 2026) prepared by tools/prep_assets.py into public/assets.
 * Keys are the kit paths without ".png", e.g. "tanks/rookie/hull", "ui/buttons/green_normal".
 */
import Phaser from "phaser";
import SIZES from "../data/art-sizes.json";

export const ART_KEYS = Object.keys(SIZES as Record<string, number[]>);

/**
 * Badges drawn in code (tools/make-svg-art.mjs → public/assets/icons/*.svg), rasterised by Phaser at
 * SVG_PX. Kept out of art-sizes.json because tools/prep_assets.py rewrites that file from the kit.
 */
export const SVG_KEYS = [
  "icons/needle_shell",
  "icons/drill_shell",
  "icons/rebound",
  "icons/skip_shell",
  "icons/seeker",
  "icons/hot_shell",
  "icons/scrap_repair",
  "icons/second_wind",
  "icons/mine_drop",
  "icons/airstrike",
];
const SVG_PX = 128;

export function size(key: string): { w: number; h: number } {
  if (SVG_KEYS.includes(key)) return { w: SVG_PX, h: SVG_PX };
  const s = (SIZES as Record<string, number[]>)[key];
  return { w: s?.[0] ?? 1, h: s?.[1] ?? 1 };
}

/** Opaque pictures shipped as JPEG (see tools/prep_assets.py). */
const JPG_KEYS = new Set(["world/sky_day", "world/sky_night"]);

export function loadArt(scene: Phaser.Scene): void {
  for (const k of ART_KEYS) scene.load.image(k, `assets/${k}.${JPG_KEYS.has(k) ? "jpg" : "png"}`);
  for (const k of SVG_KEYS) scene.load.svg(k, `assets/${k}.svg`, { width: SVG_PX, height: SVG_PX });
}

/** Explosion animation from the 5 kit frames. */
export function makeAnims(scene: Phaser.Scene): void {
  if (scene.anims.exists("explode")) return;
  scene.anims.create({
    key: "explode",
    frames: [1, 2, 3, 4, 5].map((i) => ({ key: `battle/explosion_0${i}` })),
    frameRate: 14,
    hideOnComplete: true,
  });
}

// ───────────────────────────── slices (Canvas and WebGL)

export interface Insets {
  l: number;
  r: number;
  t: number;
  b: number;
}

/** Slice insets (source pixels) of the stretchable kit images. */
export const INSETS: Record<string, Insets> = {
  panel: { l: 60, r: 60, t: 124, b: 40 },
  card_tall: { l: 44, r: 44, t: 122, b: 36 },
  card_wide: { l: 44, r: 44, t: 60, b: 36 },
  button: { l: 56, r: 56, t: 0, b: 0 },
};

function ensureFrames(scene: Phaser.Scene, key: string, ins: Insets): void {
  const tex = scene.textures.get(key);
  if (tex.has("s0")) return;
  const { w, h } = size(key);
  const xs = [0, ins.l, w - ins.r, w];
  const ys = [0, ins.t, h - ins.b, h];
  let i = 0;
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) {
      const fw = xs[c + 1] - xs[c];
      const fh = ys[r + 1] - ys[r];
      if (fw > 0 && fh > 0) tex.add(`s${i}`, 0, xs[c], ys[r], fw, fh);
      i++;
    }
}

/**
 * A stretched kit image of display size w × h; corners keep their shape at `cs` × their source size.
 * Returns a container centred on (x, y).
 */
export function nine(scene: Phaser.Scene, x: number, y: number, key: string, w: number, h: number, ins: Insets, cs = 1): Phaser.GameObjects.Container {
  ensureFrames(scene, key, ins);
  const c = scene.add.container(x, y);
  const { w: sw, h: sh } = size(key);
  const srcX = [ins.l, sw - ins.l - ins.r, ins.r];
  const srcY = [ins.t, sh - ins.t - ins.b, ins.b];
  const dw = [ins.l * cs, Math.max(0, w - (ins.l + ins.r) * cs), ins.r * cs];
  const dh = ins.t + ins.b === 0 ? [0, h, 0] : [ins.t * cs, Math.max(0, h - (ins.t + ins.b) * cs), ins.b * cs];
  let yy = -h / 2;
  let i = 0;
  for (let r = 0; r < 3; r++) {
    let xx = -w / 2;
    for (let col = 0; col < 3; col++) {
      if (srcX[col] > 0 && srcY[r] > 0 && dw[col] > 0 && dh[r] > 0) {
        // +0.6 px overlap hides seams between slices
        const img = scene.add.image(xx, yy, key, `s${i}`).setOrigin(0, 0).setDisplaySize(dw[col] + (col < 2 ? 0.6 : 0), dh[r] + (r < 2 ? 0.6 : 0));
        c.add(img);
      }
      xx += dw[col];
      i++;
    }
    yy += dh[r];
  }
  c.setSize(w, h);
  return c;
}

/** A kit image scaled to a display width (keeps aspect). */
export function img(scene: Phaser.Scene, x: number, y: number, key: string, width: number): Phaser.GameObjects.Image {
  const { w } = size(key);
  return scene.add.image(x, y, key).setScale(width / w);
}

/** The kit's colour names for buttons and panels. */
export type ArtColor = "green" | "blue" | "orange" | "red" | "gold" | "grey";

export function buttonKey(color: ArtColor, pressed: boolean): string {
  if (color === "grey") return `ui/buttons/grey_disabled_${pressed ? "pressed" : "normal"}`;
  return `ui/buttons/${color}_${pressed ? "pressed" : "normal"}`;
}

export function panelKey(color: ArtColor): string {
  return color === "blue" || color === "grey" ? "ui/panel_title_band" : `ui/panel_title_band_${color}`;
}

/** Ability / booster id → icon key. */
export const ICON: Record<string, string> = {
  multishot: "icons/twin_shot",
  bigshell: "icons/big_shell",
  hardhitter: "icons/hard_hitter",
  quickload: "icons/quick_load",
  thickarmor: "icons/thick_armor",
  patchup: "icons/patch_up",
  turbo: "icons/turbo",
  featherweight: "icons/featherweight",
  needle: "icons/needle_shell",
  drill: "icons/drill_shell",
  rebound: "icons/rebound",
  skip: "icons/skip_shell",
  seeker: "icons/seeker",
  hotshell: "icons/hot_shell",
  scrap: "icons/scrap_repair",
  secondwind: "icons/second_wind",
  repair: "icons/repair_kit",
  shield: "icons/force_shield",
  mine: "icons/mine_drop",
  airstrike: "icons/airstrike",
};
