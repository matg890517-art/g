// Every UI art file the code names exists in src/assets/ui (kit.ts throws on a missing one at run time).
import fs from "node:fs";
import { describe, expect, it } from "vitest";

const UI = "src/assets/ui";
const read = (f: string) => fs.readFileSync(f, "utf8");
const app = read("src/app.ts");
const kit = read("src/ui/kit.ts");
const code = app + kit;
const missing = (paths: string[]) => paths.filter((p) => !fs.existsSync(`${UI}/${p}`));

/** Icons the screens use: string literals in the first argument of icon()/iconBtn(), the icon tables, the drive buttons. */
function usedIcons(): string[] {
  const names = new Set<string>(["star_gold", "star_empty", "coin"]);
  for (const m of code.matchAll(/\b(?:icon|iconBtn)\(([^,)]*)/g)) for (const l of m[1].matchAll(/"([a-z_]+)"/g)) names.add(l[1]);
  for (const t of ["SHELL_ICON", "UPGRADE_ICON"]) {
    const body = app.match(new RegExp(`const ${t}[^{]*\\{([^}]*)\\}`))![1];
    for (const l of body.matchAll(/:\s*"([a-z_]+)"/g)) names.add(l[1]);
  }
  for (const m of app.matchAll(/mkDrive\("([a-z_]+)"/g)) names.add(m[1]);
  return [...names].map((n) => `icons/${n}.svg`);
}

/** Pictures and panels named by path: img()/asset() literals, the PANELS table, the health cards and level segments. */
function usedPaths(): string[] {
  const paths = new Set<string>();
  for (const m of code.matchAll(/\b(?:img|asset)\(([^,)]*)/g)) for (const l of m[1].matchAll(/"([a-z_]+\/[a-z_]+\.(?:svg|png))"/g)) paths.add(l[1]);
  for (const m of kit.matchAll(/\["([a-z_/]+\.svg)", "[\d. ]+", \d+\]/g)) paths.add(m[1]);
  for (const side of ["player", "enemy"]) paths.add(`panels/health_card_${side}.svg`).add(`tanks/${side}_tank_portrait.png`);
  for (const s of ["filled", "empty"]) paths.add(`meters/level_segment_${s}.svg`);
  return [...paths];
}

describe("UI art", () => {
  it("every icon the screens use", () => {
    const icons = usedIcons();
    expect(icons.length).toBeGreaterThan(20);
    expect(missing(icons)).toEqual([]);
  });

  it("every picture and panel named by path", () => {
    const paths = usedPaths();
    expect(paths.length).toBeGreaterThan(15);
    expect(missing(paths)).toEqual([]);
  });

  it("button art: normal square and wide buttons, navy disabled art", () => {
    for (const s of ["square", "wide"]) for (const c of ["blue", "green", "white", "orange"]) expect(missing([`buttons/button_${c}_${s}_normal.svg`])).toEqual([]);
    expect(missing(["buttons/button_navy_compact_disabled.svg", "buttons/button_navy_square_disabled.svg", "buttons/tab_yellow_selected.svg", "buttons/tab_blue_idle.svg"])).toEqual([]);
  });
});
