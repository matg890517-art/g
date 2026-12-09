/**
 * Game art: the production kit (ChatGPT, 7 Dec 2026) prepared by tools/prep_assets.py into public/assets.
 * Keys are the kit paths without ".png", e.g. "tanks/rookie/hull", "ui/buttons/green_normal".
 */
import Phaser from "phaser";
import KIT_SIZES from "../data/art-sizes.json";
import EXTRA_SIZES from "../data/art-sizes-extra.json";

/** Kit sizes (tools/prep_assets.py) overridden / extended by the 9 Dec map pack (tools/prep_map_assets.py). */
const SIZES: Record<string, number[]> = { ...KIT_SIZES, ...EXTRA_SIZES };

/**
 * Round badges for every ability card and booster, drawn in code in the map pack's look
 * (tools/make-svg-art.mjs → public/assets/icons/*.svg), rasterised by Phaser at SVG_PX. Since 9 Dec they
 * replace the kit's PNG badges too, so those keys are skipped in ART_KEYS below.
 */
export const SVG_KEYS = [
  "twin_shot", "big_shell", "hard_hitter", "quick_load", "thick_armor", "patch_up", "turbo", "featherweight",
  "needle_shell", "drill_shell", "rebound", "skip_shell", "seeker", "hot_shell", "scrap_repair", "second_wind",
  "repair_kit", "force_shield", "mine_drop", "airstrike",
].map((n) => "icons/" + n);
export const ART_KEYS = Object.keys(SIZES).filter((k) => !SVG_KEYS.includes(k));
const SVG_PX = 128;

/** Sizes of textures made at run time (recolourTexture). */
const RUNTIME_SIZES: Record<string, [number, number]> = {};

export function size(key: string): { w: number; h: number } {
  if (SVG_KEYS.includes(key)) return { w: SVG_PX, h: SVG_PX };
  const r = RUNTIME_SIZES[key];
  if (r) return { w: r[0], h: r[1] };
  const s = SIZES[key];
  return { w: s?.[0] ?? 1, h: s?.[1] ?? 1 };
}

/** Opaque pictures shipped as JPEG (see tools/prep_assets.py). */
const JPG_KEYS = new Set(["world/sky_day", "world/sky_night", "map/world_green", "map/world_desert", "map/world_snow"]);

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
  // turrets of both have their own art since 9 Dec (tools/prep_map_assets.py); the Sapper is orange to match its turret
  ["sapper", "hull", "brute", 28, 0.85, 0.95],
  ["sapper", "barrel", "lobber", 28, 0.85, 0.95],
  ["sapper", "wheel", "brute", 28, 0.6, 0.82],
  ["skyhook", "hull", "dasher", 272, 0.85, 1.05],
  ["skyhook", "barrel", "scout", 272, 0.85, 1.05],
  ["skyhook", "wheel", "dasher", 272, 0.85, 1.05],
];

/** Iron Warden (boss of worlds 2–3): Old Tusk's hull and wheels, Magma King's crown turret and barrel, in steel blue. */
const WARDEN_PARTS: [string, string][] = [
  ["hull", "old_tusk"],
  ["turret", "magma_king"],
  ["barrel", "magma_king"],
  ["wheel", "old_tusk"],
];
const steel: HslFn = (h, s, l) => (l > 0.1 ? [s > 0.45 && l > 0.45 ? 190 : 214, s > 0.45 && l > 0.45 ? Math.min(1, s * 0.95) : s * 0.45, l] : null);

/** Builds the run-time textures (call once after loading). */
export function makeRuntimeArt(scene: Phaser.Scene): void {
  for (const [id, part, from, hue, sk, lk] of TANK_RECOLOURS) recolourTexture(scene, `tanks/${from}/${part}`, `tanks/${id}/${part}`, toHue(hue, sk, lk));
  for (const [part, from] of WARDEN_PARTS) recolourTexture(scene, `tanks/${from}/${part}`, `tanks/iron_warden/${part}`, steel);
}

// ───────────────────────────── world themes (desert, snow) from the kit's green world

type ThemeId = "green" | "desert" | "snow";
const keep = (f: (h: number, s: number, l: number) => [number, number, number]): HslFn => (h, s, l) => (l > 0.1 ? f(h, s, l) : null);
const cap = (x: number, hi = 0.94) => Math.max(0, Math.min(hi, x));

/** Recolour per kit world texture and theme. The skies stay the kit's, with a haze on top (themeHaze). */
const THEME_FNS: Record<Exclude<ThemeId, "green">, Record<string, HslFn>> = {
  desert: {
    "world/far_hills_day": keep((_h, s, l) => [24, s * 0.7, cap(l * 1.02)]),
    "world/near_hills_day": keep((_h, s, l) => [40, s * 0.75, cap(l * 1.12)]),
    "world/far_hills_night": keep((_h, s, l) => [285, s * 0.55, l]),
    "world/near_hills_night": keep((_h, s, l) => [28, s * 0.5, cap(l * 0.95)]),
    "world/grass_edge": keep((_h, s, l) => [42, s * 0.7, cap(l * 1.25, 0.9)]),
    "world/dirt_fill": keep((_h, s, l) => [33, s * 0.75, cap(l * 1.3, 0.9)]),
  },
  snow: {
    "world/far_hills_day": keep((_h, s, l) => [205, s * 0.45, cap(0.5 + l * 0.45)]),
    "world/near_hills_day": keep((_h, s, l) => [205, s * 0.22, cap(0.66 + l * 0.33, 0.97)]),
    "world/far_hills_night": keep((_h, s, l) => [222, s * 0.55, cap(l * 1.05)]),
    "world/near_hills_night": keep((_h, s, l) => [212, s * 0.35, cap(0.3 + l * 0.5)]),
    "world/grass_edge": keep((_h, s, l) => [200, s * 0.2, cap(0.72 + l * 0.27, 0.98)]),
    "world/dirt_fill": keep((_h, s, l) => [215, s * 0.18 + 0.05, l * 0.95]),
  },
};

/** Texture key of a kit world picture in a theme ("world/grass_edge" → "world/grass_edge@snow"). */
export function themed(key: string, theme: ThemeId): string {
  return theme === "green" || !THEME_FNS[theme][key] ? key : `${key}@${theme}`;
}

/** Makes a theme's textures the first time it is needed (a few small pictures, so it is quick). */
export function ensureTheme(scene: Phaser.Scene, theme: ThemeId): void {
  if (theme === "green") return;
  for (const [key, fn] of Object.entries(THEME_FNS[theme])) recolourTexture(scene, key, `${key}@${theme}`, fn);
}

/** The same colour change for a flat colour (fills that must meet the recoloured pictures). */
export function themedColor(color: number, key: string, theme: ThemeId): number {
  if (theme === "green") return color;
  const fn = THEME_FNS[theme][key];
  if (!fn) return color;
  const c = Phaser.Display.Color.IntegerToColor(color);
  const hsv = Phaser.Display.Color.RGBToHSV(c.red, c.green, c.blue) as { h: number; s: number; v: number };
  // HSV → HSL for the function
  const l = hsv.v * (1 - hsv.s / 2);
  const s = l === 0 || l === 1 ? 0 : (hsv.v - l) / Math.min(l, 1 - l);
  const out = fn(hsv.h * 360, s, l);
  if (!out) return color;
  const rgb = Phaser.Display.Color.HSLToColor(out[0] / 360, out[1], out[2]);
  return rgb.color;
}

/** Sky haze per theme: colour and alpha over the kit sky (day, night). */
export function themeHaze(theme: ThemeId, night: boolean): [number, number] | null {
  if (theme === "desert") return night ? [0x6a3a5a, 0.22] : [0xf2c27a, 0.3];
  if (theme === "snow") return night ? [0x9ab0e0, 0.14] : [0xe6f0ff, 0.38];
  return null;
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
