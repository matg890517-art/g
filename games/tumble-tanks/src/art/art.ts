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

/** Sizes of textures made at run time (recolourTexture). */
const RUNTIME_SIZES: Record<string, [number, number]> = {};

export function size(key: string): { w: number; h: number } {
  if (SVG_KEYS.includes(key)) return { w: SVG_PX, h: SVG_PX };
  const r = RUNTIME_SIZES[key];
  if (r) return { w: r[0], h: r[1] };
  const s = (SIZES as Record<string, number[]>)[key];
  return { w: s?.[0] ?? 1, h: s?.[1] ?? 1 };
}

/** Opaque pictures shipped as JPEG (see tools/prep_assets.py). */
const JPG_KEYS = new Set(["world/sky_day", "world/sky_night"]);

export function loadArt(scene: Phaser.Scene): void {
  for (const k of ART_KEYS) scene.load.image(k, `assets/${k}.${JPG_KEYS.has(k) ? "jpg" : "png"}`);
  for (const k of SVG_KEYS) scene.load.svg(k, `assets/${k}.svg`, { width: SVG_PX, height: SVG_PX });
}

/** HSL colour change for one pixel: h 0..360, s and l 0..1. Return null to keep the pixel. */
export type HslFn = (h: number, s: number, l: number) => [number, number, number] | null;

/**
 * Makes texture `dst` from `src` with every pixel passed through `fn` (in HSL). Runs once per key;
 * used for the tanks and worlds the ChatGPT kit has no art for (they reuse kit parts in new colours).
 */
export function recolourTexture(scene: Phaser.Scene, src: string, dst: string, fn: HslFn): void {
  if (scene.textures.exists(dst) || !scene.textures.exists(src)) return;
  const img = scene.textures.get(src).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const w = img.width;
  const h = img.height;
  const tex = scene.textures.createCanvas(dst, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h);
  const p = data.data;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] === 0) continue;
    const r = p[i] / 255;
    const g = p[i + 1] / 255;
    const b = p[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let hh = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) hh = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) hh = ((b - r) / d + 2) * 60;
      else hh = ((r - g) / d + 4) * 60;
    }
    const out = fn(hh, s, l);
    if (!out) continue;
    const [H, S, L] = out;
    const q = L < 0.5 ? L * (1 + S) : L + S - L * S;
    const pp = 2 * L - q;
    const hue = (t: number) => {
      t = ((t % 1) + 1) % 1;
      if (t < 1 / 6) return pp + (q - pp) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return pp + (q - pp) * (2 / 3 - t) * 6;
      return pp;
    };
    const hn = H / 360;
    p[i] = Math.round(Math.min(1, Math.max(0, S === 0 ? L : hue(hn + 1 / 3))) * 255);
    p[i + 1] = Math.round(Math.min(1, Math.max(0, S === 0 ? L : hue(hn))) * 255);
    p[i + 2] = Math.round(Math.min(1, Math.max(0, S === 0 ? L : hue(hn - 1 / 3))) * 255);
  }
  ctx.putImageData(data, 0, 0);
  tex.refresh();
  RUNTIME_SIZES[dst] = [w, h];
}

/** Colourful pixels take hue `hue` (greys, whites and the dark outline stay). */
export const toHue =
  (hue: number, satK = 1, lightK = 1): HslFn =>
  (_h, s, l) =>
    s > 0.28 && l > 0.12 ? [hue, Math.min(1, s * satK), Math.min(0.92, l * lightK)] : null;

/** Tanks built from kit parts in new colours: [new tank, part, source tank folder, hue, sat ×, light ×]. */
const TANK_RECOLOURS: [string, string, string, number, number, number][] = [
  ["sapper", "hull", "brute", 66, 0.6, 0.82],
  ["sapper", "turret", "bastion", 66, 0.6, 0.82],
  ["sapper", "barrel", "lobber", 66, 0.6, 0.82],
  ["sapper", "wheel", "brute", 66, 0.6, 0.82],
  ["skyhook", "hull", "dasher", 272, 0.85, 1.05],
  ["skyhook", "turret", "rookie", 272, 0.85, 1.05],
  ["skyhook", "barrel", "scout", 272, 0.85, 1.05],
  ["skyhook", "wheel", "dasher", 272, 0.85, 1.05],
];

/** Builds the run-time textures (call once after loading). */
export function makeRuntimeArt(scene: Phaser.Scene): void {
  for (const [id, part, from, hue, sk, lk] of TANK_RECOLOURS) recolourTexture(scene, `tanks/${from}/${part}`, `tanks/${id}/${part}`, toHue(hue, sk, lk));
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
