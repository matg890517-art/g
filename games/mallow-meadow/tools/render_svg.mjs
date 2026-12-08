/**
 * Renders the booster icon and badge SVGs (art-src/boosters) to transparent PNGs with headless Chrome,
 * so every browser shows the same shading (SVG filters rasterise differently across browsers).
 * Usage: node tools/render_svg.mjs   -> public/art/boosters/*.png (256x256)
 */
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { existsSync } from "node:fs";

const SRC = "art-src/boosters", OUT = "public/art/boosters", SIZE = 256;
mkdirSync(OUT, { recursive: true });
const chrome = process.env.CHROME_PATH ?? (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const browser = await chromium.launch({ executablePath: chrome });
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
for (const f of readdirSync(SRC).filter((x) => x.endsWith(".svg"))) {
  const svg = readFileSync(`${SRC}/${f}`, "utf8").replace(/width="\d+" height="\d+"/, `width="${SIZE}" height="${SIZE}"`);
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
  await page.locator("svg").screenshot({ path: `${OUT}/${f.replace(".svg", ".png")}`, omitBackground: true });
  console.log("rendered", f);
}
await browser.close();
