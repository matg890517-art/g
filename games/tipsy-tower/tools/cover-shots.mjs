// cover-shots.mjs — renders the game (UI hidden) for the store cover.
//   npx vite preview --port 4174 &   then   node tools/cover-shots.mjs http://localhost:4174
// Needs playwright-core and Google Chrome. Writes art/shot-wide.png and art/shot-square.png.
import { chromium } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
for (const [name, w, h, level] of [["wide", 1280, 720, 10], ["square", 1080, 1080, 10]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto(`${base}/?level=${level}`);
  await page.waitForTimeout(2500);
  await page.addStyleTag({ content: "#ui{display:none!important}" });
  // Frame the board lower so the title fits above it; play two moves so the cubes show.
  for (const m of ["R", "R"]) { await page.evaluate((d) => window.__blox.move(d), m); await page.waitForTimeout(900); }
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.__blox.app.world.setInsets({ top: innerHeight * 0.36, bottom: 10, left: 10, right: 10 }); });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `art/shot-${name}.png` });
  await page.close();
}
await browser.close();
console.log("art/shot-wide.png, art/shot-square.png");
