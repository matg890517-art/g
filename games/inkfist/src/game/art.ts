/** ChatGPT art (inkfist-art-v2): stage backgrounds, props, pickups, ability icons. Stickmen stay drawn in code. */
import Phaser from "phaser";
import { SW } from "./switches";

export const THEME_LAYERS: Record<string, string[]> = {
  bamboo: ["bamboo-far", "bamboo-mid", "bamboo-near"],
  terraces: ["terraces-far", "terraces-mid", "terraces-near"],
  mountain: ["mountain-far", "mountain-mid", "mountain-near"],
  hall: ["hall-far", "hall-mid", "hall-near"],
};
export const PROP_KEYS = ["crate", "vase", "barrel", "chair", "bench", "sword", "bow"];
export const ICON_KEYS = ["lifesteal", "toughskin", "ironfists", "weapons", "thrower", "guardup", "quick", "lucky"].map((k) => `ab-${k}`);
export const PICKUP_KEYS = ["coin", "kit"];

export const art = { props: false, icons: false, pickups: false };

/** Small shared art, loaded once at boot (≈ 0.2 MB). */
export function loadCommon(scene: Phaser.Scene) {
  for (const k of [...PROP_KEYS, ...ICON_KEYS, ...PICKUP_KEYS, "bamboo-far"]) scene.load.image(k, `art/${k}.webp`);
}

export function markLoaded(scene: Phaser.Scene) {
  const has = (k: string) => scene.textures.exists(k);
  art.props = PROP_KEYS.every(has);
  art.icons = ICON_KEYS.every(has);
  art.pickups = PICKUP_KEYS.every(has);
}

/** Loads one stage's 3 background layers and frees the other stages' (phones have little GPU memory). */
export function loadTheme(scene: Phaser.Scene, theme: string) {
  if (SW.flat) return;
  for (const [t, keys] of Object.entries(THEME_LAYERS)) {
    for (const k of keys) {
      if (t === theme) { if (!scene.textures.exists(k)) scene.load.image(k, `art/${k}.webp`); }
      else if (scene.textures.exists(k) && k !== "bamboo-far") scene.textures.remove(k);
    }
  }
}
