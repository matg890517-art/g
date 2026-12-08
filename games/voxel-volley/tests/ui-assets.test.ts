// Every UI art file the code names exists in src/assets/ui (kit.ts throws on a missing one at run time),
// and the game ships PNG sprites only (tools/import-ui-png.mjs), no SVG.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const UI = "src/assets/ui";
const read = (f: string) => fs.readFileSync(f, "utf8");
const app = read("src/app.ts");
const kit = read("src/ui/kit.ts");
const code = app + kit;
const missing = (paths: string[]) => paths.filter((p) => !fs.existsSync(`${UI}/${p}`));
const COLOR = "blue|green|navy|orange|purple|red|white|yellow";

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(path.join(dir, d.name)) : [path.join(dir, d.name)]));
}

/** Icons the screens use: string literals in the first argument of icon()/iconBtn(), the icon tables, the drive buttons. */
function usedIcons(): string[] {
  const names = new Set<string>(["star_gold", "star_empty", "coin"]);
  for (const m of code.matchAll(/\b(?:icon|iconBtn)\(([^,)]*)/g)) for (const l of m[1].matchAll(/"([a-z_]+)"/g)) names.add(l[1]);
  for (const t of ["SHELL_ICON", "UPGRADE_ICON"]) {
    const body = app.match(new RegExp(`const ${t}[^{]*\\{([^}]*)\\}`))![1];
    for (const l of body.matchAll(/:\s*"([a-z_]+)"/g)) names.add(l[1]);
  }
  for (const m of app.matchAll(/mkDrive\("([a-z_]+)"/g)) names.add(m[1]);
  return [...names].map((n) => `icons/${n}.png`);
}

/** Pictures and panels named by path: img()/asset() literals, the PANELS table, the tank portraits and level segments. */
function usedPaths(): string[] {
  const paths = new Set<string>();
  for (const m of code.matchAll(/\b(?:img|asset)\(([^,)]*)/g)) for (const l of m[1].matchAll(/"([a-z_]+\/[a-z_]+\.png)"/g)) paths.add(l[1]);
  for (const m of kit.matchAll(/\["([a-z_/]+\.png)", "[\d. ]+", \d+\]/g)) paths.add(m[1]);
  for (const side of ["player", "enemy"]) paths.add(`tanks/${side}_tank_portrait.png`);
  for (const s of ["filled", "empty"]) paths.add(`meters/level_segment_${s}.png`);
  return [...paths];
}

/** Button art for every colour + shape the screens use (navy = the disabled art, tabs = their own art). */
function usedButtons(): string[] {
  const combos = new Set<string>();
  for (const m of app.matchAll(new RegExp(`"(${COLOR})", "(square|wide|compact|cta|price|tab)"`, "g"))) combos.add(`${m[1]} ${m[2]}`);
  for (const m of app.matchAll(new RegExp(`iconBtn\\([^)]*?"(${COLOR})"`, "g"))) combos.add(`${m[1]} square`);
  for (const t of ["SHELL_COLOR", "THEME_COLOR"]) {
    const body = app.match(new RegExp(`const ${t}[^{]*\\{([^}]*)\\}`))![1];
    for (const l of body.matchAll(/:\s*"([a-z]+)"/g)) combos.add(`${l[1]} square`);
  }
  // Locked mission cards and shells use the navy disabled art of their shape.
  combos.add("navy square");
  return [...combos].map((c) => {
    const [color, shape] = c.split(" ");
    if (shape === "tab") return `buttons/tab_${color}.png`;
    if (color === "navy") return `buttons/button_navy_${shape}_disabled.png`;
    return `buttons/button_${color}_${shape}.png`;
  });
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

  it("button art for every colour and shape the screens use", () => {
    const buttons = usedButtons();
    expect(buttons.length).toBeGreaterThan(15);
    expect(missing(buttons)).toEqual([]);
  });

  it("ships PNG sprites only (no SVG)", () => {
    const all = files(UI);
    expect(all.filter((f) => !f.endsWith(".png"))).toEqual([]);
    expect(all.length).toBeLessThan(80);
  });
});
