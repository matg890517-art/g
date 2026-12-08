// Every UI art file the code names exists in src/assets/ui (kit.ts throws on a missing one at run time),
// and nothing unused sits there (kit.ts bundles every file in that folder).
import fs from "node:fs";
import { describe, expect, it } from "vitest";

const UI = "src/assets/ui";
const read = (f: string) => fs.readFileSync(f, "utf8");
const app = read("src/app.ts");
const kit = read("src/ui/kit.ts");
const code = app + kit;
const missing = (paths: string[]) => paths.filter((p) => !fs.existsSync(`${UI}/${p}`));
const iconFile = (n: string) => (fs.existsSync(`${UI}/icons/${n}.svg`) ? `icons/${n}.svg` : `icons/${n}.png`);

/** Icons the screens use: string literals in the first argument of icon()/iconBtn(), the icon tables, the drive buttons. */
function usedIcons(): string[] {
  const names = new Set<string>(["star_gold", "star_empty", "coin"]);
  for (const m of code.matchAll(/\b(?:icon|iconBtn)\(([^,)]*)/g)) for (const l of m[1].matchAll(/"([a-z_]+)"/g)) names.add(l[1]);
  for (const t of ["SHELL_ICON", "UPGRADE_ICON"]) {
    const body = app.match(new RegExp(`const ${t}[^{]*\\{([^}]*)\\}`))![1];
    for (const l of body.matchAll(/:\s*"([a-z_]+)"/g)) names.add(l[1]);
  }
  for (const m of app.matchAll(/mkDrive\("([a-z_]+)"/g)) names.add(m[1]);
  return [...names].map(iconFile);
}

/** Pictures and panels named by path: img()/asset() literals, the PANELS table, the health cards and segments. */
function usedPaths(): string[] {
  const paths = new Set<string>();
  for (const m of code.matchAll(/\b(?:img|asset)\(([^,)]*)/g)) for (const l of m[1].matchAll(/"([a-z_]+\/[a-z_]+\.(?:svg|png))"/g)) paths.add(l[1]);
  for (const m of kit.matchAll(/\["([a-z_/]+\.svg)", "[\d. ]+", \d+\]/g)) paths.add(m[1]);
  for (const side of ["player", "enemy"]) paths.add(`health/${side}_card.svg`).add(`health/${side}_portrait.png`);
  for (const s of ["green", "gray"]) paths.add(`meters/segment_${s}.svg`);
  return [...paths];
}

/** Button art for every shape the kit uses: 8 colours × normal / hover / pressed, plus disabled. */
function buttonPaths(): string[] {
  const arts = new Set([...kit.matchAll(/art: "([a-z]+)"/g)].map((m) => m[1]).filter((a) => a !== "tab"));
  const colors = kit.match(/const COLORS: BtnColor\[\] = \[([^\]]*)\]/)![1].match(/[a-z]+/g)!;
  const paths: string[] = [];
  for (const a of arts) {
    paths.push(`buttons/${a}_disabled.svg`);
    for (const c of colors) for (const st of ["normal", "hover", "pressed"]) paths.push(`buttons/${a}_${c}_${st}.svg`);
  }
  return paths;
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

  it("every button colour has normal, hover and pressed art, and each shape a disabled one", () => {
    const paths = buttonPaths();
    expect(paths.length).toBe(3 * (1 + 8 * 3));
    expect(missing(paths)).toEqual([]);
  });

  it("nothing in the UI folder is unused", () => {
    const used = new Set([...usedIcons(), ...usedPaths(), ...buttonPaths()]);
    const all: string[] = [];
    const walk = (d: string) =>
      fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : all.push(`${d}/${e.name}`.slice(UI.length + 1))));
    walk(UI);
    expect(all.filter((p) => !used.has(p))).toEqual([]);
  });
});
