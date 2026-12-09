// cut-sprites.mjs — cuts the owner's art sheets (art/*.png, transparent) into the small WebP
// sprites the game uses (src/assets/{ui,fx,bg}/). Re-run after a sheet changes:
//   node tools/cut-sprites.mjs
// Needs playwright-core and Google Chrome (Chrome's canvas does the cropping and WebP encoding).
// Each box is [x0, y0, x1, y1] in sheet pixels; the sprite is trimmed to its opaque pixels.
// `rows: n` splits a box into n sprites stacked top to bottom (name-1 … name-n).
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";

const UI_SHEET = "art/58dd051e-a739-4337-9a79-7a5df63694b3.png";      // UI kit (buttons, panels, icons)
const BLOCK_SHEET = "art/acffc24c-beb9-46b2-b50f-ac32c09624dd.png";   // tower, tiles, effects, scenery
// Screen mock-ups (design reference only, nothing is cut from them): title 02f8349b, level select
// 6fd5eea5, gameplay 77a1025e, win 0f4aee85.

const CUTS = {
  [UI_SHEET]: {
    "ui/bar": [21, 18, 522, 120],
    "ui/bar-tip": [33, 138, 786, 213],
    "ui/coinbar": [963, 21, 1209, 117],
    "ui/plus-green": [1347, 27, 1431, 114],
    "ui/panel-big": [792, 141, 1431, 537],
    "ui/panel-small": [957, 558, 1380, 804],
    "ui/dpad": [36, 222, 402, 567],
    "ui/arrow-up": [441, 252, 573, 387],
    "ui/arrow-left": [597, 252, 732, 387],
    "ui/arrow-down": [438, 405, 573, 540],
    "ui/arrow-right": [597, 405, 732, 540],
    "ui/pill-teal": { box: [27, 576, 240, 795], rows: 3 },
    "ui/pill-red": { box: [252, 576, 465, 795], rows: 3 },
    "ui/pill-green": { box: [477, 576, 687, 795], rows: 3 },
    "ui/pill-yellow": { box: [699, 576, 906, 795], rows: 3 },
    "ui/dot-teal": [195, 813, 264, 882],
    "ui/dot-gold": [789, 813, 855, 882],
    "ui/btn-pause": [24, 909, 111, 996],
    "ui/btn-undo": [114, 909, 201, 993],
    "ui/btn-restart": [207, 909, 291, 993],
    "ui/btn-hint": [300, 909, 384, 993],
    "ui/btn-left": [390, 912, 468, 993],
    "ui/btn-right": [474, 912, 552, 993],
    "ui/btn-home": [726, 909, 819, 996],
    "ui/btn-play": [828, 909, 915, 996],
    "ui/btn-plus": [927, 909, 1011, 993],
    "ui/coin": [1032, 906, 1119, 996],
    "ui/star": [1128, 912, 1206, 990],
    "ui/sparkle": [1224, 912, 1290, 984],
    "ui/temple": [1308, 900, 1410, 990],
    "ui/divider": [51, 1017, 471, 1071],
    "ui/divider-leaf": [528, 1014, 978, 1074],
    "ui/twinkle": [1047, 1026, 1077, 1059],
  },
  [BLOCK_SHEET]: {
    "bg/tower": [270, 24, 411, 285],
    "fx/sparkles": [66, 678, 192, 783],
    "fx/dust": [270, 690, 390, 783],
    "fx/shards": [465, 699, 597, 780],
    "fx/starburst": [663, 675, 807, 804],
    "bg/cloud-small": [867, 681, 1038, 783],
    "bg/cloud-big": [1092, 669, 1401, 795],
    "bg/island": [27, 816, 300, 1062],
    "bg/pillar": [327, 810, 492, 1056],
    "bg/banner": [531, 825, 684, 1038],
    "bg/vine": [729, 828, 894, 1062],
    "bg/arch": [915, 822, 1185, 1056],
    "bg/flowers": [1212, 894, 1416, 993],
  },
};

const chrome = process.env.CHROME ?? (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "/usr/bin/google-chrome");
const browser = await chromium.launch({ executablePath: chrome });
const page = await browser.newPage();
let total = 0;
for (const [sheet, cuts] of Object.entries(CUTS)) {
  const url = "data:image/png;base64," + readFileSync(sheet).toString("base64");
  const jobs = Object.entries(cuts).map(([name, c]) => ({ name, box: Array.isArray(c) ? c : c.box, rows: Array.isArray(c) ? 1 : c.rows }));
  const out = await page.evaluate(async ({ url, jobs }) => {
    const img = new Image(); img.src = url; await img.decode();
    const src = document.createElement("canvas"); src.width = img.width; src.height = img.height;
    const sg = src.getContext("2d"); sg.drawImage(img, 0, 0);
    const alpha = (x0, y0, x1, y1) => sg.getImageData(x0, y0, x1 - x0, y1 - y0);
    // tight box of pixels with alpha > 8
    const trim = ([x0, y0, x1, y1]) => {
      const d = alpha(x0, y0, x1, y1), w = x1 - x0, h = y1 - y0;
      let a = w, b = h, c = -1, e = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d.data[(y * w + x) * 4 + 3] > 8) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); e = Math.max(e, y); }
      return [x0 + a, y0 + b, x0 + c + 1, y0 + e + 1];
    };
    // splits a box at rows with no solid pixels (the pills touch through their soft shadows)
    const rowsOf = ([x0, y0, x1, y1], n) => {
      const d = alpha(x0, y0, x1, y1), w = x1 - x0, h = y1 - y0;
      const filled = []; for (let y = 0; y < h; y++) { let on = false; for (let x = 0; x < w && !on; x++) if (d.data[(y * w + x) * 4 + 3] > 200) on = true; filled.push(on); }
      const runs = []; let s = -1;
      for (let y = 0; y <= h; y++) { const on = y < h && filled[y]; if (on && s < 0) s = y; if (!on && s >= 0) { runs.push([s, y]); s = -1; } }
      runs.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]));
      return runs.slice(0, n).sort((p, q) => p[0] - q[0]).map(([a, b]) => [x0, y0 + a, x1, y0 + b]);
    };
    const res = [];
    for (const j of jobs) {
      const boxes = j.rows > 1 ? rowsOf(j.box, j.rows).map((b, i) => [`${j.name}-${i + 1}`, b]) : [[j.name, j.box]];
      for (const [name, box] of boxes) {
        const [x0, y0, x1, y1] = trim(box);
        const c = document.createElement("canvas"); c.width = x1 - x0; c.height = y1 - y0;
        c.getContext("2d").drawImage(src, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
        res.push({ name, w: c.width, h: c.height, data: c.toDataURL("image/webp", 0.9) });
      }
    }
    return res;
  }, { url, jobs });
  for (const s of out) {
    const file = `src/assets/${s.name}.webp`;
    const dir = file.slice(0, file.lastIndexOf("/"));
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const buf = Buffer.from(s.data.split(",")[1], "base64");
    writeFileSync(file, buf);
    total += buf.length;
    console.log(`${file.padEnd(34)} ${String(s.w).padStart(4)}x${String(s.h).padEnd(4)} ${(buf.length / 1024).toFixed(1)} KB`);
  }
}
await browser.close();
console.log(`total ${(total / 1024).toFixed(0)} KB`);
