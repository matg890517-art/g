/**
 * Imports the owner's production asset set (art/production, 8 Dec 2026) into the game's UI folder.
 * Replaces tools/import-ui-v3.py. Rebuilds src/assets/ui from scratch: only the files the game uses,
 * because src/ui/kit.ts bundles every file in that folder.
 *
 * - Buttons (rounded / square / wide × 8 colours × normal / hover / pressed + disabled), tabs, pills,
 *   panels, health cards, meters, badge and icons: the set's SVGs (crisp at any size).
 * - Coin, stars, logo, tank pictures and portraits: the set's PNGs, as they are.
 * - Not in the production set, so kept from art/assets-v3: the popup panel and the firepower and
 *   wind icons. The chest icon comes from art/svg (tools/make-chest-icon.mjs).
 * - Not imported: the 3D models (the game builds its own voxel tanks and walls in code, with skins
 *   and damage), the 2D effect and environment art (the world is all 3D, owner rule), the reference
 *   composites and design images (style references only).
 *
 * Run from the game folder: node tools/import-ui-production.mjs   (never hand-edit the outputs)
 */
import fs from "node:fs";
import path from "node:path";

const PROD = "art/production";
const V3 = "art/assets-v3";
const UI = "src/assets/ui";

const COLORS = ["blue", "green", "navy", "orange", "purple", "red", "white", "yellow"];
const SHAPES = ["rounded", "square", "wide"];

/** [source, destination under src/assets/ui] */
const files = [];
const add = (src, dst) => files.push([src, dst]);

for (const s of SHAPES) {
  for (const c of COLORS) for (const st of ["normal", "hover", "pressed"]) add(`${PROD}/ui/buttons/${s}_${c}_${st}.svg`, `buttons/${s}_${c}_${st}.svg`);
  add(`${PROD}/ui/buttons/${s}_disabled_disabled.svg`, `buttons/${s}_disabled.svg`);
}
for (const c of ["blue", "yellow"]) add(`${PROD}/ui/tabs/tab_${c}.svg`, `tabs/tab_${c}.svg`);
for (const p of ["mission_pill", "wind_pill", "angle_pill", "fuel_frame", "reward_pill", "coin_counter", "upgrade_panel", "upgrade_row", "victory_ribbon_blank"])
  add(`${PROD}/ui/panels/${p}.svg`, `panels/${p}.svg`);
add(`${V3}/panels/popup_cream.svg`, "panels/popup_cream.svg");
for (const h of ["player_card.svg", "enemy_card.svg", "track.svg", "fill_green.svg", "fill_red.svg", "player_portrait.png", "enemy_portrait.png"])
  add(`${PROD}/ui/health/${h}`, `health/${h}`);
for (const m of ["segment_green", "segment_gray"]) add(`${PROD}/ui/meters/${m}.svg`, `meters/${m}.svg`);
add(`${PROD}/ui/badges/counter_blank.svg`, "badges/counter_blank.svg");
for (const i of ["armor", "close", "cluster", "crosshair", "fuel", "hint", "home", "left", "right", "lock", "missions", "pause", "play", "plus", "rocket", "skins", "sound_on", "sound_off", "wrench"])
  add(`${PROD}/ui/icons/${i}.svg`, `icons/${i}.svg`);
for (const i of ["coin", "star_gold", "star_empty"]) add(`${PROD}/ui/icons/${i}.png`, `icons/${i}.png`);
for (const i of ["firepower", "wind"]) add(`${V3}/icons/${i}.svg`, `icons/${i}.svg`);
add("art/svg/chest.svg", "icons/chest.svg");
add(`${PROD}/branding/logo.png`, "branding/logo.png");
for (const t of ["player_front", "enemy_front"]) add(`${PROD}/tanks/${t}.png`, `tanks/${t}.png`);

const missing = files.filter(([src]) => !fs.existsSync(src)).map(([src]) => src);
if (missing.length) {
  console.error("missing source files:\n  " + missing.join("\n  "));
  process.exit(1);
}

fs.rmSync(UI, { recursive: true, force: true });
let bytes = 0;
for (const [src, dst] of files) {
  const to = path.join(UI, dst);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(src, to);
  bytes += fs.statSync(to).size;
}
console.log(`imported ${files.length} files (${(bytes / 1024).toFixed(0)} KB) into ${UI}`);
